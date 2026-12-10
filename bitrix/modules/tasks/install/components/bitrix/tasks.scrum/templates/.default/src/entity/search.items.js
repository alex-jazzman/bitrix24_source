import {Dom, Event} from 'main.core';
import {EventEmitter} from 'main.core.events';
import {FocusNavigator, InteractivityChecker} from 'ui.a11y';

import {PlanBuilder} from '../view/plan/plan.builder';

import {Sprint} from './sprint/sprint';
import {EntityStorage} from './entity.storage';
import {SearchArrows} from './search.arrows';

import {Item} from '../item/item';

import {Scroller} from '../utility/scroller';

export const LINKED_TASK_TRIGGER_SELECTOR = '.tasks-scrum__item--link';

export const SearchStopReason = {
	closeButton: 'closeButton',
	escape: 'escape',
	triggerToggle: 'triggerToggle',
	outsidePointer: 'outsidePointer',
	dragStart: 'dragStart',
	empty: 'empty',
	error: 'error',
	superseded: 'superseded',
	contextMutation: 'contextMutation',
};

const State = {
	idle: 'idle',
	pending: 'pending',
	active: 'active',
};

const FocusPolicy = {
	initiator: 'initiator',
	eventTarget: 'eventTarget',
	baseCard: 'baseCard',
	container: 'container',
	none: 'none',
};

// TPL-02: the reason decides the preferred target, the chain is walked only when the focus is lost
const REASON_FOCUS_POLICY = {
	[SearchStopReason.closeButton]: FocusPolicy.initiator,
	[SearchStopReason.escape]: FocusPolicy.initiator,
	[SearchStopReason.empty]: FocusPolicy.initiator,
	[SearchStopReason.error]: FocusPolicy.initiator,
	[SearchStopReason.triggerToggle]: FocusPolicy.eventTarget,
	[SearchStopReason.outsidePointer]: FocusPolicy.eventTarget,
	[SearchStopReason.dragStart]: FocusPolicy.baseCard,
	[SearchStopReason.contextMutation]: FocusPolicy.container,
	[SearchStopReason.superseded]: FocusPolicy.none,
};

const VIEWPORT_GAP = 8;

const NO_OPERATION = 0;

type Params = {
	planBuilder: PlanBuilder,
	entityStorage: EntityStorage
}

type StopOptions = {
	focusTarget?: ?HTMLElement,
	deferFocus?: boolean
}

type Session = {
	trigger: ?HTMLElement,
	baseItemId: number | string | null
}

