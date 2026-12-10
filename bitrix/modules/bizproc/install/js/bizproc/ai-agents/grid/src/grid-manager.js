import { Dom, Event, Extension, Loc, Text, Type, Uri } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { SetupTemplate } from 'bizproc.setup-template';

import { ActionFactory } from './action/action-factory';
import { gridApi as Api } from './api';
import { ACTION_TYPE, FILTER_SEARCH_CONTAINER_ID_SUFFIX, TEMPLATE_SETUP_EVENT_NAME } from './constants';
import { setAgentNameInteractive } from './field/agent-name-control';
import { TariffLimit } from './handler/error/tariff-limit';
import { TemplateSetupHandler } from './handler/template-setup-handler';
import { FilterHint } from './onboarding/filter-hint';
import { type ExtensionSettings, type runActionConfig, type SetFilterType, type SetSortType } from './types';

const SCENARIO_CREATE_SOURCE = 'SCENARIO';
const GRID_UPDATED_EVENT = 'Grid::updated';
const FILTER_APPLY_TIMEOUT = 10000;
const NAME_SELECTOR = '[data-test-id="bizproc-ai-agents-grid-agent-title"]';
const LAUNCH_SELECTOR = '[data-test-id="bizproc-ai-agents-grid-action-start-button"]';
const GRID_ROW_SELECTOR = 'tr.main-grid-row[data-id]';

// The copy whose wizard of settings opens right after the list is rendered. The name mirrors the
// parameter the component reads on the server (AgentAccessRequestNotification::SETUP_LINK_PARAMETER):
// the client only has to take it out of the address once it is served.
const SETUP_TEMPLATE_PARAMETER = 'agentSetupId';

// Published by the wizard of settings after the owner changed the composition of members of a copy
// (the extension bizproc.setup-template owns the name).
const SETUP_TEMPLATE_MEMBERS_CHANGED_EVENT = 'Bizproc.SetupTemplate:membersChanged';

export class GridManager
{
	static instances: Array<GridManager> = [];
	#settings: ExtensionSettings | null = null;
	#gridId: string;
	#isExistingRunsWarningSpent: boolean = false;
	#filterHint: FilterHint | null = null;
	#observedContainer: ?HTMLElement = null;
	#gridObserver: ?MutationObserver = null;
	#syncScheduled: boolean = false;
	#plainNameBlurHandlers: WeakMap<HTMLElement, () => void> = new WeakMap();
	#isSetupTemplateServed: boolean = false;

	constructor(gridId: string)
	{
		this.#gridId = gridId;
		this.#settings = Extension.getSettings('bizproc.ai-agents.grid');

		this.#subscribeToEvents();
		this.retryFilterHintOnLoad();
		this.#scheduleAgentTitleSync();
	}

	static getInstance(gridId: string): GridManager
	{
		if (!this.instances[gridId])
		{
			this.instances[gridId] = new GridManager(gridId);
		}

		return this.instances[gridId];
	}

	static setSort(options: SetSortType): void
	{
		const grid = BX.Main.gridManager.getById(options.gridId)?.instance;

		if (Type.isObject(grid))
		{
			grid.tableFade();
			grid.getUserOptions().setSort(options.sortBy, options.order, () => {
				grid.reload();
			});
		}
	}

	static setFilter(options: SetFilterType): void
	{
		const grid = BX.Main.gridManager.getById(options.gridId)?.instance;
		const filter = BX.Main.filterManager.getById(options.gridId);

		if (Type.isObject(grid) && Type.isObject(filter))
		{
			filter.getApi().extendFilter(options.filter);
		}
	}

