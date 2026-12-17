import {Dom, Event, Loc, Tag, Text} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Entity} from './entity';
import {Item} from '../item/item';

const CARD_SELECTOR = '.tasks-scrum__item';
const TITLE_SELECTOR = '.tasks-scrum__item--title';
const STORY_POINTS_INPUT_SELECTOR = '.tasks-scrum__item--story-points-input';

type ItemUpdateFocusSnapshot = {
	focusedControlSelector: ?string,
};

type FocusZoneMutationBatchContext = {
	focusableControls?: WeakMap<HTMLElement, Array<HTMLElement>>,
};

export class ListItems extends EventEmitter
{
	static #firstEntryHintAnnounced = false;

	constructor(entity: Entity)
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.ListItems');

		this.entity = entity;

		this.node = null;

		this.focusZone = null;
		this.focusInHandler = null;
		this.focusOutHandler = null;
		this.focusLeaveCheckId = null;
		this.currentFocusedCard = null;
		this.cards = [];
		this.cardIndexes = new WeakMap();
		this.focusZoneElements = new WeakSet();
		this.cardsObserver = null;
	}

	render(): HTMLElement
	{
		this.deactivateFocusZone();

		this.node = Tag.render`
			<div
				class="tasks-scrum__content-items"
				data-entity-id="${this.entity.getId()}"
				role="list"
				aria-label="${Text.encode(this.getListLabel())}"
				tabindex="-1"
				data-testid="tasks-scrum-items-list"
			>
				${[...this.entity.getItems().values()].map((item: Item) => {
					item.setEntityType(this.entity.getEntityType());
					return item.render();
				})}
				${this.renderLoader()}
			</div>
		`;

		this.refreshCards();

		this.focusZone = new BX.UI.Accessibility.FocusZone(this.node, {
			bindKeys: (
				BX.UI.Accessibility.FocusKeys.ArrowVertical
				| BX.UI.Accessibility.FocusKeys.HomeAndEnd
			),
			focusOutBehavior: 'stop',
			focusInStrategy: 'previous',
			getNextFocusable: (direction, from) => this.getNextCard(direction, from),
			focusableElementFilter: (element: HTMLElement) => this.isFocusZoneElement(element),
		});

		return this.node;
	}

	getListLabel(): string
	{
		if (this.entity.isBacklog())
		{
			return Loc.getMessage('TASKS_SCRUM_A11Y_BACKLOG_LIST_LABEL');
		}

		return Loc.getMessage('TASKS_SCRUM_A11Y_SPRINT_LIST_LABEL', {
			'#name#': this.entity.getName(),
		});
	}

	updateListLabel()
	{
		const listNode = this.getListNode();

		if (!listNode)
		{
			return;
		}

		Dom.attr(listNode, 'aria-label', this.getListLabel());
	}

	activateFocusZone()
	{
		if (!this.focusZone)
		{
			return;
		}

		this.refreshCards();
		this.observeCards();
		this.focusZone.activate();

		this.unbindFocusHandlers();

		this.focusInHandler = this.onFocusIn.bind(this);
		this.focusOutHandler = this.onFocusOut.bind(this);

		Event.bind(this.node, 'focusin', this.focusInHandler);
		Event.bind(this.node, 'focusout', this.focusOutHandler);
	}

	deactivateFocusZone()
	{
		if (this.cardsObserver)
		{
			this.cardsObserver.disconnect();

			this.cardsObserver = null;
		}

		this.cancelFocusLeaveCheck();

		this.unbindFocusHandlers();

		if (this.focusZone)
		{
			this.focusZone.deactivate();

			this.focusZone = null;
		}

		this.currentFocusedCard = null;
		this.cards = [];
		this.cardIndexes = new WeakMap();
		this.focusZoneElements = new WeakSet();
		this.node = null;
	}

	unbindFocusHandlers()
	{
		if (this.focusInHandler)
		{
			Event.unbind(this.node, 'focusin', this.focusInHandler);

			this.focusInHandler = null;
		}

		if (this.focusOutHandler)
		{
			Event.unbind(this.node, 'focusout', this.focusOutHandler);

			this.focusOutHandler = null;
		}
	}

	refreshFocusZone()
	{
		if (this.focusZone)
		{
			this.refreshCards();
			this.focusZone.refreshElements();
		}

		const focusedCard = document.activeElement?.closest?.(CARD_SELECTOR);
		if (focusedCard && this.node?.contains(focusedCard))
		{
			this.currentFocusedCard = focusedCard;
		}

		if (!this.node?.contains(this.currentFocusedCard))
		{
			this.currentFocusedCard = null;
		}

		const focusZoneCard = this.focusZone
			?.getCurrentFocusedElement()
			?.closest(CARD_SELECTOR)
		;
		const currentTabStopCard = this.currentFocusedCard
			?? (focusZoneCard && this.node?.contains(focusZoneCard) ? focusZoneCard : null)
		;

		const cards = this.focusZone ? this.cards : this.node?.querySelectorAll(CARD_SELECTOR);
		cards?.forEach((card: HTMLElement) => {
			this.setCardTabIndex(card, card === currentTabStopCard ? 0 : -1);
		});

		if (this.currentFocusedCard && !this.hasFocusInside())
		{
			this.scheduleFocusLeaveCheck();
		}
	}

	observeCards()
	{
		if (this.cardsObserver)
		{
			return;
		}

		this.cardsObserver = new MutationObserver(
			(mutationRecords: MutationRecord[]) => this.handleCardsMutation(mutationRecords),
		);
		this.cardsObserver.observe(this.node, {childList: true, subtree: true});
	}

	handleCardsMutation(mutationRecords: MutationRecord[])
	{
		const batchContext: FocusZoneMutationBatchContext = {};
		if (!mutationRecords.some((record: MutationRecord) => this.isFocusZoneMutation(record, batchContext)))
		{
			return;
		}

		this.refreshFocusZone();
	}

	isFocusZoneMutation(record: MutationRecord, batchContext?: FocusZoneMutationBatchContext): boolean
	{
		const addedElements = [...record.addedNodes].filter((node: Node) => node.nodeType === Node.ELEMENT_NODE);
		const removedElements = [...record.removedNodes].filter((node: Node) => node.nodeType === Node.ELEMENT_NODE);
		const structureSelector = `${CARD_SELECTOR},${STORY_POINTS_INPUT_SELECTOR}`;
		if ([...addedElements, ...removedElements].some((node: HTMLElement) => {
			return node.matches(structureSelector) || node.querySelector(structureSelector);
		}))
		{
			return true;
		}

		if (removedElements.some((node: HTMLElement) => {
			return this.focusZoneElements.has(node)
				|| [...node.querySelectorAll('*')].some((element: HTMLElement) => this.focusZoneElements.has(element))
			;
		}))
		{
			return true;
		}

		if (addedElements.length === 0)
		{
			return false;
		}

		const card = record.target.closest?.(CARD_SELECTOR);
		if (!card)
		{
			return false;
		}

		let focusableControls = batchContext?.focusableControls?.get(card);
		if (!focusableControls)
		{
			focusableControls = Item.getFocusableControls(card);
			if (batchContext)
			{
				batchContext.focusableControls ??= new WeakMap();
				batchContext.focusableControls.set(card, focusableControls);
			}
		}

		return focusableControls.some(
			(control: HTMLElement) => addedElements.some((node: HTMLElement) => node.contains(control)),
		);
	}

	refreshCards()
	{
		this.cards = [...this.node.querySelectorAll(CARD_SELECTOR)];
		this.cardIndexes = new WeakMap(
			this.cards.map((card: HTMLElement, index: number) => [card, index]),
		);
		this.focusZoneElements = new WeakSet(this.cards);

		this.cards.forEach((card: HTMLElement) => {
			Item.getFocusableControls(card).forEach((control: HTMLElement) => {
				this.focusZoneElements.add(control);
			});
		});
	}

	getNextCard(direction: string, from: ?HTMLElement): ?HTMLElement
	{
		if (this.cards.length === 0)
		{
			return null;
		}

		if (direction === 'start')
		{
			return this.cards[0];
		}

		if (direction === 'end')
		{
			return this.cards[this.cards.length - 1];
		}

		const card = from?.closest(CARD_SELECTOR);
		let cardIndex = card ? this.cardIndexes.get(card) : undefined;

		if (cardIndex === undefined)
		{
			this.refreshCards();
			cardIndex = card ? this.cardIndexes.get(card) : undefined;
		}

		if (cardIndex === undefined)
		{
			return direction === 'previous' ? this.cards[this.cards.length - 1] : this.cards[0];
		}

		const nextCardIndex = direction === 'previous' ? cardIndex - 1 : cardIndex + 1;

		return this.cards[nextCardIndex] ?? from;
	}

	isFocusZoneElement(element: HTMLElement): boolean
	{
		return this.focusZoneElements.has(element);
	}

	onFocusIn(event: FocusEvent)
	{
		const card = event.target.closest(CARD_SELECTOR);
		if (!card)
		{
			return;
		}

		if (card === this.currentFocusedCard)
		{
			this.setCardTabIndex(card, 0);

			return;
		}

		const previousCard = this.currentFocusedCard;

		this.currentFocusedCard = card;

		if (previousCard && this.node?.contains(previousCard))
		{
			this.setCardTabIndex(previousCard, -1);
		}

		this.setCardTabIndex(card, 0);

		this.announceFirstEntryHintOnce();
	}

	onFocusOut()
	{
		if (!this.currentFocusedCard)
		{
			return;
		}

		this.scheduleFocusLeaveCheck();
	}

	scheduleFocusLeaveCheck()
	{
		if (this.focusLeaveCheckId)
		{
			return;
		}

		this.focusLeaveCheckId = setTimeout(() => {
			this.focusLeaveCheckId = null;

			if (this.hasFocusInside())
			{
				return;
			}

			this.releaseCurrentCardControls();
		}, 0);
	}

	cancelFocusLeaveCheck()
	{
		if (this.focusLeaveCheckId)
		{
			clearTimeout(this.focusLeaveCheckId);

			this.focusLeaveCheckId = null;
		}
	}

	hasFocusInside(): boolean
	{
		return Boolean(this.node && this.node.contains(document.activeElement));
	}

	releaseCurrentCardControls()
	{
		const card = this.currentFocusedCard;

		if (card && card.isConnected)
		{
			this.setCardControlsTabIndex(card, -1);
		}
	}

	setCardTabIndex(card: HTMLElement, tabIndex: number)
	{
		if (card.tabIndex !== tabIndex)
		{
			card.tabIndex = tabIndex;
		}

		this.setCardControlsTabIndex(card, tabIndex);
	}

	setCardControlsTabIndex(card: HTMLElement, tabIndex: number)
	{
		Item.getFocusableControls(card).forEach((control: HTMLElement) => {
			if (control.tabIndex !== tabIndex)
			{
				control.tabIndex = tabIndex;
			}
		});

		const storyPointsInput = card.querySelector(STORY_POINTS_INPUT_SELECTOR);
		if (storyPointsInput)
		{
			const isEditable = !storyPointsInput.disabled && !Dom.hasClass(card, '--checked');

			storyPointsInput.tabIndex = isEditable ? tabIndex : -1;
		}
	}

	takeItemUpdateFocusSnapshot(item: Item): ?ItemUpdateFocusSnapshot
	{
		const card = item.getNode();
		if (!card || card !== this.currentFocusedCard)
		{
			return null;
		}

		const activeElement = document.activeElement;
		let focusedControlSelector = null;

		if (activeElement === card.querySelector(TITLE_SELECTOR))
		{
			focusedControlSelector = TITLE_SELECTOR;
		}
		else if (activeElement === card.querySelector(STORY_POINTS_INPUT_SELECTOR))
		{
			focusedControlSelector = STORY_POINTS_INPUT_SELECTOR;
		}

		return { focusedControlSelector };
	}

	restoreItemUpdateFocus(item: Item, snapshot: ?ItemUpdateFocusSnapshot)
	{
		if (!snapshot)
		{
			return;
		}

		const card = item.getNode();
		if (!card)
		{
			return;
		}

		this.currentFocusedCard = card;
		this.setCardTabIndex(card, 0);

		if (!this.hasFocusInside())
		{
			this.setCardControlsTabIndex(card, -1);
		}

		if (!snapshot.focusedControlSelector)
		{
			return;
		}

		const activeElement = document.activeElement;
		if (activeElement && activeElement !== document.body && activeElement.isConnected)
		{
			return;
		}

		const focusTarget = card.querySelector(snapshot.focusedControlSelector);
		if (focusTarget)
		{
			focusTarget.focus();
		}
	}

	announceFirstEntryHintOnce()
	{
		if (ListItems.#firstEntryHintAnnounced || this.isPointerModality())
		{
			return;
		}

		ListItems.#firstEntryHintAnnounced = true;

		this.emit('a11yAnnounce', {
			message: Loc.getMessage('TASKS_SCRUM_A11Y_HINT_FIRST_ENTRY'),
			politeness: 'polite',
		});
	}

	isPointerModality(): boolean
	{
		return BX.UI.Accessibility.FocusMonitor.Instance.getLastInputModality() === 'pointer';
	}

	renderLoader(): ?HTMLElement
	{
		return Tag.render`<div class="tasks-scrum-entity-items-loader" aria-hidden="true"></div>`;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	getListNode(): ?HTMLElement
	{
		return this.node;
	}

	setEntityId(entityId: number)
	{
		this.node.dataset.entityId = parseInt(entityId, 10);
	}

	addScrollbar()
	{
		Dom.addClass(this.getNode(), '--scrollbar');
	}

	removeScrollbar()
	{
		Dom.removeClass(this.getNode(), '--scrollbar');
	}
}
