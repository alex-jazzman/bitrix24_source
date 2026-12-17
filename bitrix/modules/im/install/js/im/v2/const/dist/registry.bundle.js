/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, imopenlines_v2_const) {
	'use strict';

	const RestMethod = {
		imV2ChatDetachToParent: 'im.v2.Chat.detachFromParent',
		imV2ChatAttachToParent: 'im.v2.Chat.attachToParent',
		imV2ChatLoad: 'im.v2.Chat.load',
		imV2ChatGetDialogId: 'im.v2.Chat.getDialogId',
		imV2ChatShallowLoad: 'im.v2.Chat.shallowLoad',
		imV2ChatLoadInContext: 'im.v2.Chat.loadInContext',
		imV2ChatLoadContext: 'im.v2.Chat.loadInContext',
		imV2ChatAdd: 'im.v2.Chat.add',
		imV2ChatUpdate: 'im.v2.Chat.update',
		imV2ChatAddUsers: 'im.v2.Chat.addUsers',
		imV2ChatStructureLink: 'im.v2.Chat.Structure.link',
		imV2ChatDelete: 'im.v2.Chat.delete',
		imV2ChatUpdateAvatar: 'im.v2.Chat.updateAvatar',
		imV2ChatRead: 'im.v2.Chat.read',
		imV2ChatReadAll: 'im.v2.Chat.readAll',
		imV2ChatReadAllByType: 'im.v2.Chat.readByType',
		imV2ChatReadByRecentType: 'im.v2.Chat.readByRecentSection',
		imV2ChatUnread: 'im.v2.Chat.unread',
		imV2ChatJoin: 'im.v2.Chat.join',
		imV2ChatDeleteUser: 'im.v2.Chat.deleteUser',
		imV2ChatExtendPullWatch: 'im.v2.Chat.extendPullWatch',
		imV2RecentChannelExtendPullWatch: 'im.v2.Recent.Channel.extendPullWatch',
		imV2ChatMessageGetContext: 'im.v2.Chat.Message.getContext',
		imV2ChatMessageSend: 'im.v2.Chat.Message.send',
		imV2ChatMessageList: 'im.v2.Chat.Message.list',
		imV2ChatMessageTail: 'im.v2.Chat.Message.tail',
		imV2ChatMessageRead: 'im.v2.Chat.Message.read',
		imV2ChatMessageMark: 'im.v2.Chat.Message.mark',
		imV2ChatMessageUnread: 'im.v2.Chat.Message.unread',
		imV2ChatMessageDelete: 'im.v2.Chat.Message.delete',
		imV2ChatMessageUpdate: 'im.v2.Chat.Message.update',
		imV2ChatMessageReactionAdd: 'im.v2.Chat.Message.Reaction.add',
		imV2ChatMessageReactionDelete: 'im.v2.Chat.Message.Reaction.delete',
		imV2ChatMessageReactionTail: 'im.v2.Chat.Message.Reaction.tail',
		imV2ChatMessagePin: 'im.v2.Chat.Message.pin',
		imV2ChatMessageUnpin: 'im.v2.Chat.Message.unpin',
		imV2ChatMessagePinPersonal: 'im.v2.Chat.Message.pinPersonal',
		imV2ChatMessageUnpinPersonal: 'im.v2.Chat.Message.unpinPersonal',
		imV2ChatMessageVoteSend: 'im.v2.Chat.Message.Vote.send',
		imV2ChatMessageBlockActionRun: 'im.v2.Chat.Message.Block.Action.run',
		imV2ChatMessageBlockFormSubmit: 'im.v2.Chat.Message.Block.Form.submit',
		imV2ChatMessageTailViewers: 'im.v2.Chat.Message.tailViewers',
		imV2ChatMessageDeleteRichUrl: 'im.v2.Chat.Message.deleteRichUrl',
		imV2ChatMessageCommentInfoList: 'im.v2.Chat.Message.CommentInfo.list',
		imV2ChatMessageDateNavigationGetCalendar: 'im.v2.Chat.Message.DateNavigation.getCalendar',
		imV2ChatMessageDateNavigationResolveDate: 'im.v2.Chat.Message.DateNavigation.resolveDate',
		imV2ChatAnchorRead: 'im.v2.Chat.Anchor.read',
		imV2ChatPinTail: 'im.v2.Chat.Pin.tail',
		imV2ChatMentionList: 'im.v2.Chat.Mention.list',
		imV2ChatCommandList: 'im.v2.Chat.Command.list',
		imV2ChatListShared: 'im.v2.Chat.listShared',
		imV2ChatCommentSubscribe: 'im.v2.Chat.Comment.subscribe',
		imV2ChatCommentUnsubscribe: 'im.v2.Chat.Comment.unsubscribe',
		imV2ChatCommentReadAll: 'im.v2.Chat.Comment.readAll',
		imV2ChatCommentList: 'im.v2.Chat.Comment.list',
		imV2ChatAddManagers: 'im.v2.Chat.addManagers',
		imV2ChatDeleteManagers: 'im.v2.Chat.deleteManagers',
		imV2ChatMessageDisappear: 'im.v2.Chat.Message.disappear',
		imV2ChatSetMessagesAutoDeleteDelay: 'im.v2.Chat.setMessagesAutoDeleteDelay',
		imV2SettingsGeneralUpdate: 'im.v2.Settings.General.update',
		imV2SettingsGeneralList: 'im.v2.Settings.General.list',
		imV2SettingsNotifyUpdate: 'im.v2.Settings.Notify.update',
		imV2SettingsNotifySwitchScheme: 'im.v2.Settings.Notify.switchScheme',
		imV2DesktopLogout: 'im.v2.Desktop.logout',
		imV2UpdateState: 'im.v2.UpdateState.getStateData',
		imV2BetaEnable: 'im.v2.Beta.enable',
		imV2BetaDisable: 'im.v2.Beta.disable',
		imV2ChatTaskPrepare: 'im.v2.Chat.Task.prepare',
		imV2ChatTaskCreateByAi: 'im.v2.Chat.Task.createByAi',
		imV2ChatFlowPrepare: 'im.v2.Chat.Flow.prepare',
		imV2RecentChannelTail: 'im.v2.Recent.Channel.Tail',
		imV2RecentCollabTail: 'im.v2.Recent.Collab.Tail',
		imV2RecentExternalChatTail: 'im.v2.Recent.ExternalChat.Tail',
		imV2RecentTail: 'im.v2.Recent.tail',
		imV2RecentLoad: 'im.v2.Recent.load',
		imV2ChatCopilotUpdateRole: 'im.v2.Chat.Copilot.updateRole',
		imV2ChatCopilotUpdateAiModel: 'im.v2.Chat.Copilot.updateEngine',
		imV2CopilotMessageRegenerate: 'im.v2.Copilot.Message.regenerate',
		imV2CopilotDraftChatGet: 'im.v2.Copilot.DraftChat.get',
		imV2CopilotGenerationStop: 'im.v2.Copilot.Generation.stop',
		imV2ChatDictationTranscribe: 'im.v2.Chat.Dictation.transcribe',
		imV2AccessCheck: 'im.v2.Access.check',
		imV2ChatMemberEntitiesList: 'im.v2.Chat.MemberEntities.list',
		imV2ChatMemberCheckMembership: 'im.v2.Chat.Member.checkMembership',
		imV2ChatInputActionNotify: 'im.v2.Chat.InputAction.notify',
		imV2DiskFileSave: 'im.v2.Disk.File.save',
		imV2FileDownload: 'im.v2.File.download',
		imV2ChatBotSendContext: 'im.v2.Chat.Bot.sendContext',
		imV2ChatMemberTail: 'im.v2.Chat.Member.tail',
		imV2DiskFileTranscribe: 'im.v2.Disk.File.transcribe',
		imV2ChatSharedLinkGetIndividual: 'im.v2.Chat.SharingLink.getIndividual',
		imV2ChatJoinByCode: 'im.v2.Chat.joinByCode',
		imV2ChatSharedLinkRevoke: 'im.v2.Chat.SharingLink.revoke',
		imV2ChatSharedLinkRegenerateIndividual: 'im.v2.Chat.SharingLink.regenerateIndividual',
		imV2GuestLinkGenerate: 'im.v2.Guest.Link.generate',
		imV2GuestLinkRegenerate: 'im.v2.Guest.Link.regenerate',
		imV2GuestLinkRevoke: 'im.v2.Guest.Link.revoke',
		imV2GuestLinkInviteByEmail: 'im.v2.Guest.Link.inviteByEmail',
		imV2GuestLinkInviteByPhoneNumber: 'im.v2.Guest.Link.inviteByPhoneNumber',
		imV2ChatFilterUsersByParticipation: 'im.v2.Chat.Member.filterUsersByParticipation',
		imV2RecentPin: 'im.v2.Chat.pin',
		imV2RecentUnpin: 'im.v2.Chat.unpin',
		imV2GuestSetName: 'im.v2.Guest.setName',
		imV2FolderList: 'im.v2.Folder.list',
		imV2FolderRecentTail: 'im.v2.Folder.Recent.tail',
		imV2FolderAdd: 'im.v2.Folder.add',
		imV2FolderUpdate: 'im.v2.Folder.update',
		imV2FolderDelete: 'im.v2.Folder.delete',
		imV2FolderHide: 'im.v2.Folder.hide',
		imV2FolderShow: 'im.v2.Folder.show',
		imV2FolderReadAll: 'im.v2.Folder.readAll',
		imV2FolderMute: 'im.v2.Folder.mute',
		imV2FolderUnmute: 'im.v2.Folder.unmute',
		imV2FolderSort: 'im.v2.Folder.sort',
		imV2FolderSaveList: 'im.v2.Folder.saveList',
		imV2FolderAddChats: 'im.v2.Folder.addChats',
		imV2FolderGetSources: 'im.v2.Folder.getSources',
		imV2FolderUpdateSources: 'im.v2.Folder.updateSources',
		imV2ChatClearHistory: 'im.v2.Chat.clearHistory',
		imV2ChatClearHistoryForAll: 'im.v2.Chat.clearHistoryForAll',
		imV2StickerPackLoad: 'im.v2.Sticker.Pack.load',
		imV2StickerPackTail: 'im.v2.Sticker.Pack.tail',
		imV2StickerPackGet: 'im.v2.Sticker.Pack.get',
		imV2StickerPackAdd: 'im.v2.Sticker.Pack.add',
		imV2StickerPackDelete: 'im.v2.Sticker.Pack.delete',
		imV2StickerPackLink: 'im.v2.Sticker.Pack.link',
		imV2StickerPackUnlink: 'im.v2.Sticker.Pack.unlink',
		imV2StickerPackRename: 'im.v2.Sticker.Pack.rename',
		imV2StickerRecentDelete: 'im.v2.Sticker.Recent.delete',
		imV2StickerRecentDeleteAll: 'im.v2.Sticker.Recent.deleteAll',
		imV2StickerAdd: 'im.v2.Sticker.add',
		imV2StickerDelete: 'im.v2.Sticker.delete',
		imV2AnchorRead: 'im.v2.Anchor.read',
		imV2ScheduledMessageCreate: 'im.v2.Chat.Message.ScheduledMessage.create',
		imV2ScheduledMessageGetList: 'im.v2.Chat.Message.ScheduledMessage.getList',
		imV2ScheduledMessageSendNow: 'im.v2.Chat.Message.ScheduledMessage.sendNow',
		imV2ScheduledMessageUpdate: 'im.v2.Chat.Message.ScheduledMessage.update',
		imV2ScheduledMessageReschedule: 'im.v2.Chat.Message.ScheduledMessage.reschedule',
		imV2ScheduledMessageDelete: 'im.v2.Chat.Message.ScheduledMessage.delete',
		imV2PromotionRead: 'im.v2.Promotion.read',
		imV2SearchMessageSearch: 'im.v2.Search.Message.search',
		imV2CallZoomCreate: 'im.v2.Call.Zoom.create',
		imCallBetaCreateRoom: 'im.call.beta.createRoom',
		imMessageAdd: 'im.message.add',
		imMessageCommand: 'im.message.command',
		imChatMute: 'im.chat.mute',
		imChatUpdateTitle: 'im.chat.updateTitle',
		imChatFileCollectionGet: 'im.chat.file.collection.get',
		imChatFileGet: 'im.chat.file.get',
		imChatUrlGet: 'im.chat.url.get',
		imChatUrlDelete: 'im.chat.url.delete',
		imChatTaskGet: 'im.chat.task.get',
		imChatTaskDelete: 'im.chat.task.delete',
		imChatCalendarGet: 'im.chat.calendar.get',
		imChatFavoriteAdd: 'im.chat.favorite.add',
		imChatFavoriteDelete: 'im.chat.favorite.delete',
		imChatFavoriteGet: 'im.chat.favorite.get',
		imChatFavoriteCounterGet: 'im.chat.favorite.counter.get',
		imChatUrlCounterGet: 'im.chat.url.counter.get',
		imChatPinGet: 'im.chat.pin.get',
		imChatPinAdd: 'im.chat.pin.add',
		imChatPinDelete: 'im.chat.pin.delete',
		imChatCalendarPrepare: 'im.chat.calendar.prepare',
		imChatCalendarAdd: 'im.chat.calendar.add',
		imChatCalendarDelete: 'im.chat.calendar.delete',
		imChatUserDelete: 'im.chat.user.delete',
		imChatUserAdd: 'im.chat.user.add',
		imDialogWriting: 'im.dialog.writing',
		imDialogUsersList: 'im.dialog.users.list',
		imDialogMessagesSearch: 'im.dialog.messages.search',
		imUserGet: 'im.user.get',
		imUserListGet: 'im.user.list.get',
		imUserStatusSet: 'im.user.status.set',
		imUserStatusIdleStart: 'im.user.status.idle.start',
		imUserStatusIdleEnd: 'im.user.status.idle.end',
		imDiskFolderGet: 'im.disk.folder.get',
		imDiskFolderListGet: 'im.disk.folder.list.get',
		imDiskFilePreviewUpload: 'disk.api.file.attachPreview',
		imDiskFileCommit: 'im.disk.file.commit',
		imDiskFileDelete: 'im.disk.file.delete',
		imDiskFileSave: 'im.disk.file.save',
		imRecentGet: 'im.recent.get',
		imRecentList: 'im.recent.list',
		imRecentPin: 'im.recent.pin',
		imRecentHide: 'im.recent.hide',
		imNotifyGet: 'im.notify.get',
		imNotifyRead: 'im.notify.read',
		imNotifyReadAll: 'im.notify.read.all',
		imV2NotifyRead: 'im.v2.Notify.read',
		imV2NotifyReadAll: 'im.v2.Notify.readAll',
		imNotifySchemaGet: 'im.notify.schema.get',
		imNotifyHistorySearch: 'im.notify.history.search',
		imNotifyAnswer: 'im.notify.answer',
		imCallBackgroundGet: 'call.Desktop.Background.get',
		imCallBackgroundCommit: 'call.Desktop.Background.commit',
		imCallBackgroundDelete: 'call.Desktop.Background.delete',
		imCallMaskGet: 'call.Desktop.Mask.get',
		imSmilesGet: 'smile.get',
		imPromotionRead: 'im.promotion.read',
		imBotGiphyListPopular: 'imbot.Giphy.listPopular',
		imBotGiphyList: 'imbot.Giphy.list',
		imBotDialogVote: 'imbot.dialog.vote',
		imBotNetworkChatCount: 'imbot.Network.Chat.count',
		imBotNetworkChatList: 'imbot.Network.Chat.list',
		imBotNetworkChatAdd: 'imbot.Network.Chat.add',
		linesDialogGet: 'imopenlines.dialog.get',
		socialnetworkCollabCreate: 'socialnetwork.collab.Collab.add',
		socialnetworkCollabUpdate: 'socialnetwork.collab.Collab.update',
		socialnetworkCollabDelete: 'socialnetwork.collab.Collab.delete',
		socialnetworkMemberAdd: 'socialnetwork.collab.Member.add',
		socialnetworkMemberDelete: 'socialnetwork.collab.Member.delete',
		socialnetworkMemberLeave: 'socialnetwork.collab.Member.leave',
		intranetInviteGetLinkByCollabId: 'intranet.invite.getLinkByCollabId',
		intranetInviteRegenerateLinkByCollabId: 'intranet.invite.regenerateLinkByCollabId',
		imV2McpSendSelectionHintOnce: 'aiassistant.api.McpHint.sendSelectionHintOnce',
		imV2McpSelectionSave: 'aiassistant.api.McpSelection.save',
		imV2McpSelectionClear: 'aiassistant.api.McpSelection.clear'
	};

	const EventType = {
		// internal
		dialog: {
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
			openPinnedList: 'IM:Dialog:openPinnedList'
		},
		textarea: {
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
			dictationResult: 'IM:Textarea:dictationResult'
		},
		sidebar: {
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
			openDateNavigationCalendar: 'IM:Sidebar:openDateNavigationCalendar'
		},
		header: {
			openAddToChatPopup: 'IM:Header:openAddToChatPopup'
		},
		search: {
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
			returnFocusToSearch: 'IM:Search:returnFocusToSearch'
		},
		recent: {
			openSearch: 'IM.Recent:openSearch',
			openNestedList: 'IM.Recent:openNestedList',
			closeNestedList: 'IM.Recent:closeNestedList',
			dayChanged: 'IM.Recent:dayChanged'
		},
		mention: {
			selectItem: 'IM:Mention:selectItem',
			onAddUserToChat: 'IM:Mention:onAddUserToChat',
			onNestedMenuClosed: 'IM:Mention:onNestedMenuClosed'
		},
		request: {
			onAuthError: 'IM:request:onAuthError'
		},
		audioPlayer: {
			pause: 'IM:AudioPlayer:pause'
		},
		roundVideoPlayer: {
			onClickPlay: 'IM:RoundVideoPlayer:onClickPlay'
		},
		player: {
			playNext: 'IM:Player:playNext',
			rateChange: 'IM:Player:rateChange',
			scrollToRecord: 'IM:Player:scrollToRecord'
		},
		playback: {
			onServiceStart: 'IM:Playback:onServiceStart',
			onExternalPlayerStart: 'IM:Playback:onExternalPlayerStart',
			onTrackEnded: 'IM:Playback:onTrackEnded',
			onTrackFailed: 'IM:Playback:onTrackFailed',
			onServiceClose: 'IM:Playback:onServiceClose',
			onQueueAdvance: 'IM:Playback:onQueueAdvance'
		},
		key: {
			onBeforeEscape: 'IM:Keys:onBeforeEscape'
		},
		notifier: {
			onBeforeShowMessage: 'IM:Notifier:onBeforeShowMessage'
		},
		notification: {
			onFilterAuthorPopupStateChange: 'IM:Notification:Filter:onAuthorPopupStateChange',
			onFilterAuthorTagAdd: 'IM:Notification:Filter:onAuthorTagAdd',
			onFilterAuthorTagRemove: 'IM:Notification:Filter:onAuthorTagRemove'
		},
		// external
		messenger: {
			onReady: 'IM:Messenger:onReady',
			// MessengerRoot is mounted
			onClose: 'IM:Messenger:onClose' // the surface is gone: unmount or slider close
		},
		layout: {
			onLayoutChange: 'IM.Layout:onLayoutChange',
			onOpenNotifications: 'IM.Layout:onOpenNotifications'
		},
		slider: {
			onClose: 'onChatSliderClose'
		},
		counter: {
			onNotificationCounterChange: 'onImUpdateCounterNotify',
			onChatCounterChange: 'onImUpdateCounterMessage',
			onImUpdateCounter: 'onImUpdateCounter',
			onUpdate: 'IM.Counters:onUpdate'
		},
		task: {
			onMembersCountChange: 'tasks:card:onMembersCountChange',
			openCardFromMessage: 'tasks:chat-action:before-execute'
		},
		collab: {
			onFirstOpen: 'IM:Collab:onFirstOpen'
		},
		call: {
			onFold: 'CallController::onFold',
			onJoinFromRecentItem: 'IM.Call:onJoinFromRecentItem'
		},
		lines: {
			onInit: 'onLinesInit',
			openChat: 'openLinesChat',
			onChatOpen: 'onLinesChatOpen'
		},
		desktop: {
			onInit: 'onDesktopInit',
			onReload: 'onDesktopReload',
			onSyncPause: 'onDesktopSyncPause',
			onUserAway: 'BXUserAway',
			onWakeUp: 'BXWakeAction',
			onBxLink: 'BXProtocolUrl',
			onExit: 'BXExitApplication',
			onIconClick: 'BXApplicationClick',
			onNewTabClick: 'BXNewTabClick'
		},
		sending: {
			onBeforeAddMessageToModel: 'IM:Textarea:onBeforeAddMessageToModel'
		},
		guest: {
			onAfterGuestNamePopupClose: 'IM:Guest:onAfterGuestNamePopupClose',
			/**
			 * Emitted when an already identified guest (the guest-name popup will NOT be shown)
			 * opens a chat. On the first visit — when the popup will be shown — this event is
			 * NOT emitted: identification is signalled by the popup via `onAfterGuestNamePopupClose`.
			 * Payload: { dialogId: string }.
			 */
			onInitialChatOpen: 'IM:Guest:onInitialChatOpen'
		}
	};

	const ChatType = Object.freeze({
		user: 'user',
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
		taskComments: 'tasksTask',
		thread: 'thread',
		mail: 'mail',
		lines: 'lines',
		copilot: 'copilot',
		channel: 'channel',
		openChannel: 'openChannel',
		generalChannel: 'generalChannel',
		comment: 'comment',
		collab: 'collab',
		vibecodeApp: 'vibecodeApp'
	});
	const DialogScrollThreshold = Object.freeze({
		none: 'none',
		nearTheBottom: 'nearTheBottom',
		halfScreenUp: 'halfScreenUp'
	});
	const DialogBlockType = Object.freeze({
		dateGroup: 'dateGroup',
		authorGroup: 'authorGroup',
		newMessages: 'newMessages',
		markedMessages: 'markedMessages'
	});
	const DialogAlignment = Object.freeze({
		left: 'left',
		center: 'center'
	});

	// Where an open chat is rendered. The surface provides it, components under it read it through
	// inject, so a component can tell the main messenger from the embedded copilot widget.
	const CHAT_SURFACE = 'chatSurface';
	const ChatSurface = Object.freeze({
		main: 'chat_main',
		sidebar: 'chat_sidebar'
	});
	const DialogIdChatPrefix = 'chat';
	const TempAiAssistantPrefix = 'temp-ai-assistant';

	const CopilotRole = {
		universalCode: 'copilot_assistant'
	};
	const CopilotGenerationStatus = {
		generating: 'generating',
		stopped: 'stopped',
		completed: 'completed',
		error: 'error'
	};

	// restoring is the set of the chat being read on its opening, saving is a choice of the user being
	// written: both are a request in flight, but only the first one leaves the user without a set to edit
	const CopilotMcpSelectionStatus = {
		restoring: 'restoring',
		saving: 'saving',
		ready: 'ready',
		partial: 'partial',
		error: 'error',
		unavailable: 'unavailable'
	};

	// Refusal codes of the MCP selection saving. They come from aiassistant as plain strings: the
	// constants behind them are private there, so im keeps its own dictionary of the codes it reacts to.
	const CopilotMcpSelectionError = {
		authIdsInvalid: 'MCP_AUTH_IDS_INVALID',
		authNotAvailable: 'MCP_AUTH_NOT_AVAILABLE',
		featureUnavailable: 'MCP_FEATURE_UNAVAILABLE',
		persistenceFailed: 'PERSISTENCE_FAILED'
	};
	const AiAssistantSearchBlockName = 'aiAssistantSearch';

	// The server sends COPILOT_SIMPLE_REASONING_PLAN; the message model converts params keys to
	// camelCase before the field whitelist sees them, so this is both the incoming key and the field.
	const CopilotSimpleReasoningPlanField = 'copilotSimpleReasoningPlan';

	// Seconds from startedAt past which a plan is no longer played. Normative and shared with the server
	// (ReasoningPlanPosition::STALE_PLAN_LIMIT): the model refuses offsets beyond it, the show stops on it.
	const CopilotSimpleReasoningStalePlanLimit = 900;

	// Offsets are cumulative seconds from startedAt, rolled by the server once per turn. The first
	// position has offset zero, so the show starts as soon as the placeholder arrives.

	const FileStatus = Object.freeze({
		upload: 'upload',
		wait: 'wait',
		progress: 'progress',
		done: 'done',
		error: 'error',
		preparing: 'preparing'
	});
	const FileType = Object.freeze({
		image: 'image',
		video: 'video',
		audio: 'audio',
		file: 'file'
	});
	const FileIconType = Object.freeze({
		file: 'file',
		image: 'image',
		audio: 'audio',
		video: 'video',
		code: 'code',
		call: 'call',
		attach: 'attach',
		quote: 'quote',
		gallery: 'gallery'
	});
	const FileViewerContext = Object.freeze({
		dialog: 'dialog',
		sidebarMain: 'sidebarMain',
		sidebarTabBriefs: 'sidebarTabBriefs',
		sidebarTabFiles: 'sidebarTabFiles',
		sidebarTabMedia: 'sidebarTabMedia',
		sidebarTabFileUnsorted: 'sidebarTabFileUnsorted'
	});
	const AudioPlaybackRate = Object.freeze({
		1: 1,
		1.5: 1.5,
		2: 2
	});
	const AudioPlaybackState = Object.freeze({
		play: 'play',
		pause: 'pause',
		stop: 'stop',
		none: 'none'
	});
	const PlaylistScope = {
		chat: 'chat',
		sidebar: 'sidebar'
	};
	const PlaybackTrackState = {
		loading: 'loading',
		playing: 'playing',
		paused: 'paused',
		loadingError: 'loadingError',
		unsupportedFormat: 'unsupportedFormat',
		fileProcessing: 'fileProcessing',
		accessDenied: 'accessDenied',
		messageDeleted: 'messageDeleted',
		fileDeleted: 'fileDeleted'
	};

	const MessageType = Object.freeze({
		self: 'self',
		opponent: 'opponent',
		system: 'system'
	});
	const MessageComponent = Object.freeze({
		default: 'DefaultMessage',
		file: 'FileMessage',
		smile: 'SmileMessage',
		sticker: 'StickerMessage',
		unsupported: 'UnsupportedMessage',
		deleted: 'DeletedMessage',
		error: 'ErrorMessage',
		uploadLimitError: 'UploadLimitErrorMessage',
		callInvite: 'CallInviteMessage',
		zoomInvite: 'ZoomInviteMessage',
		chatCreation: 'ChatCreationMessage',
		ownChatCreation: 'OwnChatCreationMessage',
		copilotCreation: 'ChatCopilotCreationMessage',
		copilotMessage: 'CopilotMessage',
		copilotAddedUsers: 'ChatCopilotAddedUsersMessage',
		conferenceCreation: 'ConferenceCreationMessage',
		supervisorUpdateFeature: 'SupervisorUpdateFeatureMessage',
		supervisorEnableFeature: 'SupervisorEnableFeatureMessage',
		sign: 'SignMessage',
		admin: 'AdminMessage',
		checkIn: 'CheckInMessage',
		supportVote: 'SupportVoteMessage',
		supportSessionNumber: 'SupportSessionNumberMessage',
		supportChatCreation: 'SupportChatCreationMessage',
		channelPost: 'ChannelPost',
		generalChatCreationMessage: 'GeneralChatCreationMessage',
		generalChannelCreationMessage: 'GeneralChannelCreationMessage',
		channelCreationMessage: 'ChannelCreationMessage',
		callMessage: 'CallMessage',
		voteMessage: 'VoteMessage',
		contactMessage: 'ContactMessage',
		taskChatCreationMessage: 'TaskChatCreationMessage',
		convertToCollabMessage: 'ConvertToCollabMessage',
		collabCreationMessage: 'CollabCreationMessage',
		aiAssistantMessage: 'AiAssistantMessage',
		aiBizprocMessage: 'AiBizprocMessage',
		...imopenlines_v2_const.OpenLinesMessageComponent
	});
	const MessageMentionType = Object.freeze({
		user: 'USER',
		chat: 'CHAT',
		lines: 'LINES',
		context: 'CONTEXT',
		call: 'CALL'
	});
	const MessageStatus = {
		received: 'received',
		delivered: 'delivered',
		error: 'error'
	};
	const OwnMessageStatus = Object.freeze({
		sending: 'sending',
		sent: 'sent',
		viewed: 'viewed',
		error: 'error'
	});
	const FakeMessagePrefix = 'temp';
	const FakeDraftMessagePrefix = 'temp-draft';
	const AutoDeleteDelay = Object.freeze({
		Off: 0,
		Hour: 1,
		Day: 24,
		Week: 168,
		Month: 720
	});

	const DeliveryTimeout = Object.freeze({
		Default: 300,
		WithFiles: 3600
	});

	const RecentCallStatus = {
		waiting: 'waiting',
		joined: 'joined'
	};
	const RecentType = {
		// `default` is the legacy Chats folder code, `chat` is the server chat section: not a duplicate.
		default: 'default',
		chat: 'chat',
		channel: 'channel',
		copilot: 'copilot',
		openChannel: 'openChannel',
		collab: 'collab',
		vibecodeApp: 'vibecodeApp',
		taskComments: 'tasksTask',
		openlines: 'lines',
		calendar: 'calendar',
		collabDefault: 'collabDefault',
		collabChat: 'collabChat'
	};

	const NotificationTypesCodes = Object.freeze({
		confirm: 1,
		simple: 3
	});
	const NotificationSettingsMode = {
		simple: 'simple',
		expert: 'expert'
	};

	const Layout = {
		chat: 'chat',
		createChat: 'createChat',
		updateChat: 'updateChat',
		createFolder: 'createFolder',
		updateFolder: 'updateFolder',
		copyCollab: 'copyCollab',
		channel: 'channel',
		notification: 'notification',
		openlines: 'openlines',
		openlinesV2: 'openlinesV2',
		conference: 'conference',
		settings: 'settings',
		copilot: 'copilot',
		collab: 'collab',
		vibecodeApp: 'vibecodeApp',
		market: 'market',
		taskComments: 'tasksTask',
		// Named after the recent section of the meetings folder, like `taskComments` above: a layout
		// value must not repeat a folder code.
		meeting: 'calendar',
		folder: 'folder',
		// Distinct from the `all` server folder code on purpose: this value travels to the restored
		// layout in local storage and to analytics, so it must not collide with a folder code.
		folderAll: 'folderAll',
		folderAllSettings: 'folderAllSettings'
	};
	// how a comment chat is shown next to its parent: as a channel overlay or as a thread side panel
	const CommentsLayout = {
		none: 'none',
		channelOverlay: 'channelOverlay',
		threadPanel: 'threadPanel'
	};

	const SearchEntityIdTypes = {
		user: 'user',
		imUser: 'im-user',
		bot: 'im-bot',
		chat: 'im-chat',
		chatUser: 'im-chat-user',
		department: 'department',
		network: 'imbot-network',
		openLines: 'LINES'
	};

	const UserStatus = {
		offline: 'offline',
		online: 'online',
		mobileOnline: 'mobile-online',
		away: 'away',
		idle: 'idle',
		dnd: 'dnd',
		break: 'break'
	};
	const UserType = {
		user: 'user',
		bot: 'bot',
		extranet: 'extranet',
		collaber: 'collaber',
		guest: 'guest'
	};
	const UserRole = {
		guest: 'guest',
		member: 'member',
		manager: 'manager',
		owner: 'owner',
		none: 'none'
	};
	const UserIdNetworkPrefix = 'network';

	const SidebarDetailBlock = Object.freeze({
		main: 'main',
		members: 'members',
		link: 'link',
		favorite: 'favorite',
		task: 'task',
		brief: 'brief',
		media: 'media',
		file: 'file',
		audio: 'audio',
		document: 'document',
		fileUnsorted: 'fileUnsorted',
		meeting: 'meeting',
		market: 'market',
		messageSearch: 'messageSearch',
		chatsWithUser: 'chatsWithUser',
		multidialog: 'multidialog',
		sharedLink: 'sharedLink',
		scheduled: 'scheduled',
		thread: 'thread',
		threadDetail: 'threadDetail',
		none: ''
	});
	const SidebarFileGroups = Object.freeze({
		media: 'media',
		audio: 'audio',
		file: 'file',
		brief: 'brief',
		fileUnsorted: 'fileUnsorted'
	});
	const SidebarFileTabGroups = Object.freeze({
		[SidebarFileGroups.media]: SidebarFileGroups.media,
		[SidebarFileGroups.file]: SidebarFileGroups.file,
		[SidebarFileGroups.audio]: SidebarFileGroups.audio,
		[SidebarFileGroups.brief]: SidebarFileGroups.brief
	});
	const SidebarMainPanelBlock = {
		support: 'support',
		chat: 'chat',
		selfChat: 'selfChat',
		user: 'user',
		copilot: 'copilot',
		info: 'info',
		post: 'post',
		fileList: 'fileList',
		fileUnsortedList: 'fileUnsortedList',
		task: 'task',
		taskList: 'taskList',
		taskCommentsHistory: 'taskCommentsHistory',
		meetingList: 'meetingList',
		marketAppList: 'marketAppList',
		multidialog: 'multidialog',
		tariffLimit: 'tariffLimit',
		collabHelpdesk: 'collabHelpdesk',
		vibecodeAppBanner: 'vibecodeAppBanner'
	};

	const Color = Object.freeze({
		base: '#17a3ea',
		transparent: 'transparent',
		white: '#fff',
		gray40: '#bdc1c6',
		gray90: '#525c69',
		collab70: '#00a94e',
		collab60: '#19cc45',
		collab50: '#6be860',
		collab10: '#f2fee2',
		orange50: '#ffa900',
		orangeExtra: '#e88c02',
		accentBlue: '#00ace3',
		accentExtraAqua: '#37C5D8',
		accentMainPrimaryAlt: '#1f86ff',
		accentSoftBorderBlue: '#88c8f8',
		accentMainSuccess: '#1bce7b',
		accentMainSuccessAlt: '#00a659',
		base4: '#a8adb4',
		blue60: '#11a9d9'
	});
	const ColorToken = Object.freeze({
		base: 'base',
		primary: 'primary',
		secondary: 'secondary',
		alert: 'alert',
		aiAssistant: 'ai-assistant'
	});

	const AttachType = Object.freeze({
		Delimiter: 'delimiter',
		File: 'file',
		Grid: 'grid',
		Html: 'html',
		Image: 'image',
		Link: 'link',
		Message: 'message',
		Rich: 'richLink',
		User: 'user'
	});
	const AttachDescription = Object.freeze({
		firstMessage: 'FIRST_MESSAGE',
		skipMessage: 'SKIP_MESSAGE'
	});

	// message

	// delimiter

	// file

	// grid

	// html

	// image

	// link

	// rich

	// user

	const KeyboardButtonType = {
		button: 'BUTTON',
		newLine: 'NEWLINE'
	};
	const KeyboardButtonContext = {
		all: 'ALL',
		mobile: 'MOBILE',
		desktop: 'DESKTOP'
	};
	const KeyboardButtonDisplay = {
		block: 'BLOCK',
		line: 'LINE'
	};
	const KeyboardButtonAction = {
		put: 'PUT',
		send: 'SEND',
		copy: 'COPY',
		call: 'CALL',
		dialog: 'DIALOG'
	};

	const HotkeyCombination = Object.freeze({
		textDecoration: {
			bold: 'Ctrl+B',
			italic: 'Ctrl+I',
			underline: 'Ctrl+U',
			strikethrough: 'Ctrl+S'
		},
		sendMessage: {
			byEnter: ['Enter', 'NumpadEnter'],
			byCtrlEnter: ['Ctrl+Enter', 'Ctrl+NumpadEnter']
		},
		newLine: {
			byShiftEnter: 'Shift+Enter',
			byEnter: 'Enter',
			byCtrlEnter: 'Ctrl+Enter'
		},
		editMessage: {
			lastOwn: 'ArrowUp'
		},
		messageMenu: {
			quote: 'Alt+Ctrl'
		},
		list: {
			contextMenu: ['Shift+F10', 'ContextMenu'],
			skipContextMenu: 'Alt+Shift'
		},
		desktop: {
			logFolder: 'Ctrl+Shift+L',
			devTools: 'Ctrl+Shift+D'
		}
	});

	const WINDOW_ACTIVATION_DELAY = 300;
	const DesktopBxLink = {
		chat: 'chat',
		lines: 'lines',
		call: 'call',
		phone: 'phone',
		conference: 'conference',
		callList: 'callList',
		notifications: 'notifications',
		recentSearch: 'recentSearch',
		timeManager: 'timemanpwt',
		copilot: 'copilot',
		collab: 'collab',
		channel: 'channel',
		taskComments: 'taskComments',
		settings: 'settings',
		openTab: 'openTab',
		openPage: 'openPage',
		chatCreation: 'chatCreation',
		chatUpdate: 'chatUpdate',
		botContext: 'botContext',
		openLayout: 'openLayout'
	};
	const LegacyDesktopBxLink = {
		messenger: 'messenger',
		chat: 'chat',
		videoconf: 'videoconf',
		notify: 'notify',
		callTo: 'callto',
		callList: 'calllist'
	};
	const DesktopBroadcastAction = {
		notification: 'notification',
		answerButtonClick: 'answerButtonClick',
		bxLink: 'bxLink'
	};

	const LocalStorageKey = Object.freeze({
		smileLastUpdateTime: 'smileLastUpdateTime',
		sidebarOpened: 'sidebarOpened',
		taskCommentsSidebarOpened: 'taskCommentsSidebarOpened',
		textareaMarketOpened: 'textareaMarketOpened',
		textareaHeight: 'textareaHeight',
		textareaHeightAiAssistantWidget: 'textareaHeightAiAssistantWidget',
		textareaHeightAiAssistantEmptyState: 'textareaHeightAiAssistantEmptyState',
		lastCallType: 'lastCallType',
		lastNotificationId: 'lastNotificationId',
		layoutConfig: 'layoutConfig',
		audioPlaybackRate: 'audioPlaybackRate',
		emotePopupTab: 'emotePopupTab',
		invitePopupTab: 'invitePopupTab',
		invitePopupGuestTabReset: 'invitePopupGuestTabReset',
		taskCommentsCardOpened: 'taskCommentsCardOpened',
		copilotWidgetLastDialogId: 'copilotWidgetLastDialogId',
		defaultReactionPending: 'defaultReactionPending',
		threadLocalMarks: 'threadLocalMarks'
	});

	const PlacementType = Object.freeze({
		contextMenu: 'IM_CONTEXT_MENU',
		navigation: 'IM_NAVIGATION',
		textarea: 'IM_TEXTAREA',
		sidebar: 'IM_SIDEBAR',
		smilesSelector: 'IM_SMILES_SELECTOR'
	});

	const PopupType = Object.freeze({
		userProfile: 'im-user-settings-popup',
		userStatus: 'im-user-status-popup',
		backgroundSelect: 'im-background-select-popup',
		recentContextMenu: 'im-recent-context-menu',
		recentHeaderMenu: 'im-recent-header-menu',
		createChatMenu: 'im-create-chat-menu',
		dialogMessageMenu: 'bx-im-message-context-menu',
		dialogAvatarMenu: 'bx-im-avatar-context-menu',
		dialogReactionUsers: 'bx-im-message-reaction-users',
		dialogReadUsers: 'bx-im-dialog-read-users',
		createChatManageUsersAddMenu: 'im-content-create-chat-manage-users-add',
		createChatManageUsersDeleteMenu: 'im-content-create-chat-manage-users-delete',
		createChatManageUiMenu: 'im-content-create-chat-manage-ui',
		createChatManageMessagesMenu: 'im-content-create-chat-can-post',
		createChatManageGuestInvitesMenu: 'im-content-create-chat-manage-guest-invites',
		createChatManageThreadCreateMenu: 'im-content-create-chat-manage-thread-create',
		createChatManageThreadPostMenu: 'im-content-create-chat-manage-thread-post',
		messageBaseFileMenu: 'im-message-base-file-context-menu',
		desktopItemMenu: 'im-navigation-desktop-item-context-menu',
		messageHistoryLimit: 'im-message-history-limit-popup',
		emoteSelector: 'im-emote-selector-popup',
		stickerPack: 'im-sticker-pack-popup',
		stickerContextMenu: 'im-sticker-context-menu',
		stickerPackContextMenu: 'im-sticker-pack-context-menu',
		sharedLinkContextMenu: 'im-shared-link-context-menu',
		mentionAddToChatDropdown: 'im-mention-add-to-chat-dropdown',
		collabCardPromo: 'im-collab-card-promo-popup',
		collabCreateChatPromo: 'im-collab-create-chat-promo-popup',
		taskSideCardPromo: 'im-task-side-card-promo-popup',
		sendButtonMenu: 'im-send-button-menu',
		checkInPromo: 'im-check-in-promo-popup'
	});

	const Settings = Object.freeze({
		appearance: {
			background: 'backgroundImageId',
			alignment: 'chatAlignment'
		},
		notification: {
			enableSound: 'enableSound',
			enableAutoRead: 'notifyAutoRead',
			mode: 'notifyScheme',
			enableWeb: 'notifySchemeSendSite',
			enableMail: 'notifySchemeSendEmail',
			enablePush: 'notifySchemeSendPush'
		},
		sound: {
			general: 'soundVolumeGeneral',
			messages: 'soundVolumeMessages',
			notifications: 'soundVolumeNotifications',
			calls: 'soundVolumeCalls',
			service: 'soundVolumeService',
			muted: 'soundMuted'
		},
		hotkey: {
			sendByEnter: 'sendByEnter'
		},
		message: {
			bigSmiles: 'enableBigSmile',
			defaultReaction: 'defaultReaction'
		},
		recent: {
			showBirthday: 'viewBirthday',
			showInvited: 'viewCommonUsers',
			showLastMessage: 'viewLastMessage'
		},
		desktop: {
			enableRedirect: 'openDesktopFromPanel'
		},
		user: {
			status: 'status'
		},
		notifications: 'notifications'
	});
	const SettingsSection = Object.freeze({
		appearance: 'appearance',
		sound: 'sound',
		notification: 'notification',
		hotkey: 'hotkey',
		message: 'message',
		recent: 'recent',
		desktop: 'desktop'
	});
	const NotificationSettingsType = {
		web: 'site',
		mail: 'mail',
		push: 'push'
	};

	const SoundType = {
		reminder: 'reminder',
		newMessage1: 'newMessage1',
		newMessage2: 'newMessage2',
		send: 'send',
		dialtone: 'dialtone',
		ringtone: 'ringtone',
		ringtoneModern: 'ringtoneModern',
		start: 'start',
		stop: 'stop',
		error: 'error'
	};
	const SoundCategory = Object.freeze({
		messages: 'messages',
		notifications: 'notifications',
		calls: 'calls',
		service: 'service'
	});
	const SoundTypeCategory = Object.freeze({
		[SoundType.newMessage1]: SoundCategory.messages,
		[SoundType.newMessage2]: SoundCategory.messages,
		[SoundType.reminder]: SoundCategory.notifications,
		[SoundType.ringtone]: SoundCategory.calls,
		[SoundType.ringtoneModern]: SoundCategory.calls,
		[SoundType.dialtone]: SoundCategory.calls,
		[SoundType.start]: SoundCategory.calls,
		[SoundType.send]: SoundCategory.service,
		[SoundType.stop]: SoundCategory.service,
		[SoundType.error]: SoundCategory.service
	});
	const SoundCategoryPreview = Object.freeze({
		[SoundCategory.messages]: SoundType.newMessage1,
		[SoundCategory.notifications]: SoundType.reminder,
		[SoundCategory.calls]: SoundType.ringtoneModern,
		[SoundCategory.service]: SoundType.send
	});

	const PromoId = Object.freeze({
		createGroupChat: 'im:group-chat-create:20062023:all',
		createConference: 'im:conference-create:24082023:all',
		createChannel: 'im:channel-create:04032024:all',
		addUsersToCopilotChat: 'im:add-users-to-copilot-chat:09042024:all',
		createCollabDescription: 'im:collab-create:12092024:all',
		changeRoleCopilot: 'im:change-role-copilot-chat:09042024:all',
		collabHelpdeskSidebar: 'im:collab-helpdesk-sidebar:30102024:all',
		downloadSeveralFiles: 'im:download-several-files:22112024:all',
		embeddedChatEmptyState: 'im:air-chat-empty-state:29042025:all',
		collabEntities: 'socialnetwork:CreatedTaskOrMeetingOrFileThreeDays-collab',
		membersNotInvitedOneDayToCollab: 'socialnetwork:MembersNotInvitedOneDay-collab',
		membersNotInvitedFourDayToCollab: 'socialnetwork:MembersNotInvitedFourDays-collab',
		collaberNotAcceptInvitationOneDay: 'socialnetwork:CollaberNotAcceptInvitationOneDay-collab',
		recentCreateChatInviteUsers: 'im:recent-create-chat-invite-users:22052025:all',
		desktopModeSelection: 'im:desktop-mode-selection:13082025:all',
		createCollabNestedChatDescription: 'im:create-collab-nested-chat-description:20032026:all',
		collabCardNavigation: 'im:collab-card-navigation:28042026:all',
		collabCreateChat: 'im:collab-create-chat:28042026:all',
		taskSideCard: 'im:task-chat-side-card:24062026:all',
		collabProjectAi: 'socialnetwork:collab-project-ai:28042026:all',
		collabAi: 'socialnetwork:collab-project-ai:28042026:all',
		bitrixGptAgent: 'im:bitrix-gpt-agent:20052026:all',
		folderAllOnboarding: 'im:folder-all-onboarding:12082026:all',
		mainReactionOnboarding: 'im:main-reaction-onboarding:20072026:all',
		scheduledMessage: 'im:scheduled-message:02092026:all',
		voiceMessageRecording: 'im:voice-message-recording:26082026:old',
		checkInFromChat: 'im:check-in-from-chat:28082026:all',
		soundVolume: 'im:sound-volume:14092026:all',
		folderAllSettingsBanner: 'im:folder-all-settings-banner:19102026:all',
		// one record for the web and for the app: the onboarding walked through on one of them is done
		copilotDictation: 'im:copilot-dictation:22092026:all'
	});

	const ActionByRole = Object.freeze({
		avatar: 'avatar',
		call: 'call',
		extend: 'extend',
		leave: 'leave',
		leaveOwner: 'leaveOwner',
		kick: 'kick',
		mute: 'mute',
		rename: 'rename',
		send: 'send',
		deleteOwnMessage: 'deleteOwnMessage',
		deleteOthersMessage: 'deleteOthersMessage',
		deleteCompleteOwnMessage: 'deleteCompleteOwnMessage',
		userList: 'userList',
		changeOwner: 'changeOwner',
		changeManagers: 'changeManagers',
		update: 'update',
		delete: 'delete',
		readMessage: 'readMessage',
		openComments: 'openComments',
		subscribeToComments: 'subscribeToComments',
		createThread: 'createThread',
		postInThread: 'postInThread',
		openSidebar: 'openSidebar',
		pinMessage: 'pinMessage',
		setReaction: 'setReaction',
		createMeeting: 'createMeeting',
		createTask: 'createTask',
		createChildChat: 'createChildChat',
		openAvatarMenu: 'openAvatarMenu',
		openMessageMenu: 'openMessageMenu',
		openSidebarMenu: 'openSidebarMenu',
		updateInviteLink: 'updateInviteLink',
		manageGuestLink: 'manageGuestLink',
		createDocumentSign: 'createDocumentSign',
		createCalendarSlots: 'createCalendarSlots',
		createCheckIn: 'createCheckIn',
		changeMessagesAutoDeleteDelay: 'changeMessagesAutoDeleteDelay',
		attachToParent: 'attachToParent',
		deleteHistoryForSelf: 'deleteHistoryForSelf',
		deleteHistoryForAll: 'deleteHistoryForAll',
		linkStructureNode: 'linkStructureNode'
	});
	const ChatActionGroup = Object.freeze({
		manageSettings: 'manageSettings',
		manageUi: 'manageUi',
		manageUsersAdd: 'manageUsersAdd',
		manageUsersDelete: 'manageUsersDelete',
		manageMessages: 'manageMessages',
		manageGuestInvites: 'manageGuestInvites',
		manageDelete: 'manageDelete',
		manageThreadCreate: 'manageThreadCreate',
		manageThreadPost: 'manageThreadPost'
	});
	const ActionByUserType = Object.freeze({
		getChannels: 'getChannels',
		getMarket: 'getMarket',
		getOpenlines: 'getOpenlines',
		createCollab: 'createCollab',
		createCopilot: 'createCopilot',
		createChannel: 'createChannel',
		createChat: 'createChat',
		createConference: 'createConference',
		createAnyTask: 'createAnyTask',
		createCalendarEvent: 'createCalendarEvent',
		leaveCollab: 'leaveCollab',
		changeMessagesAutoDeleteDelay: 'changeMessagesAutoDeleteDelay',
		changeStickerPack: 'changeStickerPack',
		createStickerPack: 'createStickerPack',
		extend: 'extend',
		manageGuestLink: 'manageGuestLink',
		linkStructureNode: 'linkStructureNode'
	});

	const RawBotType = Object.freeze({
		bot: 'bot',
		network: 'network',
		support24: 'support24',
		human: 'human',
		openline: 'openline',
		supervisor: 'supervisor',
		personal: 'personal'
	});
	const BotType = Object.freeze({
		bot: 'bot',
		network: 'network',
		support24: 'support24'
	});
	const BotCode = Object.freeze({
		marta: 'marta',
		giphy: 'giphy',
		copilot: 'copilot',
		aiAssistant: 'AiAssistantBot'
	});
	const BotCommand = Object.freeze({
		activate: 'activate'
	});

	const Path = {
		online: '/online/',
		history: '/desktop_app/history.php'
	};

	const GetParameter = {
		openNotifications: 'IM_NOTIFY',
		openHistory: 'IM_HISTORY',
		openChat: 'IM_DIALOG',
		openMessage: 'IM_MESSAGE',
		openLines: 'IM_LINES',
		openSettings: 'IM_SETTINGS',
		openCopilotChat: 'IM_COPILOT',
		openChannel: 'IM_CHANNEL',
		openCollab: 'IM_COLLAB',
		openSharedLink: 'IM_CODE',
		openTaskComments: 'IM_TASK',
		openThread: 'IM_THREAD',
		botContext: 'BOT_CONTEXT',
		desktopChatTabMode: 'IM_TAB',
		backgroundType: 'IM_BACKGROUND',
		legacyMode: 'IM_LEGACY',
		recentType: 'IM_RECENT_TYPE'
	};

	// LINK-01: the value of `IM_THREAD` that asks for the thread of `IM_MESSAGE` to be expanded over its
	// parent chat. The format of the link is shared with the mobile client, so the flag is named here
	// instead of being spelled out at every place that writes or reads it.
	const ThreadLinkFlag = 'Y';

	const TextareaPanelType = {
		edit: 'edit',
		reply: 'reply',
		forward: 'forward',
		market: 'market',
		none: ''
	};

	// input field an insert event is addressed to; absence of the address means the main field
	const TextareaTarget = {
		main: 'main',
		uploadCaption: 'uploadCaption'
	};

	const ChatEntityLinkType = Object.freeze({
		tasks: 'TASKS',
		sonetGroup: 'SONET_GROUP',
		mail: 'MAIL',
		calendar: 'CALENDAR',
		contact: 'CONTACT',
		deal: 'DEAL',
		lead: 'LEAD',
		dynamic: 'DYNAMIC',
		vibecodeApp: 'VIBECODE_APP'
	});

	const MultidialogStatus = Object.freeze({
		new: 'new',
		open: 'open',
		close: 'close'
	});

	const SliderCode = {
		copilotDisabled: 'limit_copilot_off',
		historyLimited: 'limit_office_chating_history',
		autoDeleteDisabled: 'limit_auto_delete_messages_off',
		collabInviteOff: 'limit_v2_socialnetwork_collab_invite_off',
		collabDisabled: 'socialnetwork_collab_off',
		collabV2Disabled: 'socialnetwork_projects_groups',
		collabV2CopyDisabled: 'socialnetwork_copy_project',
		buyMarketPlus: 'limit_subscription_market_access_buy_marketplus'
	};

	const CollabEntityType = {
		tasks: 'tasks',
		files: 'files',
		calendar: 'calendar'
	};

	const ErrorCode = Object.freeze({
		collabV2: {
			tariffRestricted: 'COLLAB_TARIFF_RESTRICTED'
		},
		collab: {
			excludeFromStructure: 'EXCLUDE_DENIED_FROM_STRUCTURE',
			leaveFromStructure: 'LEAVE_DENIED_FROM_STRUCTURE'
		},
		chat: {
			accessDenied: 'ACCESS_DENIED',
			notFound: 'CHAT_NOT_FOUND',
			// CONTRACT-UNREAD-01: told apart from accessDenied because access to a message and a relation in
			// the chat that carries it are not the same thing in an open channel
			readUserNotInChat: 'READ_USER_NOT_IN_CHAT_ERROR'
		},
		structureLink: {
			chatTypeNotSupported: 'CHAT_TYPE_NOT_SUPPORTED',
			tooManyNodes: 'TOO_MANY_NODES',
			nodeNotAvailable: 'NODE_NOT_AVAILABLE',
			structureNotAvailable: 'STRUCTURE_NOT_AVAILABLE'
		},
		message: {
			accessDenied: 'MESSAGE_ACCESS_DENIED',
			accessDeniedByTariff: 'MESSAGE_ACCESS_DENIED_BY_TARIFF',
			notFound: 'MESSAGE_NOT_FOUND',
			// the stored composition is verified after the message is saved, so this refusal comes back on an
			// edit that went through
			filesMismatch: 'MESSAGE_FILES_MISMATCH'
		},
		user: {
			invitedFromStructure: 'USER_INVITED_FROM_STRUCTURE',
			notFound: 'USER_NOT_FOUND'
		},
		file: {
			maxFileSize: 'MAX_FILE_SIZE_EXCEEDED',
			videoNoteDownloadRestricted: 'VIDEO_NOTE_DOWNLOAD_RESTRICTED'
		},
		folder: {
			chatNotEligible: 'FOLDER_CHAT_NOT_ELIGIBLE',
			pinsLimitExceeded: 'FOLDER_PINS_LIMIT_EXCEEDED',
			sortStaleScreen: 'FOLDER_SORT_STALE_SCREEN',
			hideNotAllowed: 'FOLDER_HIDE_NOT_ALLOWED',
			sortInvalid: 'FOLDER_SORT_INVALID'
		},
		sticker: {
			maxPacks: 'MAX_PACKS_ERROR',
			maxStickers: 'MAX_STICKERS_ERROR',
			wrongFileFormat: 'WRONG_FILE_FORMAT',
			wrongVideoCodec: 'WRONG_VIDEO_CODEC',
			fileLimitExceeded: 'FILE_LIMIT_EXCEEDED',
			brokenFile: 'BROKEN_FILE',
			previewRequired: 'PREVIEW_REQUIRED'
		},
		scheduledMessage: {
			sendAtOutOfRange: 'SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE',
			invalidSendAt: 'SCHEDULED_MESSAGE_INVALID_SEND_AT',
			invalidUuid: 'SCHEDULED_MESSAGE_INVALID_UUID',
			chatNotFound: 'SCHEDULED_MESSAGE_CHAT_NOT_FOUND',
			accessDenied: 'SCHEDULED_MESSAGE_ACCESS_DENIED',
			perChatLimitExceeded: 'SCHEDULED_MESSAGE_PER_CHAT_LIMIT_EXCEEDED',
			notFound: 'SCHEDULED_MESSAGE_NOT_FOUND',
			sendingFailed: 'SCHEDULED_MESSAGE_SENDING_FAILED'
		},
		// DTO-05: the server tells the reasons a discussion is refused apart, and the code is the only
		// source the client has for the text. wrongParentChat covers three of them at once - the type of
		// the parent admits no threads, the parent is missing, the parent is the chat itself.
		thread: {
			notAvailable: 'THREADS_NOT_AVAILABLE',
			disabled: 'THREADS_DISABLED',
			createAccessDenied: 'CREATE_THREAD_ACCESS_DENIED',
			postAccessDenied: 'POST_IN_THREAD_ACCESS_DENIED',
			wrongParentChat: 'WRONG_PARENT_CHAT'
		},
		aiTask: {
			// the deduplication slot of the chat is still busy with this very selection
			creationInProgress: 'AI_TASK_CREATION_IN_PROGRESS',
			// no task can be made of such a source: a system message, a sticker, a deleted message,
			// an open line, a support chat, a network dialog
			sourceNotSupported: 'AI_TASK_SOURCE_NOT_SUPPORTED'
		},
		dateNavigation: {
			// mirrors Bitrix\Im\V2\Message\DateNavigation\DateNavigationError: the picked day is
			// past the last message of the chat
			messageNotFound: 'DATE_NAVIGATION_MESSAGE_NOT_FOUND'
		}
	});

	const NavigationMenuItem = Object.freeze({
		messenger: 'messenger',
		[Layout.chat]: Layout.chat,
		[Layout.copilot]: Layout.copilot,
		[Layout.collab]: Layout.collab,
		[Layout.channel]: Layout.channel,
		[Layout.openlines]: Layout.openlines,
		[Layout.openlinesV2]: Layout.openlinesV2,
		[Layout.notification]: Layout.notification,
		[Layout.market]: Layout.market,
		[Layout.settings]: Layout.settings,
		[Layout.taskComments]: Layout.taskComments,
		[Layout.meeting]: Layout.meeting,
		[Layout.vibecodeApp]: Layout.vibecodeApp,
		call: 'call',
		timemanager: 'timemanager',
		homepage: 'homepage'
	});

	const AnchorType = Object.freeze({
		mention: 'mention',
		reaction: 'reaction'
	});

	const TranscriptionStatus = {
		SUCCESS: 'Success',
		ERROR: 'Error',
		PENDING: 'Pending'
	};

	const SpecialMentionDialogId = {
		allParticipants: 'all'
	};

	const DataAttribute = {
		useNativeContextMenu: 'data-use-native-context-menu'
	};

	const StickerPackType = {
		vendor: 'vendor',
		custom: 'custom'
	};
	const StickerType = {
		image: 'image',
		webm: 'webm'
	};

	// Single source of the sticker file limits: the client cuts off obvious violations with them,
	// and the form describes them in its texts. Every value repeats the server-side check
	// (StickerFileValidator), which weighs an animation and a picture by rules of their own; the
	// server stays the final judge, so a limit that moves there has to move here as well.
	const StickerFileLimit = Object.freeze({
		webmMaxSize: 262_144,
		webmMaxResolution: 512,
		webmMaxDuration: 3000,
		// nothing on this side counts the frames, but a refusal has to name the limit the server counts by
		webmMaxFrameRate: 30,
		// every raster the form takes is held to these, whatever of webp, png and jpeg it is: the
		// server weighs and measures them all alike (StickerFileValidator::MAX_IMAGE_FILE_SIZE, MAX_SIDE)
		imageMaxSize: 512_000,
		imageMaxResolution: 512,
		// the frame of an animated sticker is judged by the upload channel alone
		// (StickerUploader::MAX_FILE_SIZE), the server leaves its weight to it
		previewMaxSize: 512_000
	});

	/**
	 * Where an animated sticker plays, by the order the surfaces stack on the screen. The players of
	 * the page are shared by every surface at once, so the surface is what decides who gives a player
	 * up: a sticker of the feed underneath yields to a cell of the picker drawn over it, and both yield
	 * to the enlarged view opened over the picker. Surfaces that never cover one another - the picker
	 * and the form of a pack - stand level, and among equals the oldest sticker yields as before.
	 */
	const PlaybackSurface = Object.freeze({
		feed: 0,
		picker: 1,
		form: 1,
		preview: 2
	});

	const TabId = Object.freeze({
		guests: 'guests',
		employees: 'employees'
	});

	const SelectorEntity = {
		user: 'user',
		bot: 'im-bot',
		department: 'department',
		structureNode: 'structure-node',
		recent: 'im-recent-v2'
	};

	/**
	 * One source of a block, the way the server sends it: `metaData` is null when the server knows
	 * nothing about the source beyond its address.
	 */

	// Sources of a block, addressed by the id the server gave each of them.

	const MessageBuilderPlainColorToken = {
		base: 'base',
		primary: 'primary',
		secondary: 'secondary',
		alert: 'alert',
		success: 'success',
		tertiary: 'tertiary'
	};
	const MessageBuilderGradientColorToken = {
		'ai-assistant': 'ai-assistant'
	};
	const MessageBuilderBackgroundPlainToken = 'plain';

	// Mirrors SendContextualStatus::THINKING_SEARCH_BLOCK_ID. messages/builder/updateBlock silently
	// does nothing on a mismatched id, so the plan player must address the block by the server's id.
	const AiAssistantThinkingBlockId = 'aiassistant-thinking-search';
	const FormFieldType = Object.freeze({
		singleLineText: 'singleLineText',
		multilineText: 'multilineText',
		select: 'select',
		radio: 'radio',
		checkbox: 'checkbox'
	});

	// The `kind` field of a footer element (DTO-01) - how it looks. Mirrors the server enum
	// (Footer\Kind): an element of an unknown kind is drawn as a button.
	const FooterElementKind = Object.freeze({
		button: 'button',
		chip: 'chip'
	});

	// The `footerSpacing` field of a block - the gap it keeps between its content and its footer.
	// Mirrors the server enum (Footer\Spacing); a step the web does not know falls back to the default,
	// because the gap is a look and not what the element is recognized by.
	const FooterSpacing = Object.freeze({
		none: 'none',
		sm: 'sm',
		md: 'md',
		lg: 'lg'
	});

	// The `type` field of a footer element (DTO-01) - what the element does, not how it looks.
	// An element with a behaviour missing from this list is not drawn and is not an error (AC-021, ERR-008).
	const FooterElementBehavior = Object.freeze({
		linkButton: 'linkButton',
		eventButton: 'eventButton'
	});

	const ParentChatScope = {
		all: null,
		topLevel: 0
	};

	const FolderType = {
		system: 'system',
		personal: 'personal'
	};
	// Mirror of the system folder rest codes (`BaseFolder::getRestCode()`) - exactly what the server puts
	// into the `code` field of a folder. Not the domain `CODE`: `OpenLineFolder` keeps `CODE = 'openlines'`
	// but overrides `REST_CODE = 'lines'`, and the client only ever sees the rest code.
	// Neither a subset nor a superset of recent sections: `all` has no section, while the `calendar`
	// section backs two folders - the visible `meeting` and its hidden source `meetingRoot`.
	const SystemFolderCode = {
		default: 'default',
		chat: 'chat',
		channel: 'channel',
		openChannel: 'openChannel',
		copilot: 'copilot',
		collab: 'collab',
		tasksTask: 'tasksTask',
		tasksTaskRoot: 'tasksTaskRoot',
		meeting: 'meeting',
		meetingRoot: 'meetingRoot',
		openlines: 'lines',
		all: 'all',
		vibecodeApp: 'vibecodeApp'
	};
	// System folders the server never lets take a notification rule (`MuteService::setMuted()`): `all` owns
	// no rule of its own, the open-channel showcase lists no section of the recent list for a rule to
	// cover, and the list of open lines is drawn by imopenlines, which follows no rule of a folder.
	// A rule such a folder still carries is ignored on the server, and the client ignores it too.
	const UnmutableSystemFolderCodes = Object.freeze([SystemFolderCode.all, SystemFolderCode.openChannel, SystemFolderCode.openlines]);

	/**
	 * Statuses and content types of the "AI task from messages" flow. Single source of truth
	 * shared by im.v2.model (ai-task) and im.v2.provider.pull, so the client union cannot drift
	 * from the backend.
	 *
	 * Backend counterparts:
	 * - statuses: Bitrix\Im\V2\Integration\AI\TaskCreation\Status (enum Status: string)
	 * - content types: Bitrix\Im\V2\Pull\Event\AutoTaskStatus::getMessageType()
	 */
	const AiTaskStatus = Object.freeze({
		search: 'search',
		taskCreationStarted: 'taskCreationStarted',
		taskCreationCompleted: 'taskCreationCompleted',
		resultCreationStarted: 'resultCreationStarted',
		resultCreationCompleted: 'resultCreationCompleted',
		notFound: 'notFound'
	});
	const AiTaskContentType = Object.freeze({
		voiceNote: 'voiceNote',
		videoNote: 'videoNote',
		message: 'message'
	});

	const ScheduledMessageStatus = Object.freeze({
		scheduled: 'scheduled',
		failed: 'failed'
	});
	const ScheduledMessageField = Object.freeze({
		chatId: 'chatId',
		uuid: 'uuid',
		message: 'message',
		sendAt: 'sendAt'
	});

	// the two task entries are one product type in two server generations: `tasks` is the legacy entity
	// chat of a task, `taskComments` is the chat a task opens today, so dropping either one takes the
	// feature out of task chats on a portal of that generation
	const ScheduledMessageChatTypes = Object.freeze([ChatType.user, ChatType.chat, ChatType.sonetGroup, ChatType.tasks, ChatType.taskComments, ChatType.collab, ChatType.channel, ChatType.openChannel, ChatType.generalChannel]);

	exports.ActionByRole = ActionByRole;
	exports.ActionByUserType = ActionByUserType;
	exports.AiAssistantSearchBlockName = AiAssistantSearchBlockName;
	exports.AiAssistantThinkingBlockId = AiAssistantThinkingBlockId;
	exports.AiTaskContentType = AiTaskContentType;
	exports.AiTaskStatus = AiTaskStatus;
	exports.AnchorType = AnchorType;
	exports.AttachDescription = AttachDescription;
	exports.AttachType = AttachType;
	exports.AudioPlaybackRate = AudioPlaybackRate;
	exports.AudioPlaybackState = AudioPlaybackState;
	exports.AutoDeleteDelay = AutoDeleteDelay;
	exports.BotCode = BotCode;
	exports.BotCommand = BotCommand;
	exports.BotType = BotType;
	exports.CHAT_SURFACE = CHAT_SURFACE;
	exports.ChatActionGroup = ChatActionGroup;
	exports.ChatEntityLinkType = ChatEntityLinkType;
	exports.ChatSurface = ChatSurface;
	exports.ChatType = ChatType;
	exports.CollabEntityType = CollabEntityType;
	exports.Color = Color;
	exports.ColorToken = ColorToken;
	exports.CommentsLayout = CommentsLayout;
	exports.CopilotGenerationStatus = CopilotGenerationStatus;
	exports.CopilotMcpSelectionError = CopilotMcpSelectionError;
	exports.CopilotMcpSelectionStatus = CopilotMcpSelectionStatus;
	exports.CopilotRole = CopilotRole;
	exports.CopilotSimpleReasoningPlanField = CopilotSimpleReasoningPlanField;
	exports.CopilotSimpleReasoningStalePlanLimit = CopilotSimpleReasoningStalePlanLimit;
	exports.DataAttribute = DataAttribute;
	exports.DeliveryTimeout = DeliveryTimeout;
	exports.DesktopBroadcastAction = DesktopBroadcastAction;
	exports.DesktopBxLink = DesktopBxLink;
	exports.DialogAlignment = DialogAlignment;
	exports.DialogBlockType = DialogBlockType;
	exports.DialogIdChatPrefix = DialogIdChatPrefix;
	exports.DialogScrollThreshold = DialogScrollThreshold;
	exports.ErrorCode = ErrorCode;
	exports.EventType = EventType;
	exports.FakeDraftMessagePrefix = FakeDraftMessagePrefix;
	exports.FakeMessagePrefix = FakeMessagePrefix;
	exports.FileIconType = FileIconType;
	exports.FileStatus = FileStatus;
	exports.FileType = FileType;
	exports.FileViewerContext = FileViewerContext;
	exports.FolderType = FolderType;
	exports.FooterElementBehavior = FooterElementBehavior;
	exports.FooterElementKind = FooterElementKind;
	exports.FooterSpacing = FooterSpacing;
	exports.FormFieldType = FormFieldType;
	exports.GetParameter = GetParameter;
	exports.HotkeyCombination = HotkeyCombination;
	exports.KeyboardButtonAction = KeyboardButtonAction;
	exports.KeyboardButtonContext = KeyboardButtonContext;
	exports.KeyboardButtonDisplay = KeyboardButtonDisplay;
	exports.KeyboardButtonType = KeyboardButtonType;
	exports.Layout = Layout;
	exports.LegacyDesktopBxLink = LegacyDesktopBxLink;
	exports.LocalStorageKey = LocalStorageKey;
	exports.MessageBuilderBackgroundPlainToken = MessageBuilderBackgroundPlainToken;
	exports.MessageBuilderGradientColorToken = MessageBuilderGradientColorToken;
	exports.MessageBuilderPlainColorToken = MessageBuilderPlainColorToken;
	exports.MessageComponent = MessageComponent;
	exports.MessageMentionType = MessageMentionType;
	exports.MessageStatus = MessageStatus;
	exports.MessageType = MessageType;
	exports.MultidialogStatus = MultidialogStatus;
	exports.NavigationMenuItem = NavigationMenuItem;
	exports.NotificationSettingsMode = NotificationSettingsMode;
	exports.NotificationSettingsType = NotificationSettingsType;
	exports.NotificationTypesCodes = NotificationTypesCodes;
	exports.OwnMessageStatus = OwnMessageStatus;
	exports.ParentChatScope = ParentChatScope;
	exports.Path = Path;
	exports.PlacementType = PlacementType;
	exports.PlaybackSurface = PlaybackSurface;
	exports.PlaybackTrackState = PlaybackTrackState;
	exports.PlaylistScope = PlaylistScope;
	exports.PopupType = PopupType;
	exports.PromoId = PromoId;
	exports.RawBotType = RawBotType;
	exports.RecentCallStatus = RecentCallStatus;
	exports.RecentType = RecentType;
	exports.RestMethod = RestMethod;
	exports.ScheduledMessageChatTypes = ScheduledMessageChatTypes;
	exports.ScheduledMessageField = ScheduledMessageField;
	exports.ScheduledMessageStatus = ScheduledMessageStatus;
	exports.SearchEntityIdTypes = SearchEntityIdTypes;
	exports.SelectorEntity = SelectorEntity;
	exports.Settings = Settings;
	exports.SettingsSection = SettingsSection;
	exports.SidebarDetailBlock = SidebarDetailBlock;
	exports.SidebarFileGroups = SidebarFileGroups;
	exports.SidebarFileTabGroups = SidebarFileTabGroups;
	exports.SidebarMainPanelBlock = SidebarMainPanelBlock;
	exports.SliderCode = SliderCode;
	exports.SoundCategory = SoundCategory;
	exports.SoundCategoryPreview = SoundCategoryPreview;
	exports.SoundType = SoundType;
	exports.SoundTypeCategory = SoundTypeCategory;
	exports.SpecialMentionDialogId = SpecialMentionDialogId;
	exports.StickerFileLimit = StickerFileLimit;
	exports.StickerPackType = StickerPackType;
	exports.StickerType = StickerType;
	exports.SystemFolderCode = SystemFolderCode;
	exports.TabId = TabId;
	exports.TempAiAssistantPrefix = TempAiAssistantPrefix;
	exports.TextareaPanelType = TextareaPanelType;
	exports.TextareaTarget = TextareaTarget;
	exports.ThreadLinkFlag = ThreadLinkFlag;
	exports.TranscriptionStatus = TranscriptionStatus;
	exports.UnmutableSystemFolderCodes = UnmutableSystemFolderCodes;
	exports.UserIdNetworkPrefix = UserIdNetworkPrefix;
	exports.UserRole = UserRole;
	exports.UserStatus = UserStatus;
	exports.UserType = UserType;
	exports.WINDOW_ACTIVATION_DELAY = WINDOW_ACTIVATION_DELAY;
})(this.BX.Messenger.v2.Const = this.BX.Messenger.v2.Const || {}, BX?.OpenLines?.v2?.Const??{});;
//# sourceMappingURL=registry.bundle.js.map
