/**
 * @module im/messenger/const/error
 */
jn.define('im/messenger/const/error', (require, exports, module) => {
	const ErrorType = {
		dialog: {
			accessError: 'ACCESS_ERROR',
			accessDenied: 'ACCESS_DENIED',
			chatNotFound: 'CHAT_NOT_FOUND',
			delete: {
				userInvitedFromStructure: 'USER_INVITED_FROM_STRUCTURE',
			},
		},
		planLimit: {
			MESSAGE_ACCESS_DENIED_BY_TARIFF: 'MESSAGE_ACCESS_DENIED_BY_TARIFF',
			COLLAB_TARIFF_RESTRICTED: 'COLLAB_TARIFF_RESTRICTED',
		},
		project: {
			accessDenied: 'PROJECT_ACCESS_DENIED',
		},
		folder: {
			pinsLimitExceeded: 'FOLDER_PINS_LIMIT_EXCEEDED',
		},
		pin: {
			limitReached: 'PIN_LIMIT_REACHED',
			personalLimitReached: 'PERSONAL_PIN_LIMIT_REACHED',
			personalAlreadySet: 'MESSAGE_IS_ALREADY_PERSONAL_PIN',
		},
		file: {
			videoNoteDownloadRestricted: 'VIDEO_NOTE_DOWNLOAD_RESTRICTED',
		},
		networkError: 'NETWORK_ERROR',
		/**
		 * DTO-05: the server tells the reasons a discussion is refused apart, and the code is the only
		 * source the client has for the text (ERR-005, ERR-006). All of them arrive on opening a thread:
		 * im.v2.Chat.load resolves the chat by its root post and names the reason it could neither find
		 * one nor open a new one. wrongParentChat covers a deleted thread as well: the load asks for the
		 * chat to be created, so a missing one never comes back as CHAT_NOT_FOUND.
		 */
		thread: {
			notAvailable: 'THREADS_NOT_AVAILABLE',
			disabled: 'THREADS_DISABLED',
			createAccessDenied: 'CREATE_THREAD_ACCESS_DENIED',
			wrongParentChat: 'WRONG_PARENT_CHAT',
		},
		message: {
			accessDenied: 'MESSAGE_ACCESS_DENIED',
		},
		reaction: {
			reactionNotFound: 'REACTION_NOT_FOUND',
			reactionAlreadySet: 'REACTION_ALREADY_SET',
		},
		scheduledMessage: {
			sendAtOutOfRange: 'SCHEDULED_MESSAGE_SEND_AT_OUT_OF_RANGE',
			invalidSendAt: 'SCHEDULED_MESSAGE_INVALID_SEND_AT',
			chatNotFound: 'SCHEDULED_MESSAGE_CHAT_NOT_FOUND',
			accessDenied: 'SCHEDULED_MESSAGE_ACCESS_DENIED',
			perChatLimitExceeded: 'SCHEDULED_MESSAGE_PER_CHAT_LIMIT_EXCEEDED',
			notFound: 'SCHEDULED_MESSAGE_NOT_FOUND',
			sendingFailed: 'SCHEDULED_MESSAGE_SENDING_FAILED',
			// field validation answers with the field name itself, not with a SCHEDULED_MESSAGE_* code:
			// a text longer than the server limit comes back as 'message'
			validation: {
				message: 'message',
				sendAt: 'sendAt',
			},
		},
		// Refusals of an AI task creation the user can be told apart: a slot of the chat already taken
		// by an operation over the same messages, and a source no task can be built out of.
		aiTask: {
			creationInProgress: 'AI_TASK_CREATION_IN_PROGRESS',
			sourceNotSupported: 'AI_TASK_SOURCE_NOT_SUPPORTED',
			creationNotAvailable: 'AI_TASK_CREATION_NOT_AVAILABLE',
		},
	};

	const ErrorCode = {
		/* region ajax (runAction) */
		NETWORK_ERROR: 404,
		INTERNAL_SERVER_ERROR: 500,
		DISK_QUOTA_EXCEEDED: 'DISK_QUOTA_EXCEEDED',
		QUOTA_BAD: 'QUOTA_BAD',
		/* region rest (BX.rest.callMethod) */
		NO_INTERNET_CONNECTION: -2,
	};

	/**
	 * The publication refuses with DISK_QUOTA_EXCEEDED, and so does the upload once disk normalizes it;
	 * an older disk still answers QUOTA_BAD there, and the modules of a box are updated apart, so both
	 * codes mean the same shortage. DISK_QUOTA_EXCEEDED is the one stored on the message.
	 */
	const NO_SPACE_ERROR_CODES = [ErrorCode.DISK_QUOTA_EXCEEDED, ErrorCode.QUOTA_BAD];

	const isNoSpaceErrorCode = (errorCode) => NO_SPACE_ERROR_CODES.includes(errorCode);

	/**
	 * Codes a message can be got out of by hand: sending it again is the way out of each of them.
	 * Anything else has to be normalized to one of these, or the message would stay sending forever.
	 */
	const isManualSendError = (errorReason) => {
		return errorReason === 0
			|| errorReason === ErrorCode.INTERNAL_SERVER_ERROR
			|| errorReason === ErrorCode.DISK_QUOTA_EXCEEDED
		;
	};

	module.exports = {
		ErrorType,
		ErrorCode,
		NO_SPACE_ERROR_CODES,
		isNoSpaceErrorCode,
		isManualSendError,
	};
});
