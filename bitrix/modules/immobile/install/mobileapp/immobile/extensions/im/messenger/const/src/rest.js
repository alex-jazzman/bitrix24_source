/**
 * @module im/messenger/const/rest
 */
jn.define('im/messenger/const/rest', (require, exports, module) => {
	const RestMethod = Object.freeze({
		imMessageAdd: 'im.message.add',
		imMessageUpdate: 'im.message.update',
		imMessageDelete: 'im.message.delete',
		imMessageLike: 'im.message.like',
		imMessageCommand: 'im.message.command',
		imMessageShare: 'im.message.share',

		imChatAdd: 'im.chat.add',
		imChatGet: 'im.chat.get',
		imChatLeave: 'im.chat.leave',
		imChatMute: 'im.chat.mute',
		imChatUpdateTitle: 'im.chat.updateTitle',
		imChatParentJoin: 'im.chat.parent.join',
		imChatFileGet: 'im.chat.file.get',
		imChatUrlGet: 'im.chat.url.get',
		imChatUrlDelete: 'im.chat.url.delete',
		imChatTaskGet: 'im.chat.task.get',
		imChatTaskDelete: 'im.chat.task.delete',
		imChatCalendarGet: 'im.chat.calendar.get',
		imChatFavoriteDelete: 'im.chat.favorite.delete',
		imChatFavoriteGet: 'im.chat.favorite.get',
		imChatFavoriteCounterGet: 'im.chat.favorite.counter.get',
		imChatUrlCounterGet: 'im.chat.url.counter.get',
		imChatPinGet: 'im.chat.pin.get',
		imChatPinAdd: 'im.chat.pin.add',
		imChatPinDelete: 'im.chat.pin.delete',
		imChatTaskPrepare: 'im.chat.task.prepare',
		imChatCalendarPrepare: 'im.chat.calendar.prepare',
		imChatCalendarAdd: 'im.chat.calendar.add',
		imChatCalendarDelete: 'im.chat.calendar.delete',
		imChatUserDelete: 'im.chat.user.delete',
		imChatUserAdd: 'im.chat.user.add',

		imV2RecentChannelTail: 'im.v2.Recent.Channel.tail',
		imV2RecentCollabTail: 'im.v2.Recent.Collab.tail',
		imV2RecentTail: 'im.v2.Recent.tail',
		imV2RecentExternalChatTail: 'im.v2.Recent.ExternalChat.tail',

		imV2FolderList: 'im.v2.Folder.list',
		imV2FolderGet: 'im.v2.Folder.get',
		imV2FolderAdd: 'im.v2.Folder.add',
		imV2FolderUpdate: 'im.v2.Folder.update',
		imV2FolderDelete: 'im.v2.Folder.delete',
		imV2FolderSort: 'im.v2.Folder.sort',
		imV2FolderSaveList: 'im.v2.Folder.saveList',
		imV2FolderHide: 'im.v2.Folder.hide',
		imV2FolderShow: 'im.v2.Folder.show',
		imV2FolderMute: 'im.v2.Folder.mute',
		imV2FolderUnmute: 'im.v2.Folder.unmute',
		imV2FolderSetChatFolders: 'im.v2.Folder.setChatFolders',
		imV2FolderGetSources: 'im.v2.Folder.getSources',
		imV2FolderUpdateSources: 'im.v2.Folder.updateSources',
		imV2FolderRecentTail: 'im.v2.Folder.Recent.tail',

		imV2RecentChannelExtendPullWatch: 'im.v2.Recent.Channel.extendPullWatch',

		imV2ChatGet: 'im.v2.Chat.get',
		imV2ChatExtendPullWatch: 'im.v2.Chat.extendPullWatch',

		imV2ChatClearHistory: 'im.v2.Chat.clearHistory',
		imV2ChatClearHistoryForAll: 'im.v2.Chat.clearHistoryForAll',
		imV2ChatDelete: 'im.v2.Chat.delete',
		imV2ChatAdd: 'im.v2.Chat.add',
		imV2ChatAttachToParent: 'im.v2.Chat.attachToParent',
		imV2ChatDetachFromParent: 'im.v2.Chat.detachFromParent',
		imV2ChatRead: 'im.v2.Chat.read',
		imV2ChatReadAll: 'im.v2.Chat.readAll',
		imV2ChatReadByRecentSection: 'im.v2.Chat.readByRecentSection',
		imV2ChatUnread: 'im.v2.Chat.unread',
		imV2ChatLoad: 'im.v2.Chat.load',
		imV2ChatShallowLoad: 'im.v2.Chat.shallowLoad',
		imV2ChatLoadInContext: 'im.v2.Chat.loadInContext',
		imV2ChatMessageList: 'im.v2.Chat.Message.list',
		imV2ChatMessageTail: 'im.v2.Chat.Message.tail',
		imV2ChatMessageGetContext: 'im.v2.Chat.Message.getContext',
		imV2ChatMessageRead: 'im.v2.Chat.Message.read',
		imV2ChatMessageMark: 'im.v2.Chat.Message.mark',
		imV2ChatMessageUnread: 'im.v2.Chat.Message.unread',
		imV2ChatMessageSend: 'im.v2.Chat.Message.send',
		imV2ChatMessageUpdate: 'im.v2.Chat.Message.update',
		imV2ChatMessageDelete: 'im.v2.Chat.Message.delete',
		imV2ChatMessageTailViewers: 'im.v2.Chat.Message.tailViewers',
		imV2ChatMessageDeleteRichUrl: 'im.v2.Chat.Message.deleteRichUrl',
		imV2ChatMessagePin: 'im.v2.Chat.Message.pin',
		imV2ChatMessageUnpin: 'im.v2.Chat.Message.unpin',
		imV2ChatMessagePinPersonal: 'im.v2.Chat.Message.pinPersonal',
		imV2ChatMessageUnpinPersonal: 'im.v2.Chat.Message.unpinPersonal',
		imV2ChatMessageSearch: 'im.v2.Chat.Message.search',
		imV2ChatMessageDateNavigationGetCalendar: 'im.v2.Chat.Message.DateNavigation.getCalendar',
		imV2ChatMessageDateNavigationResolveDate: 'im.v2.Chat.Message.DateNavigation.resolveDate',
		imV2SearchMessageSearch: 'im.v2.Search.Message.search',
		imV2ChatMemberTail: 'im.v2.Chat.Member.tail',
		imV2ChatMemberFilterUsersByParticipation: 'im.v2.Chat.Member.filterUsersByParticipation',
		imV2ChatMemberCheckMembership: 'im.v2.Chat.Member.checkMembership',

		imV2ChatPinTail: 'im.v2.Chat.Pin.tail',
		imV2ChatPinCount: 'im.v2.Chat.Pin.count',

		imV2ChatPin: 'im.v2.Chat.pin',
		imV2ChatUnpin: 'im.v2.Chat.unpin',

		imV2ChatJoin: 'im.v2.Chat.join',
		imV2ChatAddUsers: 'im.v2.Chat.addUsers',
		imV2ChatDeleteUser: 'im.v2.Chat.deleteUser',
		imV2ChatUserList: 'im.v2.Chat.User.list',
		imV2ChatMentionList: 'im.v2.Chat.Mention.list',
		imV2ChatCommandList: 'im.v2.Chat.Command.list',
		imV2ChatAddManagers: 'im.v2.Chat.addManagers',
		imV2ChatDeleteManagers: 'im.v2.Chat.deleteManagers',

		imV2ChatUpdate: 'im.v2.Chat.update',
		imV2ChatListShared: 'im.v2.Chat.listShared',
		imV2ChatUpdateAvatar: 'im.v2.Chat.updateAvatar',
		imV2ChatSetTitle: 'im.v2.Chat.setTitle',
		imV2ChatSetManageUI: 'im.v2.Chat.setManageUI',

		imV2ChatMessageReactionAdd: 'im.v2.Chat.Message.Reaction.add',
		imV2ChatMessageReactionDelete: 'im.v2.Chat.Message.Reaction.delete',
		imV2ChatMessageReactionTail: 'im.v2.Chat.Message.Reaction.tail',

		imV2ChatMessageScheduledMessageCreate: 'im.v2.Chat.Message.ScheduledMessage.create',
		imV2ChatMessageScheduledMessageSendNow: 'im.v2.Chat.Message.ScheduledMessage.sendNow',
		imV2ChatMessageScheduledMessageReschedule: 'im.v2.Chat.Message.ScheduledMessage.reschedule',
		imV2ChatMessageScheduledMessageDelete: 'im.v2.Chat.Message.ScheduledMessage.delete',
		imV2ChatMessageScheduledMessageGetList: 'im.v2.Chat.Message.ScheduledMessage.getList',

		imV2ChatMessageVoteSend: 'im.v2.Chat.Message.Vote.send',
		imV2ChatMessageBlockActionRun: 'im.v2.Chat.Message.Block.Action.run',
		imV2ChatMessageBlockFormSubmit: 'im.v2.Chat.Message.Block.Form.submit',
		imV2CopilotMessageRegenerate: 'im.v2.Copilot.Message.regenerate',
		imV2CopilotDraftChatGet: 'im.v2.Copilot.DraftChat.get',
		imV2CopilotGenerationStop: 'im.v2.Copilot.Generation.stop',

		imV2ChatCommentSubscribe: 'im.v2.Chat.Comment.subscribe',
		imV2ChatCommentUnsubscribe: 'im.v2.Chat.Comment.unsubscribe',
		imV2ChatCommentReadAll: 'im.v2.Chat.Comment.readAll',
		// the discussions of a parent chat, not to be confused with im.v2.Chat.Message.CommentInfo.list
		imV2ChatCommentList: 'im.v2.Chat.Comment.list',

		imV2ChatCopilotUpdateRole: 'im.v2.Chat.Copilot.updateRole',
		imV2ChatCopilotUpdateEngine: 'im.v2.Chat.Copilot.updateEngine',
		imV2ChatDictationTranscribe: 'im.v2.Chat.Dictation.transcribe',
		imV2ChatTaskCreateByAi: 'im.v2.Chat.Task.createByAi',
		imV2ChatMemberEntitiesList: 'im.v2.Chat.MemberEntities.list',
		imV2ChatStructureLink: 'im.v2.Chat.Structure.link',

		imV2ChatInputActionNotify: 'im.v2.Chat.InputAction.notify',

		imv2ChatSetMessagesAutoDeleteDelay: 'im.v2.Chat.setMessagesAutoDeleteDelay',

		imV2ChatBotSendContext: 'im.v2.Chat.Bot.sendContext',

		imV2AnchorRead: 'im.v2.Anchor.read',
		imV2AnchorReadChat: 'im.v2.Chat.Anchor.read',

		imV2StickerAdd: 'im.v2.Sticker.add',
		imV2StickerDelete: 'im.v2.Sticker.delete',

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

		imV2ChatSharingLinkGetIndividual: 'im.v2.Chat.SharingLink.getIndividual',
		imV2ChatSharingLinkRegenerateIndividual: 'im.v2.Chat.SharingLink.regenerateIndividual',
		imV2ChatJoinByCode: 'im.v2.Chat.joinByCode',

		imV2GuestLinkGenerate: 'im.v2.Guest.Link.generate',
		imV2GuestLinkRegenerate: 'im.v2.Guest.Link.regenerate',
		imV2GuestLinkInviteByEmail: 'im.v2.Guest.Link.inviteByEmail',
		imV2GuestLinkInviteByPhoneNumber: 'im.v2.Guest.Link.inviteByPhoneNumber',
		imV2GuestSetName: 'im.v2.Guest.setName',

		imDialogGet: 'im.dialog.get',
		imDialogMessagesGet: 'im.dialog.messages.get',
		imDialogRead: 'im.dialog.read',
		imDialogUnread: 'im.dialog.unread',
		imDialogRestrictionsGet: 'im.dialog.restrictions.get',
		imDialogReadAll: 'im.dialog.read.all',
		imDialogContextGet: 'im.dialog.context.get',
		imDialogUsersList: 'im.dialog.users.list',

		imUserGet: 'im.user.get',
		imUserListGet: 'im.user.list.get',
		imUserStatusSet: 'im.user.status.set',
		imUserGetDepartment: 'im.v2.User.getDepartment',

		imDiskFolderGet: 'im.disk.folder.get',
		imDiskFolderListGet: 'im.disk.folder.list.get',
		imDiskFileUpload: 'disk.folder.uploadfile',
		imDiskFileCommit: 'im.disk.file.commit',
		imDiskFilePreviewUpload: 'disk.api.file.attachPreview',
		imDiskFileDelete: 'im.disk.file.delete',
		imDiskFileSave: 'im.disk.file.save',
		imV2DiskFileSave: 'im.v2.Disk.File.save',
		imV2DiskFileTranscribe: 'im.v2.Disk.File.transcribe',
		imV2FileDownload: 'im.v2.File.download',

		imRecentGet: 'im.recent.get',
		imRecentList: 'im.recent.list',
		imRecentPin: 'im.recent.pin',
		imRecentHide: 'im.recent.hide',
		imRecentUnread: 'im.recent.unread',

		imCallGetCallLimits: 'call.CallManager.getCallLimits',

		imNotifyGet: 'im.notify.get',
		imNotifySchemaGet: 'im.notify.schema.get',

		imCountersGet: 'im.counters.get',
		imV2CountersGet: 'im.v2.Counter.get',

		imDesktopStatusGet: 'im.desktop.status.get',

		imPromotionGet: 'im.promotion.get',
		imPromotionRead: 'im.promotion.read',

		imV2TariffRestrictionGet: 'im.v2.Tariff.Restriction.get',

		imRevisionGet: 'im.revision.get',

		imDepartmentColleaguesGet: 'im.department.colleagues.get',

		imV2SyncList: 'im.v2.Sync.list',

		imV2SettingsGeneralList: 'im.v2.Settings.General.list',
		imV2SettingsGeneralUpdate: 'im.v2.Settings.General.update',

		mobileBrowserConstGet: 'mobile.browser.const.get',

		userCounters: 'user.counters',
		serverTime: 'server.time',

		imopenlinesDialogGet: 'imopenlines.dialog.get',
		imopenlinesConfigListGet: 'imopenlines.config.list.get',
		imopenlinesV2ChatLoad: 'imopenlines.v2.Chat.load',
		imopenlinesV2ChatLoadInContext: 'imopenlines.v2.Chat.loadInContext',
		imopenlinesV2RecentList: 'imopenlines.v2.Recent.list',
		imopenlinesOperatorAnswer: 'imopenlines.operator.answer',
		imopenlinesOperatorSkip: 'imopenlines.operator.skip',
		imopenlinesOperatorSpam: 'imopenlines.operator.spam',
		imopenlinesOperatorFinish: 'imopenlines.operator.finish',
		imopenlinesOperatorTransfer: 'imopenlines.operator.transfer',
		imopenlinesSessionModePin: 'imopenlines.session.mode.pin',
		imopenlinesSessionModeUnpin: 'imopenlines.session.mode.unpin',

		immobileApiSettingsGet: 'immobile.api.Settings.get',

		immobileMessengerLoad: 'immobile.Messenger.load',

		immobileTabChatLoad: 'immobile.Tab.Chat.load',
		immobileTabCopilotLoad: 'immobile.Tab.Copilot.load',
		immobileTabChannelLoad: 'immobile.Tab.Channel.load',
		immobileTabCollabLoad: 'immobile.Tab.Collab.load',

		socialnetworkCollabMemberAdd: 'socialnetwork.collab.Member.add',
		socialnetworkCollabMemberDelete: 'socialnetwork.collab.Member.delete',
		socialnetworkCollabDelete: 'socialnetwork.collab.Collab.delete',
		socialnetworkCollabMemberLeave: 'socialnetwork.collab.Member.leave',

		voteIntegrationImSend: 'vote.Integration.Im.send',
		voteAttachedVoteVote: 'vote.AttachedVote.vote',
		voteAttachedVoteStop: 'vote.AttachedVote.stop',
		voteAttachedVoteRecall: 'vote.AttachedVote.recall',
		voteAttachedVoteGetMany: 'vote.AttachedVote.getMany',
		voteAttachedVoteGetWithVoted: 'vote.AttachedVote.getWithVoted',
		voteAttachedVoteGetAnswerVoted: 'vote.AttachedVote.getAnswerVoted',

		mobileOnboardingGetMessagesAmountByChatId: 'mobile.Onboarding.getMessagesAmountByChatId',
		mobileProjectGetViewInfo: 'mobile.Project.getViewInfo',

		aiAssistantApiMCPHintSendSelectionHintOnce: 'aiassistant.api.McpHint.sendSelectionHintOnce',
		aiAssistantApiRequestTemplatePicker: 'aiassistant.api.AiRequestTemplate.picker',
		aiAssistantApiRequestTemplateSearch: 'aiassistant.api.AiRequestTemplate.search',
		aiAssistantApiRequestTemplateGet: 'aiassistant.api.AiRequestTemplate.get',
		aiAssistantApiRequestTemplateCreate: 'aiassistant.api.AiRequestTemplate.create',
		aiAssistantApiRequestTemplateUpdate: 'aiassistant.api.AiRequestTemplate.update',
		aiAssistantApiRequestTemplateDelete: 'aiassistant.api.AiRequestTemplate.delete',
		aiAssistantApiRequestTemplateToggleFavorite: 'aiassistant.api.AiRequestTemplate.toggleFavorite',
	});

	module.exports = {
		RestMethod,
	};
});
