import {Dom, Event, Loc, Type} from 'main.core';
import {BaseEvent, EventEmitter} from 'main.core.events';
import {Loader} from 'main.loader';

import 'main.polyfill.intersectionobserver';

import {Item} from '../item/item';
import {ListItems} from './list.items';

import {Input} from '../utility/input';
import {StoryPointsStorage} from '../utility/story.points.storage';

import type {Views} from '../view/view';

const CARD_SELECTOR = '.tasks-scrum__item';
const SUB_TASKS_SELECTOR = '.tasks-scrum__item-sub-tasks';
const LINKED_MODE_SELECTOR = '.--linked-mode';
const CURRENT_LINKED_MODE_SELECTOR = '.--linked-mode-current';
const INERT_SELECTOR = '[inert]';
const LOADER_SELECTOR = '.tasks-scrum-entity-items-loader';

type EntityParams = {
	id: number,
	views?: Views,
	numberTasks?: number,
	isExactSearchApplied: 'Y' | 'N',
	storyPoints?: string,
	pageSize: number,
	pageNumberItems: number,
	isShortView: 'Y' | 'N',
	mandatoryExists: 'Y' | 'N'
};

type ItemsLoadingToken = {};

class DroppedFocusWatcher
{
	static #nodeFocusWasDroppedFrom: ?HTMLElement = null;
	static #watching: boolean = false;

	static startWatching()
	{
		if (this.#watching)
		{
			return;
		}

		this.#watching = true;

		Event.bind(document, 'focusout', (event: FocusEvent) => {
			const leavingNode = event.target;

			this.#nodeFocusWasDroppedFrom = (
				Type.isElementNode(leavingNode) && this.#isDrop(leavingNode, event.relatedTarget)
					? leavingNode
					: null
			);
		});
	}

	static #isDrop(leavingNode: HTMLElement, receivingNode: ?EventTarget): boolean
	{
		const focusWentNowhere = !Type.isElementNode(receivingNode);
		const focusFellToAncestor = !focusWentNowhere && receivingNode.contains(leavingNode);

		return focusWentNowhere || focusFellToAncestor;
	}

	static getNodeFocusWasDroppedFrom(): ?HTMLElement
	{
		return this.#nodeFocusWasDroppedFrom;
	}

	static forgetDroppedFocus()
	{
		this.#nodeFocusWasDroppedFrom = null;
	}
}

export class Entity extends EventEmitter
{
	#itemsLoadingTokens: Set<ItemsLoadingToken> = new Set();

	constructor(params: EntityParams)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Entity');

		this.storyPoints = new StoryPointsStorage();

		this.items = new Map();

		this.groupMode = false;
		this.groupModeItems = new Map();

		this.setEntityParams(params);

		this.observerLoadItems = null;
		this.insertLoadedItemsBySort = false;

		this.node = null;
		this.listItems = null;

		this.listLoader = null;
		this.itemLoader = null;
		this.itemsLoaderNode = null;

		this.blank = null;
		this.dropzone = null;
		this.emptySearchStub = null;

		this.hadItems = false;

		this.focusMovedByFade = null;

		this.hideCont = false;

