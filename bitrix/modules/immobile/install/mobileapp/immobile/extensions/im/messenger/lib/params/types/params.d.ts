import { UserType } from '../../../const/types/user';

export type PlanLimits = {
	fullChatHistory?: {
		isAvailable: boolean,
		limitDays: number | null,
	},
	collab?: {
		isAvailable: boolean,
		isCopyAvailable: boolean,
	},
}

declare type PinLimits = {
	maxPinsPerChat: number,
	maxPersonalPinsPerChat: number,
}

/**
 * Limits of the fields of a personal record of the scenario library. Absent when the server does not
 * send them: that is the ordinary state of an older portal and means "there is no limit", so the
 * client must not put a number of its own in their place.
 */
declare type AiRequestTemplateLimits = {
	titleLength: number,
	instructionLength: number,
}

declare type ImFeatures = {
	chatDepartments: boolean,
	chatV2: boolean,
	collabAvailable: boolean,
	collabCreationAvailable: boolean,
	copilotActive: boolean,
	copilotAvailable: boolean,
	giphyAvailable: boolean,
	sidebarBriefs: boolean,
	sidebarFiles: boolean,
	sidebarLinks: boolean,
	zoomActive: boolean,
	zoomAvailable: boolean,
	intranetInviteAvailable: boolean,
	messagesAutoDeleteEnabled: boolean,
	voteCreationAvailable: boolean,
	aiFileTranscriptionAvailable: boolean,
	mentionAllAvailable: boolean,
	isCopilotFileUploadAvailable: boolean,
	isCopilotMentionAvailable: boolean,
	videoNoteTranscriptionAvailable: boolean,
	isBitrixGptV2Available: boolean,
	isBitrixGptStopGenerationAvailable: boolean,
	aiAssistantMcpSelectorAvailable: boolean,
	isAiAssistantAgentModeAvailable: boolean,
	isCopilotForceSearchAvailable: boolean,
	isCopilotWebSearchEnabledByAdmin: boolean,
	isCopilotWebSearchAllowedByTariff: boolean,
	isChatWithGuestsAvailable: boolean,
	isNestedChatAvailable: boolean,
	isReplyWithMediaAvailable: boolean,
	isAddToChatPopupAvailable: boolean,
	isAiAssistantFeedbackAvailable: boolean,
	isAiAssistantRegenerateAvailable: boolean,
	isAiAssistantRegenerateSignalsReady: boolean,
	collabPreviewSourceEnabled: boolean,
	isCopilotDraftChatAvailable: boolean,
	isAttachChatToProjectAvailable: boolean,
	isAiTaskCreationFromMessagesAvailable: boolean,
	isMessageFormBlockAvailable: boolean,
	isMessageFileAudioBlockAvailable: boolean,
	isVideoNoteCaptionAvailable: boolean,
	isScheduledMessagesAvailable: boolean,
	isVideoNoteDownloadAvailable: boolean,
	messageSearchAvailable: boolean,
	isChatThreadsAvailable: boolean,
	animatedStickersAvailable: boolean,
	isFolderMuteAvailable: boolean,
	isCheckInAvailable: boolean,
	isFolderScopedPinsAvailable: boolean,
	isPersonalPinAvailable: boolean,
	isAiRequestTemplatesAvailable: boolean,
	pinLimits: PinLimits,
	isGuestOutgoingCallAvailable: boolean,
	isGuestOutgoingPrivateCallAvailable: boolean,
}

declare type UserInfo = {
	id: number,
	type: UserType,
}

declare type MessengerPermissions = {
	byChatType: object,
	byUserType: Record<Exclude<UserType, 'bot'>, PermissionsByUserType>,
	actionGroups: object,
	actionGroupsDefaults: object,
}

declare type MessengerFolders = {
	allowedTypes?: string[],
	limits?: MessengerFolderLimits,
}

declare type MessengerFolderLimits = {
	maxFolders?: number,
	maxChatsPerFolder?: number,
	maxTitleLength?: number,
	maxPinnedChats?: number,
}

declare type PermissionsByUserType = {
	beChatManager: boolean,
	changeMessagesAutoDeleteDelay: boolean,
	changeStickerPack: boolean,
	createChannel: boolean,
	createChat: boolean,
	createCollab: boolean,
	createConference: boolean,
	createAnyTask: boolean,
	createCalendarEvent: boolean,
	createCopilot: boolean,
	createStickerPack: boolean,
	editChat: boolean,
	getChannels: boolean,
	getMarket: boolean,
	getOpenlines: boolean,
	joinChat: boolean,
	leaveCollab: boolean,
	openCalendar: boolean,
	openProfile: boolean,
	saveFileToDisk: boolean,
}