	getGrid(): ?BX.Main.grid
	{
		return BX.Main.gridManager.getById(this.#gridId)?.instance;
	}

	runAction(actionConfig: runActionConfig): void
	{
		if (
			!this.#isTariffIndependentAction(actionConfig)
			&& !this.#isRestartOnScenarioWithBasicTariff(actionConfig)
			&& !this.validateAiAgentsAvailableByTariff()
		)
		{
			return;
		}

		const action = actionConfig.isGroupAction ?? false
			? ActionFactory.createGroupAction(actionConfig.actionId)
			: ActionFactory.create(actionConfig.actionId)
		;

		if (action)
		{
			action.setGrid(this.getGrid());
			action.setActionParams(actionConfig.params);
			action.execute();
		}
	}

	#isTariffIndependentAction(actionConfig: runActionConfig): boolean
	{
		return (
			actionConfig.actionId === ACTION_TYPE.DELETE
			|| actionConfig.actionId === ACTION_TYPE.GROUP_DELETE
			|| actionConfig.actionId === ACTION_TYPE.LEAVE_AGENT
		);
	}

	#isRestartOnScenarioWithBasicTariff(actionConfig: runActionConfig): boolean
	{
		return (
			actionConfig.actionId === ACTION_TYPE.RESTART
			&& actionConfig.params?.createSource === SCENARIO_CREATE_SOURCE
			&& this.#settings?.tariffInfo?.isBasicOrHigher === true
		);
	}

	reload()
	{
		this.getGrid()?.reload();
	}

	async reloadAfterLaunchDenied(rowId: string, restoreFocus: boolean): Promise<void>
	{
		const previousTarget = document.activeElement;
		const updated = this.#waitForGridUpdate();
		this.reload();
		const isConfirmed = await updated;
		if (previousTarget && !previousTarget.isConnected)
		{
			this.#plainNameBlurHandlers.get(previousTarget)?.();
		}

		const activeTarget = document.activeElement;
		if (
			!isConfirmed
			|| !restoreFocus
			|| (previousTarget && previousTarget !== document.body && previousTarget.isConnected)
			|| (activeTarget && activeTarget !== document.body && activeTarget.isConnected)
		)
		{
			return;
		}

		const container = this.#observeGridContainer();
		const row = [...(container?.querySelectorAll(GRID_ROW_SELECTOR) ?? [])]
			.find((candidate) => candidate.dataset.id === rowId)
		;
		if (!row)
		{
			return;
		}

		this.#syncAgentTitleLaunchControl(row);
		const name = row.querySelector(NAME_SELECTOR);
		if (name?.isConnected)
		{
			this.#focusPlainAgentName(name);
		}
	}

	#subscribeToEvents()
	{
		EventEmitter.subscribe(
			TEMPLATE_SETUP_EVENT_NAME.SUCCESS,
			(event: BaseEvent) => new TemplateSetupHandler(this.getGrid()).handle(event),
		);
		EventEmitter.subscribe(
			SETUP_TEMPLATE_MEMBERS_CHANGED_EVENT,
			(event: BaseEvent) => new TemplateSetupHandler(this.getGrid()).handle(event),
		);
		EventEmitter.subscribe(GRID_UPDATED_EVENT, (event: BaseEvent) => {
			const payload = event.getCompatData() ?? event.getData();
			const grid = Type.isArray(payload) ? payload[0] : payload;
			if (grid?.getId?.() === this.#gridId)
			{
				this.syncAgentTitleLaunchControls();
			}
		});
	}

	syncAgentTitleLaunchControls(): void
	{
		const container = this.#observeGridContainer();
		if (!container)
		{
			return;
		}

		container.querySelectorAll(GRID_ROW_SELECTOR).forEach((row) => {
			this.#syncAgentTitleLaunchControl(row);
		});
		this.#gridObserver?.takeRecords();
	}

	syncAgentTitleLaunchControl(fieldNode: HTMLElement): void
	{
		const container = this.#observeGridContainer();
		const row = fieldNode.closest(GRID_ROW_SELECTOR);
		if (!container || !row || !container.contains(row))
		{
			return;
		}

		this.#syncAgentTitleLaunchControl(row);
	}

	#syncAgentTitleLaunchControl(row: HTMLElement): void
	{
		const name = row.querySelector(NAME_SELECTOR);
		if (!name)
		{
			return;
		}

		const launch = row.querySelector(LAUNCH_SELECTOR);
		const interactive = this.#isLaunchAvailable(launch);
		const hadFocus = document.activeElement === name;
		if (
			!interactive
			&& hadFocus
			&& launch
			&& launch.dataset.bizprocLaunchWaiting === 'true'
			&& Dom.isShownRecursive(launch)
			&& launch.tabIndex >= 0
		)
		{
			launch.focus();
		}

		if (name.tagName !== (interactive ? 'BUTTON' : 'DIV'))
		{
			this.#plainNameBlurHandlers.get(name)?.();
		}

		const updatedName = setAgentNameInteractive(name, interactive);
		if (hadFocus && updatedName !== name && document.activeElement !== launch)
		{
			if (interactive)
			{
				updatedName.focus();
			}
			else
			{
				this.#focusPlainAgentName(updatedName);
			}
		}
	}

	#focusPlainAgentName(name: HTMLElement): void
	{
		Dom.attr(name, 'tabindex', '-1');
		const clearTemporaryTabIndex = (): void => {
			Event.unbind(name, 'blur', clearTemporaryTabIndex);
			Dom.attr(name, 'tabindex', null);
			this.#plainNameBlurHandlers.delete(name);
		};
		this.#plainNameBlurHandlers.set(name, clearTemporaryTabIndex);
		Event.bind(name, 'blur', clearTemporaryTabIndex);
		name.focus();
		if (document.activeElement !== name)
		{
			clearTemporaryTabIndex();
		}
	}

	#isLaunchAvailable(launch: ?HTMLElement): boolean
	{
		return Boolean(
			launch
			&& launch.isConnected
			&& Dom.isShownRecursive(launch)
			&& !launch.hasAttribute('disabled')
			&& !Dom.hasClass(launch, 'ui-btn-disabled')
			&& launch.getAttribute('aria-disabled') !== 'true'
			&& launch.dataset.bizprocLaunchWaiting !== 'true',
		);
	}

	#scheduleAgentTitleSync(): void
	{
		if (this.#syncScheduled)
		{
			return;
		}

		this.#syncScheduled = true;
		requestAnimationFrame(() => {
			this.#syncScheduled = false;
			this.syncAgentTitleLaunchControls();
		});
	}

	#observeGridContainer(): ?HTMLElement
	{
		const container = document.getElementById(this.#gridId);
		if (container === this.#observedContainer)
		{
			return container;
		}

		this.#gridObserver?.disconnect();
		if (this.#observedContainer)
		{
			Event.unbind(this.#observedContainer, 'click', this.#onAgentTitleClick);
		}
		this.#observedContainer = container;
		if (!container)
		{
			return null;
		}

		Event.bind(container, 'click', this.#onAgentTitleClick);
		this.#gridObserver = new MutationObserver(() => this.#scheduleAgentTitleSync());
		this.#gridObserver.observe(container, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [
				'class', 'style', 'hidden', 'aria-hidden', 'disabled', 'aria-disabled',
				'data-bizproc-launch-waiting',
			],
		});

		return container;
	}

	#onAgentTitleClick = (event: MouseEvent): void => {
		const name = event.target.closest(NAME_SELECTOR);
		if (!name || name.tagName !== 'BUTTON')
		{
			return;
		}

		const row = name.closest(GRID_ROW_SELECTOR);
		if (!row || !this.#observedContainer?.contains(row))
		{
			return;
		}

		const launch = row.querySelector(LAUNCH_SELECTOR);
		if (this.#isLaunchAvailable(launch))
		{
			launch.click();
		}
	};

	/**
	 * Whether the personal right to see the existing-runs warning is already spent. The flag comes
	 * from the page render and is only an optimization that saves the pre-flight request - the
	 * server stays the source of truth.
	 */
	isExistingRunsWarningSpent(): boolean
	{
		return this.#isExistingRunsWarningSpent;
	}

	markExistingRunsWarningSpent(): void
	{
		this.#isExistingRunsWarningSpent = true;
	}

	/**
	 * Opens the wizard of settings of the copy the address of the page names (C4). The owner arrives
	 * here from the link of a notification about a request for access, so the agent is named in the
	 * address and the wizard is the same one the launch of a copy opens.
	 *
	 * The parameter is served once: it leaves the address before the answer arrives, so a reload of
	 * the page does not open the wizard again, and a second call asks the server for nothing.
	 *
	 * A refusal - the member of the composition has no right to the wizard, the copy is gone - is
	 * reported by the shared handler of the request and leaves the list exactly as it was.
	 */
	async openSetupTemplate(templateId: number): Promise<void>
	{
		const copyId = Text.toInteger(templateId);

		if (copyId <= 0 || this.#isSetupTemplateServed)
		{
			return;
		}

		this.#isSetupTemplateServed = true;
		this.#dropSetupTemplateParameter();

		const setupTemplateData = await Api.fetchSetupData(copyId);

		if (!Type.isObjectLike(setupTemplateData))
		{
			return;
		}

		// instanceId is the session of setup the copy waits in, and a copy that already went through
		// its setup waits in none - it arrives empty. The wizard opens all the same: the owner comes
		// here to see the agent, and the form of the wizard is complete without that session.
		SetupTemplate.showSidePanel(setupTemplateData);
	}

	#dropSetupTemplateParameter(): void
	{
		const uri = new Uri(window.location.href);

		if (!Type.isStringFilled(uri.getQueryParam(SETUP_TEMPLATE_PARAMETER)))
		{
			return;
		}

		uri.removeQueryParam(SETUP_TEMPLATE_PARAMETER);
		window.history.replaceState({}, document.title, uri.toString());
	}

	/**
	 * Schedules the one-off filter hint. Called from the confirmed "view launched" transition - the
	 * only condition that starts the onboarding (AC-023).
	 */
	requestFilterHint(): void
	{
		void this.#getFilterHint().request();
	}

	/**
	 * Finishes a hint that was scheduled on an earlier visit but never appeared. Nothing is loaded
	 * unless the state says the intent is still pending.
	 */
	retryFilterHintOnLoad(): void
	{
		void this.#getFilterHint().retryOnLoad();
	}

	#getFilterHint(): FilterHint
	{
		this.#filterHint ??= new FilterHint(this.#gridId, this.#settings?.filterHintState);

		return this.#filterHint;
	}

	/**
	 * Narrows the grid to the launched agents of one system template (AC-009) and resolves only
	 * once the rows have been re-requested.
	 *
	 * setFields() is used instead of extendFilter(): it deactivates every preset, so the default
	 * "Started by me" preset stops adding both the current user's filter and the unlaunched
	 * templates it keeps in the list. The promise returned by the filter itself cannot report
	 * success (Api.apply() drops it and it never rejects), so the confirmation is the grid's own
	 * Grid::updated event with a timeout fallback - an expired timeout means "not confirmed",
	 * while the filter stays applied.
	 *
	 * The narrowing also moves the focus and announces itself: the rows are replaced silently, and the
	 * row the transition started from is among the ones that leave.
	 */
	async applyLaunchedAgentsFilter(systemCode: string): Promise<boolean>
	{
		const filter = BX.Main.filterManager.getById(this.#gridId);

		if (!Type.isObject(filter))
		{
			return false;
		}

		const updated = this.#waitForGridUpdate();

		filter.getApi().setFields({
			// A multi-select value has to be an index-keyed map: main.ui.filter drops anything that
			// is not a plain object (prepareMultiSelectValue), so a plain array applies as empty.
			AGENT_TEMPLATE: { 0: systemCode },
			IS_ACTIVE: 'Y',
		});
		filter.getApi().apply();

		const isConfirmed = await updated;

		// Tied to the apply and not to its confirmation: an expired wait only means the grid did not
		// report back, while the filter stays applied and the initiator row leaves the list either way.
		// Only the onboarding hint keeps waiting for a confirmed apply.
		this.#focusFilterSearchContainer();
		LiveAnnouncer.announce(Loc.getMessage('BIZPROC_AI_AGENTS_GRID_LAUNCHED_AGENTS_FILTER_ANNOUNCEMENT'));

		return isConfirmed;
	}

	/**
	 * The dialog gives the focus back to the launch button, and the narrowing then drops that row from
	 * the grid, leaving the focus on the body. It is moved to the applied filter instead: that is both
	 * the reason the list changed and the control that widens it back, and it is the node the
	 * onboarding hint binds to - so the hint takes the focus from there and returns it on close.
	 *
	 * Resolved after the wait for the update settles and not before the apply: the filter repaints its
	 * search container while applying, and a node focused earlier would already be replaced.
	 */
	#focusFilterSearchContainer(): void
	{
		const container = document.getElementById(`${this.#gridId}${FILTER_SEARCH_CONTAINER_ID_SUFFIX}`);

		if (!container || !Dom.isShownRecursive(container))
		{
			return;
		}

		// Programmatically focusable only, so the Tab order of the toolbar stays as it was.
		Dom.attr(container, 'tabindex', '-1');
		container.focus();
	}

	#waitForGridUpdate(): Promise<boolean>
	{
		return new Promise((resolve) => {
			const finish = (isUpdated: boolean): void => {
				clearTimeout(timeoutId);
				EventEmitter.unsubscribe(GRID_UPDATED_EVENT, handler);
				resolve(isUpdated);
			};

			// Grid::updated is a global event: without the id check another grid on the page would
			// resolve this promise before our rows are reloaded. The grid fires it the legacy way,
			// but other modules re-emit it through EventEmitter, so both payload shapes are read.
			const handler = (event: BaseEvent): void => {
				const payload = event.getCompatData() ?? event.getData();
				const grid = Type.isArray(payload) ? payload[0] : payload;

				if (grid?.getId?.() === this.#gridId)
				{
					finish(true);
				}
			};

			const timeoutId = setTimeout(() => finish(false), FILTER_APPLY_TIMEOUT);

			EventEmitter.subscribe(GRID_UPDATED_EVENT, handler);
		});
	}

	validateAiAgentsAvailableByTariff(): boolean
	{
		const tariffInfo = this.#settings?.tariffInfo;
		if (!tariffInfo?.isAiAgentsAvailable)
		{
			TariffLimit.showFeatureSlider(tariffInfo?.aiAgentsTariffSliderCode);

			return false;
		}

		return true;
	}
}
