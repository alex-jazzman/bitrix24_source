import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Button, ButtonState } from 'ui.buttons';
import { Tooltip, TooltipTrigger, TooltipPosition } from 'ui.system.tooltip';
import 'main.polyfill.intersectionobserver';
import 'ui.icon-set.main';
import './style.css';

type Step = {
	id: string,
	title: string,
	content: HTMLElement,
	selected: ?boolean,
	isFilled: ?Function,
	titleNode: ?HTMLElement,
	node: ?HTMLElement,
	headingNode: ?HTMLElement,
	fadeTop: ?HTMLElement,
	fadeBottom: ?HTMLElement,
};

type Params = {
	steps: Step[],
	onCancel: Function,
	finishButton: Button,
	saveChangesButton: ?Button,
	article: ?number,
	onDisabledContinueButtonClick: ?Function,
	onContinueHandler: ?Function,
};

export class Wizard
{
	#params: Params;
	#layout: {
		backButton: Button,
		cancelButton: Button,
		continueButton: Button,
		finishButton: Button,
		saveChangesButton: Button,
	};

	#steps: Step[];
	#container: ?HTMLElement;
	#destroyed: boolean = false;
	#isContinuing: boolean = false;
	#bindings: { node: EventTarget, event: string, handler: Function }[] = [];
	#popupHandlers: Function[] = [];
	#observers: IntersectionObserver[] = [];
	#hintMarker: string = `tasks-wizard-${Text.getRandom()}`;
	#hints: Map<HTMLElement, {
		tooltip: Tooltip,
		hadMarker: boolean,
		marker: ?string,
	}> = new Map();
	#hintObserver: ?MutationObserver;

	constructor(params: Params)
	{
		this.#params = params;
		this.#steps = params.steps;
		this.#layout = {};
	}

	render(): HTMLElement
	{
		if (this.#container || this.#destroyed)
		{
			return this.#container;
		}

		const wrap = Tag.render`
			<div class="tasks-wizard__container tasks-wizard__scope">
				${this.#renderStepHeader(this.#steps)}
				${this.#renderStepContainer(this.#steps)}
			</div>
		`;

		this.#container = wrap;
		this.#openStep(this.#steps[0], false);

		return wrap;
	}

	getCurrentStep(): Step
	{
		return this.#steps[this.getCurrentStepIndex()];
	}

	update(): void
	{
		if (!this.#destroyed && this.#container)
		{
			this.#updateStepsAvailability();
		}
	}

	openStep(stepId: string, focusTarget: ?HTMLElement): void
	{
		this.#openStep(this.#steps.find((step: Step) => step.id === stepId), true, focusTarget);
	}

	getStepHeading(stepId: string): HTMLElement | null
	{
		return this.#destroyed ? null : this.#steps.find((step: Step) => step.id === stepId)?.headingNode ?? null;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#popupHandlers.forEach((handler) => EventEmitter.unsubscribe('BX.Main.Popup:onInit', handler));
		this.#popupHandlers = [];
		this.#observers.forEach((observer) => observer.disconnect());
		this.#observers = [];
		this.#bindings.forEach(({ node, event, handler }) => Event.unbind(node, event, handler));
		this.#bindings = [];
		this.#hintObserver?.disconnect();
		this.#hintObserver = null;
		this.#hints.forEach(({ tooltip, hadMarker, marker }, node) => {
			tooltip.destroy();
			if (node.getAttribute('data-hint-init') === this.#hintMarker)
			{
				Dom.attr(node, 'data-hint-init', hadMarker ? marker : null);
			}
		});
		this.#hints.clear();
		[this.#layout.backButton, this.#layout.cancelButton, this.#layout.continueButton]
			.forEach((button) => button?.unbindEvent('click'));
	}

	#bind(node: HTMLElement, event: string, handler: Function): void
	{
		Event.bind(node, event, handler);
		this.#bindings.push({ node, event, handler });
	}

	initHints(): void
	{
		if (this.#destroyed || !this.#container)
		{
			return;
		}

		for (const node of this.#container.querySelectorAll('[data-hint]'))
		{
			if (this.#hints.has(node) || node.getAttribute('data-hint-init'))
			{
				continue;
			}

			const content = node.getAttribute('data-hint').trim();
			if (content === '')
			{
				continue;
			}

			const hadMarker = node.hasAttribute('data-hint-init');
			const marker = node.getAttribute('data-hint-init');
			const html = node.hasAttribute('data-hint-html');
			Dom.attr(node, 'data-hint-init', this.#hintMarker);
			const tooltip = new Tooltip({
				target: node,
				content: html ? content.replaceAll(/\r?\n/g, '<br>') : content,
				html,
				position: TooltipPosition.Bottom,
				trigger: [TooltipTrigger.Hover, TooltipTrigger.Focus],
				events: {
					onShow: (event) => {
						if (
							this.#destroyed
							|| !node.getAttribute('data-hint')?.trim()
							|| node.getAttribute('data-hint-init') !== this.#hintMarker
						)
						{
							event.getTarget().hide();
						}
					},
				},
			});
			this.#hints.set(node, { tooltip, hadMarker, marker });
		}

		if (!this.#hintObserver)
		{
			this.#hintObserver = new MutationObserver((mutations) => {
				if (this.#destroyed)
				{
					return;
				}

				mutations.forEach(({ target }) => {
					if (!target.getAttribute('data-hint')?.trim())
					{
						this.#hints.get(target)?.tooltip.hide();
					}
				});
			});
			this.#hintObserver.observe(this.#container, {
				subtree: true,
				attributes: true,
				attributeFilter: ['data-hint'],
			});
		}
	}

	hideHints(): void
	{
		this.#hints.forEach(({ tooltip }) => tooltip.hide());
	}

	#getPreviousStep(): Step
	{
		return this.#steps[this.getCurrentStepIndex() - 1];
	}

	#updateStepsAvailability(): void
	{
		let isAvailable = true;

		for (const step of this.#steps)
		{
			Dom.attr(step.titleNode, 'aria-disabled', String(!isAvailable));
			if (isAvailable)
			{
				Dom.removeClass(step.titleNode, '--unavailable');
			}
			else
			{
				Dom.addClass(step.titleNode, '--unavailable');
			}

			const isStepUnavailable = Type.isFunction(step.isFilled) && !step.isFilled();
			isAvailable = isAvailable && !isStepUnavailable;

			if (step.selected)
			{
				this.#layout.continueButton.setState(isAvailable ? null : ButtonState.DISABLED);
			}
		}

		this.#layout.finishButton.setState(isAvailable ? null : ButtonState.DISABLED);

		if (this.#layout.saveChangesButton)
		{
			this.#layout.saveChangesButton.setState(isAvailable ? null : ButtonState.DISABLED);
		}
	}

	getCurrentStepIndex(): number
	{
		for (const [index, step] of this.#steps.entries())
		{
			if (step.selected)
			{
				return index;
			}
		}

		return 0;
	}

	#renderStepHeader(steps: Step[]): HTMLElement
	{
		const firstSteps = steps.slice(0, -1);
		const lastStep = steps.slice(-1)[0];

		return Tag.render`
			<div class="tasks-wizard__step_header">
				${firstSteps.map((step: Step) => this.#renderStepTitle(step, false))}
				${this.#renderStepTitle(lastStep, true)}
			</div>
		`;
	}

	#renderStepTitle(step: Step, isLast: boolean): HTMLElement
	{
		const arrow = isLast ? null : Tag.render`
			<div class="ui-icon-set --chevron-right" style="--ui-icon-set__icon-size: 15px;"></div>
		`;

		step.titleNode = Tag.render`
			<button
				type="button"
				class="tasks-wizard__step_name ${step.selected ? '--selected' : ''}"
				data-id="tasks-wizard-step-${step.id}"
			>${Text.encode(step.title)}</button>
		`;

		this.#bind(step.titleNode, 'click', () => this.#requestStep(step));

		return Tag.render`
			<span class="tasks-wizard__step_name-container">
				${step.titleNode}
				${arrow}
			</span>
		`;
	}

	#renderStepContainer(steps: Step[]): HTMLElement
	{
		return Tag.render`
			<div class="tasks-wizard__step_container">
				${steps.map((step: Step) => this.#renderStep(step))}
				${this.#renderButtonsContainer()}
			</div>
		`;
	}

	#renderButtonsContainer(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-wizard__step_buttons-container">
				${this.#renderBackButton()}
				${this.#renderCancelButton()}
				${this.#renderContinueButton()}
				${this.#renderFinishButton()}
				${this.#renderSaveChangesButton()}
				${this.#renderArticle()}
			</div>
		`;
	}

	#renderArticle(): HTMLElement | string
	{
		if (!Type.isNumber(this.#params.article))
		{
			return '';
		}

		const article = Tag.render`
			<button type="button" class="tasks-wizard__article">
				<span class="ui-icon-set --help"></span>
				${Loc.getMessage('TASKS_WIZARD_HELP')}
			</button>
		`;

		this.#bind(article, 'click', this.#openHelpDesk.bind(this));

		return article;
	}

	#openHelpDesk(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		top.BX.Helper.show(`redirect=detail&code=${this.#params.article}`);
	}

	#renderStep(stepOptions: Step): HTMLElement
	{
		const step = stepOptions;
		const fadeTop = Tag.render`
			<div class="tasks-wizard__step_fade --top"></div>
		`;

		const fadeBottom = Tag.render`
			<div class="tasks-wizard__step_fade"></div>
		`;

		step.headingNode = Tag.render`
			<h2 class="tasks-wizard__step_heading" tabindex="-1">${Text.encode(step.title)}</h2>
		`;

		step.node = Tag.render`
			<div class="tasks-wizard__step ${step.selected ? '--selected' : ''}">
				${fadeTop}
				${step.headingNode}
				${step.content}
				${fadeBottom}
			</div>
		`;

		const observer = new IntersectionObserver(() => {
			if (!this.#destroyed && step.node.offsetWidth > 0)
			{
				this.#updateFade(step.node, fadeTop, fadeBottom);

				observer.disconnect();
			}
		});
		this.#observers.push(observer);
		observer.observe(step.node);

		this.#bind(step.node, 'scroll', () => this.#updateFade(step.node, fadeTop, fadeBottom));

		this.#subscribeToPopupInit(step.node);

		return step.node;
	}

	#subscribeToPopupInit(stepContainer: HTMLElement): void
	{
		const handler = (event) => {
			const data = event.getCompatData();

			const bindElement = data[1];
			const params = data[2];

			if (
				!this.#destroyed
				&& Type.isDomNode(bindElement)
				&& stepContainer.contains(bindElement)
			)
			{
				params.targetContainer = stepContainer;
			}
		};
		this.#popupHandlers.push(handler);
		EventEmitter.subscribe('BX.Main.Popup:onInit', handler);
	}

	#updateFade(container, fadeTop, fadeBottom): void
	{
		if (this.#destroyed)
		{
			return;
		}

		const scrollTop = container.scrollTop;
		const maxScroll = container.scrollHeight - container.offsetHeight;
		const scrolledToBottom = Math.abs(scrollTop - maxScroll) < 1;

		if (scrollTop === 0)
		{
			Dom.removeClass(fadeTop, '--show');
		}
		else
		{
			Dom.addClass(fadeTop, '--show');
		}

		if (scrolledToBottom)
		{
			Dom.removeClass(fadeBottom, '--show');
		}
		else
		{
			Dom.addClass(fadeBottom, '--show');
		}
	}

	#renderBackButton(): HTMLElement
	{
		this.#layout.backButton = new Button({
			text: Loc.getMessage('TASKS_FLOW_EDIT_FORM_BACK'),
			color: Button.Color.LIGHT_BORDER,
			round: true,
			size: BX.UI.Button.Size.LARGE,
			onclick: () => {
				this.#openStep(this.#getPreviousStep());
			},
		});

		this.#layout.backButton.setDataSet({
			id: 'tasks-wizard-flow-back',
		});

		return this.#layout.backButton.render();
	}

	#renderCancelButton(): HTMLElement
	{
		this.#layout.cancelButton = new Button({
			text: Loc.getMessage('TASKS_FLOW_EDIT_FORM_CANCEL'),
			color: Button.Color.LIGHT_BORDER,
			round: true,
			size: BX.UI.Button.Size.LARGE,
			onclick: () => this.#params.onCancel(),
		});

		this.#layout.cancelButton.setDataSet({
			id: 'tasks-wizard-flow-cancel',
		});

		return this.#layout.cancelButton.render();
	}

	#renderContinueButton(): HTMLElement
	{
		this.#layout.continueButton = new Button({
			text: Loc.getMessage('TASKS_FLOW_EDIT_FORM_CONTINUE'),
			color: Button.Color.LIGHT_BORDER,
			round: true,
			size: BX.UI.Button.Size.LARGE,
			onclick: this.#onContinueButtonClickHandler.bind(this),
		});

		this.#layout.continueButton.setDataSet({
			id: 'tasks-wizard-flow-continue',
		});

		return this.#layout.continueButton.render();
	}

	async #onContinueButtonClickHandler(): Promise<void>
	{
		if (this.#destroyed || this.#isContinuing)
		{
			return;
		}

		this.#updateStepsAvailability();
		if (this.#layout.continueButton.getState() === ButtonState.DISABLED)
		{
			this.#params.onDisabledContinueButtonClick?.();

			return;
		}

		await this.#requestStep(this.#steps[this.getCurrentStepIndex() + 1], { byContinueButton: true });
	}

	async #requestStep(step: ?Step, { byContinueButton = false } = {}): Promise<void>
	{
		if (this.#destroyed || !step || !this.#isStepAvailable(step))
		{
			return;
		}

		const current = this.getCurrentStep();
		const isForward = this.#steps.indexOf(step) > this.getCurrentStepIndex();
		// A step left while the veto is pending discards its result, so only moving forward waits for it.
		if (isForward && this.#isContinuing)
		{
			return;
		}

		if (isForward && Type.isFunction(this.#params.onContinueHandler))
		{
			this.#isContinuing = true;
			try
			{
				const canContinue = await this.#params.onContinueHandler({ byContinueButton });
				if (!canContinue || this.#destroyed || this.getCurrentStep() !== current)
				{
					return;
				}
			}
			finally
			{
				this.#isContinuing = false;
			}
		}

		this.#openStep(step);
	}

	#isStepAvailable(target: Step): boolean
	{
		for (const step of this.#steps)
		{
			if (step === target)
			{
				return true;
			}

			if (Type.isFunction(step.isFilled) && !step.isFilled())
			{
				return false;
			}
		}

		return false;
	}

	#renderFinishButton(): HTMLElement
	{
		this.#layout.finishButton = this.#params.finishButton;

		this.#layout.finishButton?.setDataSet({
			id: 'tasks-wizard-flow-finish',
		});

		return this.#layout.finishButton.render();
	}

	#renderSaveChangesButton(): ?HTMLElement
	{
		this.#layout.saveChangesButton = this.#params.saveChangesButton;

		this.#layout.saveChangesButton?.setDataSet({
			id: 'tasks-wizard-flow-save',
		});

		return this.#layout.saveChangesButton?.render();
	}

	#openStep(currentStep: ?Step, moveFocus: boolean = true, focusTarget: ?HTMLElement = null): void
	{
		if (this.#destroyed || !currentStep || !currentStep.node || !this.#isStepAvailable(currentStep))
		{
			return;
		}

		const index = this.#steps.findIndex((step: Step) => step.id === currentStep.id);

		this.hideHints();
		this.#steps.forEach((step: Step) => {
			step.selected = false;
			Dom.attr(step.titleNode, 'aria-current', null);
			Dom.removeClass(step.titleNode, '--selected');
			Dom.removeClass(step.node, '--selected');
		});

		currentStep.selected = true;
		Dom.attr(currentStep.titleNode, 'aria-current', 'step');
		Dom.addClass(currentStep.titleNode, '--selected');
		Dom.addClass(currentStep.node, '--selected');

		Dom.style(this.#layout.finishButton.getContainer(), 'display', 'none');
		Dom.style(this.#layout.continueButton.getContainer(), 'display', '');

		if (this.#layout.saveChangesButton)
		{
			Dom.style(this.#layout.saveChangesButton.getContainer(), 'display', '');
		}

		if (index === this.#steps.length - 1)
		{
			Dom.style(this.#layout.finishButton.getContainer(), 'display', '');
			Dom.style(this.#layout.continueButton.getContainer(), 'display', 'none');

			if (this.#layout.saveChangesButton)
			{
				Dom.style(this.#layout.saveChangesButton.getContainer(), 'display', 'none');
			}
		}

		if (index > 0)
		{
			Dom.style(this.#layout.backButton.getContainer(), 'display', '');
			Dom.style(this.#layout.cancelButton.getContainer(), 'display', 'none');
		}
		else
		{
			Dom.style(this.#layout.backButton.getContainer(), 'display', 'none');
			Dom.style(this.#layout.cancelButton.getContainer(), 'display', '');
		}

		this.#updateStepsAvailability();
		if (moveFocus)
		{
			const target = this.#isFocusTarget(currentStep, focusTarget) ? focusTarget : currentStep.headingNode;
			target.focus({ preventScroll: true });
			// The step scrolls on its own and keeps its offset: the focused target has to be brought into view.
			target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}
	}

	// The same availability EditForm requires from a target of the current step; keep both identical.
	#isFocusTarget(step: Step, target: ?HTMLElement): boolean
	{
		return Type.isDomNode(target) && target.isConnected && step.node.contains(target)
			&& !target.closest('[inert], [hidden]') && !target.matches(':disabled, [aria-disabled="true"]')
			&& (target.tabIndex >= 0 || target.hasAttribute('tabindex'))
			&& target.getClientRects().length > 0;
	}
}
