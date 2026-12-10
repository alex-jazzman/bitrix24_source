import { type JsonObject, Type } from 'main.core';
import { type BaseEvent, type EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import {
	armCursorHoldOnOpen,
	BaseEmptyState,
	consumeCursorHoldOnOpen,
	findCursorMove,
	getSearchGroupTitleId,
	getSearchListboxId,
	getSearchOptionId,
	isCursorShownByKey,
	isOwnSearchArea,
	type NavigationDescriptor,
	RecentSearch,
	scrollToActiveItem,
	SearchNavigationController,
} from 'im.v2.component.search';
import { EventType, RecentType } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelLayout } from 'im.v2.model';
import { type MessageSearchSort } from 'im.v2.provider.service.message-search';

import { MessageBlock } from './component/message-block/message-block';
import { MessageError } from './component/message-error/message-error';
import { SortSwitcher } from './component/sort-switcher/sort-switcher';
import {
	CHATS_GROUP_ID,
	CHATS_NAV_INDEX_BASE,
	COLLAPSED_CHATS_LIMIT,
	MESSAGES_GROUP_ID,
	MessageSearchSortType,
} from './const/const';
import { getMessageSearchMinSize } from './lib/message-search-min-size/message-search-min-size';
import { getQueryLength } from './lib/query-length/query-length';

import './search-results.css';

// What the layer hands to the message search block: the query, the place of the block in the traversal
// order and the layout a row opens in. None of the search parameters of the chat search is among them (AC-002).
type MessageBlockProps = {
	query: string,
	searchAreaId: string | null,
	navIndexBase: number,
	activeNavIndex: number | null,
	isCursorVisible: boolean,
	openLayout: ImModelLayout | null,
};

type SearchResultsSetup = {
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	navigationCursor: SearchNavigationController | null,
	lastPublishedActiveDescendantId: string | null,
	isSubscribedToKeyChannel: boolean,
	messageAreaFrameId: number | null,
	scrollFrameId: number | null,
	lastScrollTop: number,
};

type SearchResultsData = {
	chatResultCount: number | null,
	messageResultCount: number | null,
	isChatsExpanded: boolean,
	messageSort: MessageSearchSort,
	messageError: string | null,
	chatsOrder: NavigationDescriptor[],
	messagesOrder: NavigationDescriptor[],
	activeNavIndex: number | null,
	isCursorVisible: boolean,
};