		DroppedFocusWatcher.startWatching();
	}

	setEntityParams(params: EntityParams)
	{
		this.setId(params.id);
		this.setViews(params.views);
		this.setNumberTasks(params.numberTasks);
		this.setStoryPoints(params.storyPoints);
		this.setShortView(params.isShortView);
		this.setMandatory(params.mandatoryExists);
		this.setExactSearchApplied(params.isExactSearchApplied);

		this.pageSize = parseInt(params.pageSize, 10);
		this.setPageNumberItems(params.pageNumberItems);
	}

	setListItems(entity: Entity)
	{
		this.listItems = new ListItems(entity);

		this.listItems.subscribe('a11yAnnounce', (baseEvent: BaseEvent) => {
			this.emit('a11yAnnounce', baseEvent.getData());
		});
	}

	getListItems(): ?ListItems
	{
		return this.listItems;
	}

	setShortView(value: string)
	{
		this.shortView = (value === 'Y' ? 'Y' : 'N');

		this.getItems()
			.forEach((item: Item) => {
				if (item.isParentTask() && item.isShownSubTasks())
				{
					item.hideSubTasks();
				}
				item.setShortView(this.shortView);
			})
		;
	}

	getShortView(): 'Y' | 'N'
	{
		return this.shortView;
	}

	isShortView(): boolean
	{
		return this.shortView === 'Y';
	}

	setMandatory(value: 'Y' | 'N')
	{
		this.mandatoryExists = value === 'Y';
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	setId(id: number)
	{
		this.id = (Type.isInteger(id) ? parseInt(id, 10) : 0);

		if (this.listItems)
		{
			this.listItems.setEntityId(this.id);
		}
	}

	getId(): number
	{
		return this.id;
	}

	setViews(views)
	{
		this.views = (Type.isPlainObject(views) ? views : {});
	}

	getViews()
	{
		return this.views;
	}

	getEntityType()
	{
		return 'entity';
	}

	isBacklog(): boolean
	{
		return this.getEntityType() === 'backlog';
	}

	isHideContent(): boolean
	{
		return this.hideCont;
	}

	isActive(): boolean
	{
		return false;
	}

	isCompleted(): boolean
	{
		return false;
	}

	getListItemsNode(): ?HTMLElement
	{
		return (this.listItems ? this.listItems.getListNode() : null);
	}

	isEmpty(): boolean
	{
		return (this.items.size === 0);
	}

	getNumberItems(): number
	{
		return this.items.size;
	}

	getNumberRootItems(): number
	{
		return [...this.items.values()].filter((item: Item) => !item.isSubTask()).length;
	}

	getItems(): Map
	{
		return this.items;
	}

	hasItem(item: Item): boolean
	{
		return this.items.has(item.getId());
	}

	getPageSize(): number
	{
		return this.pageSize;
	}

	getPageNumberItems(): number
	{
		return this.pageNumberItems;
	}

	setPageNumberItems(pageNumberItems: number)
	{
		if (Type.isInteger(pageNumberItems))
		{
			pageNumberItems = parseInt(pageNumberItems, 10);
		}

		this.pageNumberItems = pageNumberItems ? pageNumberItems : 1;
	}

	incrementPageNumberItems()
	{
		this.pageNumberItems++;
	}

	decrementPageNumberItems()
	{
		this.pageNumberItems--;
	}

	rewindPageNumberItems(numberPages: number)
	{
		this.pageNumberItems = Math.max(0, this.pageNumberItems - numberPages);
	}

	setInsertLoadedItemsBySort(value: boolean)
	{
		this.insertLoadedItemsBySort = value;
	}

	shouldInsertLoadedItemsBySort(): boolean
	{
		return this.insertLoadedItemsBySort;
	}

	setItem(newItem: Item)
	{
		newItem.setSubTasksToggleAllowed(!this.isCompleted());

		this.items.set(newItem.getId(), newItem);

		this.subscribeToItem(newItem);

		this.updateItemsMoveActivity();

		newItem.setEntityType(this.getEntityType());
		newItem.setShortView(this.getShortView());

		this.hideBlank();
		this.hideDropzone();
		this.hideEmptySearchStub();

		this.adjustListItemsWidth();

		this.hadItems = true;
	}

	setItemMoveActivity(item: Item)
	{
		item.setMoveActivity(this.getNumberTasks() > 1);
	}

	updateItemsMoveActivity()
	{
		this.items.forEach((item: Item) => {
			this.setItemMoveActivity(item);
		});
	}

	removeItem(item: Item)
	{
		this.removeItems([item]);
	}

	beforeRemoveItems(items: Array<Item>)
	{
		// Subclasses can cancel work associated with the removed models.
	}

	removeItems(items: Array<Item>, removeNodes: boolean = false): number
	{
		const itemsToRemove = new Map();
		const rootsToRemove = [];
		const collect = (item: Item) => {
			if (!this.items.has(item.getId()) || itemsToRemove.has(item.getId()))
			{
				return;
			}

			itemsToRemove.set(item.getId(), item);
			if (item.isParentTask())
			{
				item.getSubTasks()?.getList().forEach(collect);
			}
		};

		items.forEach((item: Item) => {
			if (this.items.has(item.getId()) && !itemsToRemove.has(item.getId()))
			{
				rootsToRemove.push(item);
				collect(item);
			}
		});

		if (itemsToRemove.size === 0)
		{
			return 0;
		}

		this.beforeRemoveItems([...itemsToRemove.values()]);
		const removedRootCount = [...itemsToRemove.values()].filter((item: Item) => !item.isSubTask()).length;

		itemsToRemove.forEach((item: Item) => {
			this.items.delete(item.getId());
			item.unsubscribeAll();
		});

		if (removeNodes)
		{
			rootsToRemove.forEach((item: Item) => item.removeYourself());
			this.setNumberTasks(Math.max(0, this.numberTasks - removedRootCount));
		}
		this.items.forEach((item: Item) => this.setItemMoveActivity(item));

		this.pageNumberItems = 1;
		this.adjustListItemsWidth();

		return itemsToRemove.size;
	}

	appendItemToList(item: Item)
	{
		Dom.insertBefore(item.render(), this.getListItemsNode().lastElementChild);

		this.adjustListItemsWidth();
	}

	appendItems(items: Array<Item>)
	{
		if (items.length === 0)
		{
			return;
		}

		const fragment = document.createDocumentFragment();

		items.forEach((item: Item) => {
			item.setEntityType(this.getEntityType());
			item.setShortView(this.getShortView());
			fragment.append(item.render());
		});

		this.getListItemsNode().insertBefore(fragment, this.getListItemsNode().lastElementChild);

		items.forEach((item: Item) => {
			this.items.set(item.getId(), item);
			this.subscribeToItem(item);
		});

		this.updateItemsMoveActivity();
		this.hideBlank();
		this.hideDropzone();
		this.hideEmptySearchStub();
		this.adjustListItemsWidth();
	}

	insertItemToListBySort(item: Item)
	{
		const itemId = parseInt(item.getId(), 10);
		const itemSort = item.getSort();
		const itemNodes = [...this.getListItemsNode().children]
			.filter((node: HTMLElement) => node.matches('.tasks-scrum__item[data-sort]'))
		;
		const bindNode = itemNodes.find((node: HTMLElement) => {
			const bindId = parseInt(node.dataset.id, 10);
			const bindSort = parseFloat(node.dataset.sort) || 0;

			return bindSort > itemSort || (bindSort === itemSort && bindId < itemId);
		});

		if (bindNode)
		{
			Dom.insertBefore(item.render(), bindNode);
		}
		else if (this.getLoaderNode())
		{
			Dom.insertBefore(item.render(), this.getLoaderNode());
		}
		else
		{
			Dom.append(item.render(), this.getListItemsNode());
		}

		this.adjustListItemsWidth();
	}

	isNodeCreated(): boolean
	{
		return !Type.isNull(this.node);
	}

	setNumberTasks(numberTasks: ?number)
	{
		this.numberTasks = (Type.isInteger(numberTasks) ? parseInt(numberTasks, 10) : null);

		this.updateItemsMoveActivity();
	}

	getNumberTasks(): number
	{
		return (Type.isInteger(this.numberTasks) ? this.numberTasks : this.getItems().size);
	}

	adjustNumberTasks(delta: number)
	{
		if (!Type.isInteger(delta))
		{
			return;
		}

		this.setNumberTasks(Math.max(0, this.getNumberTasks() + delta));
	}

	setExactSearchApplied(value: 'Y' | 'N')
	{
		this.exactSearchApplied = value === 'Y';
	}

	isExactSearchApplied(): boolean
	{
		return this.exactSearchApplied;
	}

	onAfterAppend()
	{
		[...this.items.values()].map((item) => {
			this.subscribeToItem(item);
			this.setItemMoveActivity(item);
		});

		this.setStats();

		if (!this.isCompleted())
		{
			this.itemsLoaderNode = this.getNode().querySelector(LOADER_SELECTOR);
			if (this.getNumberRootItems() >= this.pageSize)
			{
				this.bindItemsLoader();
			}
		}

		this.adjustListItemsWidth();

		if (this.getListItems())
		{
			this.getListItems().activateFocusZone();
		}
	}

	subscribeToItem(item: Item)
	{
		if (!this.getListItemsNode())
		{
			return;
		}

		item.setEntityType(this.getEntityType());

		item.subscribe('updateItem', (baseEvent: BaseEvent) => {
			this.emit('updateItem', baseEvent.getData());
		});

		item.subscribe('showTask', (baseEvent: BaseEvent) => {
			this.emit('showTask', baseEvent.getTarget());
		});

		item.subscribe('destroyActionPanel', (baseEvent: BaseEvent) => {
			this.emit('destroyActionPanel', baseEvent.getTarget());
		});

		item.subscribe('changeTaskResponsible', (baseEvent: BaseEvent) => {
			this.emit('changeTaskResponsible', baseEvent.getTarget());
		});

		item.subscribe('onShowResponsibleDialog', (baseEvent: BaseEvent) => {
			this.emit('onShowResponsibleDialog', baseEvent.getData());
		});

		item.subscribe('filterByEpic', (baseEvent: BaseEvent) => {
			this.emit('filterByEpic', baseEvent.getData());
		});

		item.subscribe('filterByTag', (baseEvent: BaseEvent) => {
			this.emit('filterByTag', baseEvent.getData());
		});

		item.subscribe('toggleActionPanel', (baseEvent: BaseEvent) => {
			this.emit('toggleActionPanel', baseEvent.getTarget());
		});

		item.subscribe('showLinked', (baseEvent: BaseEvent) => {
			this.emit('showLinked', baseEvent.getTarget());
		});
	}

	getItemByItemId(itemId: number | string): ?Item
	{
		return this.items.get((Type.isInteger(itemId) ? parseInt(itemId, 10) : itemId));
	}

	getItemBySourceId(sourceId: number): ?Item
	{
		return [...this.items.values()].find((item: Item) => item.getSourceId() === sourceId);
	}

	getItemsByParentTaskId(parentTaskId: number): Map<number, Item>
	{
		const items = new Map();

		[...this.items.values()].map((item: Item) => {
			if (item.getParentTaskId() === parentTaskId)
			{
				items.set(item.getId(), item);
			}
		});

		return items;
	}

	setStoryPoints(storyPoints: string)
	{
		this.storyPoints.setPoints(storyPoints);

		this.setStats();
	}

	getStoryPoints(): StoryPointsStorage
	{
		return this.storyPoints;
	}

	isFirstItem(item: Item): boolean
	{
		const listItemsNode = this.getListItemsNode();
		const itemNode = item.getNode();
		const firstElementChild = listItemsNode.firstElementChild;

		return firstElementChild.isEqualNode(itemNode);
	}

	isLastItem(item: Item): boolean
	{
		const listItemsNode = this.getListItemsNode();

		const itemNode = item.getNode();
		const loaderNode = this.getLoaderNode();

		let lastItemNode = listItemsNode.lastElementChild;
		while (lastItemNode && (
			lastItemNode === loaderNode
			|| Dom.hasClass(lastItemNode, 'tasks-scrum__item-sub-tasks')
		))
		{
			lastItemNode = lastItemNode.previousElementSibling;
		}

		return lastItemNode === itemNode;
	}

	getFirstItemNode(input?: Input): ?HTMLElement
	{
		const listItemsNode = this.getListItemsNode();

		const fistNode = listItemsNode.firstElementChild;

		if (input && fistNode.isEqualNode(input.getNode()))
		{
			return fistNode.nextElementSibling;
		}
		else
		{
			return fistNode;
		}
	}

	getLoaderNode(): ?HTMLElement
	{
		return this.itemsLoaderNode ? this.itemsLoaderNode : null;
	}

	getFocusFallbackNode(): ?HTMLElement
	{
		return this.getNode();
	}

	focusProgrammatically(node: HTMLElement)
	{
		DroppedFocusWatcher.forgetDroppedFocus();

		Dom.attr(node, 'tabindex', '-1');

		Event.bindOnce(node, 'blur', () => Dom.attr(node, 'tabindex', null));

		node.focus();
	}

	hasFocusInside(node: ?HTMLElement): boolean
	{
		return Boolean(this.#getFocusedNodeInside(node));
	}

	#getFocusedNodeInside(node: ?HTMLElement): ?HTMLElement
	{
		if (!node)
		{
			return null;
		}

		const activeElement = document.activeElement;

		if (Type.isElementNode(activeElement) && node.contains(activeElement))
		{
			return activeElement;
		}

		if (!this.#isFocusLostOutOf(node))
		{
			return null;
		}

		const droppedNode = DroppedFocusWatcher.getNodeFocusWasDroppedFrom();

		return (droppedNode?.isConnected && node.contains(droppedNode) ? droppedNode : null);
	}

	#isFocusLostOutOf(node: HTMLElement): boolean
	{
		const activeElement = document.activeElement;

		if (!Type.isElementNode(activeElement) || activeElement === document.body)
		{
			return true;
		}

		return activeElement.contains(node);
	}

	moveFocusOutOf(node: ?HTMLElement, excludedCards: HTMLElement[] = [])
	{
		const focusedNode = this.#getFocusedNodeInside(node);

		if (!focusedNode)
		{
			return;
		}

		const focusedCard = focusedNode.closest(CARD_SELECTOR);

		if (focusedCard && node.contains(focusedCard))
		{
			const siblingCard = this.#findReachableSiblingCard(focusedCard, node, excludedCards);

			if (siblingCard)
			{
				DroppedFocusWatcher.forgetDroppedFocus();

				siblingCard.focus();

				return;
			}
		}

		const fallbackNode = this.getFocusFallbackNode();

		if (fallbackNode)
		{
			this.focusProgrammatically(fallbackNode);
		}
	}

	#findReachableSiblingCard(
		card: HTMLElement,
		leavingNode: HTMLElement,
		excludedCards: HTMLElement[]
	): ?HTMLElement
	{
		const cards = this.#getListCards();
		const cardIndex = cards.indexOf(card);

		if (cardIndex === -1)
		{
			return null;
		}

		const isReachable = (candidate: HTMLElement) => {
			return !leavingNode.contains(candidate)
				&& !excludedCards.includes(candidate)
				&& !candidate.closest(INERT_SELECTOR)
				&& candidate.getClientRects().length > 0
			;
		};

		const nextCard = cards.slice(cardIndex + 1).find(isReachable);

		return nextCard || cards.slice(0, cardIndex).reverse().find(isReachable) || null;
	}

	#getListCards(): HTMLElement[]
	{
		const listItemsNode = this.getListItemsNode();

		return (listItemsNode ? [...listItemsNode.querySelectorAll(CARD_SELECTOR)] : []);
	}

	#getFadedCards(): HTMLElement[]
	{
		return this.#getListCards().filter((card: HTMLElement) => {
			return !card.matches(LINKED_MODE_SELECTOR)
				&& !card.matches(CURRENT_LINKED_MODE_SELECTOR)
				&& !card.closest(`${LINKED_MODE_SELECTOR} + ${SUB_TASKS_SELECTOR}`)
			;
		});
	}

	#findLoaderNode(): ?HTMLElement
	{
		const listItemsNode = this.getListItemsNode();

		return listItemsNode ? listItemsNode.querySelector(LOADER_SELECTOR) : null;
	}

	fadeOut()
	{
		Dom.addClass(this.getListItemsNode(), 'tasks-scrum__entity-items-faded');

		const fadedCards = this.#getFadedCards();
		const focusedCard = fadedCards.find((card: HTMLElement) => this.hasFocusInside(card));

		if (focusedCard)
		{
			const nodeBeforeMove = this.#getFocusedNodeInside(focusedCard);

			this.moveFocusOutOf(focusedCard, fadedCards);

			this.#rememberFocusMovedByFade(nodeBeforeMove);
		}

		this.#getListCards().forEach((card: HTMLElement) => {
			Dom.attr(card, 'inert', fadedCards.includes(card) ? '' : null);
		});

		this.getListItems()?.refreshFocusZone();
	}

	fadeIn()
	{
		Dom.removeClass(this.getListItemsNode(), 'tasks-scrum__entity-items-faded');

		this.#getListCards().forEach((card: HTMLElement) => Dom.attr(card, 'inert', null));

		this.getListItems()?.refreshFocusZone();

		this.#restoreFocusMovedByFade();
	}

	#rememberFocusMovedByFade(nodeBeforeMove: HTMLElement)
	{
		if (document.activeElement === nodeBeforeMove)
		{
			return;
		}

		this.focusMovedByFade = {
			from: nodeBeforeMove,
			to: document.activeElement,
		};
	}

	#restoreFocusMovedByFade()
	{
		const movedFocus = this.focusMovedByFade;

		this.focusMovedByFade = null;

		if (!movedFocus || document.activeElement !== movedFocus.to)
		{
			return;
		}

		if (!movedFocus.from.closest(INERT_SELECTOR) && movedFocus.from.getClientRects().length > 0)
		{
			movedFocus.from.focus();
		}
	}

	activateGroupMode()
	{
		this.groupMode = true;

		this.getItems().forEach((item: Item) => {
			item.activateGroupMode();
		});

		this.getListItems()?.refreshFocusZone();
	}

	deactivateGroupMode()
	{
		this.groupMode = false;

		this.getItems().forEach((item: Item) => {
			item.deactivateGroupMode();
		});

		this.groupModeItems.forEach((item: Item) => {
			item.removeItemFromGroupMode();
		});
		this.groupModeItems.clear();

		this.getListItems()?.refreshFocusZone();

		this.emit('deactivateGroupMode');
	}

	isGroupMode(): boolean
	{
		return this.groupMode;
	}

	addItemToGroupMode(item: Item)
	{
		this.groupModeItems.set(item.getId(), item);

		item.addItemToGroupMode();
	}

	removeItemFromGroupMode(item: Item)
	{
		this.groupModeItems.delete(item.getId());

		item.removeItemFromGroupMode();
	}

	hasItemInGroupMode(item: Item): boolean
	{
		return this.groupModeItems.has(item.getId());
	}

	getGroupModeItems(): Map<number, Item>
	{
		return this.groupModeItems;
	}

	bindItemsLoader()
	{
		if (!this.itemsLoaderNode)
		{
			return;
		}

		this.waitingLoadItems = true;

		Dom.addClass(this.itemsLoaderNode, '--waiting');

		this.showItemsLoader();

		if (Type.isUndefined(IntersectionObserver))
		{
			return;
		}

		if (this.observerLoadItems)
		{
			this.observerLoadItems.disconnect();
		}

		this.observerLoadItems = new IntersectionObserver((entries) =>
			{
				if (entries[0].isIntersecting === true)
				{
					if (!this.isActiveLoadItems())
					{
						this.emit('loadItems');
					}
				}
			},
			{
				threshold: [0]
			}
		);

		this.observerLoadItems.observe(this.itemsLoaderNode);
	}

	unbindItemsLoader()
	{
		this.waitingLoadItems = false;

		if (this.observerLoadItems)
		{
			this.observerLoadItems.disconnect();
		}

		if (this.itemsLoaderNode)
		{
			this.hideItemsLoader();

			Dom.removeClass(this.itemsLoaderNode, '--waiting');
		}
	}

	isWaitingLoadItems(): boolean
	{
		return this.waitingLoadItems;
	}

	setActiveLoadItems(value: boolean)
	{
		this.activeLoadItems = Boolean(value);
	}

	isActiveLoadItems(): boolean
	{
		return this.activeLoadItems === true;
	}

	showListLoader(): Loader
	{
		if (this.listLoader)
		{
			this.listLoader.destroy();
		}

		const targetNode = this.getNode();

		const position = Dom.getPosition(targetNode);

		const offset = this.isBacklog()
			? {
				top: `${(position.top + (position.height / 2 - 55))}px`,
				left: `${(position.left + (position.width / 2 - 55))}px`
			}
			: {
				top: `${position.top}px`,
				left: `${position.width / 2 - 55}px`,
			}
		;

		this.listLoader = new Loader({
			target: targetNode,
			mode: 'custom',
			offset: offset
		});

		this.listLoader.show();

		return this.listLoader;
	}

	hideListLoader(): void
	{
		if (this.listLoader)
		{
			this.listLoader.hide();
		}
	}

	showItemsLoader(): ?Loader
	{
		if (
			this.#itemsLoadingTokens.size === 0
			|| !this.itemsLoaderNode?.isConnected
			|| !this.getNode()?.contains(this.itemsLoaderNode)
			|| this.isHideContent()
			|| this.isCompleted()
		)
		{
			return null;
		}

		const listPosition = Dom.getPosition(this.itemsLoaderNode);

		if (this.itemLoader)
		{
			this.itemLoader.destroy();
		}

		this.itemLoader = new Loader({
			target: this.itemsLoaderNode,
			size: 60,
			mode: 'inline',
			offset: {
				top: '7px',
				left: `${((listPosition.width / 2) - 45)}px`
			}
		});

		if (this.getNumberRootItems() >= this.pageSize)
		{
			this.itemLoader.show();
		}

		return this.itemLoader;
	}

	beginItemsLoading(): ItemsLoadingToken
	{
		const token = {};
		this.#itemsLoadingTokens.add(token);
		this.showItemsLoader();

		return token;
	}

	finishItemsLoading(token: ItemsLoadingToken): void
	{
		if (this.#itemsLoadingTokens.delete(token) && this.#itemsLoadingTokens.size === 0)
		{
			this.hideItemsLoader();
		}
	}

	resetItemsLoading(): void
	{
		this.#itemsLoadingTokens.clear();
		this.hideItemsLoader();
	}

	hideItemsLoader()
	{
		if (this.itemLoader)
		{
			this.itemLoader.hide();
		}
	}

	setStats() {}

	showBlank()
	{
		if (this.blank)
		{
			Dom.addClass(this.blank.getNode(), '--open');
		}

		this.#announceEmptyBacklog();
	}

	#announceEmptyBacklog()
	{
		if (!this.isBacklog() || !this.hadItems)
		{
			return;
		}

		this.hadItems = false;

		this.emit('a11yAnnounce', {
			message: Loc.getMessage('TASKS_SCRUM_A11Y_BACKLOG_EMPTY_ANNOUNCE'),
			politeness: 'polite',
		});
	}

	hideBlank()
	{
		if (this.blank)
		{
			Dom.removeClass(this.blank.getNode(), '--open');
		}
	}

	showDropzone()
	{
		if (this.dropzone)
		{
			Dom.addClass(this.dropzone.getNode(), '--open');
		}

		this.#announceEmptyBacklog();
	}

	hideDropzone()
	{
		if (this.dropzone)
		{
			Dom.removeClass(this.dropzone.getNode(), '--open');
		}
	}

	showEmptySearchStub()
	{
		const emptySearchStubNode = this.emptySearchStub?.getNode();
		if (!emptySearchStubNode)
		{
			return;
		}

		Dom.addClass(emptySearchStubNode, '--open');

		this.#addEmptySearchStubDescription();
	}

	hideEmptySearchStub()
	{
		if (!this.emptySearchStub)
		{
			return;
		}

		const emptySearchStubNode = this.emptySearchStub.getNode();
		if (emptySearchStubNode)
		{
			Dom.removeClass(emptySearchStubNode, '--open');
		}

		this.#removeEmptySearchStubDescription();
	}

	#addEmptySearchStubDescription(): void
	{
		const listNode = this.getListItemsNode();
		if (!listNode)
		{
			return;
		}

		const descriptionId = this.emptySearchStub.getId();
		const descriptionIds = this.#getDescriptionIds(listNode);
		if (!descriptionIds.includes(descriptionId))
		{
			descriptionIds.push(descriptionId);
		}

		Dom.attr(listNode, 'aria-describedby', descriptionIds.join(' '));
	}

	#removeEmptySearchStubDescription(): void
	{
		const listNode = this.getListItemsNode();
		if (!listNode)
		{
			return;
		}

		const descriptionId = this.emptySearchStub.getId();
		const descriptionIds = this.#getDescriptionIds(listNode)
			.filter((id) => id !== descriptionId);

		if (descriptionIds.length === 0)
		{
			listNode.removeAttribute('aria-describedby');

			return;
		}

		Dom.attr(listNode, 'aria-describedby', descriptionIds.join(' '));
	}

	#getDescriptionIds(node: HTMLElement): Array<string>
	{
		return (node.getAttribute('aria-describedby') ?? '')
			.split(/\s+/)
			.filter((id) => id.length > 0);
	}

	getDropzone(): ?HTMLElement
	{
		return this.dropzone ? this.dropzone.getNode() : null;
	}

	appendNodeAfterItem(newItemNode: HTMLElement, bindItemNode: HTMLElement)
	{
		if (bindItemNode.nextElementSibling)
		{
			Dom.insertBefore(newItemNode, bindItemNode.nextElementSibling);
		}
		else
		{
			const loaderNode = this.#findLoaderNode();

			if (loaderNode)
			{
				Dom.insertBefore(newItemNode, loaderNode);
			}
			else
			{
				Dom.append(newItemNode, this.getListItemsNode());
			}
		}
	}

	adjustListItemsWidth()
	{
		if (Type.isNull(this.getListItemsNode()))
		{
			return;
		}

		const hasListItemsScroll = this.getListItemsNode().scrollHeight > this.getListItemsNode().clientHeight;

		if (hasListItemsScroll)
		{
			this.getListItems().addScrollbar();
		}
		else
		{
			this.getListItems().removeScrollbar();
		}
	}
}
