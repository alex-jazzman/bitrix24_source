export const ErrorCode = Object.freeze({
	collabV2: {
		tariffRestricted: 'COLLAB_TARIFF_RESTRICTED',
	},
	collab: {
		excludeFromStructure: 'EXCLUDE_DENIED_FROM_STRUCTURE',
		leaveFromStructure: 'LEAVE_DENIED_FROM_STRUCTURE',
	},
	chat: {
		accessDenied: 'ACCESS_DENIED',
		notFound: 'CHAT_NOT_FOUND',
		// CONTRACT-UNREAD-01: told apart from accessDenied because access to a message and a relation in
		// the chat that carries it are not the same thing in an open channel
		readUserNotInChat: 'READ_USER_NOT_IN_CHAT_ERROR',
	},
	structureLink: {
		chatTypeNotSupported: 'CHAT_TYPE_NOT_SUPPORTED',
		tooManyNodes: 'TOO_MANY_NODES',
		nodeNotAvailable: 'NODE_NOT_AVAILABLE',
		structureNotAvailable: 'STRUCTURE_NOT_AVAILABLE',
	},
	message: {
		accessDenied: 'MESSAGE_ACCESS_DENIED',
		accessDeniedByTariff: 'MESSAGE_ACCESS_DENIED_BY_TARIFF',
		notFound: 'MESSAGE_NOT_FOUND',
		// the stored composition is verified after the message is saved, so this refusal comes back on an
		// edit that went through
		filesMismatch: 'MESSAGE_FILES_MISMATCH',
	},
	user: {
		invitedFromStructure: 'USER_INVITED_FROM_STRUCTURE',
		notFound: 'USER_NOT_FOUND',
	},
	file: {
		maxFileSize: 'MAX_FILE_SIZE_EXCEEDED',
		videoNoteDownloadRestricted: 'VIDEO_NOTE_DOWNLOAD_RESTRICTED',
	},
	folder: {
		chatNotEligible: 'FOLDER_CHAT_NOT_ELIGIBLE',
		pinsLimitExceeded: 'FOLDER_PINS_LIMIT_EXCEEDED',
		sortStaleScreen: 'FOLDER_SORT_STALE_SCREEN',
		hideNotAllowed: 'FOLDER_HIDE_NOT_ALLOWED',
		sortInvalid: 'FOLDER_SORT_INVALID',
	},
	sticker: {
		maxPacks: 'MAX_PACKS_ERROR',
		maxStickers: 'MAX_STICKERS_ERROR',
		wrongFileFormat: 'WRONG_FILE_FORMAT',
		wrongVideoCodec: 'WRONG_VIDEO_CODEC',
		fileLimitExceeded: 'FILE_LIMIT_EXCEEDED',
		brokenFile: 'BROKEN_FILE',
		previewRequired: 'PREVIEW_REQUIRED',
	},
	scheduledMessage: {
		sendAtOutOfRange: 'SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE',
		invalidSendAt: 'SCHEDULED_MESSAGE_INVALID_SEND_AT',
		invalidUuid: 'SCHEDULED_MESSAGE_INVALID_UUID',
		chatNotFound: 'SCHEDULED_MESSAGE_CHAT_NOT_FOUND',
		accessDenied: 'SCHEDULED_MESSAGE_ACCESS_DENIED',
		perChatLimitExceeded: 'SCHEDULED_MESSAGE_PER_CHAT_LIMIT_EXCEEDED',
		notFound: 'SCHEDULED_MESSAGE_NOT_FOUND',
		sendingFailed: 'SCHEDULED_MESSAGE_SENDING_FAILED',
	},
	// DTO-05: the server tells the reasons a discussion is refused apart, and the code is the only
	// source the client has for the text. wrongParentChat covers three of them at once - the type of
	// the parent admits no threads, the parent is missing, the parent is the chat itself.
	thread: {
		notAvailable: 'THREADS_NOT_AVAILABLE',
		disabled: 'THREADS_DISABLED',
		createAccessDenied: 'CREATE_THREAD_ACCESS_DENIED',
		postAccessDenied: 'POST_IN_THREAD_ACCESS_DENIED',
		wrongParentChat: 'WRONG_PARENT_CHAT',
	},
	aiTask: {
		// the deduplication slot of the chat is still busy with this very selection
		creationInProgress: 'AI_TASK_CREATION_IN_PROGRESS',
		// no task can be made of such a source: a system message, a sticker, a deleted message,
		// an open line, a support chat, a network dialog
		sourceNotSupported: 'AI_TASK_SOURCE_NOT_SUPPORTED',
	},
	dateNavigation: {
		// mirrors Bitrix\Im\V2\Message\DateNavigation\DateNavigationError: the picked day is
		// past the last message of the chat
		messageNotFound: 'DATE_NAVIGATION_MESSAGE_NOT_FOUND',
	},
});
