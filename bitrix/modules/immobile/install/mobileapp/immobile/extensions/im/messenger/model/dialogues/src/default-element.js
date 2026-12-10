/**
 * @module im/messenger/model/dialogues/default-element
 */

jn.define('im/messenger/model/dialogues/default-element', (require, exports, module) => {
	const { DialogType, UserRole, Color, DialogBackgroundId } = require('im/messenger/const');

	const dialogDefaultElement = Object.freeze({
		dialogId: '0',
		chatId: 0,
		type: DialogType.chat,
		name: '',
		description: '',
		avatar: '',
		color: Color.base,
		extranet: false,
		counter: 0,
		userCounter: 0,
		participants: [],
		lastLoadParticipantId: 0,
		participantsCursor: null,
		lastReadId: 0,
		markedId: 0,
		localMarkedId: 0,
		lastMessageId: 0,
		lastMessageViews: {
			countOfViewers: 0,
			firstViewer: null,
			messageId: 0,
		},
		savedPositionMessageId: 0,
		managerList: [],
		readList: [],
		inputActions: [],
		muteList: [],
		textareaMessage: '',
		quoteId: 0,
		owner: 0,
		entityData1: '',
		entityData2: '',
		entityData3: '',
		entityType: '',
		entityId: '',
		entityLink: {},
		dateCreate: null,
		public: {
			code: '',
			link: '',
		},
		inited: false,
		loading: false,
		hasPrevPage: false,
		hasNextPage: false,
		diskFolderId: 0,
		role: UserRole.guest,
		permissions: {
			manageMessages: UserRole.none,
			manageUsersAdd: UserRole.none,
			manageUsersDelete: UserRole.none,
			manageUi: UserRole.none,
			manageSettings: UserRole.none,
			manageGuestInvites: UserRole.none,
			manageDelete: UserRole.member,
			// the thread rules repeat the server defaults instead of none: this is what the model answers
			// until the chat is loaded, and none would refuse an action the server allows
			manageThreadCreate: UserRole.member,
			manageThreadPost: UserRole.member,
		},
		tariffRestrictions: {
			isHistoryLimitExceeded: false,
		},
		messagesAutoDeleteDelay: 0,
		textFieldEnabled: true,
		backgroundId: DialogBackgroundId.default,
		aiProvider: '',
		parentChatId: 0, // unsafe in local database
		parentMessageId: 0, // unsafe in local database
		messageCount: 0, // unsafe in local database
		recentConfig: { // unsafe in local database
			chatId: 0,
			sections: [],
		},
		containsCollaber: false,
		guestCount: 0,
		copilotGenerationState: null, // runtime only, not stored in local database
		copilotRegenerateLock: null, // runtime only, not stored in local database
		canHaveThreads: false,
		// the switch is on by default, as it is on the server: only a chat that owns thread settings
		// sends the field at all, and the rest keep the default untouched
		threadsEnabled: true,
	});

	module.exports = {
		dialogDefaultElement,
	};
});
