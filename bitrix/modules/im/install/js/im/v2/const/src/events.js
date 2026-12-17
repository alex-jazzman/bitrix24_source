export const EventType = {
	// internal
	dialog:
	{
		onDialogInited: 'IM:Dialog:onDialogInited',
		onMessageDeleted: 'IM:Dialog:onMessageDeleted',
		onMessageIsVisible: 'IM:Dialog:onMessageIsVisible',
		onMessageIsNotVisible: 'IM:Dialog:onMessageIsNotVisible',
		onClickMessageContextMenu: 'IM:Dialog:onClickMessageContextMenu',
		onCloseChat: 'IM:Dialog:onCloseChat',
		onHistoryCleared: 'IM:Dialog:onHistoryCleared',

		scrollToBottom: 'IM:Dialog:scrollToBottom',
		/**
		 * Asks the chat to jump to a message. Nothing answers.
		 * Payload: { dialogId: string, messageId: number, highlightDate?: boolean }.
		 *
		 * `highlightDate` moves the highlight from the message to the divider of its day, and that
		 * divider announces the day it shows.
		 */
		goToMessageContext: 'IM:Dialog:goToMessageContext',
		/**
		 * Asks the chat to go to the first message of a day. Nothing answers.
		 * Payload: { dialogId: string, date: string } - the day as `Y-m-d` of the user.
		 *
		 * Which message that day means is asked of the server by the chat itself: the answer moves the
		 * list, and the one that moves the list is the one that owns it.
		 */
		goToMessageByDate: 'IM:Dialog:goToMessageByDate',
		showForwardPopup: 'IM:Dialog:showForwardPopup',
		showMessageAudiencePopup: 'IM:Dialog:showMessageAudiencePopup',
		hideMessageAudiencePopup: 'IM:Dialog:hideMessageAudiencePopup',
		openComments: 'IM:Dialog:openComments',
		closeComments: 'IM:Dialog:closeComments',
		showLoadingBar: 'IM:Dialog:showLoadingBar',
		hideLoadingBar: 'IM:Dialog:hideLoadingBar',
		showQuoteButton: 'IM:Dialog:showQuoteButton',
		openBulkActionsMode: 'IM:Dialog:openBulkActionsMode',
		closeBulkActionsMode: 'IM:Dialog:closeBulkActionsMode',
		/**
		 * Asks the panel of pinned messages to unfold its list.
		 * Payload: none.
		 *
		 * Carries no address on purpose: the one who emits it is a notification, and a notification knows
		 * nothing about chats. The panel of the chat the user is looking at answers, the rest keep quiet.
		 */
		openPinnedList: 'IM:Dialog:openPinnedList',
	},
	textarea:
	{
		onBeforeSendMessage: 'IM:Textarea:onBeforeSendMessage',
		onAfterSendMessage: 'IM:Textarea:onAfterSendMessage',

		editMessage: 'IM:Textarea:editMessage',
		replyMessage: 'IM:Textarea:replyMessage',
		insertText: 'IM:Textarea:insertText',
		insertMention: 'IM:Textarea:insertMention',
		selectSlashCommand: 'IM:Textarea:selectSlashCommand',
		closeSlashCommandPopup: 'IM:Textarea:closeSlashCommandPopup',
		insertForward: 'IM:Textarea:insertForward',
		sendMessage: 'IM:Textarea:sendMessage',
		openUploadPreview: 'IM:Textarea:openUploadPreview',
		getText: 'IM:Textarea:getText',
		closePanel: 'IM:Textarea:closePanel',
		/**
		 * Asks the input of one chat to take the keyboard focus.
		 * Payload: { dialogId: string }.
		 *
		 * Addressed by `dialogId` like the rest of this section: several textareas can be mounted at once,
		 * and only the one of that chat may answer. It is the chat that is ALREADY open that needs asking --
		 * a chat opened anew mounts its input, and the input focuses itself on mount.
		 */
		focusInput: 'IM:Textarea:focusInput',
		/**
		 * The outcome of a dictation sent for recognition, carried as
		 * `{ dictationId, status: 'Success' | 'Error', text: ?string, errorCode: ?string }` from the
		 * pull handler to the input panel that started it.
		 *
		 * Addressed by `dictationId` and not by chat, and the panel decides what to do with it: only
		 * the panel knows whether it is still waiting for THIS dictation - a wait of its own that ran
		 * out leaves the result with nobody, and a recognition started from another tab belongs to
		 * that tab alone.
		 */
		dictationResult: 'IM:Textarea:dictationResult',
	},
	sidebar:
	{
		open: 'IM:Sidebar:open',
		close: 'IM:Sidebar:close',
		/**
		 * The two events below carry a day from the divider of the message list to the calendar of the
		 * message search. Both are addressed by `dialogId`, and nothing answers either.
		 * Payload of both: { dialogId: string, date: string }, the day as `Y-m-d`.
		 *
		 * Two steps and not one: `ChatSidebar` opens the search panel on the first event and sends the
		 * second only once the panel is drawn, because a button not yet mounted hears nothing.
		 */
		openDateNavigation: 'IM:Sidebar:openDateNavigation',
		openDateNavigationCalendar: 'IM:Sidebar:openDateNavigationCalendar',
	},
	header:
	{
		openAddToChatPopup: 'IM:Header:openAddToChatPopup',
	},
	search:
	{
		keyPressed: 'IM:Search:keyPressed',
		/**
		 * The four events below are addressed with `searchAreaId`: several searches can be mounted at once,
		 * and each reacts only to its own area, ignoring an event whose id is empty or foreign.
		 *
		 * Keydown in the search input, for subscribers that intercept a key before the field acts on it
		 * (keyboard navigation over the results). Carries the keystroke that expands a collapsed search too:
		 * a click produces no keydown, so this is the only sign of an entry from the keyboard.
		 * Payload: { keyboardEvent: KeyboardEvent, searchAreaId: ?string }.
		 *
		 * MUST be emitted synchronously (`emit`, never `emitAsync`): `preventDefault()` of a subscriber only
		 * works while the original keydown is still being dispatched.
		 */
		keyDown: 'IM:Search:keyDown',
		/**
		 * The input of a search area has lost the keyboard focus, so the keys of the navigation can no longer
		 * reach the results through it: a subscriber holding a cursor learns that it is not movable any more.
		 * Payload: { searchAreaId: ?string }.
		 */
		inputBlur: 'IM:Search:inputBlur',
		/**
		 * Announces the option represented by the visible cursor of an addressed search area.
		 * Payload: { searchAreaId: string, activeDescendantId: string | null }.
		 */
		activeDescendantChanged: 'IM:Search:activeDescendantChanged',
		/**
		 * Asks a search area to take the keyboard focus back: the results know the moment (the chat opened
		 * from them was exited and nothing holds the focus), the search decides which element takes it and
		 * whether it may be taken at all.
		 * Payload: { searchAreaId: string }.
		 */
		returnFocusToSearch: 'IM:Search:returnFocusToSearch',
	},
	recent:
	{
		openSearch: 'IM.Recent:openSearch',
		openNestedList: 'IM.Recent:openNestedList',
		closeNestedList: 'IM.Recent:closeNestedList',
		dayChanged: 'IM.Recent:dayChanged',
	},
	mention:
	{
		selectItem: 'IM:Mention:selectItem',
		onAddUserToChat: 'IM:Mention:onAddUserToChat',
		onNestedMenuClosed: 'IM:Mention:onNestedMenuClosed',
	},
	request:
	{
		onAuthError: 'IM:request:onAuthError',
	},
	audioPlayer:
	{
		pause: 'IM:AudioPlayer:pause',
	},
	roundVideoPlayer:
	{
		onClickPlay: 'IM:RoundVideoPlayer:onClickPlay',
	},
	player:
	{
		playNext: 'IM:Player:playNext',
		rateChange: 'IM:Player:rateChange',
		scrollToRecord: 'IM:Player:scrollToRecord',
	},
	playback:
	{
		onServiceStart: 'IM:Playback:onServiceStart',
		onExternalPlayerStart: 'IM:Playback:onExternalPlayerStart',
		onTrackEnded: 'IM:Playback:onTrackEnded',
		onTrackFailed: 'IM:Playback:onTrackFailed',
		onServiceClose: 'IM:Playback:onServiceClose',
		onQueueAdvance: 'IM:Playback:onQueueAdvance',
	},
	key:
	{
		onBeforeEscape: 'IM:Keys:onBeforeEscape',
	},
	notifier:
	{
		onBeforeShowMessage: 'IM:Notifier:onBeforeShowMessage',
	},
	notification:
	{
		onFilterAuthorPopupStateChange: 'IM:Notification:Filter:onAuthorPopupStateChange',
		onFilterAuthorTagAdd: 'IM:Notification:Filter:onAuthorTagAdd',
		onFilterAuthorTagRemove: 'IM:Notification:Filter:onAuthorTagRemove',
	},

	// external
	messenger:
	{
		onReady: 'IM:Messenger:onReady', // MessengerRoot is mounted
		onClose: 'IM:Messenger:onClose', // the surface is gone: unmount or slider close
	},
	layout:
	{
		onLayoutChange: 'IM.Layout:onLayoutChange',
		onOpenNotifications: 'IM.Layout:onOpenNotifications',
	},
	slider:
	{
		onClose: 'onChatSliderClose',
	},
	counter:
	{
		onNotificationCounterChange: 'onImUpdateCounterNotify',
		onChatCounterChange: 'onImUpdateCounterMessage',
		onImUpdateCounter: 'onImUpdateCounter',
		onUpdate: 'IM.Counters:onUpdate',
	},
	task:
	{
		onMembersCountChange: 'tasks:card:onMembersCountChange',
		openCardFromMessage: 'tasks:chat-action:before-execute',
	},
	collab:
	{
		onFirstOpen: 'IM:Collab:onFirstOpen',
	},
	call:
	{
		onFold: 'CallController::onFold',
		onJoinFromRecentItem: 'IM.Call:onJoinFromRecentItem',
	},
	lines:
	{
		onInit: 'onLinesInit',
		openChat: 'openLinesChat',
		onChatOpen: 'onLinesChatOpen',
	},
	desktop:
	{
		onInit: 'onDesktopInit',
		onReload: 'onDesktopReload',
		onSyncPause: 'onDesktopSyncPause',
		onUserAway: 'BXUserAway',
		onWakeUp: 'BXWakeAction',
		onBxLink: 'BXProtocolUrl',
		onExit: 'BXExitApplication',
		onIconClick: 'BXApplicationClick',
		onNewTabClick: 'BXNewTabClick',
	},
	sending:
	{
		onBeforeAddMessageToModel: 'IM:Textarea:onBeforeAddMessageToModel',
	},
	guest:
	{
		onAfterGuestNamePopupClose: 'IM:Guest:onAfterGuestNamePopupClose',
		/**
		 * Emitted when an already identified guest (the guest-name popup will NOT be shown)
		 * opens a chat. On the first visit — when the popup will be shown — this event is
		 * NOT emitted: identification is signalled by the popup via `onAfterGuestNamePopupClose`.
		 * Payload: { dialogId: string }.
		 */
		onInitialChatOpen: 'IM:Guest:onInitialChatOpen',
	},
};
