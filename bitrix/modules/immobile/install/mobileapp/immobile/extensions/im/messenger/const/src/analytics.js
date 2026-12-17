/**
 * @module im/messenger/const/analytics
 */
jn.define('im/messenger/const/analytics', (require, exports, module) => {
	const CopilotChatType = Object.freeze({
		private: 'chatType_private',
		multiuser: 'chatType_multiuser',
	});

	const Event = Object.freeze({
		openChat: 'open_chat',
		openExisting: 'open_existing',
		openComments: 'open_comments',
		openCreateMenu: 'open_create_menu',
		createNewChat: 'create_new_chat',
		clickCreateNew: 'click_create_new',
		submitCreateNew: 'submit_create_new',
		clickCreateFolder: 'click_create_folder',
		addToFolder: 'add_to_folder',
		deleteFromFolder: 'delete_from_folder',
		openList: 'open_list',
		openFolder: 'open_folder',
		folderLimitException: 'folder_limit_exception',
		chatLimitException: 'chat_limit_exception',
		audioUse: 'audio_use',
		record: 'record',
		play: 'play',
		pause: 'pause',
		changeSpeed: 'change_speed',
		viewTranscription: 'view_transcription',
		openTab: 'open_tab',
		openMessenger: 'open_messenger',
		sendMessage: 'send_message',
		clickDelete: 'click_delete',
		cancelDelete: 'cancel_delete',
		delete: 'delete',
		view: 'view',
		click: 'click',
		clickEdit: 'click_edit',
		// The press and not what came of it: the outcome of the very same hide is counted by the
		// hide_folder / show_folder of the module, and two senders under one name would count the
		// app twice. Same split the click_delete of the app already lives in.
		clickHide: 'click_hide',
		clickShow: 'click_show',
		submitEdit: 'submit_edit',
		clickCallButton: 'click_call_button',
		saveToDisk: 'save_to_disk',
		downloadFile: 'download_file',
		downloadError: 'download_error',
		clickAddUser: 'click_add_user',
		openCalendar: 'open_calendar',
		openTasks: 'open_tasks',
		openFiles: 'open_files',
		clickCreate: 'click_create',
		clickCreateTask: 'click_create_task',
		clickCreateAiTask: 'click_create_ai_task',
		clickCreateEvent: 'click_create_event',
		clickCreateCheckIn: 'click_create_checkin',
		clickAttach: 'click_attach',
		clickAttachSource: 'click_attach_source',
		sendAttachSet: 'send_attach_set',
		galleryLimitException: 'gallery_limit_exception',
		cancelFileUpload: 'cancel_file_upload',
		pinMessage: 'pin_message',
		unpinMessage: 'unpin_message',
		openPinList: 'open_pinned_list',
		pinnedMessageLimitException: 'pinned_message_limit_exception',
		openSearch: 'open_search',
		startSearch: 'start_search',
		selectRecipient: 'select_recipient',
		forwardResult: 'forward_result',
		searchResult: 'search_result',
		cancelSearch: 'cancel_search',
		selectSearchResult: 'select_search_result',
		backToSearch: 'back_to_search',
		goToDate: 'go_to_date',
		clickRecentSuggest: 'click_recent_suggest',
		clickCreatePoll: 'click_create_poll',
		publishPoll: 'publish_poll',
		finishPoll: 'finish_poll',
		vote: 'vote',
		cancelVote: 'cancel_vote',
		copyPollLink: 'copy_poll_link',
		setOptions: 'set_options',
		isMultipleChoice: 'is_multiple_choice',
		setCancelVote: 'set_cancel_vote',
		pinChat: 'pin_chat',
		typeMessage: 'type_message',
		expandReactionList: 'expand_reaction_list',
		clickMessageViews: 'click_message_views',
		modeOn: 'mode_on',
		modeOff: 'mode_off',
		clickMCPIntegrations: 'click_mcp_integrations',
		suggestsShow: 'suggests_show',
		suggestsClick: 'suggests_click',
		clickStopGeneration: 'click_stop_generation',
		regenerateShow: 'regenerate_show',
		clickRegenerate: 'click_regenerate',
		modeChange: 'mode_change',
		openNotifications: 'open_notifications',
		openStickerTab: 'open_sticker_tab',
		clickCreateStickerPack: 'click_create_stickerpack',
		addStickerPack: 'add_stickerpack',
		addMentionedUser: 'add_mentioned_user',
		clickClearChatHistory: 'click_clear_chat_history',
		useTextFormatting: 'use_text_formatting',
		useChatFilter: 'use_chat_filter',
		showUnread: 'show_unread',
		readAll: 'read_all',

		clickReply: 'click_reply',
		copyMessage: 'copy_message',
		copyLink: 'copy_link',
		select: 'select',
		clickShare: 'click_share',
		askCopilot: 'ask_copilot',
		addFeedback: 'add_feedback',

		copyGuestLink: 'copy_guest_link',
		copyChatLink: 'copy_chat_link',
		viewJoinPopup: 'view_join_popup',

		clickSendLater: 'click_send_later',
		viewScheduled: 'view_scheduled',
		sendScheduledNow: 'send_scheduled_now',
		clickChangeTime: 'click_change_time',
		clickCopy: 'click_copy',
		seeLater: 'see_later',
		clickCreateThread: 'click_create_thread',
		openThreadList: 'open_thread_list',
		copyThreadId: 'copy_thread_id',
		openSourceMessage: 'open_source_message',
		requestTemplateOpenQuickPick: 'open_quick_pick',
		requestTemplateOpenWindow: 'open_window',
		requestTemplateSearch: 'search',
		requestTemplateSelectSection: 'select_section',
		requestTemplateLaunch: 'launch',
		requestTemplateCreate: 'create_personal',
		requestTemplateUpdate: 'update_personal',
		requestTemplateRemove: 'delete_personal',
		requestTemplateToggleFavorite: 'toggle_favorite',
	});

	/**
	 * @desc p1 values for the mode_change event (camelCase, aligned with web BitrixGPT 2.0)
	 */
	const ChatMode = Object.freeze({
		mcpOn: 'mcp_on',
		mcpOff: 'mcp_off',
		reasoningOn: 'reasoning_on',
		reasoningOff: 'reasoning_off',
		webSearchOn: 'webSearch_on',
		webSearchOff: 'webSearch_off',
		agentModeOn: 'agentMode_on',
		agentModeOff: 'agentMode_off',
		roleChange: 'role_change',
	});

	const Tool = Object.freeze({
		ai: 'ai',
		im: 'im',
		immobile: 'immobile',
		task: 'task',
	});

	const Category = Object.freeze({
		chatOperations: 'chat_operations',
		messenger: 'messenger',
		channel: 'channel',
		collab: 'collab',
		chat: 'chat',
		copilot: 'copilot',
		videoconf: 'videoconf',
		message: 'message',
		chatPopup: 'chat_popup',
		limitBanner: 'limit_banner',
		audiomessage: 'audiomessage',
		audioplayer: 'audioplayer',
		videomessage: 'videomessage',
		stickers: 'stickers',
		project: 'project',
		folders: 'folders',
		requestTemplateLibrary: 'request_template_library',
	});

	const Type = Object.freeze({
		Tab: {
			task: 'tasksTask',
			copilot: 'copilot',
			channel: 'channel',
			collab: 'collab',
			project: 'project',
			openlines: 'openlines',
		},

		/**
		 * @desc folder.code -> report dictionary value. Source of the values is the analytics label
		 *       table, and only the codes it gives a value to are listed here: 'default' has none, and
		 *       the member folders of the composite "All" get no tab, so nothing ever reports them.
		 *       The 'all' value is kept out of open_folder by a type set of its own, and 'vibecode' out
		 *       of the folder events altogether; both exclusions live in the sender, so what these two
		 *       values feed is c_section, and their absence there is deliberate, not a forgotten case.
		 */
		Folder: {
			all: 'all',
			tasksTask: 'tasks',
			copilot: 'copilot',
			openChannel: 'channels',
			collab: 'projects',
			lines: 'lines',
			vibecodeApp: 'vibecode',
		},
		Dialog: {
			user: 'user',
			chat: 'chat',
			open: 'open',
			lines: 'lines',
			general: 'general',
			videoconf: 'videoconf',
			announcement: 'announcement',
			call: 'call',
			support24Notifier: 'support24Notifier',
			support24Question: 'support24Question',
			crm: 'crm',
			sonetGroup: 'sonetGroup',
			calendar: 'calendar',
			tasks: 'tasks',
			thread: 'thread',
			mail: 'mail',
			private: 'user', // for analytics type list: private === user
			copilot: 'copilot',
			comment: 'comment',
			channel: 'channel',
			openChannel: 'openChannel',
			generalChannel: 'generalChannel',
			collab: 'collab',
			project: 'project',
			tasksTask: 'tasksTask', // task comment chat
			custom: 'custom', // case for custom dialog type
			notes: 'notes',
			aiAssistant: 'aiAssistant',
		},

		/**
		 * @desc select_recipient sources that are not forward picker tabs:
		 * recent — picker without tabs (old app builds and guests),
		 * searchResult — recipient picked from search results,
		 * notes — recipient is the self chat
		 */
		ForwardRecipient: {
			recent: 'recent',
			searchResult: 'search_result',
			notes: 'notes',
		},
		ForwardResult: {
			initial: 'initial',
			retry: 'retry',
		},

		/**
		 * @desc Source behind a tile of the attach sheet. The values repeat the source ids the native
		 *       call carries, so the report reads the same source name the call does.
		 */
		AttachSource: {
			mediateka: 'mediateka',
			camera: 'camera',
			disk: 'disk',
			files: 'files',
		},

		/**
		 * @desc Whether the composition or the order of the set was changed inside the attach surface.
		 *       The axis feeds the success metric of the preview and is the only reason the publication
		 *       reports anything at all.
		 */
		AttachSetComposition: {
			changed: 'changed',
			unchanged: 'unchanged',
		},

		/** @deprecated the region approach bellow is deprecated, use nested objects instead */

		ai: 'ai',

		/* region tabs type */
		notifications: 'notifications',
		openlines: 'openlines',

		/* region dialog type */
		user: 'user',
		private: 'user', // for analytics type list: private === user
		chat: 'chat',
		open: 'open',
		general: 'general',
		videoconf: 'videoconf',
		announcement: 'announcement',
		call: 'call',
		support24Notifier: 'support24Notifier',
		support24Question: 'support24Question',
		crm: 'crm',
		sonetGroup: 'sonetGroup',
		calendar: 'calendar',
		tasks: 'tasks',
		thread: 'thread',
		mail: 'mail',
		lines: 'lines',
		copilot: 'copilot',
		channel: 'channel',
		openChannel: 'openChannel',
		generalChannel: 'generalChannel',
		comment: 'comment',
		custom: 'custom', // case for custom dialog type
		limitOfficeChatingHistory: 'limit_office_chating_history',
		collab: 'collab',
		notes: 'notes',
		aiAssistant: 'aiAssistant',

		/* region call type */
		privateCall: 'private',
		groupCall: 'group',

		/* region file type */
		image: 'image',
		video: 'video',
		audio: 'audio',
		file: 'file',

		/* region media type */
		media: 'media',
		files: 'files',

		/* region pins type */
		singlePin: 'single',
		multiplePins: 'multiple',
		selectedPin: 'selected',
		allPins: 'all',

		/* region vote type */
		votePublic: 'public',
		voteAnonymous: 'anonymous',

		/* region vote finisher type */
		voteFinisherUser: 'user',
		voteFinisherAutoTimer: 'autotimer',

		/* region vote answers type */
		voteAnswersTwo: 'two',
		voteAnswersMultiple: 'multiple',

		/* region vote link copy source type */
		voteLinkCopySourceMessage: 'message_link',
		voteLinkCopySourceResult: 'poll_results',

		/* region message type */
		deletedMessage: 'deleted_message',

		think: 'think',

		/* region folder type */
		empty: 'empty',
		nonEmpty: 'non_empty',
		userFolder: 'user_folder',
	});

	const Section = Object.freeze({
		copilotTab: 'copilot_tab',
		chatTab: 'chat_tab',
		channelTab: 'channel_tab',
		taskTab: 'tasksTask_tab',
		projectTab: 'project_tab',
		// inside an open project: its nested tabs are chats of one project, not a global tab
		project: 'project',
		notificationTab: 'notification_tab',
		sidebar: 'sidebar',
		activeChat: 'active_chat',
		popup: 'popup',
		mention: 'mention',
		textareaMentionPopup: 'textarea_mention_popup',
		link: 'link',
		chatHistory: 'chat_history',
		chatStart: 'chat_start',
		messageLink: 'message_link',
		chatWindow: 'chat_window',
		chatMobile: 'chat_mobile',
		taskChat: 'task_chat',
		chatTasks: 'chat_tasks',
		chatSidebar: 'chat_sidebar',
		chatHeader: 'chat_header',
		comments: 'comments',
		editor: 'editor',
		chatTextarea: 'chat_textarea',
		messageContextMenu: 'message_context_menu',
		callMessage: 'call_message',
		messenger: 'messenger',
		stickerPackPopup: 'stickerpack_popup',
		chatList: 'chat_list',
		search: 'search',
		dateDivider: 'dateDivider',
		forward: 'forward',
		updateChatTab: 'updateChat_tab',
		createChatTab: 'createChat_tab',
		userFolder: 'user_folder',
		scheduledMessages: 'scheduled_messages',
		createBox: 'create_box',
		folderList: 'folder_list',
	});

	/**
	 * @desc Entry the jump to a date was started from. The go-to-date event reports it as its own
	 * section, so the values are read from `Section`: a second copy of the same wire value is what
	 * drifts apart. They mirror `DateNavigationEntryPoint` of `im.v2.lib.analytics` literally -
	 * differing would make the two platforms incomparable.
	 */
	const DateNavigationEntryPoint = Object.freeze({
		search: Section.search,
		dateDivider: Section.dateDivider,
	});

	const SubSection = Object.freeze({
		window: 'window',
		contextMenu: 'context_menu',
		fromContextMenu: 'from_context_menu',
		multiselectPanel: 'multiselect_panel',
		chatList: 'chat_list',
		chat: 'chat',
		taskCard: 'task_card',
		folderList: 'folder_list',
		folderContextMenu: 'folder_context_menu',
		settings: 'settings',
		recentContextMenu: 'recent_context_menu',
		recentSwipeMenu: 'recent_swipe_menu',
		// sidebar sharing link; values mirror web ChatInviteLink: the row copies directly,
		// the select menu is the employee/guest chooser, the more menu is the full link menu
		sharingLinkRow: 'link',
		sharingLinkSelectMenu: 'link_menu',
		sharingLinkMoreMenu: 'link_context_menu',
		scheduledContextMenu: 'scheduled_context_menu',
		// the list of threads as the way into a discussion - the only entry open_existing names, the
		// one the report compares against open_thread_list. Every other way in leaves the slot empty
		threadFromList: 'thread_list',
		// the menu of the thread as a whole: what its items address is the discussion and not the
		// single reply the context menu of a message speaks about
		threadContextMenu: 'thread_context_menu',
	});

	const Element = Object.freeze({
		ForwardResult: {
			limitReached: 'limit_reached',
			limitNotReached: 'limit_not_reached',
		},
		push: 'push',
		main: 'main',
		more: 'more',
		videocall: 'videocall',
		audiocall: 'audiocall',
		startMessage: 'start_message',
		finishMessage: 'finish_message',
	});

	const P3 = Object.freeze({
		isMemberY: 'isMember_Y',
		isMemberN: 'isMember_N',
	});

	// The slot a chat spends on its own id. A discussion names no chat there - neither itself nor the
	// one it hangs on - so the open of a discussion puts in it whether that discussion had any reply
	// at the moment it was opened, read off the same server aggregate the plate under the message
	// counts by. A count that never reached the client leaves the slot empty rather than calling the
	// discussion empty.
	const P5 = Object.freeze({
		isEmptyY: 'isEmpty_Y',
		isEmptyN: 'isEmpty_N',
	});

	const P1 = Object.freeze({
		openChannel: 'chatType_channelOpen',
		channel: 'chatType_channel',
		generalChannel: 'chatType_channelGeneral',
		// singular, as every emitter of the client already builds it out of the chat type and as the
		// server now sends it too; the plural of this table reached no label
		comment: 'chatType_comment',
		user: 'chatType_private',
		open: 'chatType_groupOpen',
		chat: 'chatType_groupClosed',
		general: 'chatType_general',
		tasks: 'chatType_tasks',
		calendar: 'chatType_calendar',
		videoconf: 'chatType_videoconf',
		call: 'chatType_call',
		crm: 'chatType_crm',
		mail: 'chatType_mail',
		sonetGroup: 'chatType_sonetGroup',
		copilot: 'chatType_copilot',
		collab: 'chatType_project',
		notes: 'chatType_notes',
	});

	/**
	 * keys are associated with UserType
	 * @see UserType
	 */
	const P2 = Object.freeze({
		user: 'user_intranet',
		extranet: 'user_extranet',
		collaber: 'user_collaber',
		guest: 'user_guest',
	});

	/**
	 * The kind of the mark travels in its own slot of the existing pin events. The name and the
	 * values are shared with the web client: both platforms fall into one product report.
	 */
	const MessagePinType = Object.freeze({
		common: 'common',
		personal: 'personal',
	});

	const Status = Object.freeze({
		notFound: 'not_found',
		success: 'success',
		partial: 'partial',
		error: 'error',
	});

	const DownloadErrorStatus = {
		toDisk: 'download_to_disk_error',
		toGallery: 'download_to_gallery_error',
		multipleFiles: 'multiple_files_download_error',
		toDevice: 'download_to_device_error',
	};

	const Analytics = Object.freeze({
		CopilotChatType,
		ChatMode,
		DateNavigationEntryPoint,
		Event,
		Tool,
		Category,
		Type,
		Section,
		SubSection,
		Element,
		P1,
		P2,
		P3,
		P5,
		MessagePinType,
		Status,
		DownloadErrorStatus,
	});

	module.exports = { Analytics };
});
