export const PSEUDO_SELF_CHAT_TYPE = 'notes';
export const PROJECT_CHAT_TYPE = 'project';
export const AI_ASSISTANT_CHAT_TYPE = 'chatType_aiAssistant';

export const CopilotChatType = Object.freeze({
	private: 'chatType_private',
	multiuser: 'chatType_multiuser',
});

export const AnalyticsEvent = Object.freeze({
	openChat: 'open_chat',
	createNewChat: 'create_new_chat',
	audioUse: 'audio_use',
	openTab: 'open_tab',
	useChatFilter: 'use_chat_filter',
	popupOpen: 'popup_open',
	openPrices: 'open_prices',
	openSettings: 'open_settings',
	clickCreateNew: 'click_create_new',
	openExisting: 'open_existing',
	typeMessage: 'type_message',
	pinChat: 'pin_chat',
	clickDelete: 'click_delete',
	clickShare: 'click_share',
	cancelDelete: 'cancel_delete',
	delete: 'delete',
	view: 'view',
	click: 'click',
	clickEdit: 'click_edit',
	submitEdit: 'submit_edit',
	clickCallButton: 'click_call_button',
	clickStartConf: 'click_start_conf',
	clickJoin: 'click_join',
	clickAddUser: 'click_add_user',
	openCalendar: 'open_calendar',
	clickSendLater: 'click_send_later',
	openTasks: 'open_tasks',
	openFiles: 'open_files',
	clickCreatePoll: 'click_create_poll',
	clickCreateTask: 'click_create_task',
	clickCreateAiTask: 'click_create_ai_task',
	clickCreateEvent: 'click_create_event',
	clickCreateCheckIn: 'click_create_checkin',
	clickAttach: 'click_attach',
	downloadFile: 'download_file',
	saveToDisk: 'save_to_disk',
	pinMessage: 'pin_message',
	unpinMessage: 'unpin_message',
	pinnedMessageLimitException: 'pinned_message_limit_exception',
	startSearch: 'start_search',
	openSearch: 'open_search',
	searchResult: 'search_result',
	selectSearchResult: 'select_search_result',
	selectRecipient: 'select_recipient',
	forwardResult: 'forward_result',
	selectUser: 'select_user',
	openCreateMenu: 'open_create_menu',
	clickUpdate: 'click_update',
	clickMoreInformation: 'click_more_information',
	goToWeb: 'go_to_web',
	copyMessage: 'copy_message',
	clickReply: 'click_reply',
	copyFile: 'copy_file',
	copyLink: 'copy_link',
	addToFav: 'add_to_fav',
	seeLater: 'see_later',
	select: 'select',
	addFeedback: 'add_feedback',
	viewPopup: 'view_popup',
	selectAppMode: 'select_app_mode',
	copyChatLink: 'copy_chat_link',
	viewTranscription: 'view_transcription',
	play: 'play',
	pause: 'pause',
	changeSpeed: 'change_speed',
	askCopilot: 'ask_copilot',
	modeOn: 'mode_on',
	modeOff: 'mode_off',
	clickMcpIntegrations: 'click_mcp_integrations',
	notificationOpen: 'notif_open',
	notificationUnsubscribe: 'notif_unsubscribe',
	openEmoteSelector: 'open_emote_selector',
	openStickerTab: 'open_sticker_tab',
	viewStickerPopup: 'view_popup',
	clickCreateStickerPack: 'click_create_stickerpack',
	addStickerPack: 'add_stickerpack',
	unpinChat: 'unpin_chat',
	openProfile: 'open_profile',
	findCommonChats: 'find_common_chats',
	mute: 'mute',
	unmute: 'unmute',
	hideChat: 'hide_chat',
	readAll: 'read_all',
	leave: 'leave',
	useFormatToolbar: 'use_text_formatting',
	closeSearch: 'cancel_search',
	selectSearchRecent: 'click_recent_suggest',
	openTaskCard: 'open_task_description',
	openSideCard: 'open_side_card',
	closeSideCard: 'close_side_card',
	addUser: 'add_mentioned_user',
	openUnreadMode: 'show_unread',
	readAllChats: 'read_all',
	viewJoinPopup: 'view_join_popup',
	copyGuestLink: 'copy_guest_link',
	openMiniChat: 'open_mini_chat',
	bitrixGptAgentPromoView: 'popup_view',
	bitrixGptAgentPromoButtonClick: 'button_click',
	bitrixGptAgentPromoClose: 'popup_close',
	suggestsShow: 'suggests_show',
	suggestsClick: 'suggests_click',
	modeChange: 'mode_change',
	setReaction: 'set_reaction',
	clickMessageViews: 'click_message_views',
	clickStopGeneration: 'click_stop_generation',
	viewScheduled: 'view_scheduled',
	sendScheduledNow: 'send_scheduled_now',
	clickChangeTime: 'click_change_time',
	clickCopy: 'click_copy',
	clickClearChatHistory: 'click_clear_chat_history',
	regenerateShow: 'regenerate_show',
	clickRegenerate: 'click_regenerate',
	clickCreateFolder: 'click_create_folder',
	openList: 'open_list',
	addToFolder: 'add_to_folder',
	deleteFromFolder: 'delete_from_folder',
	chatLimitException: 'chat_limit_exception',
	folderLimitException: 'folder_limit_exception',
	openFolder: 'open_folder',
	clickCreateThread: 'click_create_thread',
	openThreadList: 'open_thread_list',
	copyThreadId: 'copy_thread_id',
	openSourceMessage: 'open_source_message',
	expandThreadPanel: 'expand_thread_panel',
	collapseThreadPanel: 'collapse_thread_panel',
	// The press and not the outcome, as `click_delete` next to `delete_folder` of the server already is:
	// the outcome of the very same hide is counted by `hide_folder` / `show_folder` of the module, and
	// two senders under one name would count the web twice.
	clickHide: 'click_hide',
	clickShow: 'click_show',
	goToDate: 'go_to_date',
	record: 'record',
	clickCreate: 'click_create',
	openApp: 'open_app',
});

