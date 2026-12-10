import { Dom, Loc, Type, Text, Tag, Event } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Hint } from 'ui.hint';
import { Text as TypographyText } from 'ui.system.typography';
import { SetupTemplate, type SetupTemplateData } from 'bizproc.setup-template';
import { gridApi as Api, isAccessDeniedRefusal, toAccessState } from '../api';
import { ACCESS_STATE, EXISTING_RUNS_WARNING_OUTCOME, INITIAL_LAUNCH_STATE } from '../constants';
import { showExistingRunsWarning } from '../dialog/existing-runs-warning';
import { showRequestAccessSlider } from '../dialog/request-access-slider';
import { RowHelper } from '../row-helper';

import { type GridManager } from '../grid-manager';
import {
	type AccessButtonOptions,
	type AccessState,
	type CopyAndStartActionResponse,
	type ExistingRunsDecision,
	type ExistingRunsWarningOutcome,
	type FetchAiAgentRowResponse,
	type InitialLaunchState,
	type LaunchControlFieldType,
	type RagFilesStatusesDataType,
} from '../types';
import { BaseField } from './base-field';

// Template ids whose launch is currently in flight. A fresh field instance is created per grid
// render, so the guard against a duplicate launch of the same template lives outside the instance.
const launchesInFlight: Set<number> = new Set();

// One warning cycle per page, not per template: while the warning is open, a click on another
// template would get showWarning: false (the right is already spent) and would launch an agent
// from under the open dialog.
//
// The guard holds the cycle that owns it and not just a flag: a cycle may release the guard before it
// ends, so two cycles can overlap, and then a finished one must not release a guard that is now held
// by a cycle whose warning is still open.
let warningCycleOwner = null;

// A click dropped by the cycle guard reuses one balloon instead of stacking a new one per click:
// the notification center replaces a balloon with the same id.
const WARNING_CYCLE_NOTIFICATION_ID = 'bizproc-ai-agents-existing-runs-warning-cycle';

// Copies whose request for access is currently in flight. A fresh field instance is created per grid
// render, so the guard against a second click lives outside the instance - the same way the guard of
// the launch does.
const accessActionsInFlight: Set<number> = new Set();

// Text of the states that the action cell shows. The joined row carries its leave in the row menu.
// A requestable copy states nothing: its button says everything.
const ACCESS_STATE_PHRASE = {
	[ACCESS_STATE.REQUESTED]: 'BIZPROC_AI_AGENTS_GRID_ACCESS_STATE_REQUESTED',
	[ACCESS_STATE.DECLINED]: 'BIZPROC_AI_AGENTS_GRID_ACCESS_STATE_DECLINED',
	[ACCESS_STATE.JOINED]: 'BIZPROC_AI_AGENTS_GRID_ACCESS_STATE_JOINED',
};

const ACCESS_TEST_ID = {
	STATE: 'bizproc-ai-agents-grid-access-state',
	REQUEST: 'bizproc-ai-agents-grid-action-request-access-button',
};

const launchDeniedHint = Hint.createInstance();

const LAUNCH_BUTTON_TEST_ID = 'bizproc-ai-agents-grid-action-start-button';

const toInitialLaunchState = (params: LaunchControlFieldType): InitialLaunchState => {
	if (Object.values(INITIAL_LAUNCH_STATE).includes(params.initialLaunchState))
	{
		return params.initialLaunchState;
	}

	return params.canLaunchInitial === true ? INITIAL_LAUNCH_STATE.ALLOWED : INITIAL_LAUNCH_STATE.NONE;
};

const releaseWarningCycle = (cycleToken: Symbol): void => {
	if (warningCycleOwner === cycleToken)
	{
		warningCycleOwner = null;
	}
};

export class LaunchControlField extends BaseField
{
	#isLaunchDenied: boolean = false;

