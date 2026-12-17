import { ajax, Dom, Event, Loc, Tag, Text, Type, Runtime } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { SliderEvent } from 'main.sidepanel';
import { Popup } from 'main.popup';
import { Button, ButtonState } from 'ui.buttons';
import { Wizard } from 'tasks.wizard';
import { FormPage } from './pages/form-page';
import { AboutPage } from './pages/about-page';
import { SettingsPage } from './pages/settings-page';
import { ControlPage } from './pages/control-page';
import { FormSession } from './form-session.ts';
import { Lottie } from 'ui.lottie';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import flowfLottieIconInfo from '../lottie/tasks-flow-info-icon.json';
import 'ui.sidepanel-content';
import 'ui.forms';
import 'ui.hint';
import './style.css';

type Context = 'flows_grid' | 'copilot_advice' | 'flow_guide';

type FeatureParams = {
	isFeatureTrialable: boolean,
}

type OpeningContext = {
	isOriginAlive: () => boolean,
	resolveReturnTarget: () => HTMLElement | null,
	onTerminal: Function,
};

type Params = {
	openingContext?: OpeningContext,
	flowId?: number,
	flowName?: string,
	groupId?: number,
	demoFlow?: 'Y' | 'N',
	guideFlow?: 'Y' | 'N',

	context?: Context,
	isFeatureTrialable?: boolean,
};

export type DistributionType = 'manually' | 'queue' | 'himself' | 'immutable';

export type Flow = {
	id: ?number,
	name: string,
	description: string,
	taskCreators: string[],
	plannedCompletionTime: number,
	matchSchedule: boolean,
	matchWorkTime: boolean,
	templateId: number,
	responsibleList: string[],
	responsibleCanChangeDeadline: boolean,
	distributionType: DistributionType,
	groupId: number,
	ownerId: number,
	demo: boolean,
	notifyOnQueueOverflow: ?number,
	notifyOnTasksInProgressOverflow: ?number,
	notifyWhenEfficiencyDecreases: ?number,
	notifyAtHalfTime: boolean,
	taskControl: boolean,
	trialFeatureEnabled: boolean;
};

const SLIDER_WIDTH = 692;
const HELPDESK_ARTICLE = 21272066;
// The widths MessageBox gives a box with a title, and the side gutter a narrow window keeps around it.
const CONFIRMATION_MIN_WIDTH = 400;
const CONFIRMATION_MAX_WIDTH = 420;
const NARROW_WINDOW_GUTTER = 16;

// The same availability Wizard.openStep() requires from a field target of another step; keep both identical.
function isFocusTarget(target: ?HTMLElement, step: ?HTMLElement): boolean
{
	return Type.isDomNode(target) && target.isConnected && Boolean(step?.contains(target))
		&& !target.closest('[inert], [hidden]') && !target.matches(':disabled, [aria-disabled="true"]')
		&& (target.tabIndex >= 0 || target.hasAttribute('tabindex'))
		&& target.getClientRects().length > 0;
}

// The bubbles of ui.system.tooltip give way to the escape key on its release, the slider closes on its press:
// while a bubble is shown, the press is left to the bubble and the form stays open.
function isBubbleShown(): boolean
{
	return [...document.querySelectorAll('.ui-system-popover')].some((node) => (
		node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible'
	));
}

// A screen reader learns of a live region only from an update of the accessibility tree, and browsers send
// those updates in batches, not on every DOM change or frame. A region emptied and refilled within one batch
// keeps the same text there, so the repeated message is not spoken again. The refill waits longer than such
// a batch and still short of a noticeable delay of the visible text.
const STATUS_REFILL_DELAY = 250;