export class SearchItems extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.SearchItems');

		this.planBuilder = params.planBuilder;
		this.entityStorage = params.entityStorage;

		this.scroller = new Scroller({
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage
		});

		this.state = State.idle;

		this.operationCounter = NO_OPERATION;
		this.operationId = NO_OPERATION;

		this.baseItemId = null;
		this.trigger = null;

		this.list = new Set();

		this.currentIndex = 0;

		this.arrows = null;
		this.lastPosition = null;

		this.pendingPositionFrame = null;
		this.adjustPositionHandler = this.schedulePositionUpdate.bind(this);
	}

	/**
	 * Opens a new attempt: the previous one is invalidated, so its answer becomes stale
	 * and its focus is never restored over the new entry (TPL-02, superseded).
	 */
	begin(baseItem: Item, trigger: ?HTMLElement): number
	{
		this.stop(SearchStopReason.superseded);

		this.operationCounter++;

		this.operationId = this.operationCounter;
		this.state = State.pending;

		this.baseItemId = baseItem.getId();
		this.trigger = trigger;

		return this.operationId;
	}

	isCurrentOperation(operationId: ?number): boolean
	{
		return (this.operationId !== NO_OPERATION && this.operationId === operationId);
	}

	getOperationId(): number
	{
		return this.operationId;
	}

	start(operationId: number, startItem: Item, linkedItemIds: Array<number>): boolean
	{
		if (!this.isCurrentOperation(operationId))
		{
			return false;
		}

		// the operation is already started: a second mount would orphan the widget of the first one
		if (this.isActive())
		{
			return true;
		}

		this.setList(linkedItemIds);

		if (this.list.size === 0)
		{
			return false;
		}

		this.state = State.active;

		// the layout settles before the fade, so the scroll goes first and the fade comes last
		if (!this.isBacklogItem(startItem))
		{
			this.scroller.scrollToItem(this.getCurrent());
		}

		if (!startItem.isDisabled())
		{
			this.updateCurrentIndexByItem(startItem);
		}

		this.list.forEach((item: Item) => {
			item.activateLinkedMode();
		});

		this.fadeOutAll();

		this.showArrows();

		return true;
	}

	/**
	 * Idempotent: invalidates the operation, undoes the mode and applies the focus policy of
	 * the reason (TPL-02). With deferFocus the returned one-shot restores the focus later.
	 */
	stop(reason: string, options: StopOptions = {}): () => void
	{
		if (!this.isRunning())
		{
			return () => {};
		}

		const session: Session = {
			trigger: this.trigger,
			baseItemId: this.baseItemId,
		};

		this.state = State.idle;
		this.operationId = NO_OPERATION;
		this.baseItemId = null;
		this.trigger = null;
		this.currentIndex = 0;

		this.fadeInAll();

		this.cleanList();
		this.removeArrows();

		let restored = false;
		const restoreFocus = () => {
			if (restored)
			{
				return;
			}

			restored = true;

			this.applyFocusPolicy(reason, session, options.focusTarget);
		};

		if (options.deferFocus === true)
		{
			return restoreFocus;
		}

		restoreFocus();

		return restoreFocus;
	}

	setList(linkedItemIds: Array<number>)
	{
		this.list = new Set();

		const items = this.entityStorage.getAllItems();

		linkedItemIds.forEach((itemId: number) => {
			if (items.has(itemId))
			{
				this.list.add(items.get(itemId));
			}
		});
	}

	isActive(): boolean
	{
		return this.state === State.active;
	}

	isRunning(): boolean
	{
		return (this.state === State.pending || this.state === State.active);
	}

	isBacklogItem(item: Item): boolean
	{
		return this.entityStorage.getBacklog().hasItem(item);
	}

	getCurrent(): Item
	{
		return [...this.list.values()][this.currentIndex];
	}

	updateCurrentIndexByItem(inputItem: Item)
	{
		this.deactivateCurrent();

		[...this.list.values()].forEach((item: Item, index: number) => {
			if (inputItem.getId() === item.getId())
			{
				this.currentIndex = index;
			}
		});

		this.updateArrows();

		this.activateCurrent(this.getCurrent());
	}

	moveToPrev()
	{
		this.deactivateCurrent();

		this.currentIndex--;

		if (this.currentIndex < 0)
		{
			this.currentIndex = (this.list.size - 1);
		}

		this.updateArrows();

		const currentItem = this.getCurrent();

		this.scroller.scrollToItem(currentItem);

		this.activateCurrent(currentItem);
	}

	moveToNext()
	{
		this.deactivateCurrent();

		this.currentIndex++;

		if (this.currentIndex === this.list.size)
		{
			this.currentIndex = 0;
		}

		this.updateArrows();

		const currentItem = this.getCurrent();

		this.scroller.scrollToItem(currentItem);

		this.activateCurrent(currentItem);
	}

	activateCurrent(item: ?Item)
	{
		item?.activateCurrentLinkedMode();
	}

	deactivateCurrent()
	{
		this.list.forEach((item: Item) => {
			item.deactivateCurrentLinkedMode();
		});
	}

	fadeOutAll()
	{
		this.entityStorage.getBacklog().fadeOut();

		const activeSprint = this.entityStorage.getActiveSprint();
		if (activeSprint)
		{
			activeSprint.fadeOut();

			if (activeSprint.isHideContent())
			{
				activeSprint.toggleVisibilityContent(activeSprint.getContentContainer());
			}
		}

		this.entityStorage.getPlannedSprints()
			.forEach((sprint: Sprint) => {
				sprint.fadeOut();
				if (sprint.isHideContent())
				{
					sprint.toggleVisibilityContent(sprint.getContentContainer());
				}
			})
		;
	}

	fadeInAll()
	{
		this.entityStorage.getBacklog().fadeIn();

		const activeSprint = this.entityStorage.getActiveSprint();
		if (activeSprint)
		{
			activeSprint.fadeIn();
		}

		this.entityStorage.getPlannedSprints()
			.forEach((sprint: Sprint) => {
				sprint.fadeIn();
			})
		;
	}

	deactivateGroupMode()
	{
		this.entityStorage.getBacklog().deactivateGroupMode();

		const activeSprint = this.entityStorage.getActiveSprint();
		if (activeSprint)
		{
			activeSprint.deactivateGroupMode();
		}

		this.entityStorage.getPlannedSprints()
			.forEach((sprint: Sprint) => {
				sprint.deactivateGroupMode();
			})
		;
	}

	showArrows()
	{
		this.arrows = new SearchArrows({
			currentPosition: this.currentIndex + 1,
			list: this.list
		});

		this.lastPosition = null;

		this.arrows.subscribe('close', this.onCloseRequested.bind(this));
		this.arrows.subscribe('prev', this.moveToPrev.bind(this));
		this.arrows.subscribe('next', this.moveToNext.bind(this));

		Dom.append(this.arrows.render(), document.body);

		this.adjustArrowsPosition();

		this.arrows.activate();

		this.startPositionTracking();
	}

	updateArrows()
	{
		if (this.arrows)
		{
			this.arrows.updateCurrentPosition(this.currentIndex + 1);
		}
	}

	adjustArrowsPosition()
	{
		if (!this.arrows)
		{
			return;
		}

		const arrowsNode = this.arrows.getNode();

		const arrowsRect = Dom.getPosition(arrowsNode);
		const backlogRect = Dom.getPosition(this.entityStorage.getBacklog().getNode());

		const top = (backlogRect.height / 2) + (backlogRect.top - arrowsRect.height);
		const left = backlogRect.left - ((arrowsRect.width / 2) + 16);

		const viewportWidth = (document.documentElement.clientWidth || window.innerWidth);
		const viewportHeight = (document.documentElement.clientHeight || window.innerHeight);

		const nextTop = this.keepInViewport(top, arrowsRect.height, window.scrollY, viewportHeight);
		const nextLeft = this.keepInViewport(left, arrowsRect.width, window.scrollX, viewportWidth);

		if (this.lastPosition && this.lastPosition.top === nextTop && this.lastPosition.left === nextLeft)
		{
			return;
		}

		this.lastPosition = { top: nextTop, left: nextLeft };

		Dom.style(arrowsNode, {
			top: `${nextTop}px`,
			left: `${nextLeft}px`,
		});
	}

	schedulePositionUpdate()
	{
		if (this.pendingPositionFrame !== null)
		{
			return;
		}

		this.pendingPositionFrame = requestAnimationFrame(() => {
			this.pendingPositionFrame = null;

			this.adjustArrowsPosition();
		});
	}

	/**
	 * The widget keeps the document coordinates it always had, but the value is pulled back into
	 * the visible part of the page: the entry happens on a page still smoothly scrolling.
	 */
	keepInViewport(position: number, size: number, scroll: number, viewportSize: number): number
	{
		const min = scroll + VIEWPORT_GAP;
		const max = (scroll + viewportSize) - size - VIEWPORT_GAP;

		return Math.max(min, Math.min(position, max));
	}

	startPositionTracking()
	{
		Event.bind(window, 'resize', this.adjustPositionHandler);
		Event.bind(window, 'scroll', this.adjustPositionHandler);

		this.planBuilder.subscribe('sprintsScroll', this.adjustPositionHandler);
	}

	stopPositionTracking()
	{
		Event.unbind(window, 'resize', this.adjustPositionHandler);
		Event.unbind(window, 'scroll', this.adjustPositionHandler);

		this.planBuilder.unsubscribe('sprintsScroll', this.adjustPositionHandler);

		if (this.pendingPositionFrame !== null)
		{
			cancelAnimationFrame(this.pendingPositionFrame);

			this.pendingPositionFrame = null;
		}
	}

	cleanList()
	{
		this.list.forEach((item: Item) => item.deactivateLinkedMode());

		this.list = new Set();
	}

	removeArrows()
	{
		if (!this.arrows)
		{
			return;
		}

		this.stopPositionTracking();

		this.arrows.remove();

		this.arrows = null;
		this.lastPosition = null;
	}

	onCloseRequested()
	{
		this.emit('stopRequested', {
			operationId: this.operationId,
			reason: SearchStopReason.closeButton,
			focusTarget: null,
		});
	}

	applyFocusPolicy(reason: string, session: Session, focusTarget: ?HTMLElement)
	{
		const policy = REASON_FOCUS_POLICY[reason];

		if (policy === FocusPolicy.none || !this.isFocusLost())
		{
			return;
		}

		const target = this.resolveFocusTarget(policy, session, focusTarget);

		if (target)
		{
			FocusNavigator.focusTarget(target);

			return;
		}

		const scrumContainer = this.planBuilder.getScrumContainer();

		if (scrumContainer)
		{
			FocusNavigator.focusContainer(scrumContainer);
		}
	}

	/**
	 * The focus counts as lost on body, on nothing and on a node the mode has already unmounted.
	 * A focus standing on a live node is an achieved result and is never overridden.
	 */
	isFocusLost(): boolean
	{
		if (FocusNavigator.isFocusLost())
		{
			return true;
		}

		return !FocusNavigator.getActiveElement().isConnected;
	}

	resolveFocusTarget(policy: string, session: Session, focusTarget: ?HTMLElement): ?HTMLElement
	{
		if (policy === FocusPolicy.container)
		{
			return null;
		}

		if (policy === FocusPolicy.eventTarget && InteractivityChecker.isFocusable(focusTarget))
		{
			return focusTarget;
		}

		const baseItem = this.findBaseItem(session.baseItemId);
		const baseItemNode = baseItem ? baseItem.getNode() : null;

		if (policy !== FocusPolicy.baseCard)
		{
			if (InteractivityChecker.isFocusable(session.trigger))
			{
				return session.trigger;
			}

			const trigger = baseItemNode ? baseItemNode.querySelector(LINKED_TASK_TRIGGER_SELECTOR) : null;

			if (InteractivityChecker.isFocusable(trigger))
			{
				return trigger;
			}
		}

		return (InteractivityChecker.isFocusable(baseItemNode) ? baseItemNode : null);
	}

	findBaseItem(baseItemId: number | string | null): ?Item
	{
		return (baseItemId ? this.entityStorage.findItemByItemId(baseItemId) : null);
	}

	isClickInside(node: HTMLElement): boolean
	{
		let isClickInside = false;

		const backlog = this.entityStorage.getBacklog();

		if (backlog.getNode().contains(node))
		{
			isClickInside = true;
		}

		const activeSprint = this.entityStorage.getActiveSprint();
		if (activeSprint && activeSprint.getNode().contains(node))
		{
			isClickInside = true;
		}

		if (this.arrows && this.arrows.getNode().contains(node))
		{
			isClickInside = true;
		}

		this.entityStorage.getPlannedSprints()
			.forEach((sprint: Sprint) => {
				if (sprint.getNode().contains(node))
				{
					isClickInside = true;
				}
			})
		;

		return isClickInside;
	}
}
