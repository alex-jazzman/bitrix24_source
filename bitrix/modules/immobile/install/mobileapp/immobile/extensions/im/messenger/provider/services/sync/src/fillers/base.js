/**
 * @module im/messenger/provider/services/sync/fillers/base
 */
jn.define('im/messenger/provider/services/sync/fillers/base', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');
	const { DialogType, EventType, MessageStatus } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { UserManager } = require('im/messenger/lib/user-manager');
	const { MessageContextCreator } = require('im/messenger/provider/services/lib/message-context-creator');
	const { getLogger } = require('im/messenger/lib/logger');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { ClearChatHistory } = require('im/messenger/lib/clear-history');
	const { ChatDataProvider, RecentDataProvider } = require('im/messenger/provider/data');

	const logger = getLogger('sync-service');

	// chats of one sync page cleared at once: each holds its rows, its model state and a native call
	const CLEAR_HISTORY_GROUP_SIZE = 10;

	const SYNC_LIST_ARRAY_SECTIONS = [
		'chats',
		'dialogIds',
		'files',
		'reactions',
		'messages',
		'additionalMessages',
		'messagesAutoDeleteConfigs',
		'pins',
		'recentItems',
		'users',
		'usersShort',
		'stickers',
		'recentConfigs',
	];

	/**
	 * An empty log, a gap answer or a page carrying navigationData alone may come without sections:
	 * a missing section is read as an empty one, a present section is kept as it came.
	 *
	 * @param {SyncListResult|Array|null} result
	 * @return {SyncListResult}
	 */
	function normalizeSyncListResult(result)
	{
		const source = Type.isPlainObject(result) ? result : {};
		const normalized = { ...source };

		SYNC_LIST_ARRAY_SECTIONS.forEach((section) => {
			normalized[section] = source[section] ?? [];
		});

		normalized.chatSync = source.chatSync ?? {
			addedChats: [],
			addedRecent: [],
			completeDeletedChats: [],
			deletedChats: [],
		};
		normalized.messageSync = source.messageSync ?? {
			addedMessages: [],
			completeDeletedMessages: [],
			updatedMessages: [],
		};
		normalized.pinSync = source.pinSync ?? {
			addedPins: [],
			deletedPins: [],
		};
		normalized.userSync = source.userSync ?? null;
		normalized.copilot = source.copilot ?? null;
		normalized.navigationData = source.navigationData ?? null;

		return normalized;
	}

	/**
	 * @class SyncFillerBase
	 */
	class SyncFillerBase
	{
		constructor()
		{
			this.core = serviceLocator.get('core');
			/** @type {MessengerCoreStore} */
			this.store = this.core.getStore();

			this.userManager = new UserManager(this.store);
			/** @type {DialogRepository} */
			this.dialogRepository = this.core.getRepository().dialog;
			/** @type {UserRepository} */
			this.userRepository = this.core.getRepository().user;
			/** @type {FileRepository} */
			this.fileRepository = this.core.getRepository().file;
			/** @type {ReactionRepository} */
			this.reactionRepository = this.core.getRepository().reaction;
			/** @type {MessageRepository} */
			this.messageRepository = this.core.getRepository().message;
			/** @type {PinMessageRepository} */
			this.pinMessageRepository = this.core.getRepository().pinMessage;
			/** @type {PersonalPinMessageRepository} */
			this.personalPinMessageRepository = this.core.getRepository().personalPinMessage;
			/** @type {RecentRepository} */
			this.recentRepository = this.core.getRepository().recent;
			/** @type {CopilotRepository} */
			this.copilotRepository = this.core.getRepository().copilot;
			/** @type {CommentRepository} */
			this.commentRepository = this.core.getRepository().comment;

			this.messageContextCreator = new MessageContextCreator();

			this.bindMethods();
			this.subscribeEvents();
		}

		get emitter()
		{
			return serviceLocator.get('emitter');
		}

		bindMethods()
		{
			this.onSyncRequestResultReceive = this.onSyncRequestResultReceive.bind(this);
		}

		subscribeEvents()
		{
			BX.addCustomEvent(EventType.sync.requestResultReceived, this.onSyncRequestResultReceive);
		}

		unsubscribeEvents()
		{
			BX.removeCustomEvent(EventType.sync.requestResultReceived, this.onSyncRequestResultReceive);
		}

		/**
		 * @param {SyncRequestResultReceivedEvent} event
		 */
		async onSyncRequestResultReceive(event)
		{
			if (!this.checkEventUuid(event.uuid))
			{
				return;
			}

			await this.fillData(event);
		}

		/**
		 * @param {SyncRequestResultReceivedEvent} data
		 */
		async fillData(data)
		{
			throw new Error('SyncFillerBase.fillData must be override in subclass');
		}

		/**
		 * @return {string}
		 *
		 * @desc the method should return a prefix unique for each filler, which determines the need for event processing
		 */
		getUuidPrefix()
		{
			throw new Error('SyncFillerBase.getUuidPrefix must be override in subclass');
		}

		/**
		 * @param {string} uuid
		 * @return {boolean}
		 *
		 * @desc the method should check whether the uuid of the event is valid for this filler or not
		 */
		checkEventUuid(uuid)
		{
			return uuid.startsWith(this.getUuidPrefix());
		}

		/**
		 * @param {SyncListResult|Array|null} result
		 * @return {SyncListResult}
		 */
		prepareResult(result)
		{
			const cloneResult = clone(normalizeSyncListResult(result));

			return this.filterUsers(cloneResult);
		}

		/**
		 * @param {SyncListResult} result
		 * @return {SyncListResult}
		 */
		filterUsers(result)
		{
			result.usersShort = result.usersShort.filter((user) => user.id > 0);
			result.users = result.users.filter((user) => user.id > 0);

			return result;
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return Promise
		 */
		async updateModels(syncListResult)
		{
			logger.log(`${this.constructor.name}.updateModels:`, syncListResult);

			await this.processUsers(syncListResult);
			// ORDER INVARIANT: processUserLifecycle must run strictly AFTER processUsers.
			// A single sync batch can carry the same user in both sections; deletion must win.
			// Do not reorder these calls.
			await this.processUserLifecycle(syncListResult);
			this.closeDeletedCommentsChats(syncListResult.messageSync.completeDeletedMessages);
			await this.processDialogues(syncListResult);
			await this.processFiles(syncListResult.files);
			await this.processReactions(syncListResult);
			await this.processMessages(syncListResult);
			await this.processCommentInfo(syncListResult);
			await this.processPins(syncListResult);
			await this.processPersonalPins(syncListResult);
			await this.processRecent(syncListResult);
			await this.processCopilot(syncListResult);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processUsers(syncListResult)
		{
			const { users, usersShort } = syncListResult;
			const usersUniqueCollection = [...new Map([...users, ...usersShort].map((user) => [user.id, user])).values()];

			if (!Type.isArrayFilled(usersUniqueCollection))
			{
				return;
			}

			await this.store.dispatch('usersModel/setFromSync', usersUniqueCollection);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processUserLifecycle(syncListResult)
		{
			const userSync = syncListResult.userSync;
			if (!userSync || !Type.isArrayFilled(userSync.deletedUsers))
			{
				return;
			}

			await this.store.dispatch('usersModel/deleteByIdList', { idList: userSync.deletedUsers });
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processDialogues(syncListResult)
		{
			await this.processAddedDialogues(syncListResult);
			await this.processDeletedChats(ChatDataProvider.source.model, syncListResult.chatSync.deletedChats);
			await this.processCompletelyDeletedChats(
				ChatDataProvider.source.model,
				syncListResult.chatSync.completeDeletedChats,
			);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processAddedDialogues(syncListResult)
		{
			const { chats, chatSync, dialogIds, messagesAutoDeleteConfigs } = syncListResult;
			const preparedAddedDialogsData = this.prepareDialogues(chats, chatSync.addedChats, dialogIds);
			const preparedDialogsData = this.prepareAutoDeleteDialoguesData(
				preparedAddedDialogsData,
				messagesAutoDeleteConfigs,
			);
			if (!Type.isArrayFilled(preparedDialogsData))
			{
				return;
			}

			await this.store.dispatch('dialoguesModel/setFromSync', preparedDialogsData);
		}

		/**
		 * @param {Array<SyncRawChat>} chats
		 * @param {Record<string, number> | []} addedChatsIds
		 * @param {Record<number, string>} dialogIds
		 * @return {Array<SyncRawChat>}
		 */
		prepareDialogues(chats, addedChatsIds, dialogIds)
		{
			const addedChatsIdSet = new Set(Object.values(addedChatsIds));
			const addedChats = chats.filter((chat) => {
				return addedChatsIdSet.has(chat.id);
			});

			return addedChats.map((chat) => {
				const { id: chatId, dialogId } = chat;

				const processedChat = { ...chat };

				if (chatId && !dialogId)
				{
					processedChat.dialogId = dialogIds[chatId];
				}
				else if (dialogId && !chatId)
				{
					const [foundId] = Object.entries(dialogIds)
						.find(([, value]) => dialogId === value) || [];
					processedChat.id = Number(foundId);
				}

				return processedChat;
			}).filter(Boolean);
		}

		/**
		 * @param {Array<SyncRawChat>} dialogues
		 * @param {Array<MessagesAutoDeleteConfigs>} messagesAutoDeleteConfigs
		 * @return {Array<object>}
		 */
		prepareAutoDeleteDialoguesData(dialogues, messagesAutoDeleteConfigs)
		{
			if (!Type.isArrayFilled(messagesAutoDeleteConfigs))
			{
				return dialogues;
			}

			messagesAutoDeleteConfigs.forEach((config) => {
				const dialogData = dialogues.find((dialog) => dialog.id === config.chatId);
				if (dialogData)
				{
					dialogData.messagesAutoDeleteDelay = config.delay;
				}
			});

			return dialogues;
		}

		/**
		 * @param {Array<SyncRawFile>} files
		 * @return Promise
		 */
		async processFiles(files)
		{
			if (!Type.isArrayFilled(files))
			{
				return;
			}

			await this.store.dispatch('filesModel/setFromSync', files);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return Promise
		 */
		async processReactions(syncListResult)
		{
			if (!Type.isArrayFilled(syncListResult.reactions))
			{
				return;
			}

			const reactions = this.getReactionsFromSyncListResult(syncListResult);

			await this.store.dispatch('messagesModel/reactionsModel/setFromSync', { reactions });
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return Array<SyncReaction>
		 */
		getReactionsFromSyncListResult(syncListResult)
		{
			let reactions = syncListResult.reactions;
			const messageIdCollection = {};
			reactions.forEach((reaction) => {
				messageIdCollection[reaction.messageId] = {
					chatId: 0,
					dialogId: '',
				};
			});
			syncListResult.messages.forEach((message) => {
				const messageId = message.id;
				if (messageIdCollection[messageId])
				{
					const chatId = message.chat_id;
					messageIdCollection[messageId].dialogId = syncListResult.dialogIds[chatId];
				}
			});
			reactions = reactions.map((reaction) => {
				// eslint-disable-next-line no-param-reassign
				reaction.dialogId = messageIdCollection[reaction.messageId].dialogId;

				return reaction;
			});

			return reactions;
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processMessages(syncListResult)
		{
			const { messages, messageSync, recentItems } = syncListResult;

			await this.processAddedAndUpdatedMessages(
				messages,
				messageSync.addedMessages,
				messageSync.updatedMessages,
				recentItems,
			);
			await this.processCompleteDeletedMessages(messageSync.completeDeletedMessages);
		}

		/**
		 * @param {Array<SyncRawMessage>} messages
		 * @param {Record<number, number> | []} addedMessagesIds
		 * @param {Record<number, number> | []} updatedMessagesIds
		 * @param {Array<SyncRawRecentItem>} recentItems
		 */
		async processAddedAndUpdatedMessages(messages, addedMessagesIds, updatedMessagesIds, recentItems)
		{
			const openChatIdList = this.getOpenChatsToAddMessages();
			if (!Type.isArrayFilled(openChatIdList) && !Type.isArrayFilled(recentItems))
			{
				return;
			}

			const openChatsMessages = messages.filter((message) => {
				return openChatIdList.includes(message.chat_id);
			});

			const recentMessageIdList = new Set(recentItems.map((item) => item.messageId));
			const recentMessages = messages.filter((message) => {
				return recentMessageIdList.has(message.id);
			});

			const availableMessages = [...new Set([...openChatsMessages, ...recentMessages])];
			const addMessagesIdSet = new Set(Object.values(addedMessagesIds));
			const addedMessages = availableMessages.filter((message) => addMessagesIdSet.has(message.id));
			await this.store.dispatch('messagesModel/setFromSync', {
				messages: addedMessages,
			});

			const updateMessagesIdSet = new Set(Object.values(updatedMessagesIds));
			const updateMessages = availableMessages.filter((message) => updateMessagesIdSet.has(message.id));
			await this.store.dispatch('messagesModel/updateListFromSync', {
				messageList: updateMessages,
			});
		}

		/**
		 * @param {Record<number, number> | []} completeDeletedMessagesIds
		 */
		async processCompleteDeletedMessages(completeDeletedMessagesIds)
		{
			if (Type.isArray(completeDeletedMessagesIds) && !Type.isArrayFilled(completeDeletedMessagesIds))
			{
				return;
			}

			const completeDeleteMessageIds = Object.values(completeDeletedMessagesIds);

			await this.store.dispatch('messagesModel/deleteByIdList', {
				idList: completeDeleteMessageIds,
			});
		}

		/**
		 * @private
		 * @return Number[]
		 */
		getOpenChatsToAddMessages()
		{
			const openDialogs = this.store.getters['applicationModel/getOpenDialogs']();
			const openChats = this.store.getters['dialoguesModel/getByIdList'](openDialogs);
			const openChatIdList = [];
			openChats.forEach((chat) => {
				if (chat.inited && chat.hasNextPage === false)
				{
					openChatIdList.push(chat.chatId);
				}
			});

			return openChatIdList;
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processCommentInfo(syncListResult)
		{
			const { commentInfo } = syncListResult;
			if (!Type.isArrayFilled(commentInfo))
			{
				return;
			}

			// The action creates missing elements and merges over existing ones, so a cell without
			// isUserSubscribed does not reset the flag. updateComment would skip unknown posts and
			// swallow zero values. The section goes to the local base by fillCommentInfo, therefore
			// the action of the synchronization is the one the writer of the model does not follow.
			await this.store.dispatch('commentModel/setCommentsFromSync', commentInfo);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processPins(syncListResult)
		{
			const { pins, pinSync, additionalMessages } = syncListResult;

			await this.processAddedPins(pins, pinSync.addedPins, additionalMessages);
			await this.processDeletedPins(pinSync.deletedPins);
		}

		/**
		 * @param {Array<SyncRawPin>} pins
		 * @param {Record<number, number> | []} addedPinsIds
		 * @param {Array<SyncRawMessage>} additionalMessages
		 */
		async processAddedPins(pins, addedPinsIds, additionalMessages)
		{
			if (Type.isArray(addedPinsIds) && !Type.isArrayFilled(addedPinsIds))
			{
				return;
			}

			const { addedPins, additionalPinMessages } = this.prepareAddedPins(pins, addedPinsIds, additionalMessages);

			await this.store.dispatch('messagesModel/pinModel/setListFromSync', {
				pins: addedPins ?? [],
				messages: additionalPinMessages ?? [],
			});
		}

		/**
		 * @param {Record<number, number> | []} deletedPinsIds
		 * @return {Promise<void>}
		 */
		async processDeletedPins(deletedPinsIds)
		{
			if (Type.isArray(deletedPinsIds) && !Type.isArrayFilled(deletedPinsIds))
			{
				return;
			}

			await this.store.dispatch('messagesModel/pinModel/deleteByIdListFromSync', {
				idList: Object.values(deletedPinsIds) ?? [],
			});
		}

		/**
		 * The journal of the personal marks is a section of its own (CONTRACT-DTO-03): the pins and
		 * pinSync keys keep their meaning of the shared set. An answer without the personal keys is the
		 * normal answer of a server that does not know the feature, and it is left alone.
		 *
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async processPersonalPins(syncListResult)
		{
			// boundary of the personal pin switch (CONTRACT-FEAT-01): with the flag down the personal
			// set is not filled from the synchronization at all
			if (!Feature.isPersonalPinAvailable)
			{
				return;
			}

			const { personalPins, personalPinSync, additionalMessages } = syncListResult;
			if (Type.isNil(personalPinSync))
			{
				return;
			}

			await this.processAddedPersonalPins(personalPins, personalPinSync.addedPins, additionalMessages);
			await this.processDeletedPersonalPins(personalPinSync.deletedPins);
		}

		/**
		 * An id of the journal without a record among personalPins is a normal case: the owner has lost
		 * the access to the message, or the mark was dropped after the row of the journal was written.
		 * Such an id brings nothing into the set instead of an empty record.
		 *
		 * @param {Array<SyncRawPin> | undefined} personalPins
		 * @param {Array<number> | Record<number, number> | undefined} addedPinsIds
		 * @param {Array<SyncRawMessage> | undefined} additionalMessages
		 * @return {Promise<void>}
		 */
		async processAddedPersonalPins(personalPins, addedPinsIds, additionalMessages)
		{
			if (!Type.isArrayFilled(personalPins) || Type.isNil(addedPinsIds))
			{
				return;
			}

			const { addedPins, additionalPinMessages } = this.prepareAddedPins(
				personalPins,
				addedPinsIds,
				additionalMessages ?? [],
			);

			await this.store.dispatch('messagesModel/personalPinModel/setListFromSync', {
				pins: addedPins,
				messages: additionalPinMessages,
			});
		}

		/**
		 * @param {Array<number> | Record<number, number> | undefined} deletedPinsIds
		 * @return {Promise<void>}
		 */
		async processDeletedPersonalPins(deletedPinsIds)
		{
			if (Type.isNil(deletedPinsIds))
			{
				return;
			}

			const idList = Object.values(deletedPinsIds);
			if (!Type.isArrayFilled(idList))
			{
				return;
			}

			await this.store.dispatch('messagesModel/personalPinModel/deleteByIdListFromSync', { idList });
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processRecent(syncListResult)
		{
			const { chatSync, recentItems, messages } = syncListResult;

			const processedRecentItems = this.prepareAddedRecent(recentItems, chatSync.addedRecent, messages);

			await this.store.dispatch('recentModel/setFromSync', processedRecentItems);
		}

		/**
		 * @param {Array<SyncRawPin>} pins
		 * @param {Record<number, number> | []} addedPinsIds
		 * @param {Array<SyncRawMessage>} additionalMessages
		 * @return {{addedPins:Array<SyncRawPin>, additionalPinMessages:Array<SyncRawMessage>}}
		 */
		prepareAddedPins(pins, addedPinsIds, additionalMessages)
		{
			const addedPinsIdSet = new Set(Object.values(addedPinsIds));
			const addedPins = pins.filter((pin) => {
				return addedPinsIdSet.has(pin.id);
			});

			const addedPinsMessageIdSet = new Set(addedPins.map((pin) => pin.messageId));
			const additionalPinMessages = additionalMessages.filter((additionalMessage) => {
				return addedPinsMessageIdSet.has(additionalMessage.id);
			});

			return { addedPins, additionalPinMessages };
		}

		/**
		 * @param {Array<SyncRawRecentItem>} recentItems
		 * @param {Record<string, number> | []} addedRecentIds
		 * @param {Array<SyncRawMessage>} messages
		 * @return {Array<Object>}
		 */
		prepareAddedRecent(recentItems, addedRecentIds, messages)
		{
			const addedRecentIdSet = new Set(Object.values(addedRecentIds));
			const addedRecentItems = recentItems.filter((recentItem) => {
				return addedRecentIdSet.has(recentItem.chatId);
			});

			return addedRecentItems.map((recentItem) => {
				const messageData = messages.find((message) => message.id === recentItem.messageId);
				if (!messageData)
				{
					return { ...recentItem };
				}
				const preparedMessage = this.fillMessageStatus(messageData);

				return { ...recentItem, message: preparedMessage };
			});
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async processCopilot(syncListResult)
		{
			const { copilot, dialogIds, messages } = syncListResult;
			if (Type.isNil(copilot))
			{
				return;
			}

			const preparedCopilotItems = this.prepareCopilotItems(copilot, dialogIds, messages);
			if (preparedCopilotItems.length > 0)
			{
				await this.store.dispatch('dialoguesModel/copilotModel/setFromSync', preparedCopilotItems);
			}
		}

		/**
		 * @param {CopilotSyncData} copilot
		 * @param {Record<string, number> | []} dialogIds
		 * @param {Array<SyncRawMessage>} messages
		 * @return {Array<CopilotModelState>}
		 */
		prepareCopilotItems(copilot, dialogIds, messages)
		{
			const messageIdMap = new Map(messages.map((message) => [message.id, message]));

			return Object.entries(dialogIds).map(([chatId, dialogId]) => {
				const chat = Type.isArray(copilot.chats)
					? (copilot.chats.find((copilotChat) => copilotChat.dialogId === dialogId) ?? null)
					: null
				;

				const copilotMessages = Type.isArray(copilot.messages)
					? copilot.messages.filter((copilotMessage) => {
						const message = messageIdMap.get(copilotMessage.id);

						return message && String(message.chat_id) === chatId;
					})
					: []
				;

				const item = { dialogId };
				if (Object.hasOwn(copilot, 'aiProvider') && Type.isStringFilled(copilot.aiProvider))
				{
					item.aiProvider = copilot.aiProvider;
				}
				if (chat)
				{
					item.chats = [chat];
				}
				if (Object.hasOwn(copilot, 'roles') && Type.isPlainObject(copilot.roles))
				{
					item.roles = copilot.roles;
				}
				if (Object.hasOwn(copilot, 'messages') && Type.isArray(copilot.messages))
				{
					item.messages = copilotMessages;
				}

				return item;
			});
		}

		/**
		 * @param {string} source
		 * @param {Record<string, number> | []} deletedChatsIds
		 * @returns {Promise<void>}
		 */
		async processDeletedChats(source, deletedChatsIds)
		{
			await this.processCompletelyDeletedChats(source, deletedChatsIds);
		}

		/**
		 * hiddenHistoryChats carries dialog ids, not chat ids: a chat outside the model is cleared
		 * as well, ClearChatHistory reads it from the local database.
		 *
		 * The chats are cleared in groups of a bounded size rather than one after another: a clear is a
		 * chain of native calls - the rows of the chat, the rows around them, the recent row - and the
		 * chats of one group cross the bridge together instead of each waiting for the one before it.
		 * Bounded, because every chat of a group holds its rows, its model state and a native call at
		 * once, and a page after a long time away may name hundreds of them. A single failure must not
		 * cut off the rest of the pass, and it must not pass for success either: the chats that failed
		 * are cleared again with the page, which the caller keeps for that by not moving the cursor.
		 *
		 * The step has no per-source pair, unlike the neighbouring sections: a single clear spans the
		 * model and the database at once, so it belongs to one chain only. That is the database chain:
		 * it runs in every pass, the background one included, while the model chain runs beside it in a
		 * foreground pass and would only repeat the same reads, deletes and mutations for every chat.
		 * The caller runs it after the messages of the answer are stored (fillers/database.js), so the
		 * clear picks its path over the state the answer has already brought and never takes a chat that
		 * survives for an emptied one. The model chain running beside it writes nothing but that same
		 * answer, so it can add nothing above the border the clear has not already seen.
		 * @param {Array<DialogId>} hiddenHistoryChats
		 * @param {?SyncListResult} [syncListResult] the answer the list came with: it carries the border
		 * of every cleared chat
		 * @returns {Promise<void>} rejects once every chat has been tried, when any of them failed
		 */
		async processClearChatHistory(hiddenHistoryChats, syncListResult = null)
		{
			if (!Type.isArrayFilled(hiddenHistoryChats))
			{
				return;
			}
			logger.log(`${this.constructor.name}.processClearChatHistory`, hiddenHistoryChats);

			const failedDialogIds = [];
			for (let offset = 0; offset < hiddenHistoryChats.length; offset += CLEAR_HISTORY_GROUP_SIZE)
			{
				const group = hiddenHistoryChats.slice(offset, offset + CLEAR_HISTORY_GROUP_SIZE);
				// eslint-disable-next-line no-await-in-loop
				const outcomes = await Promise.allSettled(
					group.map((dialogId) => this.clearChatHistoryFromSync(dialogId, syncListResult)),
				);

				outcomes.forEach((outcome, index) => {
					if (outcome.status === 'rejected')
					{
						logger.error(`${this.constructor.name}.processClearChatHistory error`, group[index], outcome.reason);
						failedDialogIds.push(group[index]);
					}
				});
			}

			if (failedDialogIds.length > 0)
			{
				throw new Error(`${this.constructor.name}.processClearChatHistory: the chats failed to clear: ${failedDialogIds.join(', ')}`);
			}
		}

		/**
		 * One chat of the list: the clear itself, then the recent row the answer keeps for it.
		 * @param {DialogId} dialogId
		 * @param {?SyncListResult} syncListResult
		 * @returns {Promise<void>}
		 */
		async clearChatHistoryFromSync(dialogId, syncListResult)
		{
			const recentItem = this.getSurvivingRecentItem(dialogId, syncListResult);

			await ClearChatHistory.clear(
				dialogId,
				this.getClearBorder(dialogId, recentItem, syncListResult),
				this.getClearCounter(dialogId, syncListResult),
			);
			await this.restoreRecentItemAfterClear(dialogId, recentItem, syncListResult);
		}

		/**
		 * The counter the server is left with for the chat once the rows behind the border are gone. It
		 * comes with the chat of the answer, the way it comes with the pull event of the cleanup, and the
		 * server sends it for the cleared chats alone. A server without it hands over nothing, and the
		 * clear then keeps the counter the chat had.
		 * @param {DialogId} dialogId
		 * @param {?SyncListResult} syncListResult
		 * @return {?number}
		 */
		getClearCounter(dialogId, syncListResult)
		{
			const chats = syncListResult?.chats;
			if (!Type.isArrayFilled(chats))
			{
				return null;
			}

			const chat = chats.find((item) => String(item?.dialogId) === String(dialogId));

			return Type.isNumber(chat?.counter) ? chat.counter : null;
		}

		/**
		 * The fallback for a server that sends no hiddenHistoryBorders yet: the answer carries dialog
		 * ids alone, and the recent row of the chat is the only trace of the clear left in it. That row
		 * is per user and the server drops it the moment the chat becomes empty for its owner, so a row
		 * means the chat survived the clear, and its message is the last one the server still shows.
		 * @param {DialogId} dialogId
		 * @param {?SyncListResult} syncListResult
		 * @return {?SyncRawRecentItem}
		 */
		getSurvivingRecentItem(dialogId, syncListResult)
		{
			const recentItems = syncListResult?.recentItems;
			if (!Type.isArrayFilled(recentItems))
			{
				return null;
			}

			// a row the pass does not report as changed says nothing about a clear that just happened
			const changedChatIds = new Set(
				Object.values(syncListResult?.chatSync?.addedRecent ?? {}).map(Number),
			);

			const recentItem = recentItems.find((item) => {
				return String(item.dialogId) === String(dialogId) && changedChatIds.has(Number(item.chatId));
			});

			return Type.isNumber(recentItem?.messageId) && recentItem.messageId > 0 ? recentItem : null;
		}

		/**
		 * hiddenHistoryBorders holds the last message the server hid in every cleared chat, and 0 means
		 * it hid the whole history. An exact border never cuts into what the server still shows, so a
		 * clear driven by it cannot take down the messages another chain of the same pass has just
		 * written, whatever order the two chains run in.
		 *
		 * Without the field the recent row is all there is to go by: the clear then runs up to the
		 * message right below the surviving one and still goes wider than the server did - everything
		 * between the border of the server and that message goes as well. That is the compatibility
		 * path for a server that does not send the borders yet.
		 * @param {DialogId} dialogId
		 * @param {?SyncRawRecentItem} recentItem
		 * @param {?SyncListResult} [syncListResult]
		 * @return {?number} the border, or null when the whole history goes
		 */
		getClearBorder(dialogId, recentItem, syncListResult = null)
		{
			const border = syncListResult?.chatSync?.hiddenHistoryBorders?.[dialogId];
			if (Type.isNumber(border))
			{
				return border > 0 ? border : null;
			}

			return recentItem ? recentItem.messageId - 1 : null;
		}

		/**
		 * The border keeps the row only while the surviving message is somewhere to be found. A chat the
		 * answer does not carry a message of, and whose history above the border never reached this
		 * device, leaves the clear nothing to weigh: it goes down the full path and takes the row of a
		 * living chat with it. The answer holds that row, so the pass puts it back where it took it from.
		 * @param {DialogId} dialogId
		 * @param {?SyncRawRecentItem} recentItem
		 * @param {?SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async restoreRecentItemAfterClear(dialogId, recentItem, syncListResult)
		{
			if (!recentItem || this.store.getters['recentModel/getById'](dialogId)?.id)
			{
				return;
			}

			const chatId = Number(recentItem.chatId);
			const sections = (syncListResult?.recentConfigs ?? [])
				.find((config) => Number(config.chatId) === chatId)?.sections;
			if (!Type.isArrayFilled(sections))
			{
				return;
			}

			const [preparedItem] = this.prepareAddedRecent(
				[recentItem],
				{ [chatId]: chatId },
				syncListResult?.messages ?? [],
			);

			await this.store.dispatch('recentModel/setByRecentConfigTabs', {
				sections,
				itemList: preparedItem,
				parentChatId: Number(
					(syncListResult?.chats ?? []).find((chat) => Number(chat.id) === chatId)?.parentChatId,
				) || 0,
			});
		}

		/**
		 * @param {string} source
		 * @param {Record<string, number> | []} completeDeletedChatsIds
		 * @returns {Promise<void>}
		 */
		async processCompletelyDeletedChats(source, completeDeletedChatsIds)
		{
			const chatIdList = Object.values(completeDeletedChatsIds);
			if (!Type.isArrayFilled(chatIdList))
			{
				return;
			}
			logger.log(`${this.constructor.name}.processCompletelyDeletedChats`, chatIdList);

			const chatProvider = new ChatDataProvider();
			const recentProvider = new RecentDataProvider();

			for (const chatId of chatIdList)
			{
				const chatData = this.store.getters['dialoguesModel/getByChatId'](chatId);

				if (Type.isPlainObject(chatData))
				{
					const helper = DialogHelper.createByModel(chatData);
					if (helper?.hostsDiscussions)
					{
						for (const commentChatData of this.getOpenDiscussionsOfParent(chatData.chatId))
						{
							chatProvider.delete({ dialogId: commentChatData.dialogId });
							this.closeDeletedChat({
								dialogId: commentChatData.dialogId,
								chatType: commentChatData.type,
								shouldSendDeleteAnalytics: false,
								shouldShowAlert: false,
								parentChatId: commentChatData.parentChatId,
							});
						}
					}

					this.closeDeletedChat({
						dialogId: chatData.dialogId,
						chatType: chatData.type,
						parentChatId: chatData.parentChatId ?? 0,
					});
				}
				// recent should be first deleting because he's find chat by ChatDataProvider by chatId
				// eslint-disable-next-line no-await-in-loop
				await recentProvider.deleteFromSource(source, { chatId })
					.then(() => chatProvider.deleteFromSource(source, { chatId }))
				;
			}
		}

		/**
		 * A parent holds as many discussions as it has posts, and only the one the reader stands in
		 * has to be closed: the first child of the collection is not it. The other nested chats of
		 * a project or a collab - a task chat, a channel of its own - carry a parentChatId too and
		 * are deleted by their own events, so the kind of the child is asked for as well.
		 *
		 * @protected
		 * @param {number} parentChatId
		 * @return {Array<DialoguesModelState>} empty when the reader stands elsewhere
		 */
		getOpenDiscussionsOfParent(parentChatId)
		{
			return this.store.getters['applicationModel/getOpenDialogs']()
				.map((dialogId) => this.store.getters['dialoguesModel/getById'](dialogId))
				.filter((dialog) => {
					return Type.isPlainObject(dialog)
						&& dialog.type === DialogType.comment
						&& dialog.parentChatId === parentChatId;
				})
			;
		}

		/**
		 * @param {Record<number, number> | []} completeDeletedMessagesIds
		 */
		closeDeletedCommentsChats(completeDeletedMessagesIds)
		{
			if (Type.isArray(completeDeletedMessagesIds) && !Type.isArrayFilled(completeDeletedMessagesIds))
			{
				return;
			}

			const deletedCommentsChatList = [];
			for (const messageId of Object.values(completeDeletedMessagesIds))
			{
				const commentInfo = this.store.getters['commentModel/getByMessageId'](messageId);
				if (!commentInfo)
				{
					continue;
				}

				deletedCommentsChatList.push(commentInfo.chatId);

				const messageData = this.store.getters['messagesModel/getById'](messageId);
				if (!messageData.id)
				{
					continue;
				}

				this.closeDeletedChat({
					dialogId: commentInfo.dialogId,
					parentChatId: messageData.chatId,
					chatType: DialogType.comment,
				});
			}
		}

		closeDeletedChat({
			dialogId,
			chatType,
			parentChatId = 0,
			shouldSendDeleteAnalytics = true,
			shouldShowAlert = true,
		})
		{
			// Announce-only: data is already removed by sync's source-specific
			// deleteFromSource. closeOnSync announces the nested-aware UI close and
			// keeps the original "only for an open dialog" guard.
			serviceLocator.get('chat-deletion-manager').closeOnSync({
				dialogId,
				chatType,
				parentChatId,
				shouldShowAlert,
				shouldSendDeleteAnalytics,
			});
		}

		/**
		 *
		 * @param {Array<SyncRawChat>} allChats
		 * @return {Array<number>}
		 */
		findCopilotChatIds(allChats)
		{
			const result = [];
			for (const chatData of allChats)
			{
				if (chatData.type === DialogType.copilot)
				{
					result.push(chatData.id);
				}
			}

			return result;
		}

		/**
		 * @param {SyncRawMessage} message
		 * @return message
		 */
		fillMessageStatus(message)
		{
			const messageData = message;
			messageData.status = MessageStatus.received;
			if (message && Type.isBoolean(messageData.viewedByOthers) && messageData.viewedByOthers)
			{
				messageData.status = MessageStatus.delivered;
			}

			return messageData;
		}
	}

	module.exports = {
		SyncFillerBase,
		normalizeSyncListResult,
	};
});
