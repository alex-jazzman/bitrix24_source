import { Event, Loc, Runtime } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { PopupManager } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { defineAsyncComponent } from 'ui.vue3';

import { PullStatus } from 'pull.vue3.status';

import { Core } from 'im.v2.application.core';
import { GuestNamePopup } from 'im.v2.component.elements.guest-name-popup';
import { ForwardPopup } from 'im.v2.component.entity-selector';
import { getDateGroupTitleElement, MessageList } from 'im.v2.component.message-list';
import {
	DialogBlockType as BlockType,
	EventType,
	PopupType,
	DialogScrollThreshold,
	UserRole,
	ActionByRole,
	AnchorType,
	type ScrollToBottomEvent,
} from 'im.v2.const';
import { GuestManager } from 'im.v2.lib.guest';
import { Analytics, MessagePinType } from 'im.v2.lib.analytics';
import { CallManager } from 'im.v2.lib.call';
import { ThreadManager } from 'im.v2.lib.channel';
import { LayoutManager } from 'im.v2.lib.layout';
import { Logger } from 'im.v2.lib.logger';
import { MessageMenuManager } from 'im.v2.lib.menu';
import { Notifier } from 'im.v2.lib.notifier';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelMessage, type ImModelChat, type ImModelLayout, type ImModelPersonalPin } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';
import { MessageService } from 'im.v2.provider.service.message';
import type { CalendarDay } from 'im.v2.provider.service.date-navigation';

import { AnchorService } from './classes/anchor-service';
import { DateNavigationManager } from './classes/date-navigation-manager';
import { HighlightManager } from './classes/highlight-manager';
import { PullWatchManager } from './classes/pull-watch-manager';
import { ScrollManager } from './classes/scroll-manager';
import { ScrollPinController, ScrollPinRegion, consumePendingAnchor } from './classes/scroll-pin-controller';
import { isScrollPinApplicable } from './classes/scroll-pin-policy';
import { VisibleMessagesManager } from './classes/visible-messages-manager';
import { FloatButtons } from './components/float-buttons';
import { PinnedMessages } from './components/pinned/pinned-messages';
import { QuoteButton } from './components/quote-button';
import { findUniqueNumbers } from './helpers/find-unique-numbers';
import { sequentialize } from './helpers/sequentialize';

import './css/chat-dialog.css';
import './css/float-button.css';

const MessageAudiencePopup = defineAsyncComponent(() => {
	return Runtime.loadExtension('im.v2.component.elements.message-audience-popup')
		.then(({ MessageAudiencePopup: PopupComponent }) => PopupComponent);
});

export { ScrollManager } from './classes/scroll-manager';
export { PinnedMessages } from './components/pinned/pinned-messages';
export { FloatButton, FloatButtonIcon, FloatButtonColor } from './components/float-button';

type GoToMessageContextParams = {
	position?: string,
	// lights up the group of the day instead of the message: two lights read as two jumps
	highlightDate?: boolean,
};

