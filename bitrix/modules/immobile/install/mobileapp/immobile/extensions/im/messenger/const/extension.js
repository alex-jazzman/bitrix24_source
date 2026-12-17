/**
 * @module im/messenger/const
 */
jn.define('im/messenger/const', (require, exports, module) => {
	const { AiAssistantButtonType } = require('im/messenger/const/ai-assistant-button');
	const { MessageActionType, MessageActionVoteValue } = require('im/messenger/const/message-action');
	const { AiTasksStatusType, AiTaskIndicationRole, AiTaskIndicationStatus } = require('im/messenger/const/ai-task');
	const { AppStatus } = require('im/messenger/const/app-status');
	const {
		AttachType,
		AttachDescription,
		AttachGridItemDisplay,
		AttachColorToken,
	} = require('im/messenger/const/attach');
	const { AttachPickerId } = require('im/messenger/const/attach-picker');
	const { AttachFileStatus } = require('im/messenger/const/attach-file-status');
	const {
		CacheNamespace,
		CacheName,
	} = require('im/messenger/const/cache');
	const {
		RawBotType,
		BotType,
		BotCode,
		BotCommand,
	} = require('im/messenger/const/bot');
	const {
		BackgroundUI,
	} = require('im/messenger/const/background-ui');
	const { CallJoinStatus } = require('im/messenger/const/call-join-status');
	const { ConnectionStatus } = require('im/messenger/const/connection-status');
	const { EventType } = require('im/messenger/const/event-type');
	const { EventFilterType } = require('im/messenger/const/event-filter');
	const {
		RestMethod,
	} = require('im/messenger/const/rest');
	const {
		ChatTypes,
		RecentTab,
		RecentSectionCode,
		RecentTabByNavigationTab,
		NavigationTabByRecentTab,
		NavigationTabByFolderCode,
		UnmutableFolderCodes,
		MessageStatus,
		SubTitleIconType,
		ChatsTabExceptDialogTypes,
	} = require('im/messenger/const/recent');
	const {
		UserType,
		UserExternalType,
		UserRole,
		UserColor,
	} = require('im/messenger/const/user');
	const {
		MessageType,
		MessageIdType,
		OwnMessageStatus,
		MessageComponent,
	} = require('im/messenger/const/message');
	const { ReactionType } = require('im/messenger/const/reaction-type');
	const { UserInputAction } = require('im/messenger/const/dialog-status');
	const { DialogBackgroundId } = require('im/messenger/const/dialog-background');
	const { DialogActionType } = require('im/messenger/const/dialog-action-type');
	const {
		DialogType,
		DialogWidgetType,
	} = require('im/messenger/const/dialog-type');
	const { DialogViewUpdatingBlocksType} = require('im/messenger/const/dialog-view');
	const { ActionByUserType } = require('im/messenger/const/permission');
	const {
		SidebarActionType,
		SidebarHeaderContextMenuActionType,
	} = require('im/messenger/const/sidebar-action-type');
	const { FileStatus } = require('im/messenger/const/file-status');
	const {
		FileType,
		FileEmojiType,
		FileImageType,
		FileAudioType,
	} = require('im/messenger/const/file-type');
	const { Color } = require('im/messenger/const/color');
	const {
		Path,
	} = require('im/messenger/const/path');

	const { DraftType } = require('im/messenger/const/draft');
	const { SearchEntityIdTypes } = require('im/messenger/const/search');
	const {
		ErrorType,
		ErrorCode,
		NO_SPACE_ERROR_CODES,
		isNoSpaceErrorCode,
		isManualSendError,
	} = require('im/messenger/const/error');
	const { BBCode, BBCodeEntity } = require('im/messenger/const/bb-code');
	const { Setting } = require('im/messenger/const/setting');
	const { SidebarFileType, SidebarTab } = require('im/messenger/const/sidebar');
	const { Promo, PromoType } = require('im/messenger/const/promo');
	const {
		ButtonDesignType,
		ChipDesignType,
		ChipModeType,
		ChipSizeType,
	} = require('im/messenger/const/button');
	const {
		BlockElementType,
		BlockButtonType,
		BlockButtonDesignMap,
		BlockFooterElementBehaviour,
		BlockFooterKind,
		BlockFooterChipSize,
		BlockFooterChipSizeMap,
		BlockFooterIconMap,
		BlockSourceChipId,
		BlockChipDesignMap,
		BlockChipDefaultDesign,
	} = require('im/messenger/const/block');
	const { CopilotButtonType, CopilotPromptType } = require('im/messenger/const/copilot-button');
	const { CopilotGenerationStatus } = require('im/messenger/const/copilot-generation-status');
	const { CopilotRegenerateDecision } = require('im/messenger/const/copilot-regenerate');
	const { CopilotRoleType } = require('im/messenger/const/copilot-role');
	const { ComponentCode } = require('im/messenger/const/component-code');
	const { Analytics } = require('im/messenger/const/analytics');
	const { ChatEntityType } = require('im/messenger/const/src/chat-entity-link');
	const { NativeFeatureName } = require('im/messenger/const/native-feature-name');
	const { NavigationTabId, NonSelectableNavigationTabId, ROOT_PARENT_CHAT_ID } = require('im/messenger/const/navigation-tab');
	const {
		KeyboardButtonContext,
		KeyboardButtonType,
		KeyboardButtonNewLineSeparator,
		KeyboardButtonColorToken,
		KeyboardButtonAction,
	} = require('im/messenger/const/keyboard');
	const { WaitingEntity } = require('im/messenger/const/waiting-entity');
	const { OpenRequest } = require('im/messenger/const/open-request');
	const { OpenDialogContextType } = require('im/messenger/const/context-type');
	const {
		CommentSubscriptionSource,
	} = require('im/messenger/const/comment-subscription-source');
	const { UrlGetParameter, ThreadLinkFlag } = require('im/messenger/const/url-params');
	const { CollabEntity } = require('im/messenger/const/collab');
	const { MessengerInitRestMethod } = require('im/messenger/const/messenger-init-rest');
	const { DialogPermissions, RightsLevel } = require('im/messenger/const/permission');
	const { WidgetTitleParamsType } = require('im/messenger/const/widget');
	const {
		EntitySelectorElementType,
		StructureNodeElementTypes,
		EntitySelectorContext,
	} = require('im/messenger/const/entity-selector');
	const { MessagesAutoDeleteDelay, MessagesAutoDeleteMenuIds } = require('im/messenger/const/messages-auto-delete');
	const { MessageMenuActionType } = require('im/messenger/const/message-menu-action-type');
	const { MessageMenuSectionId } = require('im/messenger/const/message-menu-section-id');
	const { AnchorType } = require('im/messenger/const/anchor-type');
	const { FileDownloadType } = require('im/messenger/const/src/file-download-types');
	const {
		MAX_PERSONAL_FOLDERS,
		getMaxPersonalFolders,
		getMaxChatsPerFolder,
		getMaxFolderTitleLength,
		getMaxPinnedChats,
	} = require('im/messenger/const/src/folder');
	const { PinCount, PinListFilter } = require('im/messenger/const/pin');
	const { AudioEvents, AudioPlayingState, AvailableAudioRates } = require('im/messenger/const/src/audio');
	const { RefreshMode } = require('im/messenger/const/refresher');
	const { TranscriptStatus, TranscriptResponseStatus } = require('im/messenger/const/transcript-status');
	const { MessengerComponentRequestMethod } = require('im/messenger/const/messenger-component-request-method');
	const { OpenlineStatus } = require('im/messenger/const/openline');
	const { RecordMediaType } = require('im/messenger/const/record-media-type');
	const { UploaderClientEvent } = require('im/messenger/const/upload');
	const { COUNTER_OVERFLOW_LIMIT, SUBTREE_MAX_DEPTH } = require('im/messenger/const/src/counter');
	const { ChatSearchSelectorSection } = require('im/messenger/const/chat-search-selector-section');
	const { RecentFilterId, RecentActionId } = require('im/messenger/const/recent-filter');
	const { RecentMenuSection } = require('im/messenger/const/recent-menu-section');
	const {
		ScheduledMessageStatus,
		ScheduledMessagePageSize,
		ScheduledMessageChatTypes,
		ScheduledMessageEntryPointId,
		ScheduledMessageSheetMode,
	} = require('im/messenger/const/scheduled-message');

	module.exports = {
		AiAssistantButtonType,
		MessageActionType,
		MessageActionVoteValue,
		AiTasksStatusType,
		AiTaskIndicationRole,
		AiTaskIndicationStatus,
		AppStatus,
		AudioEvents,
		AudioPlayingState,
		AvailableAudioRates,
		Analytics,
		ChatEntityType,
		AttachType,
		AttachPickerId,
		AttachFileStatus,
		AttachDescription,
		AttachGridItemDisplay,
		AttachColorToken,
		CacheNamespace,
		CacheName,
		RawBotType,
		BotType,
		BotCode,
		BotCommand,
		BackgroundUI,
		CallJoinStatus,
		ConnectionStatus,
		EventType,
		EventFilterType,
		ChatTypes,
		RecentTab,
		RecentSectionCode,
		RecentTabByNavigationTab,
		NavigationTabByRecentTab,
		NavigationTabByFolderCode,
		UnmutableFolderCodes,
		ChatsTabExceptDialogTypes,
		MessageStatus,
		SubTitleIconType,
		RestMethod,
		MessageType,
		MessageIdType,
		MessageComponent,
		OwnMessageStatus,
		ReactionType,
		DialogType,
		DialogWidgetType,
		DialogActionType,
		DialogBackgroundId,
		DialogViewUpdatingBlocksType,
		ActionByUserType,
		SidebarActionType,
		SidebarHeaderContextMenuActionType,
		FileStatus,
		FileType,
		FileEmojiType,
		FileImageType,
		FileAudioType,
		UserType,
		UserExternalType,
		UserRole,
		UserColor,
		UserInputAction,
		Color,
		Path,
		DraftType,
		SearchEntityIdTypes,
		ErrorType,
		ErrorCode,
		NO_SPACE_ERROR_CODES,
		isNoSpaceErrorCode,
		isManualSendError,
		BBCode,
		BBCodeEntity,
		Setting,
		SidebarFileType,
		SidebarTab,
		PinCount,
		PinListFilter,
		Promo,
		PromoType,
		BlockElementType,
		BlockButtonType,
		BlockButtonDesignMap,
		BlockFooterElementBehaviour,
		BlockFooterKind,
		BlockFooterChipSize,
		BlockFooterChipSizeMap,
		BlockFooterIconMap,
		BlockSourceChipId,
		BlockChipDesignMap,
		BlockChipDefaultDesign,
		ButtonDesignType,
		ChipDesignType,
		ChipModeType,
		ChipSizeType,
		CopilotButtonType,
		CopilotPromptType,
		CopilotGenerationStatus,
		CopilotRegenerateDecision,
		CopilotRoleType,
		ComponentCode,
		NativeFeatureName,
		NavigationTabId,
		NonSelectableNavigationTabId,
		ROOT_PARENT_CHAT_ID,
		KeyboardButtonContext,
		KeyboardButtonType,
		KeyboardButtonNewLineSeparator,
		KeyboardButtonColorToken,
		KeyboardButtonAction,
		WaitingEntity,
		OpenRequest,
		OpenDialogContextType,
		CommentSubscriptionSource,
		UrlGetParameter,
		ThreadLinkFlag,
		CollabEntity,
		MessengerInitRestMethod,
		DialogPermissions,
		RightsLevel,
		WidgetTitleParamsType,
		EntitySelectorElementType,
		StructureNodeElementTypes,
		EntitySelectorContext,
		MessagesAutoDeleteDelay,
		MessagesAutoDeleteMenuIds,
		MessageMenuActionType,
		MessageMenuSectionId,
		AnchorType,
		FileDownloadType,
		MAX_PERSONAL_FOLDERS,
		getMaxPersonalFolders,
		getMaxChatsPerFolder,
		getMaxFolderTitleLength,
		getMaxPinnedChats,
		RefreshMode,
		TranscriptStatus,
		TranscriptResponseStatus,
		MessengerComponentRequestMethod,
		OpenlineStatus,
		RecordMediaType,
		UploaderClientEvent,
		COUNTER_OVERFLOW_LIMIT,
		SUBTREE_MAX_DEPTH,
		ChatSearchSelectorSection,
		RecentFilterId,
		RecentActionId,
		RecentMenuSection,
		ScheduledMessageStatus,
		ScheduledMessagePageSize,
		ScheduledMessageChatTypes,
		ScheduledMessageEntryPointId,
		ScheduledMessageSheetMode,
	};
});
