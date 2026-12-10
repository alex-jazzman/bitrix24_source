/**
 * @module im/messenger/provider/services/sync/fillers/database
 */
jn.define('im/messenger/provider/services/sync/fillers/database', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');
	const { PerfPoint } = require('debug/prism');
	const { EventType, ComponentCode, WaitingEntity } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { ChatDataProvider } = require('im/messenger/provider/data');

	const { SyncFillerBase } = require('im/messenger/provider/services/sync/fillers/base');

	const logger = getLoggerWithContext('sync-service', 'SyncFillerDatabase');

	/**
	 * @class SyncFillerDatabase
	 */
	class SyncFillerDatabase extends SyncFillerBase
	{
		subscribeEvents()
		{
			this.emitter.on(EventType.sync.requestResultReceived, this.onSyncRequestResultReceive);
		}

		/**
		 * @param {SyncRequestResultReceivedEvent} data
		 */
		async fillData(data)
		{
			logger.log('SyncFillerDatabase.fillData:', data);
			const {
				uuid,
				result,
			} = data;

			try
			{
				await this.updateDatabase(this.prepareResult(result));

				MessengerEmitter.emit(EventType.sync.requestResultSaved, {
					uuid,
				}, ComponentCode.imMessenger);
			}
			catch (error)
			{
				logger.error('SyncFillerDatabase.fillData error: ', error);

				MessengerEmitter.emit(EventType.sync.requestResultSaved, {
					uuid,
					error: `SyncFillerDatabase.fillData error: ${error.message}`,
				}, ComponentCode.imMessenger);
			}
		}

		/**
		 * @param {SyncListResult} result
		 */
		async fillDataWithoutEmit(result)
		{
			logger.log('fillDataWithoutEmit:', result);

			try
			{
				await this.updateDatabase(this.prepareResult(result));
			}
			catch (error)
			{
				logger.error('fillDataWithoutEmit catch:', error);

				throw error;
			}
		}

		/**
		 * @param {SyncListResult} result
		 * @return {SyncListResult}
		 */
		prepareResult(result)
		{
			const cloneResult = clone(result);

			return this.filterUsers(cloneResult);
		}

		getUuidPrefix()
		{
			return WaitingEntity.sync.filler.database;
		}

		/**
		 * @private
		 * @param {SyncListResult} syncListResult
		 * @return Promise
		 */
		async updateDatabase(syncListResult)
		{
			await this.fillUsers(syncListResult.users);
			// ORDER INVARIANT: fillUserLifecycle must run strictly AFTER fillUsers.
			// A single sync batch can carry the same user in both sections; deletion must win.
			// Do not reorder these calls.
			await this.fillUserLifecycle(syncListResult.userSync);
			await this.fillFiles(syncListResult.files, syncListResult.dialogIds);
			await this.fillDialogues(syncListResult);
			await this.fillReactions(syncListResult);
			await this.fillMessages(syncListResult);
			// ORDER INVARIANT: processClearChatHistory must run strictly AFTER fillFiles and fillMessages.
			// The clear picks its path by what the chat keeps above the border, and a message this very
			// answer brings counts: run before the answer is written, a chat that survives is taken for an
			// emptied one, and the whole path takes down the attachment of the message about to arrive.
			// Do not reorder these calls.
			await this.processClearChatHistory(syncListResult.chatSync.hiddenHistoryChats, syncListResult);
			await this.fillCommentInfo(syncListResult);
			await this.fillPins(syncListResult);
			await this.fillPersonalPins(syncListResult);
			await this.fillRecent(syncListResult);
			await this.fillCopilot(syncListResult);
		}

		/**
		 * @param {Array<SyncRawUser>} users
		 * @return {Promise<void>}
		 */
		async fillUsers(users)
		{
			if (!Type.isArrayFilled(users))
			{
				return;
			}

			await this.userRepository.saveFromRest(users);
		}

		/**
		 * @param {SyncListResult['userSync']} userSync
		 * @return {Promise<void>}
		 */
		async fillUserLifecycle(userSync)
		{
			if (Type.isNil(userSync))
			{
				return;
			}

			const { deletedUsers } = userSync;
			if (!Type.isArrayFilled(deletedUsers))
			{
				return;
			}

			const point = new PerfPoint('sync-fill-user-lifecycle', `deleted ${deletedUsers.length}`).start();
			try
			{
				await this.userRepository.deleteByIdList(deletedUsers);
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @param {Array<SyncRawFile>} files
		 * @param {Record<number, string>} dialogIds
		 * @return {Promise<void>}
		 */
		async fillFiles(files, dialogIds)
		{
			if (!Type.isArrayFilled(files))
			{
				return;
			}

			const processedFiles = files.map((file) => ({
				...file,
				dialogId: dialogIds[file.chatId],
			}));

			await this.fileRepository.saveFromRest(processedFiles);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillMessages(syncListResult)
		{
			const { messages, dialogIds, messageSync } = syncListResult;

			const messagesLinkedList = await this.messageContextCreator.createMessageLinkedListForSyncResult(
				clone(messages),
				dialogIds,
			);

			await this.fillAddedMessages(messagesLinkedList, messageSync.addedMessages);
			await this.fillUpdatedMessages(messagesLinkedList, messageSync.updatedMessages);
			await this.fillCompleteDeletedMessages(messageSync.completeDeletedMessages);
			await this.fillLastMessages(messagesLinkedList, messageSync.addedMessages, messageSync.updatedMessages);
		}

		/**
		 * @param {Array<SyncRawMessage>} messages
		 * @param {Record<number, number> | []} addedMessagesIds
		 * @return {Promise<void>}
		 */
		async fillAddedMessages(messages, addedMessagesIds)
		{
			if (Type.isArray(addedMessagesIds) && !Type.isArrayFilled(addedMessagesIds))
			{
				return;
			}

			const addMessagesIdSet = new Set(Object.values(addedMessagesIds));
			const addedMessages = messages.filter((message) => addMessagesIdSet.has(message.id));

			await this.messageRepository.saveFromRest(addedMessages);
		}

		/**
		 * @param {Array<SyncRawMessage>} messages
		 * @param {Record<number, number> | []} updatedMessagesIds
		 * @return {Promise<void>}
		 */
		async fillUpdatedMessages(messages, updatedMessagesIds)
		{
			if (Type.isArray(updatedMessagesIds) && !Type.isArrayFilled(updatedMessagesIds))
			{
				return;
			}

			const updateMessagesIdSet = new Set(Object.values(updatedMessagesIds));
			const updateMessages = messages.filter((message) => updateMessagesIdSet.has(message.id));

			await this.messageRepository.saveFromRest(updateMessages);
		}

		/**
		 * @param {Record<number, number> | []} completeDeletedMessagesIds
		 * @return {Promise<void>}
		 */
		async fillCompleteDeletedMessages(completeDeletedMessagesIds)
		{
			if (Type.isArray(completeDeletedMessagesIds) && !Type.isArrayFilled(completeDeletedMessagesIds))
			{
				return;
			}

			const completeDeleteMessageIds = Object.values(completeDeletedMessagesIds);

			await this.messageRepository.deleteByIdList(completeDeleteMessageIds);
		}

		/**
		 * @param {Array<SyncRawMessage>} messages
		 * @param {Record<number, number> | []} addedMessagesIds
		 * @param {Record<number, number> | []} updatedMessagesIds
		 * @return {Promise<void>}
		 */
		async fillLastMessages(messages, addedMessagesIds, updatedMessagesIds)
		{
			if (!Type.isArrayFilled(messages))
			{
				return;
			}

			const addedMessagesIdSet = new Set(Object.values(addedMessagesIds));
			const updateMessagesIdSet = new Set(Object.values(updatedMessagesIds));
			const recentMessages = messages.filter((message) => {
				return !updateMessagesIdSet.has(message.id) && !addedMessagesIdSet.has(message.id);
			});

			if (!Type.isArrayFilled(recentMessages))
			{
				return;
			}

			await this.messageRepository.saveFromRest(recentMessages);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillCommentInfo(syncListResult)
		{
			const { commentInfo, messages } = syncListResult;
			if (!Type.isArrayFilled(commentInfo))
			{
				return;
			}

			const point = new PerfPoint('sync-fill-comment-info', `cells ${commentInfo.length}`).start();
			try
			{
				const commentInfoList = await this.addParentChatIds(commentInfo, messages);

				if (Type.isArrayFilled(commentInfoList))
				{
					await this.commentRepository.saveFromRest(commentInfoList);
				}
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @private
		 * @desc the cell carries the comment chat and the post, the row of the table needs the parent
		 * chat too, so it is taken from the post itself - from the page or from the local messages
		 * @param {Array<CommentInfoModelState>} commentInfo
		 * @param {Array<SyncRawMessage>} messages
		 * @return {Promise<Array<RestCommentInfo>>}
		 */
		async addParentChatIds(commentInfo, messages)
		{
			const parentChatIdByPostId = new Map(messages.map((message) => [message.id, message.chat_id]));

			const postIdsOutOfPage = commentInfo
				.filter((cell) => !parentChatIdByPostId.has(cell.messageId))
				.map((cell) => cell.messageId)
			;

			if (Type.isArrayFilled(postIdsOutOfPage))
			{
				const storedPosts = await Promise.all(
					postIdsOutOfPage.map((postId) => this.messageRepository.getMessageById(postId)),
				);

				storedPosts.forEach((post) => {
					if (post)
					{
						parentChatIdByPostId.set(post.id, post.chatId);
					}
				});
			}

			return commentInfo
				.filter((cell) => parentChatIdByPostId.has(cell.messageId))
				.map((cell) => ({ ...cell, parentChatId: parentChatIdByPostId.get(cell.messageId) }))
			;
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillPins(syncListResult)
		{
			const { pins, pinSync, additionalMessages, messageSync } = syncListResult;

			await this.fillAddedPins(pins, pinSync.addedPins, additionalMessages);
			await this.fillDeletedPins(pinSync.deletedPins, messageSync.completeDeletedMessages);
		}

		/**
		 * @param {Array<SyncRawPin>} pins
		 * @param {Record<number, number> | []} addedPinsIds
		 * @param {Array<SyncRawMessage>} additionalMessages
		 * @return {Promise<void>}
		 */
		async fillAddedPins(pins, addedPinsIds, additionalMessages)
		{
			if (Type.isArray(addedPinsIds) && !Type.isArrayFilled(addedPinsIds))
			{
				return;
			}

			const { addedPins, additionalPinMessages } = this.prepareAddedPins(pins, addedPinsIds, additionalMessages);

			await this.pinMessageRepository.saveFromRest(addedPins, additionalPinMessages);
		}

		/**
		 * @param {Record<number, number> | []} deletedPinsIds
		 * @param {Record<number, number> | []} completeDeletedMessagesIds
		 * @return {Promise<void>}
		 */
		async fillDeletedPins(deletedPinsIds, completeDeletedMessagesIds)
		{
			if (!Type.isArray(deletedPinsIds))
			{
				await this.pinMessageRepository.deletePinsByIdList(Object.values(deletedPinsIds));
			}

			if (!Type.isArray(completeDeletedMessagesIds))
			{
				await this.pinMessageRepository.deleteByMessageIdList(Object.values(completeDeletedMessagesIds));
			}
		}

		/**
		 * The personal rows lie in tables of their own, so the shared set is never touched from here
		 * and the other way round (CONTRACT-DTO-03).
		 *
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillPersonalPins(syncListResult)
		{
			// boundary of the personal pin switch (CONTRACT-FEAT-01): with the flag down nothing
			// personal is written, and nothing personal is deleted either - the rows already stored
			// wait for the flag to come back up
			if (!Feature.isPersonalPinAvailable)
			{
				return;
			}

			const { personalPins, personalPinSync, additionalMessages, messageSync } = syncListResult;
			if (Type.isNil(personalPinSync))
			{
				return;
			}

			await this.fillAddedPersonalPins(personalPins, personalPinSync.addedPins, additionalMessages);
			await this.fillDeletedPersonalPins(personalPinSync.deletedPins, messageSync?.completeDeletedMessages);
		}

		/**
		 * @param {Array<SyncRawPin> | undefined} personalPins
		 * @param {Array<number> | Record<number, number> | undefined} addedPinsIds
		 * @param {Array<SyncRawMessage> | undefined} additionalMessages
		 * @return {Promise<void>}
		 */
		async fillAddedPersonalPins(personalPins, addedPinsIds, additionalMessages)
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

			if (!Type.isArrayFilled(addedPins))
			{
				return;
			}

			await this.personalPinMessageRepository.saveFromRest(addedPins, additionalPinMessages);
		}

		/**
		 * @param {Array<number> | Record<number, number> | undefined} deletedPinsIds
		 * @param {Array<number> | Record<number, number> | undefined} completeDeletedMessagesIds
		 * @return {Promise<void>}
		 */
		async fillDeletedPersonalPins(deletedPinsIds, completeDeletedMessagesIds)
		{
			const pinIdList = Type.isNil(deletedPinsIds) ? [] : Object.values(deletedPinsIds);
			if (Type.isArrayFilled(pinIdList))
			{
				await this.personalPinMessageRepository.deletePinsByIdList(pinIdList);
			}

			// a message gone for everybody takes the personal marks on it along, whether or not their
			// own rows of the journal made it into this page
			const deletedMessageIdList = Type.isNil(completeDeletedMessagesIds)
				? []
				: Object.values(completeDeletedMessagesIds)
			;
			if (Type.isArrayFilled(deletedMessageIdList))
			{
				await this.personalPinMessageRepository.deleteByMessageIdList(deletedMessageIdList);
			}
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillRecent(syncListResult)
		{
			const { recentItems, chatSync, messages } = syncListResult;
			await this.fillAddedRecent(recentItems, chatSync.addedRecent, messages);
			await this.fillRecentSections(syncListResult);
		}

		/**
		 * @param {Array<SyncRawRecentItem>} recentItems
		 * @param {Record<string, number> | []} addedRecentIds
		 * @param {Array<SyncRawMessage>} messages
		 * @return {Promise<void>}
		 */
		async fillAddedRecent(recentItems, addedRecentIds, messages)
		{
			if (Type.isArray(addedRecentIds) && !Type.isArrayFilled(addedRecentIds))
			{
				return;
			}

			const processedRecentItems = this.prepareAddedRecent(recentItems, addedRecentIds, messages);

			await this.recentRepository.saveFromRest(processedRecentItems);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillRecentSections(syncListResult)
		{
			const { recentConfigs, dialogIds } = syncListResult;
			if (!Type.isArrayFilled(recentConfigs))
			{
				return;
			}

			const dialogIdByChatId = Type.isArray(dialogIds) ? {} : dialogIds;

			await Promise.all(recentConfigs.map(async ({ chatId, sections }) => {
				const dialogId = dialogIdByChatId[chatId];
				if (!Type.isStringFilled(dialogId))
				{
					return;
				}

				if (Type.isArray(sections) && sections.length === 0)
				{
					await this.recentRepository.deleteSectionsByDialogId(dialogId);

					return;
				}

				await this.recentRepository.setSections(dialogId, sections);
			}));
		}

		/**
		 * @param {SyncListResult} syncListResult
		 * @return {Promise<void>}
		 */
		async fillReactions(syncListResult)
		{
			if (!Type.isArrayFilled(syncListResult.reactions))
			{
				return;
			}

			const reactions = this.getReactionsFromSyncListResult(syncListResult);

			await this.reactionRepository.saveFromRest(reactions);
		}

		/**
		 * @override
		 * @param {string} source
		 * @param {Record<string, number> | []} completeDeletedChatsIds
		 * @return {Promise<void>}
		 */
		async processCompletelyDeletedChats(source, completeDeletedChatsIds)
		{
			const chatIdList = Object.values(completeDeletedChatsIds);
			if (Type.isArrayFilled(chatIdList))
			{
				const childDialogIds = await this.dialogRepository.getDialogIdsByParentChatIds(chatIdList);
				if (Type.isArrayFilled(childDialogIds))
				{
					const chatProvider = new ChatDataProvider();

					await this.recentRepository.deleteByIds(childDialogIds);
					for (const dialogId of childDialogIds)
					{
						// eslint-disable-next-line no-await-in-loop
						await chatProvider.deleteFromSource(source, { dialogId });
					}
				}
			}

			await super.processCompletelyDeletedChats(source, completeDeletedChatsIds);
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async fillDialogues(syncListResult)
		{
			const addedChats = await this.fillAddedDialogues(
				syncListResult.chats,
				syncListResult.chatSync.addedChats,
				syncListResult.dialogIds,
			);
			await this.fillWasCompletelySyncDialogues(addedChats, syncListResult.messages);
			await this.processDeletedChats(ChatDataProvider.source.database, syncListResult.chatSync.deletedChats);
			await this.processCompletelyDeletedChats(
				ChatDataProvider.source.database,
				syncListResult.chatSync.completeDeletedChats,
			);
		}

		/**
		 * @param {Array<SyncRawChat>} chats
		 * @param {Record<string, number> | []} addedChatsIds
		 * @param {Record<number, string>} dialogIds
		 * @return {Promise<Array>}
		 */
		async fillAddedDialogues(chats, addedChatsIds, dialogIds)
		{
			if (Type.isArray(addedChatsIds) && !Type.isArrayFilled(addedChatsIds))
			{
				return [];
			}

			const preparedDialogsData = this.prepareDialogues(chats, addedChatsIds, dialogIds);

			await this.dialogRepository.saveFromRest(preparedDialogsData);

			return preparedDialogsData;
		}

		/**
		 * @param {SyncListResult} syncListResult
		 */
		async fillCopilot(syncListResult)
		{
			const { copilot, dialogIds, messages } = syncListResult;
			if (Type.isNil(copilot))
			{
				return;
			}

			const preparedCopilotItems = this.prepareCopilotItems(copilot, dialogIds, messages);

			if (preparedCopilotItems.length > 0)
			{
				await this.copilotRepository.saveFromRest(preparedCopilotItems);
			}
		}

		/**
		 * @param {Array<SyncRawChat>} chats
		 * @param {Array<SyncRawMessage>} messages
		 * @return {Promise<void>}
		 */
		async fillWasCompletelySyncDialogues(chats, messages)
		{
			const messageIdSet = new Set(messages.map((message) => message.id));

			const completelySyncDialogIdList = chats
				.filter((chat) => messageIdSet.has(chat.lastMessageId))
				.map((chat) => chat.dialogId);

			if (completelySyncDialogIdList.length > 0)
			{
				await this.dialogRepository.setWasCompletelySyncByIdList(completelySyncDialogIdList, true);
			}
		}
	}

	module.exports = { SyncFillerDatabase };
});