// A transfer inside the open form has to reach a target scrolled out of the step, as Wizard.openStep() does,
// together with the label of the field: the visible name tells what has to be fixed.
function focusInView(node: HTMLElement): void
{
	node.focus({ preventScroll: true });
	node.labels?.[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// The checks the controller engine runs before the action itself: their refusal leaves the flow unwritten.
const PRE_ACTION_ERROR_CODES = new Set(['invalid_authentication', 'invalid_csrf', 'invalid_http_method']);

// ajax.runAction rejects with the envelope of the server when the server has answered, and with its own
// NETWORK_ERROR envelope when no readable answer came. An error of the action itself confirms no refusal:
// the action reports in the same way what fails after the flow is already written.
function readServerFailure(failure: any): ?{ reasons: string[], refused: boolean }
{
	if (
		!Type.isPlainObject(failure)
		|| !['error', 'denied'].includes(failure.status)
		|| !Type.isArray(failure.errors)
		|| failure.errors.some((error) => error?.code === 'NETWORK_ERROR')
	)
	{
		return null;
	}

	return {
		reasons: failure.errors.map((error) => error?.message).filter((message) => Type.isStringFilled(message)),
		refused: Type.isArrayFilled(failure.errors)
			&& failure.errors.every((error) => PRE_ACTION_ERROR_CODES.has(error?.code)),
	};
}

export class EditForm extends EventEmitter
{
	static #isOpen: boolean = false;

	#params: Params;
	#session: FormSession;
	#contentState: string = 'loading';
	#saving: boolean = false;
	#trialPopup: Popup = null;
	#confirmation: MessageBox = null;
	#failure: MessageBox = null;
	#status: HTMLElement = null;
	#statusKey: ?string = null;
	#statusCause: ?string = null;
	#statusText: ?string = null;
	#statusTimer: number = null;
	#hintsFrame: number = null;

	#layout: {};

	#wizard: Wizard;
	#pages: FormPage[];
	#finishButton: Button;
	#saveChangesButton: Button;

	#flow: Flow;
	#flowInitial: Flow;

	#flowLottieAnimation: any = null;
	#lottieIconContainer: HTMLElement;

	#pageChanging: boolean = false;
	#isCloseConfirmed: boolean = false;

	constructor(params: Params = {})
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Flow.EditForm');

		this.#params = params;
		this.#session = new FormSession(params.openingContext ?? null, (outcome) => {
			EditForm.#isOpen = false;
			this.#dispose();
			if (outcome !== 'saved')
			{
				this.emit('afterClose');
			}
			this.unsubscribeAll();
		});
		this.#layout = {};
		this.#flowLottieAnimation = null;
		this.#lottieIconContainer = null;

		const onChangeHandler = this.#onChangeHandler.bind(this);
		this.#pages = [
			new AboutPage({ onChangeHandler }),
			new SettingsPage({ onChangeHandler }),
			new ControlPage({ onChangeHandler }),
		];

		const initFlowData = {
			notifyAtHalfTime: true,
			responsibleCanChangeDeadline: false,
			taskControl: true,
			notifyOnQueueOverflow: 50,
			notifyOnTasksInProgressOverflow: 50,
			notifyWhenEfficiencyDecreases: 70,
			taskCreators: [
				['meta-user', 'all-users'],
			],
		};
		if (this.#params.flowName)
		{
			initFlowData.name = this.#params.flowName;
		}

		if (Type.isNumber(this.#params.groupId) && this.#params.groupId > 0)
		{
			initFlowData.groupId = this.#params.groupId;
		}

		this.#flow = this.#getFlow(initFlowData);
	}

	static isActive(): boolean
	{
		return EditForm.#isOpen;
	}

	static async createInstance(params: Params = {}): Promise<?EditForm>
	{
		if (EditForm.#isOpen)
		{
			return null;
		}

		EditForm.#isOpen = true;

		try
		{
			const extension = await top.BX.Runtime.loadExtension('tasks.flow.edit-form');
			const instance = new extension.EditForm(params);

			instance.openInSlider();

			return instance;
		}
		catch (error)
		{
			EditForm.#isOpen = false;
			throw error;
		}
	}

	openInSlider()
	{
		const sidePanelId = `tasks-flow-create-slider-${Text.getRandom()}`;
		BX.SidePanel.Instance.open(sidePanelId, {
			cacheable: false,
			title: this.#getTitle(),
			focusTrap: this.#session.hasOpeningContext() ? { restoreFocus: false } : {},
			contentCallback: (slider) => {
				this.slider = slider;
				// Air priority options disable looping before this slider creates its content.
				slider.getFocusTrap().setLooped(true);
				Dom.attr(slider.getContainer(), 'aria-modal', 'true');
				// The overlay wraps the container, and a press on it closes this slider rather than leaving it.
				this.#session.addSurface(slider.getOverlay(), () => (
					!slider.isDestroyed() && slider.isOpen()
				));
				this.#suppressNativeReturn(slider);

				return this.#loadContent();
			},
			width: SLIDER_WIDTH,
			events: {
				onLoad: () => {
					if (this.#contentState !== 'form' || !this.#session.isCurrent())
					{
						return;
					}

					const page = this.#pages.find((item) => item.getId() === this.#wizard.getCurrentStep().id);
					const target = page.getInitialFocusTarget() ?? this.#wizard.getStepHeading(page.getId());
					target?.focus({ preventScroll: true });
					this.#hintsFrame = requestAnimationFrame(() => {
						if (this.#session.isCurrent())
						{
							this.#wizard.initHints();
						}
					});
				},
				onCloseByEsc: (event) => {
					if (isBubbleShown())
					{
						event.denyAction();
					}
				},
				onClose: (event) => this.#onCloseHandler(event),
				onCloseComplete: () => this.#onSurfaceClosed(),
				onDestroy: () => {
					this.#suppressNativeReturn(this.#confirmation?.getPopupWindow());
					this.#confirmation?.getPopupWindow().destroy();
					this.#suppressNativeReturn(this.#failure?.getPopupWindow());
					this.#failure?.getPopupWindow().destroy();
					this.#onSurfaceClosed();
				},
			},
		});
	}

	destroy({ reason = 'origin-destroyed' } = {}): void
	{
		this.#session.finish(reason);
		this.#isCloseConfirmed = true;
		this.#trialPopup?.destroy();
		this.#suppressNativeReturn(this.slider);
		this.slider?.destroy();
	}

	#suppressNativeReturn(surface): void
	{
		if (surface && !surface.isDestroyed() && this.#session.hasOpeningContext())
		{
			surface.getFocusTrap()?.setRestoreFocus(false);
		}
	}

	#onSurfaceClosed(): void
	{
		this.#suppressNativeReturn(this.slider);
		const reason = ['form', 'denied'].includes(this.#contentState) ? 'closed' : 'open-failed';
		this.#session.finish(reason);
	}

	async #loadContent(): Promise<HTMLElement>
	{
		const generation = this.#session.getGeneration();
		this.#contentState = 'loading';
		try
		{
			const { data: noAccess } = await ajax.runAction('tasks.flow.View.Access.check', {
				data: {
					flowId: this.#flow.id > 0 ? this.#flow.id : 0,
					context: this.#params.context ?? 'flows_grid',
					demoFlow: this.#params.demoFlow,
					guideFlow: this.#params.guideFlow,
				},
			});
			if (!this.#isCurrent(generation))
			{
				return Tag.render`<div></div>`;
			}

			if (noAccess !== null)
			{
				this.#contentState = 'denied';

				return Tag.render`${noAccess.html}`;
			}

			if (this.#flow.id > 0)
			{
				const { data: flowData } = await ajax.runAction('tasks.flow.Flow.get', {
					data: { flowId: this.#flow.id },
				});
				if (!this.#isCurrent(generation))
				{
					return Tag.render`<div></div>`;
				}
				this.#flow = this.#getFlow(flowData);
			}

			this.#pages.forEach((page) => page.setFlow(this.#flow));
			this.#flowInitial = structuredClone(this.#flow);
			this.#contentState = 'form';

			return this.#render();
		}
		catch
		{
			if (!this.#isCurrent(generation))
			{
				return Tag.render`<div></div>`;
			}

			this.#contentState = 'error';
			const retry = new Button({
				text: Loc.getMessage('TASKS_FLOW_EDIT_FORM_RETRY'),
				onclick: () => {
					if (this.#session.isCurrent() && this.#contentState === 'error')
					{
						this.slider.reload();
					}
				},
			});

			return Tag.render`
				<div class="tasks-flow__create">
					${this.#renderHeader()}
					<p role="alert">${Loc.getMessage('TASKS_FLOW_EDIT_FORM_LOAD_ERROR')}</p>
					${retry.render()}
				</div>
			`;
		}
	}

	#isCurrent(generation: number): boolean
	{
		if (!this.#session.isCurrent(generation))
		{
			return false;
		}

		if (!this.#session.isOriginAlive())
		{
			this.destroy({ reason: 'origin-destroyed' });

			return false;
		}

		return true;
	}

	#dispose(): void
	{
		cancelAnimationFrame(this.#hintsFrame);
		clearTimeout(this.#statusTimer);
		this.#wizard?.destroy();
		this.#confirmation?.getPopupWindow().destroy();
		this.#failure?.getPopupWindow().destroy();
		this.#trialPopup?.destroy();
		this.#flowLottieAnimation?.destroy();
		this.#pages.forEach((page) => page.destroy());
	}

	#getTitle(): string
	{
		return Loc.getMessage(this.#flow.id
			? 'TASKS_FLOW_EDIT_FORM_HEADER_TITLE_EDIT'
			: 'TASKS_FLOW_EDIT_FORM_HEADER_TITLE')
		;
	}

	#render(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-flow__create">
				${this.#renderHeader()}
				${this.#renderStatus()}
				${this.#renderWizard()}
			</div>
		`;
	}

	#renderHeader(): HTMLElement
	{
		const title = (
			Loc.getMessage(this.#flow.id
				? 'TASKS_FLOW_EDIT_FORM_HEADER_TITLE_EDIT'
				: 'TASKS_FLOW_EDIT_FORM_HEADER_TITLE')
		);

		const subTitle = (
			Loc.getMessage(this.#flow.id
				? 'TASKS_FLOW_EDIT_FORM_HEADER_SUBTITLE'
				: 'TASKS_FLOW_EDIT_FORM_HEADER_SUBTITLE_CREATE')
		);

		return Tag.render`
			<div class="ui-slider-section ui-slider-section-icon-center --rounding --icon-sm">
				<span class="tasks-flow__create-header_icon ui-icon ui-slider-icon"></span>
				<div class="ui-slider-content-box">
					<h1 class="ui-slider-heading-2">${title}</h1>
					<div class="ui-slider-inner-box">
						<p class="ui-slider-paragraph-2">
							${subTitle}
						</p>
					</div>
				</div>
			</div>
		`;
	}

	#renderWizard(): HTMLElement
	{
		this.#wizard = new Wizard({
			steps: this.#pages.map((page) => ({
				id: page.getId(),
				title: page.getTitle(),
				content: page.render(),
				isFilled: () => !this.#hasIncorrectData(page.getRequiredData()),
			})),
			onCancel: () => this.slider.close(false, () => this.slider.destroy()),
			onDisabledContinueButtonClick: this.#showErrors.bind(this),
			onContinueHandler: this.#onContinueHandler.bind(this),
			finishButton: this.#getFinishButton(),
			saveChangesButton: this.#getSaveChangesButton(),
			article: HELPDESK_ARTICLE,
		});

		const container = this.#wizard.render();
		// Opening a step always moves focus into it, so leaving the step of a validation cause is seen here.
		Event.bind(container, 'focusin', this.#onWizardFocus.bind(this));

		return container;
	}

	// A validation message belongs to the step of its cause: Back or an earlier step makes it stale.
	#onWizardFocus(): void
	{
		if (this.#statusCause === null || !this.#session.isCurrent())
		{
			return;
		}

		const causePage = this.#pages.find((page) => page.getRequiredData().includes(this.#statusCause));
		if (causePage?.getId() !== this.#wizard.getCurrentStep()?.id)
		{
			this.#setValidationStatus(null);
		}
	}

	#saveChangesAction(): ?Function
	{
		const isEdit = this.#flow.id > 0;

		if (!isEdit || this.#flow.demo)
		{
			return null;
		}

		return this.#saveFlowAction();
	}

	#getFinishButton(): Button
	{
		this.#finishButton ??= new Button({
			text: Loc.getMessage(this.#flow.id ? 'TASKS_FLOW_EDIT_FORM_SAVE_FLOW' : 'TASKS_FLOW_EDIT_FORM_CREATE_FLOW'),
			color: Button.Color.PRIMARY,
			round: true,
			size: Button.Size.LARGE,
			onclick: () => this.#saveFlowAction(),
		});

		return this.#finishButton;
	}

	#getSaveChangesButton(): ?Button
	{
		if (!this.#flow.id || this.#flow.demo)
		{
			return null;
		}

		this.#saveChangesButton ??= new Button({
			text: Loc.getMessage('TASKS_FLOW_EDIT_FORM_SAVE_CHANGES'),
			color: Button.Color.SUCCESS,
			round: true,
			size: BX.UI.Button.Size.LARGE,
			onclick: () => this.#saveChangesAction(),
		});

		return this.#saveChangesButton;
	}

	#onChangeHandler(): void
	{
		if (!this.#session.isCurrent())
		{
			return;
		}

		this.#flow = this.#getFlow();
		this.#pages.forEach((page) => page.update());
		this.#wizard.update();
		if (this.#statusCause !== null && !this.#getIncorrectData().includes(this.#statusCause))
		{
			this.#setValidationStatus(null);
		}
	}

	#renderStatus(): HTMLElement
	{
		this.#status ??= Tag.render`<div class="tasks-flow__create-status" role="status" aria-live="polite"></div>`;

		return this.#status;
	}

	#setStatus(key: string, details: string[] = []): void
	{
		clearTimeout(this.#statusTimer);
		this.#statusKey = key;
		this.#statusCause = null;
		// The reasons of the server tell more than the phrase of the form and replace it, as the alert did before.
		this.#statusText = (Type.isArrayFilled(details) ? details : [Loc.getMessage(key)]).join('\n');
		// innerText keeps each line apart and, unlike innerHTML, never parses the text of the server as markup.
		this.#renderStatus().innerText = this.#statusText;
	}

	#clearStatus(key: string): void
	{
		if (this.#statusKey === key)
		{
			this.#statusKey = null;
			this.#renderStatus().textContent = '';
		}
	}

	// A validation message owns the region only until its cause is fixed or the step of the cause is left.
	#setValidationStatus(field: ?string, key: ?string = null): void
	{
		clearTimeout(this.#statusTimer);
		const status = this.#renderStatus();
		if (field === null)
		{
			if (this.#statusCause !== null)
			{
				status.textContent = '';
			}
			this.#statusCause = null;

			return;
		}

		const text = Loc.getMessage(key);
		this.#statusKey = null;
		this.#statusCause = field;
		if (text !== this.#statusText)
		{
			this.#statusText = text;
			status.textContent = text;

			return;
		}

		// The text shown last, whether still there or emptied on any path just before, is spoken again only
		// after the region has stayed empty longer than one update of the accessibility tree.
		status.textContent = '';
		this.#statusTimer = setTimeout(() => {
			if (this.#session.isCurrent() && this.#statusCause === field)
			{
				status.textContent = text;
			}
		}, STATUS_REFILL_DELAY);
	}

	#onCloseHandler(event: SliderEvent): void
	{
		if (this.#saving && !this.#isCloseConfirmed)
		{
			event.denyAction();
			this.#setStatus('TASKS_FLOW_EDIT_FORM_SAVING');

			return;
		}

		if (this.#isCloseConfirmed || !this.#isDataChanged())
		{
			return;
		}

		event.denyAction();
		if (this.#confirmation?.getPopupWindow().isShown())
		{
			return;
		}

		const unknown = this.#session.getOutcome() === 'unknown';
		// The default widths do not fit a narrow window and would cut the actions of the box.
		const fitWidth = document.documentElement.clientWidth - 2 * NARROW_WINDOW_GUTTER;
		this.#confirmation = new MessageBox({
			useAirDesign: true,
			minWidth: Math.min(CONFIRMATION_MIN_WIDTH, fitWidth),
			maxWidth: Math.min(CONFIRMATION_MAX_WIDTH, fitWidth),
			popupOptions: {
				// Explicit: the portal default traps focus only where ui.a11y turns it on, and never from a text field.
				focusTrap: {},
				// The cross would be one more "Close" that, unlike the action of the same name, keeps the form.
				closeIcon: false,
			},
			title: Loc.getMessage(unknown
				? 'TASKS_FLOW_EDIT_FORM_ONCLOSE_UNKNOWN_TITLE'
				: 'TASKS_FLOW_EDIT_FORM_ONCLOSE_POPUP_TITLE'),
			message: Loc.getMessage(unknown
				? 'TASKS_FLOW_EDIT_FORM_SAVE_OUTCOME_UNKNOWN'
				: 'TASKS_FLOW_EDIT_FORM_ONCLOSE_POPUP_MESSAGE'),
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('TASKS_FLOW_EDIT_FORM_ONCLOSE_POPUP_OK_CAPTION'),
			onOk: (dialog) => {
				dialog.close();
				this.#isCloseConfirmed = true;
				this.slider.close();
			},
		});
		this.#confirmation.show();
		const popup = this.#confirmation.getPopupWindow();
		this.#session.addSurface(popup.getPopupContainer(), () => !popup.isDestroyed() && popup.isShown());
		this.#closeByEscPressedInside(popup);
	}

	// The Esc that asks to close the form is still held when the confirmation shows, and its release would close
	// the confirmation at once: only an Esc pressed while the confirmation is shown refuses the close.
	#closeByEscPressedInside(popup: Popup): void
	{
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape')
			{
				release();
				popup.setClosingByEsc(true);
			}
		};
		const release = () => Event.unbind(document, 'keydown', onKeyDown, true);
		Event.bind(document, 'keydown', onKeyDown, true);
		popup.subscribeOnce('onClose', release);
		popup.subscribeOnce('onDestroy', release);
	}

	// The initial data appears once the content of the slider is built. A form closed before that has nothing
	// to compare with, and without this the untouched form asks to confirm and then cannot be closed at all.
	#isDataChanged(): boolean
	{
		if (Type.isNil(this.#flowInitial))
		{
			return false;
		}

		return JSON.stringify(this.#getFlow()) !== JSON.stringify(this.#flowInitial);
	}

	#saveFlowAction(): void
	{
		if (!this.#session.isCurrent() || this.#saving)
		{
			return;
		}

		if (this.#hasIncorrectData())
		{
			this.#showErrors();

			return;
		}

		if (this.#saveChangesButton?.isDisabled() || this.#finishButton?.isDisabled())
		{
			return;
		}

		this.#saving = true;
		this.#session.markSaving();
		this.#setStatus('TASKS_FLOW_EDIT_FORM_SAVING');
		const generation = this.#session.getGeneration();
		this.#saveChangesButton?.setState(ButtonState.DISABLED);
		this.#finishButton?.setState(ButtonState.DISABLED);

		const flowData = Object.fromEntries(Object.entries(this.#getFlow()).map(([key, value]) => [
			key,
			Type.isBoolean(value) ? (value ? 1 : 0) : value,
		]));

		const action = flowData.id ? 'update' : 'create';
		const textNotification = flowData.id ? 'TASKS_FLOW_EDIT_FORM_FLOW_UPDATE' : 'TASKS_FLOW_EDIT_FORM_FLOW_CREATE';

		let isSaved = false;
		ajax.runAction(
			`tasks.flow.Flow.${flowData.demo ? 'activateDemo' : action}`,
			{
				data: {
					flowData,
					analyticsParams: {
						guideFlow: this.#params.guideFlow ?? 'N',
						context: this.#params.context ?? 'flows_grid',
					},
				},
			},
		).then((response) => {
			if (!this.#isCurrent(generation))
			{
				return;
			}

			const flowData: Flow = response.data;
			this.#session.markSaved();
			isSaved = true;
			this.#saving = false;
			this.emit('afterSave', flowData);
			if (!this.#isCurrent(generation))
			{
				return;
			}

			this.#isCloseConfirmed = true;
			this.slider.close(false, () => {
				if (flowData.trialFeatureEnabled && this.#session.isOriginAlive())
				{
					this.#showDemoInfo();
				}
				this.slider.destroy();
			});
			BX.UI.Notification.Center.notify({
				content: Loc.getMessage(textNotification),
				width: 'auto',
			});
		}).catch((failure) => {
			// What fails after the confirmed save, a listener of afterSave included, is no failure of the save.
			if (!isSaved && this.#isCurrent(generation))
			{
				this.#onSaveError(failure);
			}
		});
	}

	#onSaveError(failure: any): void
	{
		this.#saving = false;
		this.#saveChangesButton?.setState(null);
		this.#finishButton?.setState(null);
		const answer = readServerFailure(failure);
		if (answer?.refused)
		{
			this.#session.markRefused();
			this.#setStatus('TASKS_FLOW_EDIT_FORM_SAVE_ERROR', answer.reasons);
		}
		else
		{
			this.#setStatus('TASKS_FLOW_EDIT_FORM_SAVE_OUTCOME_UNKNOWN', answer?.reasons ?? []);
		}
		this.#showFailure();
	}

	// The status region is heard, not seen: a failure that stops the user is shown in a box, as the alert did.
	#showFailure(): void
	{
		this.#failure?.getPopupWindow().destroy();
		const fitWidth = document.documentElement.clientWidth - 2 * NARROW_WINDOW_GUTTER;
		const lines = this.#statusText.split('\n');
		this.#failure = new MessageBox({
			useAirDesign: true,
			minWidth: Math.min(CONFIRMATION_MIN_WIDTH, fitWidth),
			maxWidth: Math.min(CONFIRMATION_MAX_WIDTH, fitWidth),
			message: lines.map((line) => Text.encode(line)).join('<br>'),
			buttons: MessageBoxButtons.OK,
			popupOptions: {
				// The box has no title, as the alert had none: the message names the dialog.
				ariaLabel: lines[0],
				// Explicit: the portal default traps focus only where ui.a11y turns it on. Like the alert of the
				// browser, the box takes the focus to its only action, so Enter closes it.
				focusTrap: { initialFocus: true },
				closeByEsc: true,
			},
		});
		this.#failure.show();
		const popup = this.#failure.getPopupWindow();
		this.#session.addSurface(popup.getPopupContainer(), () => !popup.isDestroyed() && popup.isShown());
	}

	#showErrors(): void
	{
		const incorrectData = this.#getIncorrectData();
		this.#pages.forEach((page) => page.showErrors(incorrectData));
		for (const page of this.#pages)
		{
			const field = page.getRequiredData().find((name) => incorrectData.includes(name));
			if (field)
			{
				this.#focusError(page, field);

				break;
			}
		}
	}

	#focusError(page: FormPage, field: string): void
	{
		const target = page.getErrorFocusTarget(field);
		if (this.#wizard.getCurrentStep().id === page.getId())
		{
			const heading = this.#wizard.getStepHeading(page.getId());
			const node = isFocusTarget(target, heading?.parentElement) ? target : heading;
			if (node)
			{
				focusInView(node);
			}
		}
		else
		{
			this.#wizard.openStep(page.getId(), target);
		}

		// Whichever check rejected the field, the heading fallback has to carry the message.
		if (target && target.ownerDocument.activeElement === target)
		{
			this.#setValidationStatus(null);
		}
		else
		{
			this.#setValidationStatus(field, field === 'taskCreators'
				? 'TASKS_FLOW_EDIT_FORM_TASKS_CREATORS_ERROR'
				: 'TASKS_FLOW_EDIT_FORM_VALUE_ERROR');
		}
	}

	#showDemoInfo(): void
	{
		const content = this.#renderDemoInfoContent();
		// The title phrase carries markup for its accent: the name of the dialog is its rendered text.
		const title = content.querySelector('.tasks-flow__task-demo-info_title').textContent.trim();
		const popup: Popup = new Popup({
			id: 'tasks-flow-task-demo-info',
			className: 'tasks-flow__task-demo-info',
			width: 620,
			overlay: true,
			// A fixed width makes the content scroll box clip at its edge: the inner part of the same 48px
			// leaves room for the focus ring of the action.
			padding: 44,
			contentPadding: 4,
			ariaLabel: title,
			focusTrap: {
				restoreFocus: this.#session.hasOpeningContext() ? false : () => this.#session.getOpeningTarget(),
			},
			closeIcon: true,
			closeByEsc: true,
			content,
			events: {
				onAfterClose: () => this.#onSurfaceClosed(),
				onDestroy: () => this.#onSurfaceClosed(),
				onFirstShow: (baseEvent: BaseEvent) => {
					this.#bindStartWorkBtn(baseEvent.getTarget());
				},
			},
		});

		this.#trialPopup = popup;
		this.#session.addSurface(popup.getPopupContainer(), () => !popup.isDestroyed() && popup.isShown());
		this.#suppressNativeReturn(popup);
		popup.show();
	}

	#renderDemoInfoContent(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-flow__task-demo-info_wrapper">
				<div class="tasks-flow__task-demo-info_content">
					<div class="tasks-flow__task-demo-info_title">
						${Loc.getMessage('TASKS_FLOW_EDIT_FORM_DEMO_INFO_TITLE_1')}
					</div>
					<div class="tasks-flow__task-demo-info_text">
						${Loc.getMessage('TASKS_FLOW_EDIT_FORM_DEMO_INFO_TEXT_1')}
					</div>
					<div class="tasks-flow__task-demo-info_text-trial">
						${Loc.getMessage('TASKS_FLOW_EDIT_FORM_DEMO_INFO_TEXT_TRIAL_1')}
					</div>
					<button type="button" class="ui-btn ui-btn-sm ui-btn-primary ui-btn-round ui-btn-no-caps">
						${Loc.getMessage('TASKS_FLOW_EDIT_FORM_DEMO_INFO_BTN_1')}
					</button>
				</div>
				${this.#getLottieIconContainer()}
			</div>
		`;
	}

	#getLottieIconContainer(): HTMLElement
	{
		if (!this.#lottieIconContainer)
		{
			this.#lottieIconContainer = Tag.render`
				<div class="tasks-flow__task-demo-info_image"></div>
			`;

			this.#flowLottieAnimation = Lottie.loadAnimation({
				container: this.#lottieIconContainer,
				renderer: 'svg',
				loop: false,
				animationData: flowfLottieIconInfo,
			});
		}

		return this.#lottieIconContainer;
	}

	#bindStartWorkBtn(popup: Popup)
	{
		const popupContainer = popup.getContentContainer();
		if (Type.isDomNode(popupContainer))
		{
			const btnNode = popup.getContentContainer().querySelector('.ui-btn');
			if (Type.isDomNode(popupContainer))
			{
				Event.bind(btnNode, 'click', () => popup.close());
			}
		}
	}

	#hasIncorrectData(fields: string[] = []): boolean
	{
		const incorrectData = this.#getIncorrectData();

		for (const field of fields)
		{
			if (incorrectData.includes(field))
			{
				return true;
			}
		}

		return !Type.isArrayFilled(fields) && Type.isArrayFilled(incorrectData);
	}

	#getIncorrectData(): string[]
	{
		const flowData = this.#flow;

		const incorrectData = [];
		if (!Type.isStringFilled(flowData.name))
		{
			incorrectData.push('name');
		}

		if (flowData.plannedCompletionTime <= 0)
		{
			incorrectData.push('plannedCompletionTime');
		}

		if (!Type.isArrayFilled(flowData.taskCreators))
		{
			incorrectData.push('taskCreators');
		}

		if (
			!Type.isArrayFilled(flowData.responsibleList)
			|| (flowData.distributionType === 'manually' && flowData.responsibleList[0] <= 0)
		)
		{
			incorrectData.push('responsibleList');
		}

		if (flowData.id > 0 && flowData.groupId <= 0 && flowData.demo === false)
		{
			incorrectData.push('groupId');
		}

		if (!Type.isNumber(flowData.templateId))
		{
			incorrectData.push('templateId');
		}

		if (flowData.id > 0 && flowData.ownerId <= 0 && flowData.demo === false)
		{
			incorrectData.push('ownerId');
		}

		if (Type.isNumber(flowData.notifyOnQueueOverflow) && flowData.notifyOnQueueOverflow <= 0)
		{
			incorrectData.push('notifyOnQueueOverflow');
		}

		if (Type.isNumber(flowData.notifyOnTasksInProgressOverflow) && flowData.notifyOnTasksInProgressOverflow <= 0)
		{
			incorrectData.push('notifyOnTasksInProgressOverflow');
		}

		if (
			Type.isNumber(flowData.notifyWhenEfficiencyDecreases)
			&& (
				flowData.notifyWhenEfficiencyDecreases <= 0
				|| flowData.notifyWhenEfficiencyDecreases > 100
			)
		)
		{
			incorrectData.push('notifyWhenEfficiencyDecreases');
		}

		return incorrectData;
	}

	#getFlow(flowData: Flow = {}): Flow
	{
		return {
			id: this.#params.flowId,
			demo: ('demo' in flowData) ? flowData.demo === true : this.#flow?.demo === true,
			...this.#pages.reduce((fields, page) => ({ ...fields, ...page.getFields(flowData) }), {}),
		};
	}

	async #onContinueHandler({ byContinueButton = true } = {}): Promise<boolean>
	{
		if (this.#pageChanging === true)
		{
			return Promise.resolve(false);
		}

		this.#pageChanging = true;

		const stepId = this.#wizard.getCurrentStep().id;
		const currentPage = this.#pages.find((page) => page.getId() === stepId);

		let canContinue = false;
		let failed = false;
		const generation = this.#session.getGeneration();
		try
		{
			canContinue = await currentPage.onContinueClick(this.#flow);
		}
		catch
		{
			failed = true;
			if (this.#isCurrent(generation))
			{
				this.#setStatus('TASKS_FLOW_EDIT_FORM_NAME_CHECK_ERROR');
				this.#showFailure();
			}
		}
		finally
		{
			this.#pageChanging = false;
		}

		if (!this.#isCurrent(generation))
		{
			return false;
		}

		if (!failed)
		{
			this.#clearStatus('TASKS_FLOW_EDIT_FORM_NAME_CHECK_ERROR');
		}

		// A refusal moves focus only to a field the page has marked as erroneous: a stale reply or a failed
		// request leaves focus where the user is.
		const errorField = canContinue || failed
			? null
			: currentPage.getRequiredData().find((field) => currentPage.getErrorFocusTarget(field) !== null);
		if (errorField)
		{
			this.#focusError(currentPage, errorField);
		}

		if (canContinue)
		{
			this.#setValidationStatus(null);
		}

		const isNewFlow = Type.isNil(currentPage.getFlowId());
		const isNeedSendAnalytics = isNewFlow && canContinue && byContinueButton;

		if (isNeedSendAnalytics)
		{
			await this.#sendStepAnalytics();
		}

		return canContinue;
	}

	async #sendStepAnalytics(): Promise<void>
	{
		const { sendData } = await Runtime.loadExtension('ui.analytics');
		const stepNumber = this.#wizard.getCurrentStepIndex() + 1;
		const demoSuffix = await this.#isFeatureTrialable() ? 'Y' : 'N';

		sendData({
			tool: 'tasks',
			category: 'flows',
			event: `flow_create_step${stepNumber}`,
			c_section: 'tasks',
			c_sub_section: this.#params.context ?? 'flows_grid',
			c_element: 'continue_button',
			p1: `isDemo_${demoSuffix}`,
		});
	}

	async #isFeatureTrialable(): Promise<Boolean>
	{
		if (Type.isNil(this.#params.isFeatureTrialable))
		{
			const { data }: FeatureParams = await ajax.runAction('tasks.flow.Flow.getFeatureParams');

			this.#params.isFeatureTrialable = data.isFeatureTrialable;
		}

		return this.#params.isFeatureTrialable;
	}
}
