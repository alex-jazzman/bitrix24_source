/**
 * @module im/messenger/provider/services/chat/load
 */
jn.define('im/messenger/provider/services/chat/load', (require, exports, module) => {
	/* global ChatMessengerCommon */
	const { Type } = require('type');
	const { clone } = require('utils/object');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RestManager } = require('im/messenger/lib/rest-manager');
	const { RestMethod, EventType, DialogType, MessageStatus } = require('im/messenger/const');
	const { ChatDataExtractor } = require('im/messenger/provider/services/lib/chat-data-extractor');
	const { PinTailService } = require('im/messenger/provider/services/chat/pin-tail');
	const { MessageService } = require('im/messenger/provider/services/message');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { getLogger } = require('im/messenger/lib/logger');
	const { RecentDataConverter } = require('im/messenger/lib/converter/data/recent');
	const { runAction } = require('im/messenger/lib/rest');
	const { MessageContextCreator } = require('im/messenger/provider/services/lib/message-context-creator');
	const { StickerDataProvider } = require('im/messenger/provider/data');
	const { CallManager } = require('im/messenger/lib/integration/callmobile/call-manager');
	const { Feature } = require('im/messenger/lib/feature');

	const logger = getLogger('dialog--chat-service');

	// The stamp of the registry of finalized open line chats before its first finalization.
	const CHAT_LOAD_STAMP_BEFORE_ANY_FINALIZATION = 0;

	/**
	 * @class LoadService
	 */
	class LoadService
	{
		#runRestAction;

		/**
		 * @param {{ runRestAction?: typeof runAction }} [options]
		 */
		constructor({ runRestAction = runAction } = {})
		{
			/**
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
			this.restManager = new RestManager();
			this.contextCreator = new MessageContextCreator();
			this.pinTailService = new PinTailService();
			this.#runRestAction = runRestAction;
		}

		async loadChatWithMessages(dialogId)
		{
			if (!Type.isStringFilled(dialogId))
			{
				return Promise.reject(new Error('ChatService: loadChatWithMessages: dialogId is not provided'));
			}

			const params = {
				dialogId,
				messageLimit: MessageService.getMessageRequestLimit(),
				ignoreMark: true, // TODO: remove when we support look later to start receiving messages from the flagged one
			};

			const method = this.#isOpenline(dialogId) ? RestMethod.imopenlinesV2ChatLoad : RestMethod.imV2ChatLoad;

			return this.requestChat(method, params);
		}

		/**
		 * An openline chat is loaded through imopenlines: its answer carries the openlines block,
		 * the session entity and the file permission of an operator outside the relations.
		 *
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		#isOpenline(dialogId)
		{
			const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
			const recentItem = this.store.getters['recentModel/getById'](dialogId);

			return dialog?.type === DialogType.lines || recentItem?.chat?.type === DialogType.lines;
		}

		loadChatWithContext(dialogId, messageId)
		{
			const params = {
				dialogId,
				messageId,
				messageLimit: MessageService.getMessageRequestLimit(),
			};

			const method = this.#isOpenline(dialogId)
				? RestMethod.imopenlinesV2ChatLoadInContext
				: RestMethod.imV2ChatLoadInContext
			;

			return this.requestChat(method, params);
		}

		async loadCommentChatWithMessages(dialogId)
		{
			if (!Type.isStringFilled(dialogId))
			{
				return Promise.reject(new Error('ChatService: loadCommentChatWithMessages: dialogId is not provided'));
			}

			const params = {
				dialogId,
				messageLimit: MessageService.getMessageRequestLimit(),
				autoJoin: 'Y',
				createIfNotExists: 'Y',
				ignoreMark: true, // TODO: remove when we support look later to start receiving messages from the flagged one
			};

			return this.requestChat(RestMethod.imV2ChatLoad, params);
		}

		/**
		 * @param {number} postId
		 * @param {PerfPoint} [perfPoint] of the gesture that asked for the thread
		 * @return {Promise<DialogId>}
		 */
		async loadCommentChatWithMessagesByPostId(postId, perfPoint = null)
		{
			if (!Type.isNumber(postId) || postId <= 0)
			{
				logger.error('LoadService.loadCommentChatWithMessagesByPostId: invalid postId', postId);

				return Promise.reject(new Error(`ChatService: loadCommentChatWithMessagesByPostId: invalid postId (${postId})`));
			}

			const params = {
				postId,
				messageLimit: MessageService.getMessageRequestLimit(),
				autoJoin: 'Y',
				createIfNotExists: 'Y',
				ignoreMark: true, // TODO: remove when we support look later to start receiving messages from the flagged one
			};

			await this.requestChat(RestMethod.imV2ChatLoad, params, perfPoint);

			const dialog = this.store.getters['dialoguesModel/getByParentMessageId'](postId);
			if (!dialog)
			{
				// alarm
				return 0;
			}

			return dialog.dialogId;
		}

		/**
		 * @desc rest get member entity
		 * @return {Promise<memberEntities:Array<*>>}
		 */
		loadChatMemberEntitiesList(dialogId)
		{
			if (!Type.isStringFilled(dialogId))
			{
				return Promise.reject(new Error('ChatService: loadChatMemberEntitiesList: dialogId is not provided'));
			}

			return runAction(RestMethod.imV2ChatMemberEntitiesList, {
				data: {
					dialogId,
				},
			})
				.then(
					(response) => {
						if (response?.errors?.length > 0)
						{
							logger.error(`${this.constructor.name}.restMemberEntitiesList.error:`, response.errors);

							return response.errors;
						}
						logger.log(`${this.constructor.name}.restMemberEntitiesList.memberEntities:`, response.memberEntities);

						return response.memberEntities;
					},
				)
				.catch((error) => logger.error(`${this.constructor.name}.restMemberEntitiesList.error:`, error));
		}

		/**
		 * @param {string} actionName
		 * @param {object} params
		 * @param {PerfPoint} [perfPoint] - splits the wait into the answer of the server and the
		 *        write of the models it triggers
		 */
		requestChat(actionName, params, perfPoint = null)
		{
			const titleSnapshot = this.getCopilotTitleSnapshot(params.dialogId);
			const dialogId = titleSnapshot.dialogId;
			let unsubscribe = () => {};

			if (this.store.getters['dialoguesModel/getById'](dialogId)?.type === DialogType.copilot)
			{
				let canApplyAutomaticTitle = this.store.getters['dialoguesModel/copilotModel/canApplyDefaultTitle'](dialogId);
				unsubscribe = this.store.subscribe(({ type, payload }) => {
					if (!['dialoguesModel/copilotModel/update', 'dialoguesModel/copilotModel/add'].includes(type)
						|| payload?.data?.dialogId !== dialogId)
					{
						return;
					}

					const data = payload.data;
					if (payload.actionName === 'updateTitleFlags' && Type.isString(data.confirmedTitle)
						&& (!data.titleIsAutomatic || canApplyAutomaticTitle))
					{
						titleSnapshot.hasTitleTransition = true;
						titleSnapshot.transitionRevision = (titleSnapshot.transitionRevision ?? 0) + 1;
					}
					canApplyAutomaticTitle = this.store.getters['dialoguesModel/copilotModel/canApplyDefaultTitle'](dialogId);
				});
			}

			return this.#loadChatRequest(actionName, params, perfPoint, titleSnapshot).finally(unsubscribe);
		}

		async #loadChatRequest(actionName, params, perfPoint, titleSnapshot)
		{
			let { dialogId } = params;
			// The service registers itself when its extension is loaded, so it may be absent here and come
			// before the answer: every finalization of a registry registered later is after this request.
			const chatLoadStamp = serviceLocator.get('openline-service')?.captureChatLoadStamp()
				?? CHAT_LOAD_STAMP_BEFORE_ANY_FINALIZATION
			;

			logger.log('ChatLoadService.requestChat: request', actionName, params);

			perfPoint?.startPoint('server-load');
			const actionResult = await this.#runRestAction(actionName, { data: params })
				.catch((error) => {
					perfPoint?.endPoint('server-load', { error: error?.message });
					logger.error('ChatLoadService.requestChat.catch:', error);

					throw error;
				})
			;
			perfPoint?.endPoint('server-load');

			logger.log('ChatLoadService.requestChat: response', actionName, params, actionResult);

			// The chat was finalized while the request was pending: the answer must not bring it back.
			const answerChatId = Number(actionResult?.chat?.id);
			const openlineService = serviceLocator.get('openline-service');
			if (openlineService?.isFinalizedAfterChatLoadStamp(answerChatId, chatLoadStamp) === true)
			{
				logger.warn('ChatLoadService.requestChat: the answer of a finalized chat is dropped', params);

				return false;
			}

			perfPoint?.startPoint('update-models');
			const chatId = await this.updateModels(actionResult, titleSnapshot)
				.finally(() => perfPoint?.endPoint('update-models'))
			;

			const { callInfo } = actionResult;
			this.updateCallToken(callInfo.chatId, callInfo.token);

			if (Type.isNil(dialogId))
			{
				dialogId = this.store.getters['dialoguesModel/getByChatId'](chatId).dialogId;
			}

			if (this.isDialogLoadedMarkNeeded(actionName))
			{
				return this.markDialogAsLoaded(dialogId);
			}

			return true;
		}

		async getByDialogId(dialogId)
		{
			if (!Type.isStringFilled(dialogId))
			{
				return Promise.reject(new Error('ChatService: getChatByDialogId: dialogId is not provided'));
			}

			const params = {
				dialogId,
			};

			const actionResult = await runAction(RestMethod.imV2ChatGet, { data: params })
				.catch((error) => {
					logger.error('ChatService.getChatByDialogId.catch:', error);

					throw error;
				})
			;

			const extractor = new ChatDataExtractor(actionResult);
			logger.log('ChatService.getChatByDialogId: response', params, actionResult, extractor);

			return extractor.getMainChat();
		}

		/**
		 * @param {ChatDataExtractor} extractor
		 * @return {Promise<unknown>}
		 */
		updateOpenlineModel(extractor)
		{
			if (!extractor.isOpenlinesChat())
			{
				return Promise.resolve();
			}

			// The chat is loaded on purpose again: the late events of its session are taken from now on.
			serviceLocator.get('openline-service')?.releaseFinalizedChat(extractor.getChatId());

			const openlineItem = extractor.getOpenlinesModelItem();

			return openlineItem
				? this.store.dispatch('dialoguesModel/openlinesModel/set', [openlineItem])
				: Promise.resolve();
		}

		markDialogAsLoaded(dialogId)
		{
			return this.store.dispatch('dialoguesModel/update', {
				dialogId,
				fields: {
					inited: true,
				},
			});
		}

		isDialogLoadedMarkNeeded(actionName)
		{
			return actionName !== RestMethod.imV2ChatShallowLoad;
		}

		/**
		 * @private
		 * @return {number}
		 */
		async updateModels(response, titleSnapshot = null)
		{
			const extractor = new ChatDataExtractor(response);
			if (this.isCopilotDialog(extractor))
			{
				return this.updateModelsCopilot(extractor, titleSnapshot);
			}

			const usersPromise = [
				this.store.dispatch('usersModel/set', extractor.getUsers()),
				this.store.dispatch('usersModel/addShort', extractor.getAdditionalUsers()),
			];
			const copilotData = extractor.getCopilot();
			if (Type.isArrayFilled(copilotData.messages))
			{
				await this.store.dispatch('dialoguesModel/copilotModel/setCollection', {
					dialogId: extractor.getDialogId(),
					...copilotData,
				});
			}
			const dialogList = extractor.getChats();

			void await this.store.dispatch('dialoguesModel/set', dialogList);

			const parentChat = extractor.getParentChat();
			if (Type.isPlainObject(parentChat))
			{
				await this.store.dispatch('dialoguesModel/setShortFormat', [parentChat]);
			}

			const collabPromise = this.store.dispatch('dialoguesModel/collabModel/set', extractor.getCollabInfo());
			const openlinePromise = this.updateOpenlineModel(extractor);

			const filesPromise = this.store.dispatch('filesModel/set', extractor.getFiles());
			const reactionPromise = this.store.dispatch('messagesModel/reactionsModel/set', {
				reactions: extractor.getReactions(),
			});
			const stickersPromise = this.store.dispatch('stickerPackModel/addStickers', {
				stickers: extractor.getStickers(),
			});

			const stickerDataProvider = new StickerDataProvider();
			const removeDeletedStickersPromise = stickerDataProvider.removeDeletedStickers([
				...extractor.getMessages(),
				...extractor.getMessagesToStore(),
			], extractor.getStickers());

			const commentPromise = this.updateCommentModel(extractor);

			const messages = await this.contextCreator
				.createMessageDoublyLinkedListForDialog(extractor.getMainChat(), extractor.getMessages())
			;
			const messagesWithUploadingMessages = this.addUploadingMessagesToMessageList(messages);
			const sendingMessages = this.addSendingMessagesToMessageList(messagesWithUploadingMessages);

			const messagesPromise = [
				this.store.dispatch('messagesModel/store', extractor.getMessagesToStore()),
				this.store.dispatch('messagesModel/setChatCollection', {
					messages: sendingMessages,
					clearCollection: true,
				}),
				...this.getPinPromises(extractor),
			];

			await Promise.all([
				usersPromise,
				filesPromise,
				reactionPromise,
				commentPromise,
				collabPromise,
				openlinePromise,
				stickersPromise,
				removeDeletedStickersPromise,
			]);

			await Promise.all(messagesPromise);
			await this.updateRecentMessageStatus(extractor);

			// deliberately not awaited: the rest of a truncated pin block is read in the background
			this.pinTailService.readIncompleteBlocks(extractor);

			return extractor.getChatId();
		}

		/**
		 * The loaded messages carry their read state, so the row of the chat list takes from them the status of its
		 * last message and of its own message (a collab row). A load in context without these messages changes
		 * nothing, and no row is created. A failure here must not fail the load of the chat.
		 *
		 * @param {ChatDataExtractor} extractor
		 * @return {Promise<void>}
		 */
		async updateRecentMessageStatus(extractor)
		{
			try
			{
				const dialogId = extractor.getDialogId();
				const recentItem = this.store.getters['recentModel/getById'](dialogId);
				if (!recentItem)
				{
					return;
				}

				const rowMessageIds = new Set(
					[recentItem.message?.id, recentItem.ownMessage?.id]
						.map(Number)
						.filter((id) => id > 0),
				);
				if (rowMessageIds.size === 0)
				{
					return;
				}

				const facts = extractor.getMessages()
					.filter((message) => rowMessageIds.has(Number(message?.id)))
					.map((message) => ({
						id: dialogId,
						messageId: Number(message.id),
						status: message.viewedByOthers === true ? MessageStatus.delivered : MessageStatus.received,
					}))
				;
				if (facts.length === 0)
				{
					return;
				}

				await this.store.dispatch('recentModel/updateMessageStatus', facts);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.updateRecentMessageStatus.error:`, error);
			}
		}

		/**
		 * Both kinds of marks come from the same answer and are stored apart: the pins key keeps its
		 * meaning of the shared set only (CONTRACT-DTO-02). Beside every set goes the completeness of
		 * its block: the answer is capped by the controller limit, so in a chat over the pin ceiling
		 * it arrives truncated, and until the rest is read the set must not be numbered.
		 *
		 * @param {ChatDataExtractor} extractor
		 * @return {Array<Promise>}
		 */
		getPinPromises(extractor)
		{
			const chatId = extractor.getChatId();

			const pinPromises = [
				this.store.dispatch('messagesModel/pinModel/setChatCollection', {
					pins: extractor.getPins(),
					messages: extractor.getPinnedMessages(),
				}),
				this.store.dispatch('messagesModel/pinModel/setHasNextPage', {
					chatId,
					hasNextPage: extractor.hasNextPinsPage(),
				}),
			];

			// boundary of the personal pin switch (CONTRACT-FEAT-01): with the flag down the personal
			// set is not filled from the chat load answer at all
			if (!Feature.isPersonalPinAvailable)
			{
				return pinPromises;
			}

			// An empty block empties the set of the chat, so an answer that carries no block at all
			// (a server older than the client) must not reach the model: it says nothing about the
			// marks of the chat, and neither the set raised from the local base nor its completeness
			// may be overwritten by such an answer.
			const personalPromises = extractor.hasPersonalPinsBlock()
				? [
					this.store.dispatch('messagesModel/personalPinModel/setChatCollection', {
						chatId,
						pins: extractor.getPersonalPins(),
						messages: extractor.getPersonalPinnedMessages(),
						// the writer of the local base takes rows off only by a set that covered the
						// whole chat, so completeness goes with the set and not after it
						hasNextPage: extractor.hasNextPersonalPinsPage(),
					}),
					this.store.dispatch('messagesModel/personalPinModel/setHasNextPage', {
						chatId,
						hasNextPage: extractor.hasNextPersonalPinsPage(),
					}),
				]
				: []
			;

			return [
				...pinPromises,
				...personalPromises,
			];
		}

		/**
		 * @private
		 * @param {ChatDataExtractor} extractor
		 */
		async updateCommentModel(extractor)
		{
			const dialogData = extractor.getMainChat();
			const isComment = dialogData.type === DialogType.comment;
			if (!isComment)
			{
				return this.store.dispatch('commentModel/setComments', extractor.getCommentInfo());
			}

			const { parentMessageId: postId, dialogId, chatId } = dialogData;
			if (!Type.isNumber(postId) || postId <= 0)
			{
				logger.warn('LoadService.updateCommentModel: parentMessageId is missing on comment dialog', dialogData);

				return;
			}

			const commentInfo = this.store.getters['commentModel/getByMessageId'](postId);
			const messageModel = this.store.getters['messagesModel/getById'](postId);
			const currentUserId = serviceLocator.get('core').getUserId();

			return this.store.dispatch('commentModel/updateComment', {
				messageId: postId,
				dialogId,
				chatId,
				isUserSubscribed: commentInfo?.isUserSubscribed ?? Number(messageModel?.authorId) === Number(currentUserId),
			});
		}

		/**
		 * @private
		 */
		async updateModelsCopilot(extractor, titleSnapshot = null)
		{
			const usersPromise = [
				this.store.dispatch('usersModel/set', extractor.getUsers()),
				this.store.dispatch('usersModel/addShort', extractor.getAdditionalUsers()),
			];
			const dialogData = { ...extractor.getMainChat(), tariffRestrictions: extractor.getTariffRestrictions() };
			const copilotData = { dialogId: extractor.getDialogId(), ...extractor.getCopilot() };
			await this.resolveCopilotTitleTuple(dialogData, copilotData, titleSnapshot);
			// copilot data must be committed before dialoguesModel/set:
			// its update mutation redraws the dialog header, which reads copilotModel
			await this.store.dispatch('dialoguesModel/copilotModel/setCollection', copilotData);

			void await this.store.dispatch('dialoguesModel/set', dialogData);
			this.setRecent(extractor, dialogData).catch((err) => logger.log('LoadService.updateModels.setRecent error', err));

			const parentChat = extractor.getParentChat();
			if (Type.isPlainObject(parentChat) && parentChat.type === DialogType.collab)
			{
				await this.store.dispatch('dialoguesModel/setShortFormat', [parentChat]);
				await this.store.dispatch('dialoguesModel/collabModel/set', extractor.getCollabInfo());
			}

			const filesPromise = this.store.dispatch('filesModel/set', extractor.getFiles());
			const reactionPromise = this.store.dispatch('messagesModel/reactionsModel/set', {
				reactions: extractor.getReactions(),
			});

			const messages = await this.contextCreator
				.createMessageDoublyLinkedListForDialog(extractor.getMainChat(), extractor.getMessages())
			;
			const messagesWithUploadingMessages = this.addUploadingMessagesToMessageList(messages);
			const sendingMessages = this.addSendingMessagesToMessageList(messagesWithUploadingMessages);

			const messagesPromise = [
				this.store.dispatch('messagesModel/store', extractor.getMessagesToStore()),
				this.store.dispatch('messagesModel/setChatCollection', {
					messages: sendingMessages,
					clearCollection: true,
				}),
				...this.getPinPromises(extractor),
			];

			await Promise.all([
				usersPromise,
				filesPromise,
				reactionPromise,
			]);

			await Promise.all(messagesPromise);

			await this.updateCounters([dialogData]);

			// deliberately not awaited: the rest of a truncated pin block is read in the background
			this.pinTailService.readIncompleteBlocks(extractor);

			return extractor.getChatId();
		}

		getCopilotTitleSnapshot(dialogId)
		{
			const chat = this.store.getters['dialoguesModel/copilotModel/getByDialogId'](dialogId)
				?.chats?.find((item) => item.dialogId === dialogId)
			;

			return {
				dialogId,
				title: this.store.getters['dialoguesModel/getById'](dialogId)?.name,
				titleIsCustom: chat?.titleIsCustom,
				titleIsDefault: chat?.titleIsDefault,
			};
		}

		async resolveCopilotTitleTuple(dialogData, copilotData, snapshot)
		{
			if (!snapshot || snapshot.dialogId !== dialogData.dialogId)
			{
				return;
			}
			const current = this.getCopilotTitleSnapshot(dialogData.dialogId);
			const confirmedReturnToSnapshot = snapshot.hasTitleTransition && current.title === snapshot.title;
			if (!Type.isString(current.title) || (!confirmedReturnToSnapshot
				&& (current.title === snapshot.title || current.title === dialogData.name)))
			{
				return;
			}
			const serverName = dialogData.name;
			const serverFlags = Type.isArray(copilotData.chats)
				? copilotData.chats.find((chat) => chat.dialogId === dialogData.dialogId) : null;
			const applyFlags = (flags) => {
				if (!Type.isBoolean(flags?.titleIsCustom) || !Type.isBoolean(flags?.titleIsDefault))
				{
					return;
				}
				const chats = Type.isArray(copilotData.chats) ? copilotData.chats : [];
				const hasChat = chats.some((chat) => chat.dialogId === dialogData.dialogId);
				const titleFlags = {
					titleIsCustom: flags.titleIsCustom,
					titleIsDefault: flags.titleIsDefault,
				};
				copilotData.chats = hasChat
					? chats.map((chat) => chat.dialogId === dialogData.dialogId ? { ...chat, ...titleFlags } : chat)
					: [...chats, { dialogId: dialogData.dialogId, ...titleFlags }];
			};

			if (confirmedReturnToSnapshot || dialogData.name === snapshot.title)
			{
				dialogData.name = current.title;
				applyFlags(current);

				return;
			}

			const readRevision = snapshot.transitionRevision ?? 0;
			const preserveNewerTitle = () => {
				const latest = this.getCopilotTitleSnapshot(dialogData.dialogId);
				if (latest.dialogId !== dialogData.dialogId || !Type.isString(latest.title)
					|| !Type.isBoolean(latest.titleIsCustom) || !Type.isBoolean(latest.titleIsDefault)
					|| ((snapshot.transitionRevision ?? 0) === readRevision
					&& latest.title === current.title && latest.titleIsCustom === current.titleIsCustom
					&& latest.titleIsDefault === current.titleIsDefault))
				{
					return false;
				}
				dialogData.name = latest.title;
				applyFlags(latest);

				return true;
			};
			try
			{
				const response = await this.#runRestAction(RestMethod.imV2ChatGet, {
					data: { dialogId: dialogData.dialogId },
				});
				if (preserveNewerTitle())
				{
					return;
				}
				const fresh = new ChatDataExtractor(response);
				const freshChat = fresh.getMainChat();
				if (freshChat?.dialogId === dialogData.dialogId && Type.isStringFilled(freshChat.name)
					&& freshChat.name !== snapshot.title)
				{
					const freshChats = fresh.getCopilot()?.chats;
					const freshFlags = Type.isArray(freshChats)
						? freshChats.find((chat) => chat.dialogId === dialogData.dialogId) : null;
					const resolvedFlags = freshFlags ?? (freshChat.name === serverName ? serverFlags : null);
					if (Type.isBoolean(resolvedFlags?.titleIsCustom)
						&& Type.isBoolean(resolvedFlags?.titleIsDefault))
					{
						dialogData.name = freshChat.name;
						applyFlags(resolvedFlags);

						return;
					}
				}
			}
			catch (error)
			{
				logger.error('ChatLoadService.resolveCopilotTitleTuple: authoritative read failed', error);
			}

			if (preserveNewerTitle())
			{
				return;
			}
			dialogData.name = current.title;
			applyFlags(current);
		}

		/**
		 * @desc check is copilot dialog
		 * @param {ChatDataExtractor} extractor
		 * @return {Boolean}
		 */
		isCopilotDialog(extractor)
		{
			const dialogData = extractor.getMainChat();

			return dialogData.type === DialogType.copilot;
		}

		/**
		 * @desc Set recent item by extract data response
		 * @param {ChatDataExtractor} extractor
		 * @return {Promise}
		 */
		setRecent(extractor, chat = extractor.getMainChat())
		{
			const messages = clone(extractor.getMessages());
			const message = messages[messages.length - 1];
			if (Type.isNil(message))
			{
				return Promise.resolve(false);
			}

			message.text = ChatMessengerCommon.purifyText(
				message.text || '',
				message.params,
			);
			message.senderId = message.author_id;

			const userId = message.author_id || message.authorId;
			const userData = extractor.getUsers().filter((user) => user.id === userId);

			const recentItem = RecentDataConverter.fromPushToModel({
				id: extractor.getDialogId(),
				chat,
				user: userData,
				message,
				counter: 0,
				liked: false,
			});

			return this.store.dispatch('recentModel/set', [recentItem]);
		}

		/**
		 *
		 * @param {Array<object>} rawDialogModelList
		 * @return {Array<object>}
		 */
		prepareDialogues(rawDialogModelList)
		{
			return rawDialogModelList.map((rawDialogModel) => {
				if (!(rawDialogModel.last_id || rawDialogModel.lastId) || !rawDialogModel.counter)
				{
					return rawDialogModel;
				}

				const dialogId = rawDialogModel.dialog_id ?? rawDialogModel.dialogId;
				const localDialogModel = this.store.getters['dialoguesModel/getById'](dialogId);
				if (!localDialogModel)
				{
					return rawDialogModel;
				}

				const lastReadId = rawDialogModel.last_id ?? rawDialogModel.lastId;
				if (localDialogModel.lastReadId >= lastReadId)
				{
					rawDialogModel.last_id = localDialogModel.lastReadId;
					rawDialogModel.counter = localDialogModel.counter;
				}

				return rawDialogModel;
			});
		}

		/**
		 * @param {Array<Partial<DialoguesModelState>>} dialogues
		 */
		async updateCounters(dialogues)
		{
			const dialoguesWithCounter = dialogues
				.filter((rawDialog) => Type.isNumber(rawDialog.counter))
			;

			const recentList = [];
			for (const dialog of dialoguesWithCounter)
			{
				const recentItem = this.store.getters['recentModel/getById'](dialog.dialogId);
				if (!recentItem || recentItem.counter === dialog.counter)
				{
					continue;
				}

				recentList.push({
					...recentItem,
					counter: dialog.counter,
				});
			}

			if (recentList.length === 0)
			{
				logger.log('ChatLoadService: there are no recent elements to update');

				return;
			}

			logger.warn('ChatLoadService: recent list to update with new counters', recentList);

			await this.store.dispatch('recentModel/update', recentList);

			MessengerEmitter.emit(EventType.messenger.renderRecent);

			serviceLocator.get('tab-counters').updateDelayed();
		}

		/**
		 * @param {number} chatId
		 * @param {string} token
		 */
		updateCallToken(chatId, token)
		{
			return CallManager.getInstance().updateCallToken(chatId, token);
		}

		/**
		 * @param {Array<RawMessage>} messageList
		 * @returns {Array<MessagesModelState | RawMessage>}
		 */
		addUploadingMessagesToMessageList(messageList)
		{
			if (!Type.isArrayFilled(messageList))
			{
				return messageList;
			}

			const chatId = messageList[0].chat_id;
			/** @type {Map<number, Array<MessagesModelState>>} */
			const uploadingCollection = new Map();
			const uploadingMessageList = this.store.getters['messagesModel/getUploadingMessages'](chatId);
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
		 * @param {Array<RawMessage>} messageList
		 * @returns {Array<MessagesModelState | RawMessage>}
		 */
		addSendingMessagesToMessageList(messageList)
		{
			if (!Type.isArrayFilled(messageList))
			{
				return messageList;
			}

			const chatId = messageList[0].chat_id;
			const sendingMessageList = this.store.getters['messagesModel/getSendingMessages'](chatId);
			if (!Type.isArrayFilled(sendingMessageList))
			{
				return messageList;
			}

			const updatedSendingMessageList = sendingMessageList.map((message, index, array) => ({
				...message,
				date: new Date(Date.now() - array.length),
			}));

			messageList.push(...updatedSendingMessageList);

			return messageList;
		}
	}

	module.exports = {
		LoadService,
	};
});