export const AnalyticsTool = Object.freeze({
	ai: 'ai',
	checkin: 'checkin',
	im: 'im',
	infoHelper: 'InfoHelper',
	inform: 'inform',
	notification: 'notification',
	tasks: 'tasks',
	intranet: 'intranet',
});

export const AnalyticsCategory = Object.freeze({
	chatOperations: 'chat_operations',
	shift: 'shift',
	messenger: 'messenger',
	chat: 'chat',
	channel: 'channel',
	videoconf: 'videoconf',
	copilot: 'copilot',
	limit: 'limit',
	limitBanner: 'limit_banner',
	toolOff: 'tool_off',
	message: 'message',
	chatPopup: 'chat_popup',
	call: 'call',
	collab: 'project',
	updateAppPopup: 'update_app_popup',
	audioMessage: 'audiomessage',
	videoMessage: 'videomessage',
	notificationOperations: 'notif_ops',
	popups: 'popups',
	taskOperations: 'task_operations',
	folders: 'folders',
	leftPannel: 'left_pannel',
});

export const AnalyticsType = Object.freeze({
	ai: 'ai',
	chat: 'chat',
	channel: 'channel',
	videoconf: 'videoconf',
	copilot: 'copilot',
	deletedMessage: 'deleted_message',
	limitOfficeChatingHistory: 'limit_office_chating_history',
	privateCall: 'private',
	groupCall: 'group',
	may25DesktopRelease: 'may_25_desktop_release',
	selectAppMode: 'select_app_mode',
	oneWindow: 'single_window',
	aiAssistant: 'aiAssistant',
	think: 'think',
	stickers: 'stickers',
	formatBold: 'bold',
	formatItalic: 'italic',
	formatUnderline: 'underline',
	formatStrikethrough: 'strikethrough',
	formatLink: 'link',
	formatCode: 'code',
	tasks: 'tasks',
	chatTask: 'chat_task',
	ahaSpringRelease2026: 'ahaspringrelease2026',
	empty: 'empty',
	nonEmpty: 'non_empty',
	hotkeys: 'hotkeys',
	quickRecord: 'quick',
	lockedRecord: 'locked',
});

export const AnalyticsSection = Object.freeze({
	copilotTab: 'copilot_tab',
	projectTab: 'project_tab',
	project: 'project',
	chat: 'chat',
	chatStart: 'chat_start',
	chatHistory: 'chat_history',
	sidebar: 'sidebar',
	popup: 'popup',
	activeChat: 'active_chat',
	comments: 'comments',
	chatHeader: 'chat_header',
	chatSidebar: 'chat_sidebar',
	chatTextarea: 'chat_textarea',
	editor: 'editor',
	chatWindow: 'chat_window',
	forward: 'forward',
	userAdd: 'user_add',
	chatCreateMenu: 'chat_create_menu',
	chatEmptyState: 'chat_empty_state',
	settings: 'settings',
	miniChat: 'mini_chat',
	stickerPackPopup: 'stickerpack_popup',
	taskCommentsLayout: 'tasksTask_tab',
	mentionPopup: 'mention_popup',
	textareaMentionPopup: 'textarea_mention_popup',
	im: 'im',
	chatTasks: 'chat_tasks',
	scheduledMessages: 'scheduled_messages',
	createMenu: 'create_menu',
	folderList: 'folder_list',
	chatList: 'chat_list',
	filterRow: 'filter_row',
	folderMenu: 'folder_menu',
	readAllButton: 'read_all_button',
	search: 'search',
	dateDivider: 'dateDivider',
	emptyState: 'empty_state',
	chatTopBar: 'chat_top_bar',
});

