import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {Loader} from 'main.loader';
import {BaseEvent, EventEmitter} from 'main.core.events';
import {FocusNavigator, InteractivityChecker, LiveAnnouncer} from 'ui.a11y';

import 'main.polyfill.intersectionobserver';

import {EntityStorage} from '../../entity/entity.storage';
import {Sprint, SprintParams} from '../../entity/sprint/sprint';

import {RequestSender} from '../../utility/request.sender';

type Params = {
	requestSender: RequestSender,
	entityStorage: EntityStorage,
	pageNumber: number,
	isShortView: 'Y' | 'N'
}

type Stats = {
	numberSprints: number,
	averageNumberTasks: number,
	averageNumberStoryPoints: number,
	averagePercentageCompletion: number
}

const A11Y_OPERATION_STARTED_EVENT = 'BX.Tasks.Scrum.Filter:a11yOperationStarted';

// The announcement side-channel must never break rendering or filtering: its failure costs an
// announcement, while an escaping rejection would be reported as an unhandled one.
const ignoreAnnouncementFailure = () => {};

import '../../css/completed.sprints.css';

export class CompletedSprints extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.CompletedSprints');

		this.requestSender = params.requestSender;
		this.entityStorage = params.entityStorage;
		this.pageNumber = parseInt(params.pageNumber, 10);
		this.isShortView = params.isShortView;
		this.idPrefix = `tasks-scrum-completed-sprints-${Text.getRandom()}`;
		this.headingId = `${this.idPrefix}-heading`;
		this.listId = `${this.idPrefix}-list`;
		this.emptyStubId = `${this.idPrefix}-empty`;

		this.statsUploaded = false;
		this.sprintsUploaded = false;
		this.isExpanded = false;
		this.isExhausted = false;

		this.loader = null;

		this.isActiveLoad = false;

		this.node = null;
		this.rootNode = null;
		this.headingNode = null;
		this.header = null;
		this.completedNameNode = null;
		this.toggleNode = null;
		this.filteredSprintsNode = null;
		this.mountedFilteredSprints = new Set();
		this.listNode = null;
		this.emptySearchStub = null;

		this.filterAnnouncementGeneration = 0;
		this.filterOutcome = 'none';
		this.planContainer = null;
		this.planBindingAvailable = false;
		this.planBindingGeneration = 0;
		this.hasPlanSubscription = false;
		this.pendingOperations = new Map();
		this.activeOperationId = null;
		this.overlapSuppression = false;
		this.a11yOperationStartedHandler = this.onA11yOperationStarted.bind(this);
	}

	render(): HTMLElement
	{
		this.node = Tag.render`
			<div class="tasks-scrum__content">
				<div
					class="tasks-scrum__sprints--completed"
					data-testid="tasks-scrum-completed-sprints"
					role="group"
					aria-labelledby="${Text.encode(this.headingId)}"
					tabindex="-1"
				>
					<div
						class="tasks-scrum__visually-hidden"
						data-testid="tasks-scrum-completed-sprints-heading"
						id="${Text.encode(this.headingId)}"
						role="heading"
						aria-level="3"
					>
						${Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_NAME')}
					</div>
					<div class="tasks-scrum__sprints--completed-title" aria-hidden="true">
						<span class="tasks-scrum__sprints--completed-title-text">
							${Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_TITLE')}
						</span>
					</div>
					<div
						class="tasks-scrum__content-empty --no-results"
						data-testid="tasks-scrum-completed-sprints-empty-stub"
						id="${Text.encode(this.emptyStubId)}"
						role="note"
					>
						${Loc.getMessage('TASKS_SCRUM_EMPTY_SEARCH_STUB_COMPLETED')}
					</div>
					<div
						class="tasks-scrum__sprints--filtered-sprints"
						data-testid="tasks-scrum-completed-sprints-filtered"
						role="group"
						aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_FILTER_RESULTS_LABEL'))}"
						hidden
					></div>
					${this.renderHeader()}
					${this.renderList()}
				</div>
			</div>
		`;

		this.rootNode = this.node.querySelector('.tasks-scrum__sprints--completed');
		this.headingNode = this.node.querySelector(`#${this.headingId}`);
		this.filteredSprintsNode = this.node.querySelector('.tasks-scrum__sprints--filtered-sprints');
		this.listNode = this.node.querySelector('.tasks-scrum__sprints--completed-list');
		this.completedNameNode = this.node.querySelector('.tasks-scrum__sprints--completed-name');
		this.toggleNode = this.node.querySelector('.tasks-scrum__sprints--completed-btn');
		this.emptySearchStub = this.node.querySelector('.tasks-scrum__content-empty');
		this.setExpanded(false, 'initial');

		Event.bind(this.listNode, 'transitionend', this.onTransitionEnd.bind(this));

		const observerTargetNode = this.listNode.querySelector('.tasks-scrum-completed-sprints-observer-target');

		this.bindLoad(observerTargetNode);
		Promise.resolve()
			.then(() => this.bindPlanContainerAfterMount())
			.catch(ignoreAnnouncementFailure)
		;

		return this.node;
	}

	showEmptySearchStub(): void
	{
		const binding = this.beginFilterMutation();

		this.moveFocusBeforeFilterMutation([this.header, this.listNode, this.filteredSprintsNode]);
		this.hideAndClearFilteredSprints();
		Dom.addClass(this.emptySearchStub, '--open');
		this.rootNode.setAttribute('aria-describedby', this.emptyStubId);
		this.hideNormalForFilter();
		this.completeFilterMutation('empty', binding);
	}

	hideEmptySearchStub(): void
	{
		this.beginFilterMutation();
		Dom.removeClass(this.emptySearchStub, '--open');
		this.rootNode.removeAttribute('aria-describedby');
		this.showHeader();
	}

	renderHeader(): HTMLElement
	{
		const btnStyles = 'tasks-scrum__sprint--btn-dropdown ui-btn ui-btn-sm ui-btn-icon-angle-down';

		this.header = Tag.render`
			<div class="tasks-scrum__sprints--completed-header" data-testid="tasks-scrum-completed-sprints-header">
				<div
					class="tasks-scrum__sprints--completed-name"
					data-testid="tasks-scrum-completed-sprints-name"
					aria-hidden="true"
				>
					${Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_NAME')}
				</div>
				<div
					class="tasks-scrum__sprints--completed-stats"
					data-testid="tasks-scrum-completed-sprints-stats"
				></div>
				<button
					type="button"
					class="tasks-scrum__sprints--completed-btn ${btnStyles}"
					data-testid="tasks-scrum-completed-sprints-toggle"
					aria-controls="${Text.encode(this.listId)}"
				></button>
			</div>
		`;

		const btnNode = this.header.querySelector('.tasks-scrum__sprints--completed-btn');
		Event.bind(btnNode, 'click', this.onBtnClick.bind(this));

		return this.header;
	}

	onBtnClick()
	{
		const nextState = !this.isExpanded;

		this.setExpanded(nextState, 'user');

		if (nextState && !this.isSprintsUploaded() && Type.isNull(this.loader))
		{
			this.loader = this.showLoader();
		}

		this.onLoadStats();
	}

	setExpanded(nextState: boolean, origin: string): void
	{
		const activeElement = FocusNavigator.getActiveElement();

		if (
			!nextState
			&& origin === 'user'
			&& activeElement
			&& this.listNode.contains(activeElement)
			&& InteractivityChecker.isFocusable(this.toggleNode)
		)
		{
			FocusNavigator.focusTarget(this.toggleNode);
		}

		this.isExpanded = nextState;
		this.toggleNode.setAttribute(
			'aria-label',
			Loc.getMessage(
				this.isExpanded
					? 'TASKS_SCRUM_COMPLETED_SPRINTS_TOGGLE_COLLAPSE'
					: 'TASKS_SCRUM_COMPLETED_SPRINTS_TOGGLE_EXPAND'
			),
		);
		this.toggleNode.setAttribute('aria-expanded', String(this.isExpanded));
		Dom.toggleClass(this.toggleNode, '--up', this.isExpanded);
		Dom.toggleClass(this.rootNode, '--open', this.isExpanded);

		if (this.isExpanded)
		{
			this.listNode.removeAttribute('inert');
			Dom.addClass(this.listNode, '--visible');
			Dom.style(this.listNode, 'height', `${this.listNode.scrollHeight}px`);
		}
		else
		{
			this.listNode.setAttribute('inert', '');
			Dom.style(this.listNode, 'height', `${this.listNode.scrollHeight}px`);
			this.listNode.getBoundingClientRect();
			Dom.style(this.listNode, 'height', '0');
		}
	}

	moveFocusBeforeFilterMutation(affectedNodes: Array<HTMLElement>): void
	{
		const activeElement = FocusNavigator.getActiveElement();
		const isAffected = activeElement && affectedNodes.some((node) => node && node.contains(activeElement));

		if (isAffected && InteractivityChecker.isFocusable(this.rootNode))
		{
			FocusNavigator.focusTarget(this.rootNode);
		}
	}

	renderList(): HTMLElement
	{
		return Tag.render`
			<div
				class="tasks-scrum__sprints--completed-list"
				data-testid="tasks-scrum-completed-sprints-list"
				id="${Text.encode(this.listId)}"
			>
				${this.renderObserverTarget()}
			</div>
		`;
	}

	renderObserverTarget(): HTMLElement
	{
		return Tag.render`
			<div
				class="tasks-scrum-completed-sprints-observer-target"
				data-testid="tasks-scrum-completed-sprints-observer-target"
				aria-hidden="true"
			></div>
		`;
	}

	renderStats(stats: Stats): HTMLElement
	{
		return Tag.render`
			<div>
				${Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_STATS')
					.replace('#tasks#', parseInt(stats.averageNumberTasks, 10))
					.replace('#storypoints#', parseInt(stats.averageNumberStoryPoints, 10))
					.replace('#percent#', parseInt(stats.averagePercentageCompletion, 10))
				}
			</div>
		`;
	}

	isSprintsUploaded(): boolean
	{
		return this.sprintsUploaded;
	}

	bindLoad(loader: HTMLElement)
	{
		if (Type.isUndefined(IntersectionObserver))
		{
			return;
		}

		const observer = new IntersectionObserver((entries) =>
			{
				if (entries[0].isIntersecting === true)
				{
					if (!this.isActiveLoad && !this.isExhausted)
					{
						this.onLoadCompletedSprints();
					}
				}
			},
			{
				threshold: [0]
			}
		);

		observer.observe(loader);
	}

	async onLoadStats()
	{
		if (this.statsUploaded)
		{
			return;
		}

		this.statsUploaded = true;
		this.rootNode.setAttribute('aria-busy', 'true');
		LiveAnnouncer.announce(
			Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_STATS_LOADING'),
			'polite',
		);

		let stats = null;
		let error = null;
		let hadDialog = false;

		try
		{
			const response = await this.requestSender.getCompletedSprintsStats();
			stats = response.data;
			this.updateStats(stats);
		}
		catch (response)
		{
			stats = null;
			error = response;
			this.statsUploaded = false;
			hadDialog = this.hasDisplayableError(response);
			this.requestSender.showErrorAlert(response);
		}
		finally
		{
			this.rootNode.removeAttribute('aria-busy');
		}

		if (stats && this.isExpanded)
		{
			LiveAnnouncer.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_STATS_LOADED'),
				'polite',
			);
		}

		if (error && !hadDialog)
		{
			LiveAnnouncer.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOAD_FAILED'),
				'assertive',
			);
		}
	}

	async onLoadCompletedSprints()
	{
		if (this.isActiveLoad || this.isExhausted)
		{
			return;
		}

		this.isActiveLoad = true;

		if (this.isSprintsUploaded() && Type.isNull(this.loader))
		{
			this.loader = this.showLoader();
		}

		this.listNode.setAttribute('aria-busy', 'true');
		LiveAnnouncer.announce(
			Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOADING'),
			'polite',
		);

		let data = null;
		let error = null;
		let hadDialog = false;

		try
		{
			const response = await this.requestSender.getCompletedSprints({ pageNumber: this.pageNumber });
			data = response.data;

			if (Type.isArray(data) && data.length > 0)
			{
				this.pageNumber += 1;
				this.createSprints(data);

				if (this.isExpanded)
				{
					// A page arrives outside the disclosure animation, and a transition from auto to a length
					// never starts, so a pixel height would stay pinned and clip the sprints below it.
					Dom.style(this.listNode, 'height', 'auto');
					this.emit('adjustWidth');
				}
			}
			else
			{
				this.isExhausted = true;
			}

			this.sprintsUploaded = true;
		}
		catch (response)
		{
			data = null;
			error = response;
			hadDialog = this.hasDisplayableError(response);
			this.requestSender.showErrorAlert(response);
		}
		finally
		{
			this.listNode.removeAttribute('aria-busy');
			this.isActiveLoad = false;

			if (this.loader)
			{
				this.loader.hide();
			}
		}

		if (Type.isArray(data) && data.length > 0 && this.isExpanded)
		{
			LiveAnnouncer.announce(
				Loc.getMessagePlural('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOADED', data.length, {
					'#COUNT#': data.length,
				}),
				'polite',
			);
		}

		if (error && !hadDialog)
		{
			LiveAnnouncer.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_LOAD_FAILED'),
				'assertive',
			);
		}
	}

	hasDisplayableError(response): boolean
	{
		return Boolean(response)
			&& !Type.isUndefined(response.errors)
			&& response.errors.length > 0
			&& Boolean(response.errors[0]);
	}

	showLoader(): Loader
	{
		const listPosition = Dom.getPosition(this.listNode);

		const loader = new Loader({
			target: this.listNode,
			size: 60,
			mode: 'inline',
			offset: {
				left: `${(listPosition.width / 2 - 30)}px`
			}
		});

		loader.show();

		return loader;
	}

	updateStats(stats: Stats)
	{
		const statsHeaderNode = this.node.querySelector('.tasks-scrum__sprints--completed-stats');
		const count = parseInt(stats.numberSprints, 10);
		const nameWithCount = Loc.getMessage('TASKS_SCRUM_COMPLETED_SPRINTS_NAME_WITH_COUNT', {
			'#COUNT#': count,
		});

		this.headingNode.textContent = nameWithCount;
		this.completedNameNode.textContent = nameWithCount;
		Dom.clean(statsHeaderNode);
		Dom.append(this.renderStats(stats), statsHeaderNode);
	}

	createSprints(sprints: Array)
	{
		sprints.forEach((sprintData: SprintParams) => {
			sprintData.isShortView = 'Y';
			const sprint = Sprint.buildSprint(sprintData);

			this.entityStorage.addSprint(sprint);

			Dom.insertBefore(
				sprint.render(),
				this.listNode.querySelector('.tasks-scrum-completed-sprints-observer-target')
			);
			sprint.onAfterAppend();

			this.emit('createSprint', sprint);
		});
	}

	addSprint(sprint: Sprint)
	{
		this.entityStorage.addSprint(sprint);

		Dom.insertBefore(sprint.render(), this.listNode.firstElementChild);

		sprint.onAfterAppend();

		this.emit('createSprint', sprint);
	}

	showFilteredSprints(completedSprints: Map<Sprint>)
	{
		if (Type.isNull(this.filteredSprintsNode) || completedSprints.size === 0)
		{
			return;
		}

		const binding = this.beginFilterMutation();

		this.moveFocusBeforeFilterMutation([this.header, this.listNode, this.filteredSprintsNode]);
		this.hideAndClearFilteredSprints();

		const mountedSprints: Array<Sprint> = [];
		completedSprints
			.forEach((sprint: Sprint) => {
				Dom.append(sprint.render(), this.filteredSprintsNode);
				this.mountedFilteredSprints.add(sprint);
				mountedSprints.push(sprint);
				sprint.onAfterAppend();
				this.emit('createSprint', sprint);
				this.entityStorage.addFilteredCompletedSprint(sprint);
			})
		;
		mountedSprints.forEach((sprint: Sprint) => this.#revealMountedSprint(sprint));

		this.hideNormalForFilter();
		this.filteredSprintsNode.hidden = false;

		completedSprints.forEach((sprint: Sprint) => sprint.adjustListItemsWidth());
		this.emit('adjustWidth');
		this.completeFilterMutation('results', binding);
	}

	// A detached primary build still needs a delayed animated measurement after it is attached.
	#revealMountedSprint(sprint: Sprint)
	{
		const reveal = (withAnimation: boolean = true) => {
			if (sprint.isHideContent())
			{
				sprint.toggleVisibilityContent(sprint.getContentContainer(), withAnimation);
			}
		};

		if (this.filteredSprintsNode.isConnected)
		{
			reveal(false);

			return;
		}

		setTimeout(reveal, 100);
	}

	hideFilteredSprints()
	{
		this.beginFilterMutation();
		this.moveFocusBeforeFilterMutation([this.filteredSprintsNode]);
		this.hideAndClearFilteredSprints();
		this.showHeader();
	}

	hideAndClearFilteredSprints(): void
	{
		this.filteredSprintsNode.hidden = true;
		this.clearFilteredSprints();
	}

	clearFilteredSprints()
	{
		this.mountedFilteredSprints.forEach((sprint: Sprint) => {
			const listItems = sprint.getListItems();
			if (listItems)
			{
				listItems.deactivateFocusZone();
			}
		});

		this.mountedFilteredSprints.clear();
		this.entityStorage.clearFilteredCompletedSprints();
		Dom.clean(this.filteredSprintsNode);
	}

	hideNormalForFilter(): void
	{
		this.setExpanded(false, 'filter');
		this.hideHeader();
	}

	beginFilterMutation()
	{
		this.filterAnnouncementGeneration += 1;
		this.filterOutcome = 'none';

		return this.bindFilterMutation(this.filterAnnouncementGeneration);
	}

	bindFilterMutation(generation: number)
	{
		if (!this.planBindingAvailable || this.overlapSuppression)
		{
			return {
				generation,
				operationId: null,
				suppressed: true,
				planBindingGeneration: this.planBindingGeneration,
			};
		}

		return {
			generation,
			operationId: this.activeOperationId,
			suppressed: false,
			planBindingGeneration: this.planBindingGeneration,
		};
	}

	completeFilterMutation(nextOutcome: string, binding): void
	{
		if (binding.suppressed)
		{
			return;
		}

		this.filterOutcome = nextOutcome;
		this.completeBoundFilterOutcome(nextOutcome, binding);
	}

	completeBoundFilterOutcome(outcome: string, binding): void
	{
		if (binding.suppressed)
		{
			return;
		}

		if (!Type.isNull(binding.operationId))
		{
			const record = this.pendingOperations.get(binding.operationId);

			if (!record || record.overlapping)
			{
				return;
			}

			record.outcome = outcome;
			record.generation = binding.generation;

			return;
		}

		if (this.planContainer.getAttribute('aria-busy') === 'true')
		{
			return;
		}

		Promise.resolve()
			.then(() => {
				if (
					binding.generation === this.filterAnnouncementGeneration
					&& binding.planBindingGeneration === this.planBindingGeneration
					&& outcome === this.filterOutcome
					&& this.planBindingAvailable
					&& this.planContainer.getAttribute('aria-busy') !== 'true'
				)
				{
					this.announceFilterOutcome(outcome);
				}
			})
			.catch(ignoreAnnouncementFailure)
		;
	}

	announceFilterOutcome(outcome: string): void
	{
		const messageKey = outcome === 'results'
			? 'TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_FILTER_RESULTS_SHOWN'
			: 'TASKS_SCRUM_A11Y_COMPLETED_SPRINTS_FILTER_RESULTS_EMPTY';

		LiveAnnouncer.announce(Loc.getMessage(messageKey), 'polite');
	}

	bindPlanContainerAfterMount(): void
	{
		const nextContainer = this.node.closest('.tasks-scrum__container');

		if (nextContainer === this.planContainer && this.hasPlanSubscription)
		{
			this.planBindingAvailable = true;

			return;
		}

		if (this.planContainer && this.hasPlanSubscription)
		{
			EventEmitter.unsubscribe(
				this.planContainer,
				A11Y_OPERATION_STARTED_EVENT,
				this.a11yOperationStartedHandler,
			);
		}

		this.planBindingGeneration += 1;
		this.filterAnnouncementGeneration += 1;
		this.filterOutcome = 'none';
		this.pendingOperations.clear();
		this.activeOperationId = null;
		this.overlapSuppression = false;
		this.planBindingAvailable = false;
		this.hasPlanSubscription = false;
		this.planContainer = nextContainer;

		if (!this.planContainer)
		{
			return;
		}

		EventEmitter.subscribe(
			this.planContainer,
			A11Y_OPERATION_STARTED_EVENT,
			this.a11yOperationStartedHandler,
		);
		this.hasPlanSubscription = true;
		this.planBindingAvailable = true;
	}

	getPlanContainer(): ?HTMLElement
	{
		return this.planContainer;
	}

	onA11yOperationStarted(event: BaseEvent): void
	{
		const { operationId, generalOutcomeReady } = event.getData();

		if (this.pendingOperations.size > 0)
		{
			this.overlapSuppression = true;
			this.pendingOperations.forEach((record) => {
				record.overlapping = true;
			});
			this.activeOperationId = null;
		}

		const record = {
			operationId,
			outcome: 'none',
			generation: null,
			overlapping: this.overlapSuppression,
			planBindingGeneration: this.planBindingGeneration,
		};

		this.pendingOperations.set(operationId, record);

		if (!this.overlapSuppression)
		{
			this.activeOperationId = operationId;
		}

		generalOutcomeReady
			.then(
				(value) => this.settleOperation(record, Boolean(value)),
				() => this.settleOperation(record, false),
			)
			.catch(ignoreAnnouncementFailure)
		;
	}

	settleOperation(record, value: boolean): void
	{
		if (this.pendingOperations.get(record.operationId) !== record)
		{
			return;
		}

		if (
			value
			&& !record.overlapping
			&& record.outcome !== 'none'
			&& record.generation === this.filterAnnouncementGeneration
			&& record.planBindingGeneration === this.planBindingGeneration
			&& record.outcome === this.filterOutcome
		)
		{
			this.announceFilterOutcome(record.outcome);
		}

		this.pendingOperations.delete(record.operationId);

		if (this.pendingOperations.size === 0)
		{
			this.activeOperationId = null;
			this.overlapSuppression = false;
		}
	}

	showHeader()
	{
		if (Type.isNull(this.header))
		{
			return;
		}

		Dom.removeClass(this.header, '--hide');
	}

	hideHeader()
	{
		if (Type.isNull(this.header))
		{
			return;
		}

		Dom.addClass(this.header, '--hide');
	}

	onTransitionEnd(event)
	{
		if (event.target !== this.listNode || event.propertyName !== 'height')
		{
			return;
		}

		if (this.isExpanded)
		{
			Dom.style(this.listNode, 'height', 'auto');
			this.listNode.removeAttribute('inert');
		}
		else
		{
			Dom.removeClass(this.listNode, '--visible');
			this.listNode.setAttribute('inert', '');
		}

		this.emit('adjustWidth');
	}
}