	/**
	 * The state of access belongs to a foreign launched copy, and such a copy carries a date of its
	 * launch like any other - so the state is read before the date and shows up instead of it. A copy
	 * of the user and a copy that takes no members carry no state and keep the cell as it was.
	 */
	render(params: LaunchControlFieldType): void
	{
		if (params.ragFilesStatuses && params.ragFilesStatuses.status)
		{
			this.#renderLaunchedRagFilesStatuses(params.ragFilesStatuses);
		}
		else if (toAccessState(params.accessState) !== ACCESS_STATE.NONE)
		{
			this.#renderAccessControl(params);
		}
		else if (Type.isNumber(params.launchedAt) && params.launchedAt > 0)
		{
			this.#renderLaunchedDate(params.launchedAt);
		}
		else if (Type.isNumber(params.agentId))
		{
			const initialLaunchState = toInitialLaunchState(params);
			if (initialLaunchState === INITIAL_LAUNCH_STATE.ALLOWED)
			{
				this.#renderLaunchButton(params);
			}
			else if (initialLaunchState === INITIAL_LAUNCH_STATE.DENIED)
			{
				this.#renderDeniedLaunchButton();
			}
		}
	}

	#renderDeniedLaunchButton(): void
	{
		const hintText = Loc.getMessage('BIZPROC_AI_AGENTS_GRID_LAUNCH_ACCESS_DENIED_HINT');
		const descriptionId = `bizproc-ai-agents-grid-launch-denied-hint-${Text.getRandom(8)}`;
		const button = new Button({
			text: Loc.getMessage('BIZPROC_AI_AGENTS_BUTTON_LAUNCH'),
			size: ButtonSize.SMALL,
			tag: Button.Tag.DIV,
			useAirDesign: true,
		});
		button.setDisabled(true);

		const container = button.getContainer();
		Dom.attr(container, {
			'data-test-id': LAUNCH_BUTTON_TEST_ID,
			'data-launch-state': INITIAL_LAUNCH_STATE.DENIED,
			role: 'button',
			tabindex: '0',
			'aria-disabled': 'true',
			'aria-describedby': descriptionId,
			'data-hint': hintText,
			'data-hint-no-icon': true,
		});

		launchDeniedHint.initNode(container);
		Event.bind(container, 'focus', () => launchDeniedHint.show(container, Text.encode(hintText), false, true));
		Event.bind(container, 'blur', () => launchDeniedHint.hide());
		Event.bind(container, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Escape')
			{
				launchDeniedHint.hide();
			}
			else if (event.key === ' ' || event.key === 'Spacebar')
			{
				event.preventDefault();
			}
		});