export const AnalyticsSubSection = Object.freeze({
	contextMenu: 'context_menu',
	sidebar: 'sidebar',
	chatWindow: 'chat_window',
	messageLink: 'message_link',
	chatSidebar: 'chat_sidebar',
	chatList: 'chat_list',
	window: 'window',
	membersPanel: 'user_list',
	recentContextMenu: 'recent_context_menu',
	recentChats: 'recent_chats',
	recentSearch: 'recent_search',
	chatHeader: 'chat_header',
	message: 'message',
	sharedLink: 'link',
	sharedLinkMenu: 'link_context_menu',
	sharedLinkCompactMenu: 'link_menu',
	chatTaskCard: 'chat_task_card',
	scheduledContextMenu: 'scheduled_context_menu',
	multiselectPanel: 'multiselect_panel',
	folderContextMenu: 'folder_context_menu',
	folderList: 'folder_list',
	threadContextMenu: 'thread_context_menu',
});

export const AnalyticsForwardTab = Object.freeze({
	all: 'all',
	chats: 'chats',
	tasks: 'tasks',
	projects: 'projects',
	channels: 'channels',
	copilot: 'copilot',
});

// Literals intentionally match AnalyticsForwardTab: the two objects answer different questions
// and are never merged. Change a value only together with the server and mobile folder maps.
export const AnalyticsFolderType = Object.freeze({
	all: 'all',
	userFolder: 'user_folder',
	tasks: 'tasks',
	channels: 'channels',
	projects: 'projects',
	copilot: 'copilot',
	lines: 'lines',
	vibecodeApp: 'vibecode',
});

export const AnalyticsElement = Object.freeze({
	initialBanner: 'initial_banner',
	videocall: 'videocall',
	audiocall: 'audiocall',
	startButton: 'start_button',
	more: 'more',
	taskButton: 'task_button',
	reactionPanel: 'reaction_panel',
	openButton: 'open_button',
	closeButton: 'close_button',
});

export const AnalyticsStatus = Object.freeze({
	success: 'success',
	error: 'error',
	errorTurnedOff: 'error_turnedoff',
	notFound: 'not_found',
});

export const CreateChatContext = Object.freeze({
	projectEmptyState: 'project_empty_state',
});

export const MessagePinsTypes = Object.freeze({
	single: 'single',
	multiple: 'multiple',
	selected: 'selected',
});

// The kind of the mark travels in its own slot of the existing pin events. The name and the values
// are shared with the mobile app: both platforms fall into one product report.
export const MessagePinType = Object.freeze({
	common: 'common',
	personal: 'personal',
});

export type MessagePinTypeItem = $Values<typeof MessagePinType>;

export const NotificationEntryPoint = Object.freeze({
	quickAccessLabel: 'bell_button',
});

// The gesture that led into a thread. Known to the client alone - the server sees the load of a
// discussion and not the way it was asked for.
export const ThreadOpenSource = Object.freeze({
	messagePlate: 'message_plate',
	threadList: 'thread_list',
	link: 'link',
	forwardedMessage: 'forwarded_message',
});

// Whether a discussion had any reply at the moment it was opened - the p5 of its open. That slot is
// free for a discussion: it names no chat at all, neither itself nor the one it hangs on (ARD section
// 2.2). Read off the same server aggregate the plate under the message counts by, and told apart from
// an unknown count: a discussion whose number of replies never reached the client leaves the slot
// empty rather than calling itself empty.
export const ThreadEmptiness = Object.freeze({
	empty: 'isEmpty_Y',
	notEmpty: 'isEmpty_N',
});

// The entry the jump was started from is reported as the section of the event, so the values are
// read from AnalyticsSection: two dictionaries holding the same wire value would drift apart.
export const DateNavigationEntryPoint = Object.freeze({
	search: AnalyticsSection.search,
	dateDivider: AnalyticsSection.dateDivider,
});
