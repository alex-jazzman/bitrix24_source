/**
 * @module im/messenger/provider/services/message/load
 */
jn.define('im/messenger/provider/services/message/load', (require, exports, module) => {
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');

	const { RestMethod } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { UserManager } = require('im/messenger/lib/user-manager');
	const { runAction, runAbortableAction, ABORT_ERROR } = require('im/messenger/lib/rest');
	const { RestManager } = require('im/messenger/lib/rest-manager');
	const { MessageContextCreator } = require('im/messenger/provider/services/lib/message-context-creator');
	const { getLogger } = require('im/messenger/lib/logger');
	const { DialogHelper, DateHelper } = require('im/messenger/lib/helper');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { StickerDataProvider } = require('im/messenger/provider/data');
	const logger = getLogger('message-service--load');

	const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

	/**
	 * @class LoadService
	 */
	class LoadService
	{
		static getMessageRequestLimit()
		{
			return 50;
		}

		constructor({ chatId, dialogId })
		{
			this.store = serviceLocator.get('core').getStore();
			this.chatId = chatId;
			this.dialogId = dialogId;
			/**
			 * @type {MessageRepository}
			 */
			this.messageRepository = serviceLocator.get('core').getRepository().message;
			/**
			 * @type {TempMessageRepository}
			 */
			this.tempMessageRepository = serviceLocator.get('core').getRepository().tempMessage;
			this.contextCreator = new MessageContextCreator();

			this.preparedHistoryMessages = [];
			this.preparedUnreadMessages = [];
			this.isUnreadLoading = false;
			this.isUnreadLoadingFromDb = false;

			this.isHistoryLoading = false;
			this.isHistoryLoadingFromDb = false;

			this.userManager = new UserManager(this.store);
			this.reactions = null;
			this.abortAction = {};
		}

		get className()
		{
			return this.constructor.name;
		}

		async loadUnread()
		{
			const lastUnreadMessageId = this.store.getters['messagesModel/getLastId'](this.chatId);
			logger.warn(`${this.className}: start load unread by message id ${lastUnreadMessageId}`);

			if (!lastUnreadMessageId)
			{
				logger.warn(`${this.className}: no lastUnreadMessageId, cant load unread`);

				return false;
			}

			if (Feature.isLocalStorageEnabled && this.isUnreadLoadingFromDb === true)
			{
				logger.warn(`${this.className}: load from the database is already underway, cant load unread`, lastUnreadMessageId);

				return false;
			}

			if (!Feature.isLocalStorageEnabled && this.isUnreadLoading === true)
			{
				logger.warn(`${this.className}: load from the server is already underway, cant load unread`, lastUnreadMessageId);

				return false;
			}

			let loadFromDbResult = null;
			if (Feature.isLocalStorageEnabled)
			{
				this.isUnreadLoadingFromDb = true;

				try
				{
					loadFromDbResult = await this.#loadUnreadMessagesFromDb(lastUnreadMessageId);
				}
				catch (error)
				{
					logger.error(`${this.className}.loadUnreadMessagesFromDb error: `, error);
				}
				finally
				{
					this.isUnreadLoadingFromDb = false;
				}
			}

			if (loadFromDbResult === false && this.isUnreadLoading === true)
			{
				logger.warn(`${this.className}: load unread from db result is empty, but loading from server is processed. cant load unread`, lastUnreadMessageId);

				return false;
			}

			this.isUnreadLoading = true;
			try
			{
				await this.#loadUnreadMessagesFromServer(lastUnreadMessageId);
			}
			catch (error)
			{
				logger.error(`${this.className}.loadUnreadMessagesFromServer error: `, error);
			}
			finally
			{
				this.isUnreadLoading = false;
			}

			return true;
		}

		async loadHistory()
		{
			const lastHistoryMessageId = this.store.getters['messagesModel/getFirstId'](this.chatId);
			logger.warn(`${this.className}: start load history by message id ${lastHistoryMessageId}`);

			if (!lastHistoryMessageId)
			{
				logger.warn(`${this.className}: no lastHistoryMessageId, cant load history`);

				return false;
			}

			if (Feature.isLocalStorageEnabled && this.isHistoryLoadingFromDb === true)
			{
				logger.warn(`${this.className}: load from the database is already underway, cant load history`, lastHistoryMessageId);

				return false;
			}

			if (!Feature.isLocalStorageEnabled && this.isHistoryLoading === true)
			{
				logger.warn(`${this.className}: load from the server is already underway, cant load history`, lastHistoryMessageId);

				return false;
			}

			let loadFromDbResult = null;
			if (Feature.isLocalStorageEnabled)
			{
				this.isHistoryLoadingFromDb = true;
				try
				{
					loadFromDbResult = await this.#loadHistoryMessagesFromDb(lastHistoryMessageId);
				}
				catch (error)
				{
					logger.error(`${this.className}.loadHistoryMessagesFromDb error: `, error);
				}
				finally
				{
					this.isHistoryLoadingFromDb = false;
				}
			}

			if (loadFromDbResult === false && this.isHistoryLoading === true)
			{
				logger.warn(`${this.className}: load history from db result is empty, but loading from server is processed. cant load history`, lastHistoryMessageId);

				return false;
			}

			this.isHistoryLoading = true;
			try
			{
				await this.#loadHistoryMessagesFromServer(lastHistoryMessageId);
			}
			catch (error)
			{
				logger.error(`${this.className}.loadHistoryMessagesFromServer error: `, error);
			}
			finally
			{
				this.isHistoryLoading = false;
			}

			return true;
		}

		/**
		 * @param {number} lastHistoryMessageId
		 * @returns {Promise<boolean>} return boolean as a check for the fullness of the result from the database.
		 */
		async #loadHistoryMessagesFromDb(lastHistoryMessageId)
		{
			const dialogHelper = DialogHelper.createByChatId(this.chatId);
			if (!this.#shouldLoadFromDb(dialogHelper))
			{
				logger.warn(`${this.className}: should not load history messages from the database by current chat`);

				return false;
			}

			const options = {
				chatId: this.chatId,
				fromMessageId: lastHistoryMessageId,
				limit: LoadService.getMessageRequestLimit(),
			};

			logger.log(`${this.className}: loadHistoryMessagesFromDb`, options);

			const result = await this.messageRepository.getTopPage(options);
			const resultWithValidPlan = this.checkPlanLimits(result, false, dialogHelper);
			await this.updateModelsByDbResult(resultWithValidPlan);

			const resultTemp = await this.tempMessageRepository.getList();
			if (Type.isArrayFilled(resultTemp.messageList))
			{
				await this.store.dispatch('messagesModel/setTemporaryMessages', resultTemp.messageList);
			}

			return Type.isArrayFilled(result.messageList);
		}

		async #loadHistoryMessagesFromServer(lastHistoryMessageId)
		{
			if (!this.getDialog().hasPrevPage)
			{
				logger.warn(`${this.className}: all history messages are loaded from server by current chat`);

				return Promise.resolve(false);
			}
			logger.log(`${this.className}: load history from server by messageId ${lastHistoryMessageId}`);

			const query = {
				chatId: this.chatId,
				filter: {
					lastId: lastHistoryMessageId,
				},
				order: {
					id: 'DESC',
				},
			};

			const { promise, abort } = runAbortableAction(RestMethod.imV2ChatMessageTail, { data: query });
			this.abortAction.loadHistory = abort;

			return promise.then(async (result) => {
				logger.warn(`${this.className}: loadHistory result`, result);
				const hasPrevPage = result.hasNextPage; // FIXME convert key name when back and web switch to two keys
				this.preparedHistoryMessages = result.messages.sort((a, b) => a.id - b.id);
				this.preparedHistoryMessages = await this.contextCreator
					.createMessageDoublyLinkedListForDialog({ ...this.getDialog(), hasPrevPage }, this.preparedHistoryMessages)
				;
				this.preparedHistoryMessages = this.addUploadingMessagesToMessageList(this.preparedHistoryMessages);
				this.reactions = {
					reactions: result.reactions.map((reaction) => {
						// eslint-disable-next-line no-param-reassign
						reaction.dialogId = this.dialogId;

						return reaction;
					}),
					usersShort: result.usersShort,
				};

				const rawData = { ...result, hasPrevPage, hasNextPage: null };
				await this.updateModels(rawData);

				return result;
			}).then(async (result) => {
				await this.drawPreparedHistoryMessages();

				if (this.preparedHistoryMessages.length === 0 && result.tariffRestrictions.isHistoryLimitExceeded === true)
				{
					await this.updateForceTariffRestrictions(result.tariffRestrictions);
				}

				return true;
			}).catch((error) => {
				if (error?.message === ABORT_ERROR)
				{
					logger.warn(`${this.className}: loadHistoryMessagesFromServer was aborted:`);

					return;
				}

				logger.error(`${this.className}: loadHistoryMessagesFromServer error:`, error);
			}).finally(() => {
				delete this.abortAction.loadHistory;
			});
		}

		/**
		 * @param {number} lastUnreadMessageId
		 * @returns {Promise<boolean>} return boolean as a check for the fullness of the result from the database.
		 */
		async #loadUnreadMessagesFromDb(lastUnreadMessageId)
		{
			const dialogHelper = DialogHelper.createByChatId(this.chatId);
			if (!this.#shouldLoadFromDb(dialogHelper))
			{
				logger.warn(`${this.className}: should not load unread messages from the database by current chat`);

				return false;
			}

			const options = {
				chatId: this.chatId,
				fromMessageId: lastUnreadMessageId,
				limit: LoadService.getMessageRequestLimit(),
			};
			logger.log(`${this.className}: loadUnreadMessagesFromDb`, options);
			const result = await this.messageRepository.getBottomPage(options);
			const resultWithValidPlan = this.checkPlanLimits(result, false, dialogHelper);
			await this.updateModelsByDbResult(resultWithValidPlan);

			return Type.isArrayFilled(result.messageList);
		}

		async #loadUnreadMessagesFromServer(lastUnreadMessageId)
		{
			if (!this.getDialog().hasNextPage)
			{
				logger.warn(`${this.className}: all unread messages are loaded from server by current chat`);

				return false;
			}
			const query = {
				chatId: this.chatId,
				filter: {
					lastId: lastUnreadMessageId,
				},
				order: {
					id: 'ASC',
				},
			};

			const { promise, abort } = runAbortableAction(RestMethod.imV2ChatMessageTail, { data: query });
			this.abortAction.loadUnread = abort;

			return promise.then(async (result) => {
				logger.warn(`${this.className}: loadUnread result`, result);
				this.preparedUnreadMessages = result.messages.sort((a, b) => a.id - b.id);
				this.preparedUnreadMessages = await this.contextCreator
					.createMessageDoublyLinkedListForDialog(this.getDialog(), this.preparedUnreadMessages)
				;
				this.preparedUnreadMessages = this.addUploadingMessagesToMessageList(this.preparedUnreadMessages);

				this.reactions = {
					reactions: result.reactions.map((reaction) => {
						// eslint-disable-next-line no-param-reassign
						reaction.dialogId = this.dialogId;

						return reaction;
					}),
					usersShort: result.usersShort,
				};

				return this.updateModels(result);
			})
				.then(() => {
					this.drawPreparedUnreadMessages();

					return true;
				})
				.catch((error) => {
					if (error?.message === ABORT_ERROR)
					{
						logger.warn(`${this.className}: loadUnreadMessagesFromServer was aborted:`);
					}
				})
				.finally(() => {
					delete this.abortAction.loadUnread;
				})
			;
		}

		async loadFirstPage()
		{
			logger.log(`${this.className}: loadFirstPage for: `, this.chatId);
			this.isHistoryLoading = true;

			const messageTailParams = {
				data: {
					chatId: this.chatId,
					limit: LoadService.getMessageRequestLimit(),
					order: { id: 'ASC' },
				},
			};
			const result = await runAction(RestMethod.imV2ChatMessageTail, messageTailParams)
				.catch((error) => {
					logger.error('MessageService: loadFirstPage error:', error);

					this.isHistoryLoading = false;
				});
			// because imV2ChatMessageTail does not return this field for the first page
			result.hasPrevPage = false;

			logger.log(`${this.className}: loadFirstPage result`, result);
			this.isHistoryLoading = false;

			return result;
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<void>}
		 */
		async loadContextFromServer(messageId)
		{
			const queryParams = {
				data: {
					id: messageId,
					range: LoadService.getMessageRequestLimit(),
				},
			};

			const { promise, abort } = runAbortableAction(RestMethod.imV2ChatMessageGetContext, queryParams);
			this.abortAction.loadContext = abort;

			return promise
				.then((data) => {
					this.updateModelsByContext(data);
				})
				.catch((error) => {
					if (error?.message === ABORT_ERROR)
					{
						logger.warn(`${this.className}: loadContextFromServer was aborted:`);

						return;
					}

					logger.error('MessageService: loadContextByChatId error ', error);
				})
				.finally(() => {
					delete this.abortAction.loadContext;
				})
			;
		}

		/**
		 * Load context and mark the message read in one request. The read mark may fail without
		 * discarding a successful context response.
		 *
		 * @param {number} messageId
		 * @return {Promise<object>}
		 */
		async loadContextAndRead(messageId)
		{
			logger.log('MessageService: loadContext for: ', messageId);

			const contextParams = { id: messageId, range: LoadService.getMessageRequestLimit() };
			const readParams = { chatId: this.chatId, ids: [messageId] };
			const contextKey = `${RestMethod.imV2ChatMessageGetContext}|${JSON.stringify(contextParams)}`;
			const readKey = `${RestMethod.imV2ChatMessageRead}|${JSON.stringify(readParams)}`;
			const manager = new RestManager();
			manager.on(RestMethod.imV2ChatMessageGetContext, contextParams);
			manager.on(RestMethod.imV2ChatMessageRead, readParams);
			this.isHistoryLoading = true;
			this.isUnreadLoading = true;

			let results = null;
			try
			{
				results = await manager.callBatch();
			}
			catch (error)
			{
				// RestManager rejects the entire result map when either subrequest fails.
				results = error;
			}
			finally
			{
				this.isHistoryLoading = false;
				this.isUnreadLoading = false;
			}

			const readError = results?.[readKey]?.error?.();
			if (readError)
			{
				logger.error(`${this.className}: loadContext read error `, readError);
			}

			const contextResult = results?.[contextKey];
			if (!Type.isFunction(contextResult?.error))
			{
				logger.error(`${this.className}: loadContext batch error `, results);
				const reason = Type.isStringFilled(results?.message)
					|| Type.isStringFilled(results?.error)
					|| Type.isStringFilled(results?.answer?.error)
					? results
					: new Error('Context result is missing from batch');

				return LoadService.#toContextRefusal(reason);
			}

			const contextError = contextResult.error();
			if (contextError)
			{
				logger.error(`${this.className}: loadContext error `, contextError);
				const answer = contextResult.answer;
				if (Type.isObject(answer) && Type.isStringFilled(answer.error))
				{
					return { answer };
				}

				const error = contextError.ex ?? contextError;
				const reason = error.error ?? error.message ?? 'CONTEXT_LOAD_FAILED';

				return { answer: { error: reason, error_description: error.error_description ?? reason } };
			}

			logger.log(`${this.className}: loadContext result `, contextResult);

			return contextResult.data();
		}

		/**
		 * The caller tells a refusal from a context by `answer.error`, the way the result of the
		 * batch carried it. A refusal that never reached the method has no answer of its own.
		 *
		 * @param {object} error
		 * @return {object}
		 */
		static #toContextRefusal(error)
		{
			if (Type.isObject(error?.answer))
			{
				return error;
			}

			const reason = Type.isStringFilled(error?.error) ? error.error : (error?.message ?? 'CONTEXT_LOAD_FAILED');

			return { answer: { error: reason, error_description: reason } };
		}

		/**
		 * @param {number} commentChatId
		 * @return {Promise<{result: object, contextMessageId: number}>}
		 */
		async loadContextByCommentChatId(commentChatId)
		{
			logger.log(`${this.className}: loadContextByChatId for: `, commentChatId);
			this.isHistoryLoading = true;
			this.isUnreadLoading = true;

			const queryParams = {
				data: { commentChatId },
			};
			let result;
			try
			{
				result = await runAction(RestMethod.imV2ChatMessageGetContext, queryParams);
			}
			catch (error)
			{
				logger.error('MessageService: loadContextByChatId error ', error);

				// A swallowed error left the result undefined and the caller crashed on it a few lines
				// below, losing the reason. The caller gets the rest error itself instead.
				throw error;
			}
			finally
			{
				this.isHistoryLoading = false;
				this.isUnreadLoading = false;
			}

			logger.log(`${this.className}: loadContextByChatId result `, result);

			const targetCommentInfo = result.commentInfo?.find((item) => {
				return item.chatId === commentChatId;
			});
			const contextMessageId = targetCommentInfo?.messageId;

			return {
				result,
				contextMessageId,
			};
		}

		async updateModelByContextResult(result)
		{
			logger.log(`${this.className}.updateModelByContextResult: `, result);

			await this.updateModels(result);
			await this.drawContextMessages(result);
		}

		/**
		 * @param {number} messageId
		 * @param {DialogHelper|null} [dialogHelper] the helper of the operation the context is loaded for
		 * @return {Promise<{result: MessageRepositoryContext, isCompleteContext: boolean}>}
		 */
		async loadLocalStorageContext(messageId, dialogHelper = DialogHelper.createByChatId(this.chatId))
		{
			if (!this.#shouldLoadFromDb(dialogHelper))
			{
				return {
					isCompleteContext: false,
					result: {},
				};
			}

			const result = await this.messageRepository.getContext(
				this.chatId,
				messageId,
				LoadService.getMessageRequestLimit(),
			);
			this.checkPlanLimits(result, true, dialogHelper);
			if (result.dialogFields)
			{
				await this.updateDialogFields(result.dialogFields);
			}

			const response = {
				isCompleteContext: true,
				result,
			};

			logger.log(`${this.className}.loadLocalStorageContext result: `, result);
			if (!result.hasContextMessage)
			{
				response.isCompleteContext = false;

				logger.log(`${this.className}.loadLocalStorageContext: no message with ID = `, messageId);

				return response;
			}

			const expectedMessagesCount = (LoadService.getMessageRequestLimit() * 2) + 1;
			if (result.messageList.length < expectedMessagesCount)
			{
				// TODO: handle scenario
				response.isCompleteContext = true;

				return response;
			}

			return response;
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<{result: MessageRepositoryContext, isCompleteContext: boolean}>}
		 */
		async loadLocalStorageContextWithPush(messageId)
		{
			const dialogHelper = DialogHelper.createByChatId(this.chatId);
			if (!this.#shouldLoadFromDb(dialogHelper))
			{
				return {
					isCompleteContext: false,
					result: {},
				};
			}
			const pushMessages = await this.messageRepository.getPushPage({
				chatId: this.chatId,
				fromMessageId: messageId,
			});

			let localStorageContext = await this.loadLocalStorageContext(messageId, dialogHelper);

			if (!Type.isArrayFilled(pushMessages.messageList))
			{
				return localStorageContext;
			}

			if (localStorageContext.isCompleteContext === false)
			{
				/*
				If we could not get the context by the push message id,
				then we are trying to get the context by the minimum previous message id before the push
				 */
				let { previousId: minPreviousId } = pushMessages.messageList[0];

				pushMessages.messageList.forEach((pushMessage) => {
					minPreviousId = pushMessage.previousId < minPreviousId ? pushMessage.previousId : minPreviousId;
				});

				logger.warn(`${this.className}.loadLocalStorageContextWithPush: load context again with min previous id from push message`, minPreviousId);
				localStorageContext = await this.loadLocalStorageContext(minPreviousId, dialogHelper);
			}

			localStorageContext.result = this.#fillContextWithPush(localStorageContext.result, pushMessages);

			return localStorageContext;
		}

		/**
		 * @param {MessageRepositoryContext} result
		 * @return {Promise<void>}
		 */
		async updateModelByLocalStorageContextResult(result)
		{
			logger.log(`${this.className}.updateModelByLocalStorageContextResult: `, result);

			if (Type.isArrayFilled(result.userList))
			{
				await this.store.dispatch('usersModel/setFromLocalDatabase', result.userList);
			}

			if (Type.isArrayFilled(result.fileList))
			{
				await this.store.dispatch('filesModel/set', result.fileList);
			}

			if (Type.isArrayFilled(result.reactionList))
			{
				await this.store.dispatch('messagesModel/reactionsModel/setFromLocalDatabase', {
					reactions: result.reactionList,
				});
			}

			if (Type.isArrayFilled(result.stickerList))
			{
				await this.store.dispatch('stickerPackModel/addStickers', {
					stickers: result.stickerList,
				});
			}

			if (Type.isArrayFilled(result.messageList))
			{
				// eslint-disable-next-line no-param-reassign
				result.messageList = this.addUploadingMessagesToMessageList(result.messageList);

				await this.store.dispatch('messagesModel/setChatCollection', {
					messages: result.messageList,
					clearCollection: true,
				});
			}
		}

		hasPreparedUnreadMessages()
		{
			return this.preparedUnreadMessages.length > 0;
		}

		hasPreparedHistoryMessages()
		{
			return this.preparedHistoryMessages.length > 0;
		}

		drawPreparedHistoryMessages()
		{
			if (!this.hasPreparedHistoryMessages())
			{
				return Promise.resolve();
			}

			return this.store.dispatch('messagesModel/reactionsModel/set', this.reactions)
				.then(() => this.store.dispatch('messagesModel/setChatCollection', {
					messages: this.preparedHistoryMessages,
				}))
				.then(() => {
					this.preparedUnreadMessages = [];
					this.reactions = null;

					return true;
				})
			;
		}

		drawPreparedUnreadMessages()
		{
			if (!this.hasPreparedUnreadMessages())
			{
				return Promise.resolve();
			}

			return this.store.dispatch('messagesModel/reactionsModel/set', this.reactions)
				.then(() => this.store.dispatch('messagesModel/setChatCollection', {
					messages: this.preparedUnreadMessages,
				}))
				.then(() => {
					this.preparedUnreadMessages = [];
					this.reactions = null;

					return true;
				})
			;
		}

		async drawContextMessages(result)
		{
			if (!Type.isArrayFilled(result.messages))
			{
				return Promise.resolve();
			}

			let messages = await this.contextCreator
				.createMessageDoublyLinkedListForDialog(this.getDialog(), result.messages)
			;
			messages = this.addUploadingMessagesToMessageList(messages);

			const reactions = result.reactions.map((reaction) => ({
				...reaction,
				dialogId: this.dialogId,
			}));

			await this.store.dispatch('messagesModel/reactionsModel/set', {
				reactions,
				usersShort: result.usersShort,
			});
			await this.store.dispatch('messagesModel/setChatCollection', {
				messages,
				clearCollection: true,
			});
		}

		/**
		 * @param {Array<SyncRawMessage>} result.messages
		 * @param {Array<SyncRawMessage>} result.additionalMessages
		 * @param {Array<RawReaction>} result.reactions
		 * @param {Array<ReactionUser>} result.usersShort
		 * @param {Array<StickerState>} result.stickers
		 * @param {?Array<CommentInfoMessageFormat>} result.commentInfo
		 */
		async updateModelsByContext(result)
		{
			logger.log(`${this.constructor.name}.updateModelReactionsAndComments: `, result);

			const messagesPromise = this.drawContextMessages(result);
			let commentPromise = Promise.resolve();
			if (Type.isArrayFilled(result.commentInfo))
			{
				commentPromise = this.store.dispatch('commentModel/setComments', result.commentInfo);
			}

			let addStickersPromise = Promise.resolve();
			if (Type.isArrayFilled(result.stickers))
			{
				addStickersPromise = this.store.dispatch('stickerPackModel/addStickers', { stickers: result.stickers });
			}

			const stickerDataProvider = new StickerDataProvider();
			const removeDeletedStickersPromise = stickerDataProvider.removeDeletedStickers(
				[...messages, ...additionalMessages],
				result.stickers,
			);

			return Promise.all([
				messagesPromise,
				addStickersPromise,
				removeDeletedStickersPromise,
				commentPromise,
			]);
		}

		/**
		 * @param {MessageRepositoryPage|*} result
		 * @private
		 */
		async updateModelsByDbResult(result)
		{
			await this.updateDialogFields(result.dialogFields);

			if (Type.isArrayFilled(result.userList))
			{
				await this.store.dispatch('usersModel/setFromLocalDatabase', result.userList);
			}

			if (Type.isArrayFilled(result.fileList))
			{
				await this.store.dispatch('filesModel/setFromLocalDatabase', result.fileList);
			}

			if (Type.isArrayFilled(result.reactionList))
			{
				await this.store.dispatch('messagesModel/reactionsModel/setFromLocalDatabase', {
					reactions: result.reactionList,
				});
			}

			if (Type.isArrayFilled(result.additionalMessageList))
			{
				await this.store.dispatch('messagesModel/store', result.additionalMessageList);
			}

			if (Type.isArrayFilled(result.messageList))
			{
				await this.store.dispatch('messagesModel/setFromLocalDatabase', {
					messages: result.messageList,
				});
			}
		}

		/**
		 * @param {object} dialogFields
		 * @return void
		 */
		async updateDialogFields(dialogFields)
		{
			if (!Type.isUndefined(dialogFields))
			{
				await this.store.dispatch('dialoguesModel/update', {
					dialogId: this.getDialog().dialogId,
					fields: dialogFields,
				});
			}
		}

		/**
		 * @param {boolean} hasPrevPage
		 * @param {boolean} hasNextPage
		 * @param {TariffRestrictions} tariffRestrictions
		 * @return {Promise<*>}
		 */
		async updatePageNavigationFields({ hasPrevPage, hasNextPage, tariffRestrictions = {} })
		{
			const fields = {};
			if (Type.isBoolean(hasPrevPage))
			{
				fields.hasPrevPage = hasPrevPage;
			}

			if (Type.isBoolean(hasNextPage))
			{
				fields.hasNextPage = hasNextPage;
			}

			if (Type.isBoolean(tariffRestrictions?.isHistoryLimitExceeded))
			{
				fields.tariffRestrictions = tariffRestrictions;
			}

			return this.store.dispatch('dialoguesModel/update', {
				dialogId: this.getDialog().dialogId,
				fields,
			});
		}

		/**
		 * @private
		 */
		updateModels(rawData)
		{
			const {
				files,
				users,
				usersShort,
				hasPrevPage,
				hasNextPage,
				tariffRestrictions = {},
				additionalMessages,
				commentInfo,
				copilot,
				stickers,
				messages, // for removing deleted stickers
			} = rawData;

			const dialogPromise = this.updatePageNavigationFields({
				hasPrevPage,
				hasNextPage,
				tariffRestrictions,
			});
			const usersPromise = [
				this.userManager.setUsersToModel(users),
				this.userManager.addShortUsersToModel(usersShort),
			];
			const filesPromise = this.store.dispatch('filesModel/set', files);
			const additionalMessagesPromise = this.store.dispatch('messagesModel/store', additionalMessages.sort((a, b) => a.id - b.id));

			let commentPromise = Promise.resolve();
			if (Type.isArrayFilled(commentInfo))
			{
				commentPromise = this.store.dispatch('commentModel/setComments', commentInfo);
			}

			let addStickersPromise = Promise.resolve();
			if (Type.isArrayFilled(stickers))
			{
				addStickersPromise = this.store.dispatch('stickerPackModel/addStickers', { stickers });
			}

			const stickerDataProvider = new StickerDataProvider();
			const removeDeletedStickersPromise = stickerDataProvider.removeDeletedStickers(
				[...messages, ...additionalMessages],
				stickers,
			);

			let copilotPromise = Promise.resolve();
			if (copilot)
			{
				copilotPromise = this.store.dispatch(
					'dialoguesModel/copilotModel/setCollection',
					{ dialogId: `chat${this.chatId}`, ...copilot },
				);
			}

			return Promise.all([
				dialogPromise,
				Promise.all(usersPromise),
				filesPromise,
				additionalMessagesPromise,
				commentPromise,
				copilotPromise,
				addStickersPromise,
				removeDeletedStickersPromise,
			]);
		}

		/**
		 * @private
		 */
		getDialog()
		{
			return this.store.getters['dialoguesModel/getByChatId'](this.chatId);
		}

		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @return {boolean}
		 */
		#shouldLoadFromDb(dialogHelper)
		{
			return Boolean(dialogHelper?.isLocalStorageSupported);
		}

		/**
		 * @param {MessageRepositoryPage} requestPageResult
		 * @param {boolean} [isContextLoad=false]
		 * @param {DialogHelper|null} [dialogHelper] the helper of the operation the page is loaded for
		 * @return {MessageRepositoryPage|*}
		 */
		checkPlanLimits(
			requestPageResult,
			isContextLoad = false,
			dialogHelper = DialogHelper.createByChatId(this.chatId),
		)
		{
			if (dialogHelper?.isExemptFromHistoryLimit)
			{
				return true;
			}

			const planLimits = MessengerParams.getPlanLimits();
			if (planLimits?.fullChatHistory?.isAvailable === true)
			{
				return requestPageResult;
			}

			logger.log(`${this.constructor.name}.checkPlanLimits got messages: ${requestPageResult.messageList.length}`);
			const filteredMessageList = this.filterMessagesByPlanLimitDay(
				requestPageResult.messageList,
				planLimits.fullChatHistory?.limitDays,
			);

			if (filteredMessageList.length < requestPageResult.messageList.length)
			{
				// eslint-disable-n ext-line no-param-reassign
				requestPageResult.dialogFields = {
					tariffRestrictions: {
						isHistoryLimitExceeded: true,
					},
				};
			}

			if (filteredMessageList.length > 0 && filteredMessageList.length === requestPageResult.messageList.length)
			{
				const dialog = this.store.getters['dialoguesModel/getByChatId'](this.chatId);
				if (!isContextLoad && dialog?.inited === false && dialog?.tariffRestrictions?.isHistoryLimitExceeded === true)
				{
					// eslint-disable-next-line no-param-reassign
					requestPageResult.dialogFields = {
						tariffRestrictions: {
							isHistoryLimitExceeded: false,
						},
					};
				}

				if (filteredMessageList.length >= 10)
				{
					// eslint-disable-next-line no-param-reassign
					requestPageResult.dialogFields = {
						tariffRestrictions: {
							isHistoryLimitExceeded: false,
						},
					};
				}
			}
			logger.log(`${this.constructor.name}.checkPlanLimits filtered messages: ${requestPageResult.messageList.length - filteredMessageList.length}`);

			// eslint-disable-next-line no-param-reassign
			requestPageResult.messageList = filteredMessageList;

			return requestPageResult;
		}

		/**
		 * @param {Array<MessagesModelState>} messageList
		 * @param {number} [limitDay=30]
		 * @return {Array<MessagesModelState>}
		 */
		filterMessagesByPlanLimitDay(messageList, limitDay = 30)
		{
			const currentEndData = Date.now() - this.getTimeFromDays(limitDay);

			return messageList.filter((message) => {
				const mesTime = DateHelper.cast(message.date)?.getTime();

				return currentEndData <= mesTime;
			});
		}

		/**
		 * @param {number} limitDay
		 * @return {number}
		 */
		getTimeFromDays(limitDay)
		{
			return limitDay * DAY_MILLISECONDS;
		}

		/**
		 * @param {TariffRestrictions} tariffRestrictions
		 */
		updateForceTariffRestrictions(tariffRestrictions)
		{
			return this.store.dispatch(
				'dialoguesModel/updateTariffRestrictions',
				{
					dialogId: `chat${this.chatId}`,
					tariffRestrictions,
					isForceUpdate: true,
				},
			);
		}

		/**
		 * @param {Array<MessagesModelState | RawMessage>} messageList
		 * @returns {Array<MessagesModelState | RawMessage>}
		 */
		addUploadingMessagesToMessageList(messageList)
		{
			/** @type {Map<number, Array<MessagesModelState>>} */
			const uploadingCollection = new Map();
			const uploadingMessageList = this.store.getters['messagesModel/getUploadingMessages'](this.chatId);
			if (!Type.isArrayFilled(uploadingMessageList))
			{
				return messageList;
			}

			for (const uploadingMessage of uploadingMessageList)
			{
				if (!uploadingCollection.has(uploadingMessage.previousId))
				{
					uploadingCollection.set(uploadingMessage.previousId, []);
				}
				uploadingCollection.get(uploadingMessage.previousId).push(uploadingMessage);
			}

			for (const [messageId, uploadingMessages] of uploadingCollection.entries())
			{
				const messageIndex = messageList.findIndex((message) => message.id === messageId);
				if (messageIndex === -1)
				{
					continue;
				}

				if (messageIndex === messageList.length - 1)
				{
					messageList.push(...uploadingMessages);
				}
				else
				{
					messageList.splice(messageIndex + 1, 0, ...uploadingMessages);
				}
			}

			return messageList;
		}

		/**
		 * @param {MessageRepositoryContext} context
		 * @param {MessageRepositoryPage} pushPage
		 * @return {MessageRepositoryContext}
		 */
		#fillContextWithPush(context, pushPage)
		{
			return {
				messageList: uniqBy([...context.messageList, ...pushPage.messageList], 'id'),
				userList: uniqBy([...context.userList, ...pushPage.userList], 'id'),
				fileList: uniqBy([...context.fileList, ...pushPage.fileList], 'id'),
				reactionList: uniqBy([...context.reactionList, ...pushPage.reactionList], 'messageId'),
				additionalMessageList: uniqBy([...context.additionalMessageList, ...pushPage.additionalMessageList], 'id'),
			};
		}
	}

	module.exports = {
		LoadService,
	};
});