		this.appendToFieldNode(button.render());
		this.appendToFieldNode(Tag.render`
			<visually-hidden id="${descriptionId}">${Text.encode(hintText)}</visually-hidden>
		`);
		this.getGridManager()?.syncAgentTitleLaunchControl(this.getFieldNode());
	}

	#renderLaunchButton(params: { agentId: number }): void
	{
		const button = new Button({
			text: Loc.getMessage('BIZPROC_AI_AGENTS_BUTTON_LAUNCH'),
			size: ButtonSize.SMALL,
			tag: Button.Tag.DIV,
			useAirDesign: true,
			onclick: async (buttonInstance: Button): Promise<void> => {
				await this.#handleLaunchButtonClick(params.agentId, buttonInstance);
			},
		});

		Dom.attr(button.getContainer(), {
			'data-test-id': LAUNCH_BUTTON_TEST_ID,
			'data-launch-state': INITIAL_LAUNCH_STATE.ALLOWED,
		});
		this.#makeButtonActivatableByKeyboard(button);

		this.appendToFieldNode(button.render());
		this.getGridManager()?.syncAgentTitleLaunchControl(this.getFieldNode());
	}

	/**
	 * ui.buttons DIV tag gives tabindex but no role/keyboard handler: add button semantics and
	 * Enter/Space activation. A DIV does not convert Enter/Space to click, so click() runs the
	 * existing onclick path exactly once.
	 */
	#makeButtonActivatableByKeyboard(button: Button): void
	{
		const container = button.getContainer();
		Dom.attr(container, 'role', 'button');
		Event.bind(container, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')
			{
				if (event.repeat || button.isWaiting())
				{
					return;
				}

				event.preventDefault();
				container.click();
			}
		});
	}

	#setLaunchWaiting(button: Button, waiting: boolean): void
	{
		button.setWaiting(waiting);
		Dom.attr(button.getContainer(), 'data-bizproc-launch-waiting', String(waiting));
		this.getGridManager()?.syncAgentTitleLaunchControl(this.getFieldNode());
	}

	/**
	 * The four states of access of a foreign launched copy. A refusal is stated next to the button of
	 * a new request on purpose: the previous scheme put the row back to its plain invitation, and the
	 * user pressed the button again without knowing the answer was already no.
	 */
	#renderAccessControl(params: LaunchControlFieldType): void
	{
		const accessState = toAccessState(params.accessState);
		const nodes = [];

		if (ACCESS_STATE_PHRASE[accessState])
		{
			nodes.push(this.#renderAccessStateLabel(accessState));
		}

		if (accessState !== ACCESS_STATE.JOINED && accessState !== ACCESS_STATE.REQUESTED)
		{
			nodes.push(this.#createAccessRequestButton(params).render());
		}

		this.appendToFieldNode(Tag.render`
			<div class="bizproc-ai-agents__access-control">${nodes}</div>
		`);
	}

	#renderAccessStateLabel(accessState: AccessState): HTMLElement
	{
		// Same face and size as the date of the launch: the state replaces it in the same cell.
		const label = TypographyText.render(
			Loc.getMessage(ACCESS_STATE_PHRASE[accessState]),
			{
				size: 'xs',
				tag: 'div',
				className: 'launch-control-field-access-state',
			},
		);

		Dom.attr(label, 'data-test-id', ACCESS_TEST_ID.STATE);
		Dom.attr(label, 'data-state', accessState);

		return label;
	}

	#createAccessRequestButton(params: LaunchControlFieldType): Button
	{
		return this.#createAccessButton({
			params,
			phraseCode: 'BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_BUTTON',
			// A lighter fill than the one of the launch button: asking for access to an agent of
			// somebody else weighs less than launching an agent of your own.
			style: AirButtonStyle.TINTED,
			testId: ACCESS_TEST_ID.REQUEST,
			resolveNextState: (templateId: number): Promise<?AccessState> => {
				return this.#resolveRequestedState(templateId, params);
			},
		});
	}

	#createAccessButton(options: AccessButtonOptions): Button
	{
		const button = new Button({
			text: Loc.getMessage(options.phraseCode),
			style: options.style,
			size: ButtonSize.SMALL,
			tag: Button.Tag.DIV,
			useAirDesign: true,
			onclick: async (buttonInstance: Button): Promise<void> => {
				await this.#runAccessAction(options.params, buttonInstance, options.resolveNextState);
			},
		});

		Dom.attr(button.getContainer(), 'data-test-id', options.testId);
		this.#makeButtonActivatableByKeyboard(button);

		return button;
	}

	/**
	 * The card of the confirmation comes first, and only its confirmation reaches the server: the
	 * request is addressed to the owner of the agent, so it is never sent by a stray click.
	 */
	async #resolveRequestedState(templateId: number, params: LaunchControlFieldType): Promise<?AccessState>
	{
		const isConfirmed = await showRequestAccessSlider({
			templateId,
			agentName: params.agentName,
			agentDescription: params.agentDescription,
			ownerName: params.ownerName,
		});

		if (!isConfirmed)
		{
			return null;
		}

		const result = await Api.requestAccess(templateId);

		if (!result)
		{
			return null;
		}

		BX.UI.Notification.Center.notify({
			content: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_SENT_NOTIFICATION'),
		});

		return result.accessState;
	}

	/**
	 * A request for access has one shape: the copy answers for itself, a repeated click is dropped
	 * in silence while the first one is in flight (the waiting state of the button already answers it),
	 * and the row switches only when the server answered with a state.
	 */
	async #runAccessAction(
		params: LaunchControlFieldType,
		buttonInstance: Button,
		resolveNextState: (templateId: number) => Promise<?AccessState>,
	): Promise<void>
	{
		const templateId = Text.toInteger(params.templateId);

		if (templateId <= 0 || accessActionsInFlight.has(templateId))
		{
			return;
		}

		accessActionsInFlight.add(templateId);
		buttonInstance.setWaiting(true);

		try
		{
			const accessState = await resolveNextState(templateId);

			if (accessState)
			{
				this.#applyAccessState(params, accessState);
			}
		}
		finally
		{
			// Without the finally an exception would leave the button of this row dead until a reload.
			buttonInstance.setWaiting(false);
			accessActionsInFlight.delete(templateId);
		}
	}

	/**
	 * The cell is drawn again from the state the server answered with, so the row switches without
	 * reloading the page.
	 */
	#applyAccessState(params: LaunchControlFieldType, accessState: AccessState): void
	{
		Dom.clean(this.getFieldNode());

		this.render({ ...params, accessState });
	}

	/**
	 * Pre-flight step between the click and the launch (ALG-03). A decision of "do not show"
	 * keeps the scenario exactly as it was; a warning is shown instead of an immediate launch, and
	 * the agent is created only by the "launch new" action.
	 *
	 * Fail-open into the launch covers exactly the two steps it is meant for - the pre-flight check
	 * and getting an outcome out of the dialog. What the chosen outcome leads to stays outside it:
	 * after "view launched" a failure must not create the agent the user has just declined.
	 *
	 * Waiting and both guards are released in the finally - the warning guard only while this cycle
	 * still owns it: without the finally an exception would leave the button dead until the page is
	 * reloaded.
	 */
	async #handleLaunchButtonClick(templateId: number, buttonInstance: Button): Promise<void>
	{
		// A repeated click on the same row is answered by that row's own waiting state, so it is
		// dropped in silence.
		if (this.#isLaunchDenied || launchesInFlight.has(templateId))
		{
			return;
		}

		if (warningCycleOwner !== null)
		{
			// The cycle owns the whole page while it checks and while its warning is open, and neither
			// of those states is visible on the button of another row: a silent drop would read as a
			// broken button.
			BX.UI.Notification.Center.notify({
				id: WARNING_CYCLE_NOTIFICATION_ID,
				content: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_LAUNCH_BUSY_NOTIFICATION'),
			});

			return;
		}

		const gridManager = this.getGridManager();
		if (!gridManager?.validateAiAgentsAvailableByTariff())
		{
			return;
		}

		const cycleToken = Symbol('existingRunsWarningCycle');

		launchesInFlight.add(templateId);
		this.#setLaunchWaiting(buttonInstance, true);

		try
		{
			if (gridManager.isExistingRunsWarningSpent())
			{
				await this.#runStandardLaunch(templateId);

				return;
			}

			warningCycleOwner = cycleToken;

			const decision = await this.#resolveExistingRunsDecision(templateId);

			if (!decision?.showWarning)
			{
				// Either nothing is to be shown or the check failed before anything was shown: the
				// click keeps its original meaning. No warning appears in this cycle either way, so
				// the page stops blocking the other templates for the whole launch.
				releaseWarningCycle(cycleToken);

				await this.#runStandardLaunch(templateId);

				return;
			}

			// The server has spent the right to show the warning; remember it locally so this page
			// stops asking.
			gridManager.markExistingRunsWarningSpent();
			this.#setLaunchWaiting(buttonInstance, false);

			const outcome = await this.#resolveWarningOutcome();

			if (outcome === null)
			{
				// Loading or rendering the warning failed: the right to show it is already spent, but
				// the user must not be left with a dead button.
				await this.#runStandardLaunch(templateId, () => releaseWarningCycle(cycleToken));

				return;
			}

			if (outcome === EXISTING_RUNS_WARNING_OUTCOME.VIEW_LAUNCHED)
			{
				await this.#showLaunchedAgents(gridManager, decision.systemCode);
			}
			else if (outcome === EXISTING_RUNS_WARNING_OUTCOME.LAUNCH_NEW)
			{
				await this.#runStandardLaunch(templateId, () => releaseWarningCycle(cycleToken));
			}
		}
		catch (error)
		{
			if (!isAccessDeniedRefusal(error))
			{
				throw error;
			}

			this.#refreshDeniedLaunch(buttonInstance);
		}
		finally
		{
			this.#setLaunchWaiting(buttonInstance, false);
			launchesInFlight.delete(templateId);
			releaseWarningCycle(cycleToken);
		}
	}

	#refreshDeniedLaunch(buttonInstance: Button): void
	{
		this.#isLaunchDenied = true;
		const fieldNode = this.getFieldNode();
		const buttonNode = buttonInstance.getContainer();
		const row = fieldNode.closest('tr.main-grid-row[data-id]');
		const rowId = row?.dataset.id;
		const name = row?.querySelector('[data-test-id="bizproc-ai-agents-grid-agent-title"]');
		const restoreFocus = document.activeElement === buttonNode || document.activeElement === name;
		if (document.activeElement === buttonNode)
		{
			this.#setLaunchWaiting(buttonInstance, false);
			row?.querySelector('[data-test-id="bizproc-ai-agents-grid-agent-title"]')?.focus();
		}

		Dom.remove(buttonNode);
		const gridManager = this.getGridManager();
		gridManager?.syncAgentTitleLaunchControl(fieldNode);
		if (rowId)
		{
			void gridManager?.reloadAfterLaunchDenied(rowId, restoreFocus);
		}
		else
		{
			gridManager?.reload();
		}
	}

	/**
	 * Auxiliary failures report "no decision"; an explicit access refusal stops the launch instead.
	 */
	async #resolveExistingRunsDecision(templateId: number): Promise<?ExistingRunsDecision>
	{
		try
		{
			return await Api.checkExistingRuns(templateId);
		}
		catch (error)
		{
			if (isAccessDeniedRefusal(error))
			{
				throw error;
			}

			return null;
		}
	}

	/**
	 * Null means the warning could not be loaded or rendered, which is the only failure the caller is
	 * allowed to answer with the launch. Every value the user can choose - including a cancel - is a
	 * decision and is returned as such.
	 */
	async #resolveWarningOutcome(): Promise<?ExistingRunsWarningOutcome>
	{
		try
		{
			return await showExistingRunsWarning();
		}
		catch
		{
			return null;
		}
	}

	/**
	 * The transition the user chose instead of the launch, and therefore a step that never throws
	 * outwards: the only fallback the caller has is the launch itself, and running it here would
	 * create the very agent the user has just declined.
	 */
	async #showLaunchedAgents(gridManager: GridManager, systemCode: string): Promise<void>
	{
		let isApplied = false;

		try
		{
			isApplied = await gridManager.applyLaunchedAgentsFilter(systemCode);
		}
		catch
		{
			// The transition the user asked for did not happen, and the right to show the warning is
			// spent on the server, so this transition can never be reached again: silence here would
			// leave the click without any answer. The pre-flight check stays silent for the opposite
			// reason - the user asked for nothing there.
			BX.UI.Notification.Center.notify({
				content: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_DEFAULT_ACTION_ERROR'),
			});

			return;
		}

		// The hint is asked for only after a confirmed apply: otherwise it would bind to a container
		// the filter is repainting. Onboarding is optional, hence the guarded call.
		if (!isApplied)
		{
			return;
		}

		try
		{
			gridManager.requestFilterHint?.();
		}
		catch
		{
			// The filter is applied and the transition is done - a missing onboarding hint is nothing
			// to report to the user.
		}
	}

	/**
	 * A launch with a setup wizard adds no row while the wizard is open: the copy is not an agent of the
	 * grid before that. However the wizard is closed - after its final step or without it - the grid
	 * hands the copy back, and the server decides: it deletes a copy the final step did not confirm and
	 * keeps a confirmed one, whose row the grid then asks for. Awaiting the outcome keeps the button
	 * waiting and the template in launchesInFlight, so a repeated click cannot create a second copy while
	 * the wizard is open. A launch without a setup step gets its row at once.
	 *
	 * onAnswered runs once the copy has answered, with success or with an error: the warning cycle that
	 * led here is done by then, and holding it for the wizard would block the other templates.
	 */
	async #runStandardLaunch(templateId: number, onAnswered: ?() => void = null): Promise<void>
	{
		const grid = this.getGridManager()?.getGrid();
		grid?.tableFade();

		let isAnswered = false;

		try
		{
			const result: ?CopyAndStartActionResponse = await Api.copyAndStartTemplate(templateId);

			// The grid and the warning cycle are released as soon as the answer is in: the wizard may
			// stay open for long. The template stays in launchesInFlight until the wizard is done.
			grid?.tableUnfade();
			onAnswered?.();
			isAnswered = true;

			if (!result)
			{
				return;
			}

			const setupTemplate = result.setupTemplateData;
			if (Boolean(setupTemplate) && Type.isObjectLike(setupTemplate))
			{
				await this.#awaitSetupOutcome(grid, setupTemplate);

				return;
			}

			new RowHelper(grid).addToGrid(RowHelper.prepareNewRowParams(result.columns, result.actions));
		}
		catch (error)
		{
			if (isAccessDeniedRefusal(error))
			{
				throw error;
			}

			const message = error?.errors?.[0]?.message
				?? Loc.getMessage('BIZPROC_AI_AGENTS_BUTTON_LAUNCH_ERROR')
			;

			BX.UI.Notification.Center.notify({ content: message });
		}
		finally
		{
			if (!isAnswered)
			{
				grid?.tableUnfade();
				onAnswered?.();
			}
		}
	}

	/**
	 * The wizard resolves once it is closed and its submit on the way has answered, so the abandon never
	 * overtakes the final step. Everything after the close passes in silence: the user asked for nothing,
	 * and a copy the grid could not hand back is removed by the server cleanup by age.
	 */
	async #awaitSetupOutcome(grid: ?BX.Main.grid, setupTemplate: SetupTemplateData): Promise<void>
	{
		const copyId = setupTemplate.templateId;

		await SetupTemplate.showSidePanel(setupTemplate);

		if (await this.#abandonLaunch(copyId))
		{
			return;
		}

		await this.#showKeptAgent(grid, copyId);
	}

	async #abandonLaunch(copyId: number): Promise<boolean>
	{
		try
		{
			return await Api.abandonLaunch(copyId);
		}
		catch
		{
			// abandonLaunch never rejects by contract; the server is asked for the row all the same.
			return false;
		}
	}

	/**
	 * The copy the server did not delete is shown only when the server gives its row: a confirmed agent
	 * appears even when the answer of its final step was lost, and a copy still waiting for its setup
	 * stays hidden.
	 */
	async #showKeptAgent(grid: ?BX.Main.grid, copyId: number): Promise<void>
	{
		let row: ?FetchAiAgentRowResponse = null;

		try
		{
			row = await Api.fetchRow(copyId);
		}
		catch
		{
			return;
		}

		if (!Type.isPlainObject(row?.columns))
		{
			return;
		}

		const rowHelper = new RowHelper(grid);
		rowHelper.addToGrid(RowHelper.prepareNewRowParams(row.columns, row.actions));

		try
		{
			rowHelper.highlight(rowHelper.getByTemplateId(copyId));
		}
		catch
		{
			// The row is in the grid already: a missing highlight is nothing to report.
		}
	}

	#renderLaunchedDate(timestamp: number): void
	{
		const formattedDate = DateTimeFormat.format('j F, G:i', timestamp);

		const dateNode = TypographyText.render(
			formattedDate,
			{
				size: 'xs',
				tag: 'div',
				className: 'launch-control-field-date',
			},
		);

		Dom.attr(dateNode, 'data-test-id', 'bizproc-ai-agents-grid-started-at');

		this.appendToFieldNode(dateNode);
	}

	#renderLaunchedRagFilesStatuses(ragFilesStatuses: ?RagFilesStatusesDataType): void
	{
		if (!ragFilesStatuses || !ragFilesStatuses.status)
		{
			return;
		}

		const statusNode = TypographyText.render(
			Text.encode(ragFilesStatuses.statusMessage),
			{
				size: 'xs',
				tag: 'span',
				className: 'launch-control-field-rag-files-status',
			},
		);

		const container = Tag.render`<div class="ui-icon-set__scope launch-control-field-rag-files-statuses ${Text.encode(ragFilesStatuses.iconClass)}"></div>`;
		Dom.append(Tag.render`<span class="main-grid-rag-status-icon"></span>`, container);
		Dom.append(statusNode, container);
		if (ragFilesStatuses.descriptionMessage)
		{
			const fileDesc = ragFilesStatuses.files.map(
				(file) => {
					const fileName = Text.encode(file.fileName);
					const iconClass = Text.encode(file.iconClass);
					const statusMessage = Text.encode(file.statusMessage);

					return [
						'<div style="display: flex; align-items: center; justify-content: space-between;">',
						`<div style="text-overflow: ellipsis;overflow: hidden;white-space: nowrap;" title="${fileName}">${fileName}</div>`,
						`<i class="ui-icon-set ${iconClass}" title="${statusMessage}" style="fill:white; background-color:white"></i>`,
						'</div>',
					].join('');
				},
			).join('');

			const statusHintNode = document.createElement('span');
			Dom.attr(statusHintNode, 'class', 'launch-control-field-rag-files-hint');
			statusHintNode.dataset.hintHtml = true;
			statusHintNode.dataset.hintInteractivity = true;
			statusHintNode.dataset.hint = '<div class=" --ui-context-content-light">'
				+ `<h4>${Text.encode(ragFilesStatuses.statusMessage)}</h4>`
				+ `<div>${fileDesc}</div>`
				+ '<br><hr><br>'
				+ `<div>${Text.encode(ragFilesStatuses.descriptionMessage)}</div>`
				+ '</div>';

			Dom.append(statusHintNode, container);
		}

		this.appendToFieldNode(container);
		BX.UI.Hint.init(this.getFieldNode());
	}
}
