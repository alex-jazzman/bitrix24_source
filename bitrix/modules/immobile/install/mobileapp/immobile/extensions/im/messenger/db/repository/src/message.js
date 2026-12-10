/**
 * @module im/messenger/db/repository/message
 */
jn.define('im/messenger/db/repository/message', (require, exports, module) => {
	const { Type } = require('type');

	const { Feature } = require('im/messenger/lib/feature');
	const {
		FileTable,
		TranscriptTable,
		UserTable,
		ReactionTable,
		MessageTable,
		MessagePushTable,
		MessageTableGetLinkedListDirection,
		VoteTable,
		StickerTable,
	} = require('im/messenger/db/table');
	const { merge } = require('utils/object');
	const { chunk, unique } = require('utils/array');
	const { getLogger } = require('im/messenger/lib/logger');
	const { AsyncQueue, createPromiseWithResolvers } = require('im/messenger/lib/utils');

	const {
		validate,
		validatePush,
	} = require('im/messenger/db/repository/validators/message');

	const logger = getLogger('repository--message');

	// a delete inlines every id it is given into an IN list, so a cleared history goes in batches
	const RELATION_DELETE_BATCH_SIZE = 500;

	/**
	 * @class MessageRepository
	 */
	class MessageRepository
	{
		/** @type {Map<number, AsyncQueue>} */
		#chatMessageQueueCollection = new Map();

		constructor()
		{
			this.fileTable = new FileTable();
			this.tanscriptTable = new TranscriptTable();
			this.userTable = new UserTable();
			this.reactionTable = new ReactionTable();
			this.messageTable = new MessageTable();
			this.messagePushTable = new MessagePushTable();
			this.voteTable = new VoteTable();
			this.stickerTable = new StickerTable();
		}

		/**
		 * @param {number} chatId
		 * @param {number} limit
		 * @param {number} offset
		 * @param {number} lastId
		 * @param {'top'|'bottom'} direction
		 * @param {'asc'|'desc'} order
		 *
		 * @return {Promise<MessageRepositoryPage>}
		 */
		async getList({
			chatId,
			limit,
			offset,
			lastId,
			direction,
			order,
		})
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return this.#getDefaultPageResult();
			}

			const options = {
				filter: {
					chatId,
				},
				limit,
				order: {},
			};

			if (order === 'asc')
			{
				options.order.id = 'asc';
			}
			else
			{
				options.order.id = 'desc';
			}

			if (Type.isNumber(lastId))
			{
				if (direction === 'top')
				{
					options.filter['<id'] = lastId;
				}
				else if (direction === 'bottom')
				{
					options.filter['>id'] = lastId;
				}
				else
				{
					options.filter['=id'] = lastId;
				}
			}
			else if (Type.isNumber(offset))
			{
				options.offset = offset;
			}

			const messageList = await this.messageTable.getList(options);

			return this.#getMessagesWithAdditionalData(messageList);
		}

		/**
		 * @param {number} chatId
		 * @param {string} searchText
		 * @param {'asc'|'desc'} order='asc'
		 * @param {number} limit=50
		 *
		 * @returns {{items: *[]}}
		 */
		async searchByText({
			chatId,
			searchText,
			order = 'asc',
			limit = 50,
		})
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return this.#getDefaultPageResult();
			}

			return this.messageTable.searchByText(chatId, searchText, order, limit);
		}

		/**
		 * @param {number} chatId
		 * @param {number} messageId
		 *
		 * @return {Promise<MessageRepositoryPage>}
		 */
		async get(chatId, messageId)
		{
			logger.log('MessageRepository.get request: ', chatId, messageId);

			const messageList = await this.getList({
				chatId,
				lastId: messageId,
				limit: 1,
			});

			logger.log('MessageRepository.get result: ', messageList);

			return messageList;
		}

		/**
		 * @param {MessageId} messageId
		 * @return {Promise}
		 */
		async getMessageById(messageId)
		{
			logger.log('MessageRepository.getMessageById request: ', messageId);

			const message = await this.messageTable.getById(messageId);
			if (!message)
			{
				return null;
			}

			return message;
		}

		/**
		 * @param {number} options.chatId
		 * @param {number} [options.fromMessageId]
		 * @param {number} options.limit
		 *
		 * @return {Promise<MessageRepositoryPage>}
		 */
		async getTopPage(options)
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return this.#getDefaultPageResult();
			}

			const dateStart = Date.now();

			const getListOptions = {
				...options,
				direction: MessageTableGetLinkedListDirection.top,
				includeFromMessageId: false,
			};

			logger.log('MessageRepository.getTopPage request: ', getListOptions);

			const getListResult = await this.messageTable.getLinkedList(getListOptions);
			const messageList = await this.#getMessagesWithAdditionalData(getListResult);

			const dateFinish = Date.now();
			logger.log('MessageRepository.getTopPage result: ', messageList, `${dateFinish - dateStart} ms.`);

			return messageList;
		}

		/**
		 * @param {number} options.chatId
		 * @param {number} [options.fromMessageId]
		 * @param {number} options.limit
		 *
		 * @return {Promise<MessageRepositoryPage>}
		 */
		async getBottomPage(options)
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return this.#getDefaultPageResult();
			}

			const dateStart = Date.now();

			const getListOptions = {
				...options,
				direction: MessageTableGetLinkedListDirection.bottom,
				includeFromMessageId: false,
			};

			logger.log('MessageRepository.getBottomPage request: ', getListOptions);

			const getListResult = await this.messageTable.getLinkedList(getListOptions);
			const messageList = await this.#getMessagesWithAdditionalData(getListResult);

			const dateFinish = Date.now();
			logger.log('MessageRepository.getBottomPage result: ', messageList, `${dateFinish - dateStart} ms.`);

			return messageList;
		}

		/**
		 * @param {number} options.chatId
		 * @param {number} [options.fromMessageId]
		 *
		 * @return {Promise<MessageRepositoryPage>}
		 */
		async getPushPage(options)
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return this.#getDefaultPageResult();
			}

			const getListResult = await this.messagePushTable.getPage(options);
			const messageList = await this.#getMessagesWithAdditionalData(getListResult);

			logger.log('MessageRepository.getPushPage result', messageList);

			return messageList;
		}

		/**
		 * @param chatId
		 * @param contextMessageId
		 * @param limit
		 *
		 * @return {Promise<MessageRepositoryContext>}
		 */
		async getContext(chatId, contextMessageId, limit)
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return {
					...this.#getDefaultPageResult(),
					hasContextMessage: false,
				};
			}

			logger.info('MessageRepository.getContext request: ', chatId, contextMessageId, limit);

			const topPage = await this.getTopPage({
				chatId,
				fromMessageId: contextMessageId,
				limit,
			});
			const contextMessage = await this.get(chatId, contextMessageId);
			const bottomPage = await this.getBottomPage({
				chatId,
				fromMessageId: contextMessageId,
				limit,
			});

			const context = {
				messageList: [
					...topPage.messageList,
					...contextMessage.messageList,
					...bottomPage.messageList,
				],
				additionalMessageList: [
					...topPage.additionalMessageList,
					...contextMessage.additionalMessageList,
					...bottomPage.additionalMessageList,
				],
				userList: [
					...topPage.userList,
					...contextMessage.userList,
					...bottomPage.userList,
				],
				fileList: [
					...topPage.fileList,
					...contextMessage.fileList,
					...bottomPage.fileList,
				],
				reactionList: [
					...topPage.reactionList,
					...contextMessage.reactionList,
					...bottomPage.reactionList,
				],
				voteList: [
					...topPage.voteList,
					...contextMessage.voteList,
					...bottomPage.voteList,
				],
				stickerList: [
					...topPage.stickerList,
					...contextMessage.stickerList,
					...bottomPage.stickerList,
				],
				hasContextMessage: Type.isArrayFilled(contextMessage.messageList),
			};

			logger.info('MessageRepository.getContext result: ', context);

			return context;
		}

		/**
		 * @private
		 * Supplement the list of messages with additional data from other tables
		 */
		async #getMessagesWithAdditionalData(messageList)
		{
			const modelMessageList = [];
			const additionalMessageIdList = new Set();
			const fileIdList = new Set();
			const authorIdList = [];
			const messageIdList = new Set();
			const stickerParamsList = [];
			messageList.items.forEach((message) => {
				const modelMessage = message;

				modelMessageList.push(modelMessage);
				messageIdList.add(modelMessage.id);

				if (Type.isArrayFilled(modelMessage.files))
				{
					modelMessage.files.forEach((fileId) => {
						fileIdList.add(fileId);
					});
				}

				if (Type.isInteger(modelMessage.authorId))
				{
					authorIdList.push(modelMessage.authorId);
				}

				if (Type.isObject(modelMessage.params) && Type.isNumber(modelMessage.params.replyId))
				{
					additionalMessageIdList.add(modelMessage.params.replyId);
				}

				if (Type.isPlainObject(modelMessage.stickerParams))
				{
					stickerParamsList.push(modelMessage.stickerParams);
				}
			});

			const additionalMessageList = await this.messageTable.getListByIds([...additionalMessageIdList]);
			additionalMessageList.items.forEach((message) => {
				const modelMessage = message;

				if (Type.isArrayFilled(modelMessage.files))
				{
					modelMessage.files.forEach((fileId) => {
						fileIdList.add(fileId);
					});
				}

				if (Type.isInteger(modelMessage.authorId))
				{
					authorIdList.push(modelMessage.authorId);
				}

				if (Type.isPlainObject(modelMessage.stickerParams))
				{
					stickerParamsList.push(modelMessage.stickerParams);
				}
			});

			const fileList = await this.fileTable.getListByIds([...fileIdList]);

			const reactionList = await this.reactionTable.getListByMessageIds([...messageIdList]);
			const reactionUserIdList = [];
			reactionList.items.forEach((reaction) => {
				Object.values(Object.fromEntries(reaction.reactionUsers)).forEach((reactionIdList) => {
					reactionUserIdList.push(...reactionIdList);
				});
			});

			const userIdList = new Set([...authorIdList, ...reactionUserIdList]);
			const userList = await this.userTable.getListByIds([...userIdList]);

			const voteList = await this.voteTable.getListByIds([...messageIdList]);
			const stickerList = await this.stickerTable.getStickerList(stickerParamsList);

			return {
				messageList: modelMessageList.reverse(),
				additionalMessageList: additionalMessageList.items,
				userList: userList.items,
				fileList: fileList.items,
				reactionList: reactionList.items,
				voteList: voteList.items,
				stickerList: stickerList.items,
			};
		}

		async saveFromModel(messageList)
		{
			const messageListToAdd = [];

			messageList.forEach((message) => {
				const messageToAdd = this.messageTable.validate(
					this.#withoutResolvedForwardTitle({
						...message,
						builder: message.block,
					}),
				);

				messageListToAdd.push(messageToAdd);
			});

			return this.#saveMessages(messageListToAdd, true);
		}

		async saveFromRest(messageList)
		{
			const messageListToAdd = [];

			messageList.forEach((message) => {
				const messageToAdd = this.messageTable.validate(
					this.#withoutResolvedForwardTitle(validate(message)),
				);

				messageListToAdd.push(messageToAdd);
			});

			return this.#saveMessages(messageListToAdd);
		}

		/**
		 * @param {Array<RawMessage>} messageList
		 * @return {Promise<any>}
		 */
		async updateFromRest(messageList)
		{
			const updatedMessageIdList = messageList.map((message) => message.id);
			const existingMessages = await this.messageTable.getListByIds(updatedMessageIdList, false);

			const existingMessagesCollection = {};
			existingMessages.items.forEach((message) => {
				existingMessagesCollection[message.id] = message;
			});

			const updatedMessageList = [];
			messageList.forEach((message) => {
				const existingMessage = existingMessagesCollection[message.id];

				if (existingMessage)
				{
					const validatedMessage = this.messageTable.validate(
						this.#withoutResolvedForwardTitle(validate(message)),
					);
					updatedMessageList.push(merge(existingMessage, validatedMessage));
				}
			});

			return this.#saveMessages(updatedMessageList);
		}

		async saveFromPush(messageList)
		{
			const messageListToAdd = [];

			messageList.forEach((message) => {
				const messageToAdd = this.messagePushTable.validate(
					validatePush(message),
				);

				messageListToAdd.push(messageToAdd);
			});

			return this.messagePushTable.add(messageListToAdd, true);
		}

		async deleteByIdList(idList)
		{
			const messageList = await this.messageTable.getListByIds(idList, true);
			const fileIdList = this.#collectFileIdList(messageList.items);

			try
			{
				await this.messageTable.deleteByIdList(idList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: messageTable.deleteByIdList error: `, error);
			}

			await this.#deleteMessageRelations(idList, fileIdList);
		}

		/**
		 * Whether the chat keeps a message above a border. One row is enough for the answer, so the
		 * range itself is never read.
		 *
		 * @param {number} chatId
		 * @param {number} border
		 * @return {Promise<boolean>}
		 */
		async hasMessagesAbove(chatId, border)
		{
			const { items } = await this.messageTable.getList({
				filter: {
					chatId,
					'>id': border,
				},
				limit: 1,
			});

			return Type.isArrayFilled(items);
		}

		/**
		 * Clears the history of a chat up to a border. Unlike deleteByIdList it does not read and
		 * relink the neighbours of every message, so the size of the cleared history costs a fixed
		 * number of queries instead of a few per message.
		 *
		 * Taken through the write queue of the chat: a page of messages waiting there behind another
		 * write would otherwise be inserted after the range is gone and bring the cleared history back,
		 * and the local database keeps no border of its own to refuse it by.
		 *
		 * Rejects when the messages themselves could not be deleted: the caller then leaves the model
		 * and the recent list as they are, and a sync page carrying the clear is repeated instead of
		 * moving past it. A failure of the tables that hang on the messages is logged only.
		 *
		 * @param {number} chatId
		 * @param {?number} [lastId] the last message to delete; without it the whole chat goes
		 * @return {Promise<void>}
		 */
		deleteByChatIdUpTo(chatId, lastId = null)
		{
			return this.#runInChatQueue(chatId, () => this.#deleteRangeUpTo(chatId, lastId));
		}

		/**
		 * @param {number} chatId
		 * @param {?number} lastId
		 */
		async #deleteRangeUpTo(chatId, lastId)
		{
			// a reaction is addressed by the id of its message and is found through b_im_message, so
			// the range goes before the rows that address it
			try
			{
				await this.reactionTable.deleteByChatIdUpTo(chatId, lastId);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: reactionTable.deleteByChatIdUpTo error: `, error);
			}

			let fileIdList = [];
			try
			{
				fileIdList = await this.messageTable.deleteByChatIdUpTo(chatId, lastId);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: messageTable.deleteByChatIdUpTo error: `, error);

				throw error;
			}

			await this.#deleteFileRelations(unique(fileIdList));

			// the votes of the range go by the border of the clear: they are kept by the id of their
			// message, so an IN list of every deleted message buys nothing here
			try
			{
				await this.voteTable.deleteByChatIdUpTo(chatId, lastId);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: voteTable.deleteByChatIdUpTo error: `, error);
			}
		}

		/**
		 * The whole history of a chat that stays alive. b_im_file keeps a single global row per file id
		 * credited to whichever chat wrote it last, so a row of this chat can still hang on a message of
		 * another one: every row the chat is credited with is taken as a candidate, and only the ones no
		 * stored message points at any more are deleted. Candidates come from b_im_file rather than from
		 * the deleted messages, or a row no message ever reached would outlive the clear.
		 *
		 * Taken through the write queue of the chat for the same reason as the range: a page of the chat
		 * waiting behind another write would otherwise land after the delete and bring the history back.
		 * Rejects when the messages could not be deleted, once the files are settled - a message still
		 * in place keeps the files it shows, so that pass is safe whichever way the delete went.
		 *
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		deleteByChatIdKeepingReferencedFiles(chatId)
		{
			return this.#runInChatQueue(chatId, () => this.#deleteWholeChatKeepingReferencedFiles(chatId));
		}

		/**
		 * @param {number} chatId
		 */
		async #deleteWholeChatKeepingReferencedFiles(chatId)
		{
			let fileIdList = [];
			try
			{
				fileIdList = await this.fileTable.getIdListByChatId(chatId);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: fileTable.getIdListByChatId error: `, error);
			}

			let deleteError = null;
			try
			{
				await this.messageTable.delete({ chatId });
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: messageTable.delete error: `, error);

				deleteError = error;
			}

			// the messages of the chat are gone by now, so a file still referenced belongs to another one
			await this.#deleteFileRelations(fileIdList);

			if (deleteError !== null)
			{
				throw deleteError;
			}
		}

		async deleteByChatId(chatId)
		{
			try
			{
				await this.messageTable.delete({ chatId });
			}
			catch (error)
			{
				logger.error('MessageRepository: messageTable.deleteByChatId error: ', error);
			}

			try
			{
				await this.fileTable.delete({ chatId });
			}
			catch (error)
			{
				logger.error('MessageRepository: fileTable.deleteByIdList error: ', error);
			}
		}

		async deleteByChatIdList(chatIdList)
		{
			const deletePromiseList = [];
			chatIdList.forEach((chatId) => {
				const deletePromise = this.deleteByChatId(chatId);
				deletePromiseList.push(deletePromise);
			});

			return Promise.all(deletePromiseList);
		}

		async clearPushMessages()
		{
			return this.messagePushTable.truncate();
		}

		/**
		 * @param {Array<MessagesModelState>} messageList
		 * @return {Array<number>}
		 */
		#collectFileIdList(messageList)
		{
			const fileIdList = [];
			messageList.forEach(/** @param {MessagesModelState} message */(message) => {
				if (Type.isArrayFilled(message.files))
				{
					fileIdList.push(...message.files);
				}
			});

			return unique(fileIdList);
		}

		/**
		 * What a deleted message leaves behind in the neighbouring tables. Every table goes on its
		 * own: a failure of one must not keep the rows of the rest.
		 *
		 * @param {Array<number>} messageIdList
		 * @param {Array<number>} fileIdList
		 */
		async #deleteMessageRelations(messageIdList, fileIdList)
		{
			await this.#deleteFileRelations(fileIdList);

			await this.#deleteInBatches(this.voteTable, messageIdList, 'voteTable');
		}

		/**
		 * b_im_file and b_im_transcript keep a single global row per file id, while the same file can
		 * hang on several messages: a row a surviving message still points at has to stay, otherwise
		 * that message loses its attachment and its transcript on the next read from the database.
		 *
		 * @param {Array<number>} fileIdList
		 */
		async #deleteFileRelations(fileIdList)
		{
			if (!Type.isArrayFilled(fileIdList))
			{
				return;
			}

			let orphanFileIdList = [];
			try
			{
				const referencedFileIdSet = await this.messageTable.getReferencedFileIdSet(fileIdList);
				orphanFileIdList = fileIdList.filter((fileId) => !referencedFileIdSet.has(Number(fileId)));
			}
			catch (error)
			{
				// a kept row nobody points at costs space, a deleted row a message points at costs data
				logger.error(`${this.constructor.name}: messageTable.getReferencedFileIdSet error: `, error);

				return;
			}

			await this.#deleteInBatches(this.fileTable, orphanFileIdList, 'fileTable');
			await this.#deleteInBatches(this.tanscriptTable, orphanFileIdList, 'tanscriptTable');
		}

		/**
		 * @param {ITable} table
		 * @param {Array<number>} idList
		 * @param {string} tableName the name to report a failed batch by
		 */
		async #deleteInBatches(table, idList, tableName)
		{
			if (!Type.isArrayFilled(idList))
			{
				return;
			}

			for (const idBatch of chunk(idList, RELATION_DELETE_BATCH_SIZE))
			{
				try
				{
					// eslint-disable-next-line no-await-in-loop
					await table.deleteByIdList(idBatch);
				}
				catch (error)
				{
					logger.error(`${this.constructor.name}: ${tableName}.deleteByIdList error: `, error);
				}
			}
		}

		/**
		 * @return {MessageRepositoryPage}
		 */
		#getDefaultPageResult()
		{
			return {
				messageList: [],
				additionalMessageList: [],
				userList: [],
				fileList: [],
				reactionList: [],
				stickerList: [],
			};
		}

		/**
		 * The name of the parent of a discussion is resolved by the server for each reader on every read
		 * of the feed, so it must not outlive that read: stored, it would survive both a restart of the
		 * application and the loss of access to the parent. Only the name is dropped, the identifiers of
		 * the source stay. A forwarded post of a channel keeps its name: there parentChatId is 0 and the
		 * name is a snapshot taken at forwarding time, the same for every reader.
		 *
		 * @param {MessagesModelState|RawMessage} message
		 * @return {MessagesModelState|RawMessage}
		 */
		#withoutResolvedForwardTitle(message)
		{
			const { forward } = message;
			const isDiscussionSource = Type.isPlainObject(forward) && forward.parentChatId > 0;
			if (!isDiscussionSource)
			{
				return message;
			}

			return { ...message, forward: { ...forward, chatTitle: null } };
		}

		/**
		 * @param {Array<MessagesModelState>} messageList
		 */
		async #saveMessages(messageList)
		{
			if (!Type.isArrayFilled(messageList))
			{
				return;
			}

			try
			{
				const chatMessageCollection = this.#groupByChatId(messageList);

				const promiseList = [];
				for (const [chatId, messageListToAdd] of chatMessageCollection.entries())
				{
					promiseList.push(this.#runInChatQueue(chatId, () => this.messageTable.add(messageListToAdd, true)));
				}

				await Promise.all(promiseList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.#saveMessages error`, error);
			}
		}

		/**
		 * The writes of one chat run one after another, in the order they were asked for: a page being
		 * written and a range being cleared must not overtake each other. A failed write rejects its own
		 * promise and lets the next one run: the queue of the chat never stalls on it, and the caller is
		 * the one to decide what a failure of its write means.
		 *
		 * @param {number} chatId
		 * @param {() => Promise<void>} write
		 * @return {Promise<void>}
		 */
		#runInChatQueue(chatId, write)
		{
			if (!this.#chatMessageQueueCollection.has(chatId))
			{
				this.#chatMessageQueueCollection.set(chatId, new AsyncQueue());
			}
			const { resolve, reject, promise } = createPromiseWithResolvers();

			this.#chatMessageQueueCollection.get(chatId).enqueue(
				async () => {
					await write();

					resolve();
				},
				(error) => {
					logger.error(`${this.constructor.name}.#runInChatQueue error`, error);

					reject(error);
				},
			);

			return promise;
		}

		/**
		 * @param {Array<MessagesModelState>} messageList
		 * @returns {Map<number, Array<MessagesModelState>>}
		 */
		#groupByChatId(messageList)
		{
			return messageList.reduce((map, currentItem) => {
				const { chatId } = currentItem;

				if (!map.has(chatId))
				{
					map.set(chatId, []);
				}

				map.get(chatId).push(currentItem);

				return map;
			}, new Map());
		}
	}

	module.exports = {
		MessageRepository,
	};
});