// @vue/component
export const ChatDialog = {
	name: 'ChatDialog',
	components: {
		MessageList,
		PinnedMessages,
		QuoteButton,
		FloatButtons,
		PullStatus,
		ForwardPopup,
		GuestNamePopup,
		MessageAudiencePopup,
	},
	props: {
		dialogId: {
			type: String,
			default: '',
		},
		saveScrollOnExit: {
			type: Boolean,
			default: true,
		},
		reloadOnExit: {
			type: Boolean,
			default: true,
		},
		clearOnExit: {
			type: Boolean,
			default: false,
		},
		directForward: {
			type: Boolean,
			default: false,
		},
	},
	data(): Object
	{
		return {
			forwardPopup: {
				show: false,
				messagesIds: [],
			},
			messageAudiencePopup: {
				show: false,
				messageId: 0,
				bindElement: null,
			},
			contextMode: {
				active: false,
				messageIsLoaded: false,
			},
			isScrolledUp: false,
			lastScrollContentHeight: 0,
			windowFocused: false,
			showQuoteButton: false,
			isJumpingToAnchor: false,
			messagesToRead: new Set(),
			containerHeight: 0,
			quoteButtonPosition: {},
			shouldShowGuestNamePopup: false,
			scrollPinEnabled: false,
			scrollPinSpacerHeight: 0,
			scrollPinSpacerAnimated: false,
			scrollPinMessageStyles: {},
		};
	},
	computed:
	{
		layout(): ImModelLayout
		{
			return this.$store.getters['application/getLayout'];
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		isChatOpenedInWidget(): boolean
		{
			return this.$store.getters['copilot/isChatOpenedInWidget'](this.dialogId);
		},
		shouldForwardDirectly(): boolean
		{
			return this.directForward || this.isChatOpenedInWidget;
		},
		dialogInited(): boolean
		{
			return this.dialog.inited;
		},
		messageCollection(): ImModelMessage[]
		{
			return this.$store.getters['messages/getByChatId'](this.dialog.chatId);
		},
		scrollPinMessageCollection(): ImModelMessage[]
		{
			if (!this.scrollPinEnabled)
			{
				return [];
			}

			return this.$store.getters['messages/getByChatId'](this.dialog.chatId);
		},
		pinnedMessages(): ImModelMessage[]
		{
			return this.$store.getters['messages/pin/getPinned'](this.dialog.chatId);
		},
		personalPinnedMessages(): ImModelMessage[]
		{
			const personalPins: ImModelPersonalPin[] = this.$store.getters['messages/pin/getPersonalPinned'](
				this.dialog.chatId,
			);

			return personalPins.map((pin: ImModelPersonalPin) => this.$store.getters['messages/getById'](pin.messageId));
		},
		hasPinnedMessages(): boolean
		{
			return this.pinnedMessages.length > 0 || this.personalPinnedMessages.length > 0;
		},
		chatCounter(): number
		{
			return this.$store.getters['counters/getCounterByChatId'](this.dialog.chatId);
		},
		isOpened(): boolean
		{
			const openedDialogId = this.$store.getters['application/getLayout'].entityId;

			return this.dialogId === openedDialogId;
		},
		isGuest(): boolean
		{
			return this.dialog.role === UserRole.guest;
		},
		isCurrentUserGuest(): boolean
		{
			return this.$store.getters['users/isGuest'](Core.getUserId());
		},
		debouncedScrollHandler(): Function
		{
			const SCROLLING_DEBOUNCE_DELAY = 100;

			return Runtime.debounce(this.getScrollManager().onScroll, SCROLLING_DEBOUNCE_DELAY, this.getScrollManager());
		},
		debouncedReadHandler(): Function
		{
			const READING_DEBOUNCE_DELAY = 50;

			return Runtime.debounce(this.readQueuedMessages, READING_DEBOUNCE_DELAY, this);
		},
		sequentiallyHighlightMessageHandler(): Function
		{
			return sequentialize(this.highlightMessage, 300, this);
		},
		showScrollButton(): boolean
		{
			return this.isScrolledUp || this.dialog.hasNextPage;
		},
		anchorMessages(): number[]
		{
			return this.$store.getters['messages/anchors/getChatMessageIdsWithAnchors'](this.dialog.chatId);
		},
		hasCommentsOnTop(): boolean
		{
			return this.$store.getters['messages/comments/areOpenedForChannel'](this.dialogId);
		},
	},
	watch:
	{
		anchorMessages(newValue: number[], oldValue: number[])
		{
			const newMessageIdsWithAnchor = findUniqueNumbers(newValue, oldValue);
			const visibleMessageIds = this.getVisibleMessagesManager().getVisibleMessages();

			newMessageIdsWithAnchor.forEach((messageId) => {
				if (visibleMessageIds.includes(messageId))
				{
					this.getAnchorService().debouncedReadMessageAnchors(messageId);
				}
			});
		},
		scrollPinMessageCollection(messages: ImModelMessage[])
		{
			const pending = consumePendingAnchor(this.dialogId, messages);
			if (!pending)
			{
				return;
			}

			this.getScrollPinController().pinFromStart(pending.messageId);
		},
		dialogInited(newValue: boolean, oldValue: boolean)
		{
			if (!newValue || oldValue)
			{
				return;
			}
			// first opening
			this.getPullWatchManager().subscribe();
			this.onChatInited();
		},
		hasCommentsOnTop: {
			handler(newValue: boolean)
			{
				const commentsWereClosed = newValue === false;
				if (!commentsWereClosed)
				{
					return;
				}

				this.readVisibleMessages();
			},
			flush: 'post',
		},
	},
	created()
	{
		Logger.warn('Dialog: Chat created', this.dialogId);
		// kept out of the reactive state: nothing renders from it
		this.highlightManager = new HighlightManager();
		this.dateNavigationManager = new DateNavigationManager((messageId) => {
			return this.goToMessageContext(messageId, { highlightDate: true });
		});
		this.initContextMode();
	},
	async mounted()
	{
		await this.$nextTick();
		this.containerHeight = this.$refs.container.clientHeight;

		this.shouldShowGuestNamePopup = GuestManager.getInstance().getGuestNamePopupState();
		this.getScrollManager().setContainer(this.getContainer());
		this.getScrollManager().observeResize();
		if (isScrollPinApplicable(this.dialogId))
		{
			this.scrollPinEnabled = true;
			this.getScrollPinController().attach();
			this.getScrollManager().setScrollPinHooks({
				getSpacerHeight: () => this.scrollPinController?.getSpacerHeight() ?? 0,
				isPinActive: () => this.scrollPinController?.isActive() ?? false,
				onContainerHeightChange: () => this.scrollPinController?.onHeightChange(ScrollPinRegion.container),
			});
		}
		if (this.dialogInited)
		{
			// second+ opening
			this.getPullWatchManager().subscribe();
			this.onChatInited();
		}
		// there are P&P messages
		else if (!this.dialogInited && this.messageCollection.length > 0)
		{
			this.scrollOnStart();
		}

		this.windowFocused = document.hasFocus();

		this.subscribeToEvents();
	},
	beforeUnmount()
	{
		this.highlightManager.clear();
		this.unsubscribeFromEvents();
		this.getScrollManager().destroy();
		if (this.dialogInited)
		{
			this.saveScrollPosition();
			void this.handleMessagesOnExit();
		}
		// destroy the pin controller after saving: saveScrollPosition() reads its active
		// state, and destroy() would reset it
		this.scrollPinController?.destroy();
		this.getPullWatchManager().unsubscribe();
		this.closeDialogPopups();
		this.forwardPopup.show = false;
		this.onCloseMessageAudiencePopup();
		this.readAllAnchors();

		this.getEmitter().emit(EventType.dialog.onCloseChat, { dialogId: this.dialogId });
	},
	methods:
	{
		async scrollOnStart(): void
		{
			await this.$nextTick();

			const positionBeforeStartScroll = this.getContainer()?.scrollTop ?? 0;
			this.applyStartScroll();
			// the feed holds the position the start scroll chose until the user moves it away, so a
			// container shrinking in the same frame does not drag it off the New messages mark
			this.getScrollManager().markStartScrollPosition(positionBeforeStartScroll);
		},
		applyStartScroll(): void
		{
			// A question sent before the draft empty state mounted starts the spacer-rise animation.
			if (this.scrollPinEnabled)
			{
				const pending = consumePendingAnchor(
					this.dialogId,
					this.messageCollection,
				);
				if (pending)
				{
					this.getScrollPinController().pinFromStart(pending.messageId);

					return;
				}
			}

			// we loaded chat with context
			if (this.contextMode.active && this.contextMode.messageIsLoaded)
			{
				this.getScrollManager().scrollToMessage(this.layout.contextId);
				void this.$nextTick(() => {
					this.highlightMessage(this.layout.contextId);
				});

				return;
			}

			// chat was loaded before
			if (this.contextMode.active && !this.contextMode.messageIsLoaded)
			{
				this.goToMessageContext(this.layout.contextId);

				return;
			}

			// marked message
			if (this.dialog.markedId)
			{
				this.getScrollManager().scrollToMessage(BlockType.newMessages);

				return;
			}

			// saved position
			if (this.dialog.savedPositionMessageId && !this.isGuest)
			{
				Logger.warn('Dialog: saved scroll position, scrolling to', this.dialog.savedPositionMessageId);
				this.getScrollManager().scrollToMessage(this.dialog.savedPositionMessageId, { withDateOffset: false });

				return;
			}

			const lastReadId = this.$store.getters['chats/getLastReadId'](this.dialogId);
			const isLastMessageId = lastReadId === this.dialog.lastMessageId;
			// unread messages and read messages before them
			if (lastReadId > 0 && !isLastMessageId)
			{
				Logger.warn('Dialog: scroll to "New messages" mark, lastReadId -', lastReadId, 'lastMessageId', this.dialog.lastMessageId);
				this.getScrollManager().scrollToMessage(BlockType.newMessages);

				return;
			}

			// new chat, unread messages without read messages before them
			const hasUnread = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
			if (lastReadId === 0 || hasUnread)
			{
				this.getScrollManager().setStartScrollNeeded(false);
				Logger.warn('Dialog: dont scroll, hasUnread -', hasUnread, 'lastReadId', lastReadId);

				return;
			}

			// no unread messages
			this.getScrollManager().scrollToBottom();
		},
		showLoadingBar(): void
		{
			this.getEmitter().emit(EventType.dialog.showLoadingBar, { dialogId: this.dialogId });
		},
		hideLoadingBar(): void
		{
			this.getEmitter().emit(EventType.dialog.hideLoadingBar, { dialogId: this.dialogId });
		},
		async goToMessageContext(messageId: number, params: GoToMessageContextParams = {}): Promise
		{
			// an explicit navigation cancels the pin before its own scroll; the spacer stays
			// frozen so the content bottom holds until the next send
			this.scrollPinController?.freeze();

			// a running animated scroll would keep carrying the list to the target of the previous jump
			this.getScrollManager().cancelAnimatedScroll();

			const { position = ScrollManager.scrollPosition.messageTop, highlightDate } = params;
			const hasMessage = this.$store.getters['messages/hasMessage']({
				chatId: this.dialog.chatId,
				messageId,
			});
			if (hasMessage)
			{
				Logger.warn('Dialog: we have this message, scrolling to it', messageId);

				await this.getScrollManager().animatedScrollToMessage(messageId, { position });
				this.applyHighlight(messageId, highlightDate);

				return;
			}

			this.showLoadingBar();
			try
			{
				await this.getMessageService().loadContext(messageId);
				await this.$nextTick();
			}
			finally
			{
				this.hideLoadingBar();
			}

			this.getScrollManager().scrollToMessage(messageId, { position });
			await this.$nextTick();
			this.applyHighlight(messageId, highlightDate);
		},
		applyHighlight(messageId: number, highlightDate: ?boolean): void
		{
			if (highlightDate)
			{
				this.highlightDay(messageId);

				return;
			}

			this.highlightMessage(messageId);
		},
		highlightMessage(messageId: number): void
		{
			this.highlightManager.show(this.getScrollManager().getDomElementById(messageId));
		},
		// Lights the divider of the day and says that day to a screen reader. No guard for a chat
		// already left: its list is off the page, so nothing lights up and nothing is said.
		highlightDay(messageId: number): void
		{
			const message: ?ImModelMessage = this.$store.getters['messages/getById'](messageId);
			const container = this.getContainer();
			const dateTitle = (message && container) ? getDateGroupTitleElement(container, message.date) : null;
			if (!this.highlightManager.show(dateTitle))
			{
				return;
			}

			LiveAnnouncer.announce(
				Loc.getMessage('IM_DIALOG_CHAT_DATE_NAVIGATION_JUMP_ANNOUNCEMENT', {
					'#DATE#': dateTitle.textContent.trim(),
				}),
			);
		},
		saveScrollPosition()
		{
			if (!this.saveScrollOnExit)
			{
				return;
			}
			let savedPositionMessageId = this.getVisibleMessagesManager().getFirstMessageId();
			// an active pin sits at the content bottom; record "was at the bottom" so the chat
			// reopens by the usual rules, not glued to a stale pinned message
			if (this.getScrollManager().isAtBottomUnlessUserLeft() || this.isScrollPinActive())
			{
				savedPositionMessageId = 0;
			}
			this.$store.dispatch('chats/update', {
				dialogId: this.dialogId,
				fields: { savedPositionMessageId },
			});
		},
		async handleMessagesOnExit()
		{
			if (this.clearOnExit)
			{
				void this.getChatService().clearChat(this.dialogId);

				return;
			}

			await this.getChatService().readChatQueuedMessages(this.dialog.chatId);

			if (this.reloadOnExit)
			{
				const LOAD_MESSAGES_ON_EXIT_DELAY = 200;
				setTimeout(async () => {
					this.getMessageService().reloadMessageList();
				}, LOAD_MESSAGES_ON_EXIT_DELAY);
			}
		},
		/* region Reading */
		readQueuedMessages(): void
		{
			if (!this.messagesCanBeRead())
			{
				return;
			}

			[...this.messagesToRead].forEach((messageId) => {
				this.getChatService().readMessage(this.dialog.chatId, messageId);
				this.messagesToRead.delete(messageId);
			});
		},
		readVisibleMessages(): void
		{
			if (!this.messagesCanBeRead())
			{
				return;
			}

			const visibleMessages = this.getVisibleMessagesManager().getVisibleMessages();
			visibleMessages.forEach((messageId) => {
				const message: ImModelMessage = this.$store.getters['messages/getById'](messageId);
				if (!message || !this.messageNeedsReading(message))
				{
					return;
				}

				this.getChatService().readMessage(this.dialog.chatId, messageId);
			});
		},
		readAllAnchors(): void
		{
			if (this.$store.getters['messages/anchors/isChatHasAnchors'](this.dialog.chatId))
			{
				this.getAnchorService().readChatAnchors(this.dialog.chatId);
			}
		},
		// "View later" in a thread turns a read reply back into an unread one while `viewed` stays true:
		// the server keeps the view, only the read border moves back. Filtering by `viewed` alone would
		// never send that read again, so the counter and the plate of the thread would outlive the reply
		// being read (task 256909). Threads only - the comments of a channel keep their own rules.
		messageNeedsReading(message: ImModelMessage): boolean
		{
			if (!message.viewed)
			{
				return true;
			}

			return Boolean(message.unread) && ThreadManager.isThread(this.dialogId);
		},
		messagesCanBeRead(): boolean
		{
			if (!this.dialogInited || !this.isChatVisible())
			{
				return false;
			}

			const permissionManager = PermissionManager.getInstance();

			return permissionManager.canPerformActionByRole(ActionByRole.readMessage, this.dialogId);
		},
		/* endregion Reading */
		/* region Event handlers */
		onChatInited()
		{
			// before the feed is read: the plate of the mark is drawn from the chat, and the read that
			// follows takes the counter down without taking the plate away for this look at the feed
			if (ThreadManager.isThread(this.dialogId))
			{
				ThreadManager.restoreLocalMark(this.dialogId);
			}

			this.scrollOnStart();
			this.readVisibleMessages();

			void this.$nextTick(() => {
				this.getChatService().clearDialogMark(this.dialogId);
			});

			this.sendInitEvents();
			this.sendGuestIdentifiedEvent();
		},
		async onScrollTriggerUp()
		{
			if (!this.dialogInited || !this.getContainer())
			{
				return;
			}

			Logger.warn('Dialog: scroll triggered UP');
			const container = this.getContainer();
			const oldHeight = container.scrollHeight - container.clientHeight;

			// Insert messages if there are some
			if (this.getMessageService().hasPreparedHistoryMessages())
			{
				await this.getMessageService().drawPreparedHistoryMessages();
				this.getScrollManager().adjustScrollOnHistoryAddition(oldHeight);

				return;
			}

			// check if already loading or no more history
			if (this.getMessageService().isLoading() || !this.dialog.hasPrevPage)
			{
				return;
			}

			// Load messages and save them
			this.showLoadingBar();
			await this.getMessageService().loadHistory();
			this.hideLoadingBar();
			// Messages loaded and we are at the top
			if (this.getScrollManager().isAtTheTop())
			{
				Logger.warn('Dialog: we are at the top after history request, inserting messages');
				await this.getMessageService().drawPreparedHistoryMessages();
				this.getScrollManager().adjustScrollOnHistoryAddition(oldHeight);
			}
		},
		async onScrollTriggerDown()
		{
			if (!this.dialogInited || !this.getContainer())
			{
				return;
			}

			Logger.warn('Dialog: scroll triggered DOWN');
			// Insert messages if there are some
			if (this.getMessageService().hasPreparedUnreadMessages())
			{
				await this.getMessageService().drawPreparedUnreadMessages();

				return;
			}

			// check if already loading or no more history
			if (this.getMessageService().isLoading() || !this.dialog.hasNextPage)
			{
				return;
			}

			// Load messages and save them
			this.showLoadingBar();
			await this.getMessageService().loadUnread();
			this.hideLoadingBar();
			// Messages loaded and we are at the bottom
			if (this.getScrollManager().isAtOrBelowContentBottom())
			{
				Logger.warn('Dialog: we are at the bottom after unread request, inserting messages');
				await this.getMessageService().drawPreparedUnreadMessages();
				this.getScrollManager().checkIfChatIsScrolledUp();
			}
		},
		onHistoryCleared(event: BaseEvent<{ chatId: number, lastId?: number }>)
		{
			const { chatId, lastId } = event.getData();
			if (this.dialog.chatId !== chatId)
			{
				return;
			}

			this.getMessageService().clearPreparedMessages(lastId);
		},
		async onScrollToBottom(event: BaseEvent<ScrollToBottomEvent>)
		{
			const { chatId, threshold = DialogScrollThreshold.halfScreenUp, animation = true } = event.getData();
			if (this.dialog.chatId !== chatId)
			{
				return;
			}

			// while a question is pinned every "to bottom" input is ignored (streaming,
			// pull, force scroll, textarea growth); only the pin event changes the position
			if (this.isScrollPinActive())
			{
				return;
			}

			if (!this.windowFocused || this.hasVisibleCall())
			{
				const firstUnreadId = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
				if (firstUnreadId)
				{
					await this.$nextTick();
					this.getScrollManager().scrollToMessage(firstUnreadId);

					return;
				}
			}

			Logger.warn('Dialog: scroll to bottom', chatId, threshold);
			if (threshold === DialogScrollThreshold.halfScreenUp && this.isScrolledUp)
			{
				return;
			}

			if (threshold === DialogScrollThreshold.nearTheBottom && !this.getScrollManager().shouldFollowNewContent())
			{
				return;
			}

			await this.$nextTick();
			if (animation)
			{
				this.getScrollManager().animatedScrollToBottom();

				return;
			}

			this.getScrollManager().scrollToBottom();
		},
		onGoToMessageContext(event: BaseEvent<{ dialogId: string, messageId: number, highlightDate?: boolean }>)
		{
			const { dialogId, messageId, highlightDate } = event.getData();
			if (this.dialog.dialogId !== dialogId)
			{
				return;
			}

			this.goToMessageContext(messageId, { highlightDate });
		},
		onGoToMessageByDate(event: BaseEvent<{ dialogId: string, date: CalendarDay }>): Promise<void>
		{
			const { dialogId, date } = event.getData();
			if (this.dialog.dialogId !== dialogId)
			{
				return Promise.resolve();
			}

			return this.dateNavigationManager.goToDate(dialogId, date);
		},
		onPinnedMessageClick(messageId: number)
		{
			this.goToMessageContext(messageId);
		},
		// The notification waits for the answer: a way back offered over a mark that did not come off
		// would put on what never left. Analytics counts the press and so stays ahead of the waiting.
		async onPinnedMessageUnpin(payload: { messageId: number, isPersonal: boolean })
		{
			const { messageId, isPersonal } = payload;
			if (isPersonal)
			{
				Analytics.getInstance().messagePins.onUnpin({
					dialogId: this.dialogId,
					pinType: MessagePinType.personal,
				});

				if (await this.getMessageService().unpinMessagePersonally(this.dialog.chatId, messageId))
				{
					this.notifyAboutUnpin(messageId, true);
				}

				return;
			}

			Analytics.getInstance().messagePins.onUnpin({ dialogId: this.dialogId });

			if (await this.getMessageService().unpinMessage(this.dialog.chatId, messageId))
			{
				this.notifyAboutUnpin(messageId, false);
			}
		},

		/**
		 * The record leaves the list and the bar at once, so the way back is offered by the notification
		 * and nowhere else. The chat sorts both lists itself, so the record returns where it stood.
		 */
		notifyAboutUnpin(messageId: number, isPersonal: boolean): void
		{
			Notifier.chat.onMessageUnpinned(isPersonal, () => {
				this.restorePin(messageId, isPersonal);
			});
		},

		// Nothing is sent to analytics: `messagePins` counts marks taken off, and putting one back is
		// the undo of that and not a new pin. The answer is not waited for - there is nothing to say.
		restorePin(messageId: number, isPersonal: boolean): void
		{
			if (isPersonal)
			{
				void this.getMessageService().pinMessagePersonally(this.dialog.chatId, messageId);

				return;
			}

			void this.getMessageService().pinMessage(this.dialog.chatId, messageId);
		},
		onScroll(event: Event)
		{
			if (this.isUserScroll(event))
			{
				this.closeDialogPopups();
			}

			// the gesture is classified here, not in the debounced handler: 100ms later the
			// programmatic-scroll flag is already cleared and the pin's own moves read as manual
			this.getScrollManager().onRawScroll();
			this.debouncedScrollHandler(event);
		},
		// The list also scrolls without the user: the browser re-clamps scrollTop when the content
		// resizes under a standing viewport - a removed reaction shrinks its message and everything
		// below slides by that height. What the user opened over the list must survive that, so only
		// a scroll of their own closes it. The programmatic flag covers the scrolls we make ourselves.
		isUserScroll(event: Event): boolean
		{
			const contentHeight = event.target?.scrollHeight ?? 0;
			const previousHeight = this.lastScrollContentHeight;
			this.lastScrollContentHeight = contentHeight;

			if (previousHeight !== 0 && contentHeight !== previousHeight)
			{
				return false;
			}

			return !this.getScrollManager().isProgrammaticScroll();
		},
		async onScrollButtonClick()
		{
			// the down button is an explicit cancel: drop the spacer (with compensation) and
			// scroll to the content bottom
			if (this.scrollPinController && (this.scrollPinController.isActive() || this.scrollPinController.getSpacerHeight() > 0))
			{
				this.scrollPinController.release({ compensate: true });
				this.getScrollManager().scrollToBottom();

				return;
			}

			if (this.getScrollManager().scrollButtonClicked)
			{
				void this.handleSecondScrollButtonClick();

				return;
			}

			this.getScrollManager().scrollButtonClicked = true;
			if (this.chatCounter === 0)
			{
				this.showLoadingBar();
				await this.getMessageService().loadInitialMessages();
				this.hideLoadingBar();
				this.getScrollManager().scrollToBottom();

				return;
			}

			const firstUnreadId = this.$store.getters['messages/getFirstUnread'](this.dialog.chatId);
			if (!firstUnreadId)
			{
				this.showLoadingBar();
				await this.getMessageService().loadInitialMessages();
				this.hideLoadingBar();
				await this.getScrollManager().animatedScrollToMessage(firstUnreadId);
			}

			await this.getScrollManager().animatedScrollToMessage(firstUnreadId);
		},
		async onMentionsButtonClick(): void
		{
			if (this.isJumpingToAnchor)
			{
				return;
			}

			this.isJumpingToAnchor = true;
			await this.goToNearestMessageWithAnchor(AnchorType.mention);
			this.isJumpingToAnchor = false;
		},
		async onReactionsButtonClick(): void
		{
			if (this.isJumpingToAnchor)
			{
				return;
			}

			this.isJumpingToAnchor = true;
			await this.goToNearestMessageWithAnchor(AnchorType.reaction);
			this.isJumpingToAnchor = false;
		},
		async goToNearestMessageWithAnchor(anchorType: string)
		{
			const nextMessage: ?number = this.$store.getters['messages/anchors/getNextMessageIdWithAnchorType'](
				this.dialog.chatId,
				anchorType,
			);

			if (nextMessage)
			{
				await this.goToMessageContext(nextMessage, { position: ScrollManager.scrollPosition.messageTop });
			}
		},
		onWindowFocus()
		{
			this.windowFocused = true;
			this.readVisibleMessages();
		},
		onWindowBlur()
		{
			this.windowFocused = false;
		},
		onCallFold()
		{
			const callDialogId = CallManager.getInstance().getCurrentCallDialogId();
			if (callDialogId !== this.dialogId)
			{
				return;
			}
			this.readVisibleMessages();
		},
		async onShowQuoteButton(event: BaseEvent<{ message: ImModelMessage, event: MouseEvent }>)
		{
			const { message, event: $event } = event.getData();
			const permissionManager = PermissionManager.getInstance();
			if (!permissionManager.canPerformActionByRole(ActionByRole.send, this.dialogId))
			{
				return;
			}

			this.showQuoteButton = true;

			this.quoteButtonPosition = {
				left: $event.pageX,
				top: $event.pageY,
			};

			await this.$nextTick();

			this.$refs.quoteButton.onMessageMouseUp(message, $event);
		},
		async handleSecondScrollButtonClick()
		{
			this.scrollPinController?.freeze();
			this.getScrollManager().scrollButtonClicked = false;
			if (this.dialog.hasNextPage)
			{
				this.showLoadingBar();
				await this.getMessageService().loadContext(this.dialog.lastMessageId);
				this.hideLoadingBar();

				EventEmitter.emit(EventType.dialog.scrollToBottom, {
					chatId: this.dialog.chatId,
				});

				return;
			}

			void this.getScrollManager().animatedScrollToMessage(this.dialog.lastMessageId, { withDateOffset: false });
		},
		onShowForwardPopup(event: BaseEvent)
		{
			const { messagesIds } = event.getData();
			this.forwardPopup.messagesIds = messagesIds;
			this.forwardPopup.show = true;
		},
		onCloseForwardPopup()
		{
			this.forwardPopup.messagesIds = [];
			this.forwardPopup.show = false;
		},
		onShowMessageAudiencePopup(event: BaseEvent<{ messageId: number, dialogId: string, bindElement: Object }>)
		{
			const { messageId, dialogId, bindElement } = event.getData();
			if (dialogId !== this.dialogId)
			{
				return;
			}

			this.messageAudiencePopup.messageId = messageId;
			this.messageAudiencePopup.bindElement = bindElement;
			this.messageAudiencePopup.show = true;
		},
		onHideMessageAudiencePopup(event: BaseEvent<{ messageId: number }>)
		{
			const { messageId } = event.getData();
			if (this.messageAudiencePopup.show && this.messageAudiencePopup.messageId === messageId)
			{
				this.onCloseMessageAudiencePopup();
			}
		},
		onCloseMessageAudiencePopup()
		{
			if (!this.messageAudiencePopup.show)
			{
				return;
			}

			const { messageId } = this.messageAudiencePopup;
			this.messageAudiencePopup.show = false;
			this.messageAudiencePopup.messageId = 0;
			this.messageAudiencePopup.bindElement = null;

			// The popover keeps its own shown flag and would refuse to reopen the popup it thinks is
			// still on screen. State is reset before the event, so the round trip stops right here.
			this.getEmitter().emit(EventType.dialog.hideMessageAudiencePopup, { messageId });
		},
		onMessageAudienceUserSelect()
		{
			this.onCloseMessageAudiencePopup();
			MessageMenuManager.getInstance().destroyMenuInstance();
		},
		onMessageIsVisible(event: BaseEvent<{ messageId: number, dialogId: string }>)
		{
			const { messageId, dialogId } = event.getData();
			if (dialogId !== this.dialogId)
			{
				return;
			}

			this.getVisibleMessagesManager().setMessageAsVisible(messageId);

			if (this.isChatVisible() === false)
			{
				return;
			}

			if (this.$store.getters['messages/anchors/isMessageHasAnchors'](messageId))
			{
				this.readAnchorsIfMessageVisibleLongEnough(messageId);
			}

			const message: ImModelMessage = this.$store.getters['messages/getById'](messageId);
			if (message && this.messageNeedsReading(message))
			{
				this.messagesToRead.add(messageId);
				this.debouncedReadHandler();
			}
		},
		readAnchorsIfMessageVisibleLongEnough(messageId: number)
		{
			const messageVisibilityTimeThreshold = 200;

			if (this.getScrollManager().isScrolling)
			{
				this.readMessageAnchorsAfterVisibilityThreshold(messageId, messageVisibilityTimeThreshold);
			}
			else
			{
				this.getAnchorService().debouncedReadMessageAnchors(messageId);
			}
		},
		readMessageAnchorsAfterVisibilityThreshold(messageId: number, messageVisibilityTimeThreshold: number)
		{
			setTimeout(() => {
				if (this.getVisibleMessagesManager().getVisibleMessages().includes(messageId))
				{
					this.sequentiallyHighlightMessageHandler(messageId);
					this.getAnchorService().debouncedReadMessageAnchors(messageId);
				}
			}, messageVisibilityTimeThreshold);
		},
		onMessageIsNotVisible(event: BaseEvent<{ messageId: number, dialogId: string }>)
		{
			const { messageId, dialogId } = event.getData();
			if (dialogId !== this.dialogId)
			{
				return;
			}
			this.getVisibleMessagesManager().setMessageAsNotVisible(messageId);
		},
		/* endregion Event handlers */
		/* region Init methods */
		initContextMode()
		{
			const layoutManager = LayoutManager.getInstance();
			if (!layoutManager.isChatContextAvailable(this.dialogId))
			{
				return;
			}

			this.contextMode.active = true;
			// chat was loaded before, we didn't load context specifically
			// if chat wasn't loaded before - we load it with context
			this.contextMode.messageIsLoaded = !this.dialogInited;
		},
		getMessageService(): MessageService
		{
			if (!this.messageService)
			{
				this.messageService = new MessageService({ chatId: this.dialog.chatId });
			}

			return this.messageService;
		},
		getChatService(): ChatService
		{
			if (!this.chatService)
			{
				this.chatService = new ChatService();
			}

			return this.chatService;
		},
		getAnchorService(): AnchorService
		{
			if (!this.anchorService)
			{
				this.anchorService = new AnchorService();
			}

			return this.anchorService;
		},
		getScrollManager(): ScrollManager
		{
			if (!this.scrollManager)
			{
				this.scrollManager = new ScrollManager();
				this.scrollManager.subscribe(ScrollManager.events.onScrollTriggerUp, this.onScrollTriggerUp);
				this.scrollManager.subscribe(ScrollManager.events.onScrollTriggerDown, this.onScrollTriggerDown);
				this.scrollManager.subscribe(ScrollManager.events.onScrollThresholdPass, (event: BaseEvent<boolean>) => {
					this.isScrolledUp = event.getData();
				});
			}

			return this.scrollManager;
		},
		getScrollPinController(): ScrollPinController
		{
			if (!this.scrollPinController)
			{
				this.scrollPinController = new ScrollPinController({
					dialogId: this.dialogId,
					store: this.$store,
					getContainer: () => this.getContainer(),
					getScrollManager: () => this.getScrollManager(),
					onSpacerHeightChange: (height: number, animate: boolean = false) => {
						if (animate)
						{
							this.scrollPinSpacerAnimated = true;
						}

						this.scrollPinSpacerHeight = height;
					},
					onAnchorGapChange: (messageId: ?(number | string), height: number) => {
						this.onScrollPinAnchorGapChange(messageId, height);
					},
				});
			}

			return this.scrollPinController;
		},
		isScrollPinActive(): boolean
		{
			return this.scrollPinController?.isActive() === true;
		},
		onScrollPinSpacerRiseEnd(): void
		{
			this.scrollPinSpacerAnimated = false;
			this.scrollPinController?.onSpacerRiseEnd();
		},
		onScrollPinAnchorGapChange(messageId: ?(number | string), height: number): void
		{
			this.scrollPinMessageStyles = messageId === null
				? {}
				: { [messageId]: { marginTop: `${height}px` } };
		},
		getPullWatchManager(): PullWatchManager
		{
			if (!this.pullWatchManager)
			{
				this.pullWatchManager = new PullWatchManager(this.dialogId);
			}

			return this.pullWatchManager;
		},
		getVisibleMessagesManager(): VisibleMessagesManager
		{
			if (!this.visibleMessagesManager)
			{
				this.visibleMessagesManager = new VisibleMessagesManager();
			}

			return this.visibleMessagesManager;
		},
		/* endregion Init methods */
		isChatVisible(): boolean
		{
			return this.windowFocused && !this.hasVisibleCall() && !this.hasCommentsOnTop;
		},
		hasVisibleCall(): boolean
		{
			return CallManager.getInstance().hasVisibleCall();
		},
		closeDialogPopups()
		{
			this.showQuoteButton = false;
			PopupManager.getPopupById(PopupType.dialogAvatarMenu)?.close();
			PopupManager.getPopupById(PopupType.dialogMessageMenu)?.close();
			PopupManager.getPopupById(PopupType.dialogReactionUsers)?.close();
			PopupManager.getPopupById(PopupType.dialogReadUsers)?.close();
			PopupManager.getPopupById(PopupType.messageBaseFileMenu)?.close();
		},
		sendInitEvents()
		{
			const payload = { dialogId: this.dialogId, chat: this.dialog };

			EventEmitter.emit(EventType.dialog.onDialogInited, payload);
			this.getEmitter().emit(EventType.dialog.onDialogInited, payload);
		},
		sendGuestIdentifiedEvent()
		{
			// The first-visit case is signalled by the guest-name popup itself
			// via EventType.guest.onAfterGuestNamePopupClose; here we only handle
			// an already identified guest, for whom the popup will not be shown.
			if (!this.isCurrentUserGuest || GuestManager.getInstance().getGuestNamePopupState())
			{
				return;
			}

			EventEmitter.emit(EventType.guest.onInitialChatOpen, { dialogId: this.dialogId });
		},
		subscribeToEvents()
		{
			EventEmitter.subscribe(EventType.dialog.scrollToBottom, this.onScrollToBottom);
			EventEmitter.subscribe(EventType.dialog.onHistoryCleared, this.onHistoryCleared);
			EventEmitter.subscribe(EventType.call.onFold, this.onCallFold);

			this.getEmitter().subscribe(EventType.dialog.onMessageIsVisible, this.onMessageIsVisible);
			this.getEmitter().subscribe(EventType.dialog.onMessageIsNotVisible, this.onMessageIsNotVisible);
			this.getEmitter().subscribe(EventType.dialog.goToMessageContext, this.onGoToMessageContext);
			this.getEmitter().subscribe(EventType.dialog.goToMessageByDate, this.onGoToMessageByDate);
			this.getEmitter().subscribe(EventType.dialog.showForwardPopup, this.onShowForwardPopup);
			this.getEmitter().subscribe(EventType.dialog.showMessageAudiencePopup, this.onShowMessageAudiencePopup);
			this.getEmitter().subscribe(EventType.dialog.hideMessageAudiencePopup, this.onHideMessageAudiencePopup);
			this.getEmitter().subscribe(EventType.dialog.showQuoteButton, this.onShowQuoteButton);

			Event.bind(window, 'focus', this.onWindowFocus);
			Event.bind(window, 'blur', this.onWindowBlur);
		},
		unsubscribeFromEvents()
		{
			EventEmitter.unsubscribe(EventType.dialog.scrollToBottom, this.onScrollToBottom);
			EventEmitter.unsubscribe(EventType.dialog.onHistoryCleared, this.onHistoryCleared);
			EventEmitter.unsubscribe(EventType.call.onFold, this.onCallFold);

			this.getEmitter().unsubscribe(EventType.dialog.onMessageIsVisible, this.onMessageIsVisible);
			this.getEmitter().unsubscribe(EventType.dialog.onMessageIsNotVisible, this.onMessageIsNotVisible);
			this.getEmitter().unsubscribe(EventType.dialog.goToMessageContext, this.onGoToMessageContext);
			this.getEmitter().unsubscribe(EventType.dialog.goToMessageByDate, this.onGoToMessageByDate);
			this.getEmitter().unsubscribe(EventType.dialog.showForwardPopup, this.onShowForwardPopup);
			this.getEmitter().unsubscribe(EventType.dialog.showMessageAudiencePopup, this.onShowMessageAudiencePopup);
			this.getEmitter().unsubscribe(EventType.dialog.hideMessageAudiencePopup, this.onHideMessageAudiencePopup);
			this.getEmitter().unsubscribe(EventType.dialog.showQuoteButton, this.onShowQuoteButton);

			Event.unbind(window, 'focus', this.onWindowFocus);
			Event.unbind(window, 'blur', this.onWindowBlur);
		},
		getContainer(): ?HTMLElement
		{
			return this.$refs.container;
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		closeGuestNamePopup(): void
		{
			this.shouldShowGuestNamePopup = false;
			GuestManager.getInstance().setGuestNamePopupState(false);
		},
	},
	template: `
		<div class="bx-im-dialog-chat__block bx-im-dialog-chat__scope">
			<!-- Top -->
			<slot name="pinned-panel">
				<!-- the bar unfolds with the first pin and folds with the last -->
				<transition name="pinned-slot">
					<PinnedMessages
						v-if="hasPinnedMessages"
						:dialogId="dialogId"
						:messages="pinnedMessages"
						:personalMessages="personalPinnedMessages"
						@messageClick="onPinnedMessageClick"
						@messageUnpin="onPinnedMessageUnpin"
					/>
				</transition>
			</slot>
			<PullStatus/>
			<!-- Message list -->
			<div @scroll="onScroll" class="bx-im-dialog-chat__scroll-container" tabindex="-1" ref="container">
				<slot name="message-list">
					<MessageList
						:dialogId="dialogId"
						:containerHeight="containerHeight"
						:scrollPinEnabled="scrollPinEnabled"
						:spacerHeight="scrollPinSpacerHeight"
						:spacerAnimated="scrollPinSpacerAnimated"
						:messageStyles="scrollPinMessageStyles"
						@spacerRiseEnd="onScrollPinSpacerRiseEnd"
					/>
				</slot>
			</div>
			<FloatButtons
				:dialogId="dialogId"
				:isScrolledUp="isScrolledUp"
				@scrollButtonClick="onScrollButtonClick"
				@reactionsButtonClick="onReactionsButtonClick"
				@mentionsButtonClick="onMentionsButtonClick"
			>
				<template #additional-float-button><slot name="additional-float-button" /></template>
			</FloatButtons>
			<!-- Absolute elements -->
			<ForwardPopup
				v-if="forwardPopup.show"
				:messagesIds="forwardPopup.messagesIds"
				:dialogId="dialogId"
				:directForward="shouldForwardDirectly"
				@close="onCloseForwardPopup"
			/>
			<MessageAudiencePopup
				v-if="messageAudiencePopup.show"
				:dialogId="dialogId"
				:messageId="messageAudiencePopup.messageId"
				:bindElement="messageAudiencePopup.bindElement"
				@close="onCloseMessageAudiencePopup"
				@userSelect="onMessageAudienceUserSelect"
			/>
			<GuestNamePopup 
				v-if="dialogInited && shouldShowGuestNamePopup" 
				:dialogId="dialogId" 
				@close="closeGuestNamePopup" 
			/>
			<QuoteButton
				v-if="showQuoteButton"
				:targetPosition="quoteButtonPosition"
				:dialogId="dialogId"
				@close="showQuoteButton = false"
				ref="quoteButton"
			/>
		</div>
	`,
};