// @vue/component
export const SearchResults = defineComponent({
	name: 'SearchResults',
	components: { BaseEmptyState, MessageBlock, MessageError, RecentSearch, SortSwitcher, TextSm, UiButton },
	props: {
		query: {
			type: String,
			default: '',
		},
		searchMode: {
			type: Boolean,
			required: true,
		},
		showUsersCarousel: {
			type: Boolean,
			default: true,
		},
		withKeyboardNavigation: {
			type: Boolean,
			default: false,
		},
		searchAreaId: {
			type: String as PropType<string | null>,
			default: null,
		},
		recentSectionType: {
			type: String as PropType<string | null>,
			default: RecentType.default,
		},
		parentChatId: {
			type: Number as PropType<number | null>,
			default: 0,
		},
		additionalSearchParams: {
			type: Object as PropType<JsonObject>,
			default: () => ({}),
		},
		// The layout a message row opens its chat in; the chat search picks the section of a chat itself.
		openLayout: {
			type: Object as PropType<ImModelLayout | null>,
			default: null,
		},
		// The folder a chat result is pinned in from its context menu.
		folderId: {
			type: Number as PropType<number | null>,
			default: null,
		},
	},
	emits: ['loading', 'openItem', 'closeSearch'],
	setup(): SearchResultsSetup
	{
		return {
			AirButtonStyle,
			ButtonSize,
			// None of these take part in the render, and the controller carries private fields the
			// reactive proxy would break on.
			navigationCursor: null,
			lastPublishedActiveDescendantId: null,
			isSubscribedToKeyChannel: false,
			// Frames of the two measurements of the scroll area: both callbacks reach for the markup of the
			// layer, so an unmount has to take them with it.
			messageAreaFrameId: null,
			scrollFrameId: null,
			// `KeepAlive` brings the node back with the scroll at the top; this is where it was left.
			lastScrollTop: 0,
		};
	},
	data(): SearchResultsData
	{
		return {
			// Both counts stay null until their block reports one: null means "not decided yet" and never
			// "found nothing", so a query in flight neither hides a block nor shows the empty state.
			chatResultCount: null,
			messageResultCount: null,
			isChatsExpanded: false,
			// The switcher stands in the header of the messages section, and the header belongs to the layer,
			// so the sort it shows is held here and handed to the block that searches by it.
			messageSort: MessageSearchSortType.relevance,
			// The state of ERR-009 as the block published it. The panel that shows it carries the retry, and
			// a control may not live inside the listbox, so the panel is drawn here and not by the block.
			messageError: null,
			// Contribution of each block to the traversal order, published by the block itself. Joined here
			// top to bottom of the markup, and that join is the whole order the single cursor walks.
			chatsOrder: [],
			messagesOrder: [],
			// Mirror of the position of the cursor and the visibility of its mark: the controller stays out
			// of the reactive state, and the mark is only shown once the user is known to be on the keyboard.
			activeNavIndex: null,
			isCursorVisible: false,
		};
	},
	computed: {
		isMessageSearchAvailable(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.messageSearchAvailable);
		},
		preparedQuery(): string
		{
			return this.query.trim();
		},
		// Three states of the screen: an empty query leaves the layer transparent, any typed query turns the
		// composite mode on - that is what collapses the chats to five rows. The messages section waits for
		// the threshold below on top of it.
		isCompositeMode(): boolean
		{
			return this.isMessageSearchAvailable && this.searchMode && this.preparedQuery.length > 0;
		},
		isChatsBlockVisible(): boolean
		{
			return !this.isCompositeMode || this.chatResultCount !== 0;
		},
		isChatsHeaderVisible(): boolean
		{
			return this.isCompositeMode && this.isChatsBlockVisible;
		},
		isShowMoreVisible(): boolean
		{
			const foundChats = this.chatResultCount ?? 0;

			return this.isChatsHeaderVisible && !this.isChatsExpanded && foundChats > COLLAPSED_CHATS_LIMIT;
		},
		// SC-003: the message search is a live search from the threshold up, so below it the section does
		// not exist at all - neither the block that would ask the server nor the header standing over it.
		// The chats block keeps answering from the first character, and that difference is deliberate.
		isMessagesBlockVisible(): boolean
		{
			return this.isCompositeMode && getQueryLength(this.preparedQuery) >= getMessageSearchMinSize();
		},
		// The header of the messages section stands outside the listbox, so its visibility is decided here
		// from the published count and not inside the block: AC-009 again, only an arrived empty answer
		// takes the section off the screen, and a count of `null` is an answer nobody has given yet.
		isMessagesHeaderVisible(): boolean
		{
			return this.isMessagesBlockVisible && this.messageResultCount !== 0;
		},
		isEmptyStateVisible(): boolean
		{
			// The chats block has answered and found nothing, and the messages section either answered the
			// same or is not on the screen at all: below the threshold it asks the server nothing, so it
			// takes no part in the result and the count left from a longer query is never read here. A
			// count of `null` is an answer nobody has given yet, so a query in flight shows no empty state.
			return this.isCompositeMode
				&& this.chatResultCount === 0
				&& (!this.isMessagesBlockVisible || this.messageResultCount === 0)
			;
		},
		visibleItemsLimit(): number | null
		{
			return this.isCompositeMode && !this.isChatsExpanded ? COLLAPSED_CHATS_LIMIT : null;
		},
		// Outside the composite mode the chat search keeps every mechanism of its own - the scroll, the empty
		// state and the limit of the rows - so the screen stays literally today's one.
		isTransparentMode(): boolean
		{
			return !this.isCompositeMode;
		},
		chatsGroupTitleId(): string | null
		{
			if (!this.isChatsHeaderVisible || !Type.isStringFilled(this.searchAreaId))
			{
				return null;
			}

			return getSearchGroupTitleId(this.searchAreaId, CHATS_GROUP_ID);
		},
		chatsSectionHeadNavIndex(): number | null
		{
			// Scrolling up to the first row of the chats aims at the title standing above it and not at the
			// row itself, the same way the title of the recent section works today.
			return this.withKeyboardNavigation ? CHATS_NAV_INDEX_BASE : null;
		},
		messagesGroupTitleId(): string | null
		{
			if (!this.isMessagesHeaderVisible || !Type.isStringFilled(this.searchAreaId))
			{
				return null;
			}

			return getSearchGroupTitleId(this.searchAreaId, MESSAGES_GROUP_ID);
		},
		messagesSectionHeadNavIndex(): number | null
		{
			return this.withKeyboardNavigation ? this.messagesNavIndexBase : null;
		},
		withAriaNavigation(): boolean
		{
			return this.withKeyboardNavigation && Type.isStringFilled(this.searchAreaId);
		},
		// In the composite mode the cursor over both blocks is one, and it is this layer's: a second cursor
		// in the chat search would make one Enter open a chat and a message at once.
		withOwnNavigation(): boolean
		{
			return this.isCompositeMode && this.withKeyboardNavigation;
		},
		// One listbox per search area, and in the composite mode it is the layer's: the input resolves
		// `aria-controls` and `aria-activedescendant` against exactly one node.
		withOwnListbox(): boolean
		{
			return this.isCompositeMode && this.withAriaNavigation;
		},
		listboxId(): string | null
		{
			return this.withOwnListbox ? getSearchListboxId(this.searchAreaId as string) : null;
		},
		messagesNavIndexBase(): number
		{
			return CHATS_NAV_INDEX_BASE + this.chatsOrder.length;
		},
		// The head of the order is the chats block, exactly as on the screen; the rows of the messages
		// stand behind them and are walked as ordinary rows of the same column.
		navigationOrder(): NavigationDescriptor[]
		{
			return [...this.chatsOrder, ...this.messagesOrder];
		},
		// The single lever of the keyboard mode: the order and the cursor do not depend on it, only the mark
		// drawn on a row of either block does.
		highlightedNavIndex(): number | null
		{
			return this.isCursorVisible ? this.activeNavIndex : null;
		},
		activeDescendantId(): string | null
		{
			if (!this.withOwnListbox || this.highlightedNavIndex === null)
			{
				return null;
			}

			const activeDescriptor = this.navigationOrder[this.highlightedNavIndex];
			if (!activeDescriptor)
			{
				return null;
			}

			return getSearchOptionId(
				this.searchAreaId as string,
				this.highlightedNavIndex,
				activeDescriptor.dialogId,
			);
		},
		resultsTestId(): string | null
		{
			// In the composite mode the whole results are the layer, so the mark moves here; the chat search
			// drops it by `withOwnScroll: false` and the screen keeps exactly one such node.
			return this.isCompositeMode ? 'im-search-results' : null;
		},
		messageBlockProps(): MessageBlockProps
		{
			return {
				query: this.preparedQuery,
				// The ids of the options are resolved against the listbox of this layer, so the block is only
				// told the area while that listbox is the layer's.
				searchAreaId: this.withOwnListbox ? this.searchAreaId : null,
				navIndexBase: this.messagesNavIndexBase,
				activeNavIndex: this.activeNavIndex,
				isCursorVisible: this.isCursorVisible,
				openLayout: this.openLayout,
			};
		},
	},
	watch: {
		preparedQuery()
		{
			this.isChatsExpanded = false;
			// The count of the query that ended answers nothing about the one that starts, and a stale zero
			// would hide rows the blocks keep in the traversal order.
			this.chatResultCount = null;
			// A new query is a new walk: the cursor starts over from the anchor of the rebuilt order.
			this.resetNavigationCursor();
		},
		// Nothing of a visit into the composite mode is carried over into the next one: the section opens on
		// the default sort, and a count of the visit that ended is not read as an answer to the next query.
		isCompositeMode(newValue: boolean)
		{
			if (!newValue)
			{
				this.messageSort = MessageSearchSortType.relevance;
				this.chatResultCount = null;
			}
		},
		// A block taken off the screen publishes nothing more, and everything it published last stays here:
		// a count would keep the header up, an order would point the walk at rows nobody renders, and the
		// refusal panel would offer a retry to a block that is gone.
		isMessagesBlockVisible(isVisible: boolean)
		{
			if (!isVisible)
			{
				this.messageResultCount = null;
				this.messagesOrder = [];
				this.messageError = null;
			}
		},
		// The panel of the refusal appears next to a field that keeps the focus, so nothing about the screen
		// tells a screen reader that the rows are gone and why. Assertive on purpose: the announcement
		// answers the query the user is still typing, and a polite one would wait behind it.
		messageError(errorCode: string | null)
		{
			if (errorCode === null)
			{
				return;
			}

			LiveAnnouncer.announce(this.loc('IM_SEARCH_RESULTS_ERROR_TITLE'), 'assertive');
		},
		searchMode(newValue: boolean)
		{
			if (!newValue)
			{
				this.isChatsExpanded = false;
				// The mark is dropped exactly here: the next entry may well be a mouse one, and it must not
				// find the mark left on from this visit.
				this.isCursorVisible = false;
			}
		},
		navigationOrder()
		{
			// Same query, new data (an answer of either block merged in): the cursor holds on to its own row
			// instead of jumping back to the top, and an index of a stale answer never points past the order.
			this.updateNavigationOrder();
		},
		activeDescendantId(activeDescendantId: string | null)
		{
			this.publishActiveDescendant(activeDescendantId);
		},
		// The composite mode turns on with the first character of the query and off when it is cleared, and
		// the ownership of the cursor moves with it.
		withOwnNavigation()
		{
			this.applyNavigationOwnership();
		},
	},
	created(): void
	{
		this.applyNavigationOwnership();
	},
	// A portion that arrived while `KeepAlive` held the node detached has not been measured yet.
	activated(): void
	{
		this.restoreScrollTop();
		this.measureMessageArea();
	},
	beforeUnmount(): void
	{
		this.cancelMessageAreaFrame();
		this.cancelScrollFrame();
		this.unsubscribeFromKeyChannel();
		this.publishActiveDescendant(null);
	},
	methods: {
		// Takes the cursor and the key channel from the chat search, or gives them back. Called on creation
		// and on every change of the ownership, so the layer is never left subscribed outside its mode.
		applyNavigationOwnership(): void
		{
			if (!this.withOwnNavigation)
			{
				this.unsubscribeFromKeyChannel();
				this.publishActiveDescendant(null);
				this.navigationCursor = null;
				this.activeNavIndex = null;
				this.isCursorVisible = false;

				return;
			}

			this.navigationCursor ??= new SearchNavigationController();
			this.subscribeToKeyChannel();
			this.resetNavigationCursor();
		},
		subscribeToKeyChannel(): void
		{
			if (this.isSubscribedToKeyChannel)
			{
				return;
			}

			this.isSubscribedToKeyChannel = true;
			this.getEmitter().subscribe(EventType.search.keyDown, this.onSearchKeyDown);
			this.getEmitter().subscribe(EventType.search.inputBlur, this.onSearchInputBlur);
		},
		unsubscribeFromKeyChannel(): void
		{
			if (!this.isSubscribedToKeyChannel)
			{
				return;
			}

			this.isSubscribedToKeyChannel = false;
			// A layer that no longer answers for the keys of this area answers for its holds no more either:
			// the walk one of them was made for has nobody left to resume it.
			consumeCursorHoldOnOpen(this.searchAreaId);
			this.getEmitter().unsubscribe(EventType.search.keyDown, this.onSearchKeyDown);
			this.getEmitter().unsubscribe(EventType.search.inputBlur, this.onSearchInputBlur);
		},
		onChatsNavigationOrder(order: NavigationDescriptor[]): void
		{
			this.chatsOrder = order;
		},
		onMessagesNavigationOrder(order: NavigationDescriptor[]): void
		{
			this.messagesOrder = order;
		},
		onSearchKeyDown(event: BaseEvent): void
		{
			const { keyboardEvent, searchAreaId } = event.getData();

			if (!isOwnSearchArea(searchAreaId, this.searchAreaId))
			{
				return;
			}

			// A key arriving from the field is proof that the field still holds the focus: whatever row was
			// opened before it took no focus away, and the next loss of it is the user's own move.
			consumeCursorHoldOnOpen(this.searchAreaId);

			// Empty results: there is nothing to navigate, so the keystroke stays with the input.
			if (this.navigationOrder.length === 0)
			{
				return;
			}

			const isCursorShown = isCursorShownByKey(keyboardEvent, this.isCursorVisible);
			const isCursorMoved = !isCursorShown && this.moveCursorByKey(keyboardEvent);
			const isItemOpened = this.openActiveItemByKey(keyboardEvent);

			// The keystroke spent on showing the mark is taken from the caret all the same: it was answered
			// here, and left to the input it would walk the caret through the query nobody asked it to walk.
			if (isCursorShown || isCursorMoved || isItemOpened)
			{
				keyboardEvent.preventDefault();
			}

			if (isCursorShown || isCursorMoved)
			{
				this.isCursorVisible = true;
				this.scrollToActiveNavIndex();
			}
		},
		// The keys of the walk reach the results through the input, so a cursor whose input no longer holds
		// the focus cannot be moved by any of them: its mark would point at a row nobody can operate.
		onSearchInputBlur(event: BaseEvent): void
		{
			if (!isOwnSearchArea(event.getData().searchAreaId, this.searchAreaId))
			{
				return;
			}

			this.isCursorVisible = false;

			// Unless the focus was sent away by a row these results opened themselves. That is not the user
			// leaving the field, and the walk it interrupted is resumed rather than started over: the mark
			// still goes, but the position waits on the row it stood on for the focus to come back.
			if (consumeCursorHoldOnOpen(this.searchAreaId))
			{
				return;
			}

			this.resetNavigationCursor();
		},
		moveCursorByKey(keyboardEvent: KeyboardEvent): boolean
		{
			// No carousel in the composite mode: it is shown on an empty query alone, and the composite mode
			// starts with the first character. So the horizontal arrows stay with the caret here.
			const cursor = this.navigationCursor;
			const moveCursor = findCursorMove(keyboardEvent);
			if (!cursor || !moveCursor)
			{
				return false;
			}

			moveCursor(cursor);
			this.syncActiveNavIndex();

			return true;
		},
		// The row is opened by the block that owns it: that is what keeps the analytics of the chat search
		// and the focus it hands over to the search, and the message rows out of both.
		openActiveItemByKey(keyboardEvent: KeyboardEvent): boolean
		{
			// Enter is matched loosely on purpose: Alt+Enter is the existing "open the item, keep the search
			// open" of the chat search, and an exact match would lose it.
			if (!Utils.key.isCombination(keyboardEvent, 'Enter'))
			{
				return false;
			}

			const navIndex = this.navigationCursor?.getActiveIndex() ?? null;
			if (navIndex === null)
			{
				return false;
			}

			if (navIndex < this.messagesNavIndexBase)
			{
				const chatSearch = this.$refs['chat-search'] as {
					openItemByNavIndex: (navIndex: number, keyboardEvent: KeyboardEvent) => void,
				} | null;
				chatSearch?.openItemByNavIndex(navIndex, keyboardEvent);
			}
			else
			{
				const messageBlock = this.$refs['message-block'] as {
					openItemByNavIndex: (navIndex: number) => void,
				} | null;
				messageBlock?.openItemByNavIndex(navIndex);
				// A row of the messages never closes the search, and the chat it opens takes the focus with
				// its own message input. That loss of the focus is this opening's doing, so the walk survives
				// it. The index comes from the cursor of this very layer, so a row is always there to open.
				armCursorHoldOnOpen(this.searchAreaId);
			}

			return true;
		},
		updateNavigationOrder(): void
		{
			this.changeCursorPosition(() => this.navigationCursor?.setOrder(this.navigationOrder));
		},
		resetNavigationCursor(): void
		{
			this.changeCursorPosition(() => {
				// reset() takes no arguments and works over the current order, so the order is set first.
				this.navigationCursor?.setOrder(this.navigationOrder);
				this.navigationCursor?.reset();
			});
		},
		// Every move of the cursor that no keystroke asked for: the results were rebuilt under it, or the walk
		// started over on a new query. The scroll position outlives both, so the row the cursor lands on has
		// to be brought back into view - otherwise the mark, and with it the target of Enter, stands where
		// the user cannot see it. A position that did not change asks for nothing.
		changeCursorPosition(moveCursor: () => void): void
		{
			if (!this.navigationCursor)
			{
				return;
			}

			const previousNavIndex = this.activeNavIndex;

			moveCursor();
			this.syncActiveNavIndex();

			if (this.isCursorVisible && this.activeNavIndex !== previousNavIndex)
			{
				// This runs on the markup the new order is about to replace: the row is only there to be
				// measured once that order is rendered.
				void this.$nextTick(() => this.scrollToActiveNavIndex());
			}
		},
		syncActiveNavIndex(): void
		{
			this.activeNavIndex = this.navigationCursor?.getActiveIndex() ?? null;
		},
		scrollToActiveNavIndex(): void
		{
			this.onActiveNavIndexChanged(this.activeNavIndex);
		},
		publishActiveDescendant(activeDescendantId: string | null): void
		{
			if (!this.withAriaNavigation || this.lastPublishedActiveDescendantId === activeDescendantId)
			{
				return;
			}

			this.lastPublishedActiveDescendantId = activeDescendantId;
			this.getEmitter().emit(EventType.search.activeDescendantChanged, {
				searchAreaId: this.searchAreaId,
				activeDescendantId,
			});
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		onChatResultCount(count: number | null)
		{
			this.chatResultCount = count;
		},
		async onMessageResultCount(count: number | null): Promise<void>
		{
			this.messageResultCount = count;

			await this.$nextTick();
			this.measureMessageArea();
		},
		measureMessageArea(): void
		{
			if (this.loadNextMessagePageIfAreaNotFilled())
			{
				return;
			}

			// Rows not laid out yet read as a filled area, so the frame after the layout measures it again.
			this.cancelMessageAreaFrame();
			this.messageAreaFrameId = requestAnimationFrame(() => {
				this.messageAreaFrameId = null;
				this.loadNextMessagePageIfAreaNotFilled();
			});
		},
		// A portion that does not fill the area gets no scroll event to page on, and it may well be a
		// short one: the server filters a portion by access rights after it was cut to size.
		loadNextMessagePageIfAreaNotFilled(): boolean
		{
			const container = this.$refs.container as HTMLElement | undefined;
			// A node `KeepAlive` took out of the document measures zero and would always read as unfilled.
			if (!container?.isConnected || container.scrollHeight > container.clientHeight)
			{
				return false;
			}

			this.loadNextMessagePage();

			return true;
		},
		cancelMessageAreaFrame(): void
		{
			if (this.messageAreaFrameId === null)
			{
				return;
			}

			cancelAnimationFrame(this.messageAreaFrameId);
			this.messageAreaFrameId = null;
		},
		cancelScrollFrame(): void
		{
			if (this.scrollFrameId === null)
			{
				return;
			}

			cancelAnimationFrame(this.scrollFrameId);
			this.scrollFrameId = null;
		},
		onActiveNavIndexChanged(navIndex: number | null)
		{
			scrollToActiveItem(this.$refs.container as HTMLElement, navIndex);
		},
		onScroll(event: Event)
		{
			// The scroll belongs to the layer here, so the own handler of the chat search never fires and
			// the menu of its row would hang over the moving list.
			const chatSearch = this.$refs['chat-search'] as { closeContextMenu: () => void } | null;
			chatSearch?.closeContextMenu();

			if (this.scrollFrameId !== null)
			{
				return;
			}

			const target = event.target as HTMLElement;
			// The scroll fires far more often than the browser draws, and every read of the geometry in the
			// handler itself forces a reflow: the threshold is counted once a frame instead.
			this.scrollFrameId = requestAnimationFrame(() => {
				this.scrollFrameId = null;
				// A node `KeepAlive` took out of the document measures zero and would reset the position.
				if (!target.isConnected)
				{
					return;
				}

				const { scrollTop, clientHeight, scrollHeight } = target;
				this.lastScrollTop = scrollTop;
				const isAtThreshold = scrollTop + clientHeight >= scrollHeight - clientHeight;
				if (isAtThreshold)
				{
					this.loadNextMessagePage();
				}
			});
		},
		// The position is remembered by the scroll frame: in `deactivated` the subtree is already detached.
		restoreScrollTop(): void
		{
			const container = this.$refs.container as HTMLElement | undefined;
			if (!container?.isConnected || this.lastScrollTop <= 0)
			{
				return;
			}

			container.scrollTop = this.lastScrollTop;
		},
		loadNextMessagePage()
		{
			// The block guards the request itself: one portion in flight at a time, and nothing after the
			// output has ended.
			const messageBlock = this.$refs['message-block'] as { loadNextPage: () => void } | null;
			messageBlock?.loadNextPage();
		},
		onExpandChats()
		{
			this.isChatsExpanded = true;
		},
		onMessageSortChange(sort: MessageSearchSort)
		{
			this.messageSort = sort;
		},
		onMessageErrorCode(errorCode: string | null)
		{
			this.messageError = errorCode;
		},
		// The portion that failed is the block's, so the button of the panel asks the block to repeat it: the
		// offset, the query and the collected rows are all still there and none of them crosses back here.
		onMessageRetry()
		{
			const messageBlock = this.$refs['message-block'] as { retry: () => void } | null;
			messageBlock?.retry();
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			ref="container"
			class="bx-im-search-results__container"
			:class="{ '--composite': isCompositeMode, '--message-error': messageError !== null }"
			:data-testid="resultsTestId"
			@scroll="onScroll"
		>
			<div v-if="isChatsHeaderVisible" class="bx-im-search-results__header --chats">
				<TextSm
					:id="chatsGroupTitleId"
					:data-nav-section-head="chatsSectionHeadNavIndex"
					className="bx-im-search-results__title"
					data-testid="im-search-results-chats-title"
				>
					{{ loc('IM_SEARCH_SECTION_USERS_AND_CHATS') }}
				</TextSm>
				<UiButton
					v-if="isShowMoreVisible"
					:text="loc('IM_SEARCH_RESULTS_SHOW_MORE')"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.PLAIN_ACCENT"
					:dataset="{ testid: 'im-search-results-chats-show-more' }"
					@click="onExpandChats"
				/>
			</div>
			<div v-if="isMessagesHeaderVisible" class="bx-im-search-results__header --messages">
				<TextSm
					:id="messagesGroupTitleId"
					:data-nav-section-head="messagesSectionHeadNavIndex"
					className="bx-im-search-results__title"
					data-testid="im-search-results-messages-title"
				>
					{{ loc('IM_SEARCH_RESULTS_MESSAGES_TITLE') }}
				</TextSm>
				<SortSwitcher
					:sort="messageSort"
					:groupTitleId="messagesGroupTitleId"
					@update:sort="onMessageSortChange"
				/>
			</div>
			<div
				class="bx-im-search-results__listbox"
				:id="listboxId"
				:role="withOwnListbox ? 'listbox' : null"
				:aria-label="withOwnListbox ? loc('IM_SEARCH_RESULTS_ARIA') : null"
				data-testid="im-search-results-listbox"
			>
				<div
					v-show="isChatsBlockVisible"
					class="bx-im-search-results__block --chats"
					data-testid="im-search-results-chats-block"
				>
					<RecentSearch
						ref="chat-search"
						:query="query"
						:searchMode="searchMode"
						:showUsersCarousel="showUsersCarousel"
						:withKeyboardNavigation="withKeyboardNavigation"
						:searchAreaId="searchAreaId"
						:recentSectionType="recentSectionType"
						:parentChatId="parentChatId"
						:folderId="folderId"
						:additionalSearchParams="additionalSearchParams"
						:visibleItemsLimit="visibleItemsLimit"
						:withOwnScroll="isTransparentMode"
						:withOwnEmptyState="isTransparentMode"
						:withOwnListbox="!withOwnListbox"
						:withOwnNavigation="!withOwnNavigation"
						:activeNavIndex="activeNavIndex"
						:isCursorVisible="isCursorVisible"
						:groupTitleId="chatsGroupTitleId"
						@loading="$emit('loading', $event)"
						@openItem="$emit('openItem', $event)"
						@closeSearch="$emit('closeSearch')"
						@resultCount="onChatResultCount"
						@activeNavIndexChanged="onActiveNavIndexChanged"
						@navigationOrder="onChatsNavigationOrder"
					/>
				</div>
				<MessageBlock
					v-if="isMessagesBlockVisible"
					ref="message-block"
					v-bind="messageBlockProps"
					:sort="messageSort"
					:groupTitleId="messagesGroupTitleId"
					@resultCount="onMessageResultCount"
					@navigationOrder="onMessagesNavigationOrder"
					@errorCode="onMessageErrorCode"
				/>
			</div>
			<div v-if="messageError" class="bx-im-search-results__error-panel">
				<MessageError @retry="onMessageRetry"/>
			</div>
			<BaseEmptyState
				v-if="isEmptyStateVisible"
				class="bx-im-search-results__empty-state"
				:title="loc('IM_SEARCH_RESULTS_EMPTY_TITLE')"
				:subtitle="loc('IM_SEARCH_RESULTS_EMPTY_DESCRIPTION')"
				data-testid="im-search-empty-state"
			/>
		</div>
	`,
});
