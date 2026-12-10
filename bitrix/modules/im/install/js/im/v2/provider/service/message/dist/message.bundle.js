/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_lib_rest, im_v2_lib_user, im_v2_lib_logger, im_v2_const, im_v2_lib_copilot, im_v2_lib_analytics, im_v2_lib_feature, im_v2_lib_notifier, main_core, main_core_events, im_v2_lib_utils, im_v2_lib_permission, im_v2_lib_channel) {
	'use strict';

	class LoadService {
		static MESSAGE_REQUEST_LIMIT = 25;
		#store;
		#chatId;
		#userManager;
		#preparedHistoryMessages = [];
		#preparedUnreadMessages = [];
		#isLoading = false;
		constructor(chatId) {
			this.#store = im_v2_application_core.Core.getStore();
			this.#userManager = new im_v2_lib_user.UserManager();
			this.#chatId = chatId;
		}
		async loadUnread() {
			if (this.#isLoading || !this.#getDialog().hasNextPage) {
				return Promise.resolve(false);
			}
			im_v2_lib_logger.Logger.warn('MessageService: loadUnread');
			const lastUnreadMessageId = this.#store.getters['messages/getLastId'](this.#chatId);
			if (!lastUnreadMessageId) {
				im_v2_lib_logger.Logger.warn('MessageService: no lastUnreadMessageId, cant load unread');
				return Promise.resolve(false);
			}
			this.#isLoading = true;
			const query = {
				chatId: this.#chatId,
				filter: {
					lastId: lastUnreadMessageId
				},
				order: {
					id: 'ASC'
				},
				limit: LoadService.MESSAGE_REQUEST_LIMIT
			};
			const result = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageTail, {
				data: query
			}).catch(error => {
				console.error('MessageService: loadUnread error:', error);
				this.#isLoading = false;
			});
			im_v2_lib_logger.Logger.warn('MessageService: loadUnread result', result);
			this.#preparedUnreadMessages = result.messages;
			const rawData = {
				...result,
				tariffRestrictions: this.#prepareTariffRestrictions(result.tariffRestrictions)
			};
			await this.#updateModels(rawData);
			this.#isLoading = false;
			return Promise.resolve();
		}
		async loadHistory() {
			if (this.#isLoading || !this.#getDialog().hasPrevPage) {
				return Promise.resolve(false);
			}
			im_v2_lib_logger.Logger.warn('MessageService: loadHistory');
			const lastHistoryMessageId = this.#store.getters['messages/getFirstId'](this.#chatId);
			if (!lastHistoryMessageId) {
				im_v2_lib_logger.Logger.warn('MessageService: no lastHistoryMessageId, cant load unread');
				return Promise.resolve();
			}
			this.#isLoading = true;
			const query = {
				chatId: this.#chatId,
				filter: {
					lastId: lastHistoryMessageId
				},
				order: {
					id: 'DESC'
				},
				limit: LoadService.MESSAGE_REQUEST_LIMIT
			};
			const result = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageTail, {
				data: query
			}).catch(error => {
				console.error('MessageService: loadHistory error:', error);
				this.#isLoading = false;
			});
			im_v2_lib_logger.Logger.warn('MessageService: loadHistory result', result);
			this.#preparedHistoryMessages = result.messages;
			const hasPrevPage = result.hasNextPage;
			const rawData = {
				...result,
				hasPrevPage,
				hasNextPage: null
			};
			await this.#updateModels(rawData);
			this.#isLoading = false;
			return Promise.resolve();
		}
		hasPreparedHistoryMessages() {
			return this.#preparedHistoryMessages.length > 0;
		}
		drawPreparedHistoryMessages() {
			if (!this.hasPreparedHistoryMessages()) {
				return Promise.resolve();
			}
			return this.#store.dispatch('messages/setChatCollection', {
				messages: this.#preparedHistoryMessages
			}).then(() => {
				this.#preparedHistoryMessages = [];
				return true;
			});
		}
		hasPreparedUnreadMessages() {
			return this.#preparedUnreadMessages.length > 0;
		}
		drawPreparedUnreadMessages() {
			if (!this.hasPreparedUnreadMessages()) {
				return Promise.resolve();
			}
			return this.#store.dispatch('messages/setChatCollection', {
				messages: this.#preparedUnreadMessages
			}).then(() => {
				this.#preparedUnreadMessages = [];
				return true;
			});
		}

		// messages loaded but not drawn yet are gone from the server, drawing them would resurrect them;
		// a message that arrived above the border of the cleanup is still there and keeps its place
		clearPreparedMessages(lastId) {
			this.#preparedHistoryMessages = this.#keepMessagesAboveBorder(this.#preparedHistoryMessages, lastId);
			this.#preparedUnreadMessages = this.#keepMessagesAboveBorder(this.#preparedUnreadMessages, lastId);
		}

		// an absent or zero border means the whole history is gone, the way the models read it
		#keepMessagesAboveBorder(messages, lastId) {
			const isBorderKnown = lastId > 0;
			if (!isBorderKnown) {
				return [];
			}
			return messages.filter(message => message.id > lastId);
		}
		async loadFirstPage() {
			im_v2_lib_logger.Logger.warn('MessageService: loadFirstPage for: ', this.#chatId);
			this.#isLoading = true;
			const payload = {
				data: {
					chatId: this.#chatId,
					limit: LoadService.MESSAGE_REQUEST_LIMIT,
					order: {
						id: 'ASC'
					}
				}
			};
			const restResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageTail, payload).catch(([error]) => {
				console.error('MessageService: loadFirstPage error:', error);
				this.#isLoading = false;
				throw error;
			});
			im_v2_lib_logger.Logger.warn('MessageService: loadFirstPage result', restResult);
			await this.#handleLoadedMessages(restResult);
			await this.#store.dispatch('chats/update', {
				dialogId: this.#getDialog().dialogId,
				fields: {
					hasPrevPage: false,
					hasNextPage: restResult.hasNextPage
				}
			});
			this.#isLoading = false;
		}
		loadContext(messageId) {
			const query = {
				[im_v2_const.RestMethod.imV2ChatMessageGetContext]: {
					id: messageId,
					range: LoadService.MESSAGE_REQUEST_LIMIT
				},
				[im_v2_const.RestMethod.imV2ChatMessageRead]: {
					chatId: this.#chatId,
					ids: [messageId]
				}
			};
			im_v2_lib_logger.Logger.warn('MessageService: loadContext for: ', messageId);
			this.#isLoading = true;
			return im_v2_lib_rest.callBatch(query).then(data => {
				im_v2_lib_logger.Logger.warn('MessageService: loadContext result', data);
				return this.#handleLoadedMessages(data[im_v2_const.RestMethod.imV2ChatMessageGetContext]);
			}).catch(error => {
				this.#sendAnalytics(error);
				console.error('MessageService: loadContext error:', error);

				// The history window of the tariff has an answer of its own - the upsell of that window.
				// Every other refusal leaves the list where it was, and that is said on screen.
				if (error.code === im_v2_const.ErrorCode.message.accessDeniedByTariff) {
					const {
						dialogId
					} = this.#getDialog();
					im_v2_lib_analytics.Analytics.getInstance().historyLimit.onGoToContextLimitExceeded({
						dialogId
					});
					im_v2_lib_feature.TariffManager.chatHistory.openFeatureSlider();
					return;
				}
				im_v2_lib_notifier.Notifier.message.handleLoadContextError(error);
			}).finally(() => {
				this.#isLoading = false;
			});
		}
		async loadContextByChatId(chatId) {
			const queryParams = {
				data: {
					commentChatId: chatId
				}
			};
			const result = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageGetContext, queryParams).catch(([error]) => {
				console.error('MessageService: loadContextByChatId error:', error);
				throw error;
			});
			const commentInfo = result.commentInfo;
			const targetCommentInfo = commentInfo.find(item => {
				return item.chatId === chatId;
			});
			const targetMessageId = targetCommentInfo?.messageId;
			im_v2_lib_logger.Logger.warn('MessageService: loadContextByChatId result', result);
			void this.#handleLoadedMessages(result);
			return targetMessageId;
		}
		reloadMessageList() {
			im_v2_lib_logger.Logger.warn('MessageService: loadChatOnExit for: ', this.#chatId);
			let targetMessageId = 0;
			if (this.#getDialog().chatId <= 0) {
				return;
			}
			if (this.#getDialog().markedId) {
				targetMessageId = this.#getDialog().markedId;
			} else if (this.#getDialog().savedPositionMessageId) {
				targetMessageId = this.#getDialog().savedPositionMessageId;
			}
			const wasInitedBefore = this.#getDialog().inited;
			this.#setDialogInited(false);
			if (targetMessageId) {
				void this.loadContext(targetMessageId).finally(() => {
					this.#setDialogInited(true, wasInitedBefore);
				});
			}
			void this.loadInitialMessages().finally(() => {
				this.#setDialogInited(true, wasInitedBefore);
			});
		}
		async loadInitialMessages() {
			im_v2_lib_logger.Logger.warn('MessageService: loadInitialMessages for: ', this.#chatId);
			this.#isLoading = true;
			const payload = {
				data: {
					chatId: this.#chatId,
					limit: LoadService.MESSAGE_REQUEST_LIMIT
				}
			};
			const restResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageList, payload).catch(([error]) => {
				console.error('MessageService: loadInitialMessages error:', error);
				this.#isLoading = false;
				throw error;
			});
			im_v2_lib_logger.Logger.warn('MessageService: loadInitialMessages result', restResult);
			restResult.messages = this.#prepareInitialMessages(restResult.messages);
			await this.#handleLoadedMessages(restResult);
			this.#isLoading = false;
			return Promise.resolve();
		}
		#prepareInitialMessages(rawMessages) {
			if (rawMessages.length === 0) {
				return rawMessages;
			}
			const lastMessageId = this.#getDialog().lastMessageId;
			const newMaxId = Math.max(...rawMessages.map(message => message.id));
			if (newMaxId >= lastMessageId) {
				return rawMessages;
			}
			const messagesCollection = this.#store.getters['messages/getByChatId'](this.#chatId);
			const additionalMessages = messagesCollection.filter(message => {
				return message.id > newMaxId;
			});
			im_v2_lib_logger.Logger.warn('MessageService: loadInitialMessages: local id is higher than server one', additionalMessages);
			return [...rawMessages, ...additionalMessages];
		}
		isLoading() {
			return this.#isLoading;
		}
		#handleLoadedMessages(restResult) {
			const {
				messages
			} = restResult;
			const messagesPromise = this.#store.dispatch('messages/setChatCollection', {
				messages,
				clearCollection: true
			});
			const updateModelsPromise = this.#updateModels(restResult);
			return Promise.all([messagesPromise, updateModelsPromise]);
		}
		#updateModels(rawData) {
			const {
				files,
				users,
				usersShort,
				reactions,
				hasPrevPage,
				hasNextPage,
				additionalMessages,
				commentInfo,
				copilot,
				tariffRestrictions,
				stickers,
				messages
			} = rawData;
			const dialogPromise = this.#store.dispatch('chats/update', {
				dialogId: this.#getDialog().dialogId,
				fields: {
					hasPrevPage,
					hasNextPage,
					tariffRestrictions
				}
			});
			const usersPromise = Promise.all([this.#userManager.setUsersToModel(users), this.#userManager.addUsersToModel(usersShort)]);
			const filesPromise = this.#store.dispatch('files/set', files);
			const reactionsPromise = this.#store.dispatch('messages/reactions/set', reactions);
			const additionalMessagesPromise = this.#store.dispatch('messages/store', additionalMessages);
			const commentInfoPromise = this.#store.dispatch('messages/comments/set', commentInfo);
			const copilotManager = new im_v2_lib_copilot.CopilotManager();
			const copilotPromise = copilotManager.handleChatLoadResponse(copilot);
			const stickersPromise = Promise.all([this.#store.dispatch('stickers/messages/set', this.#getStickerMessages(rawData)), this.#store.dispatch('stickers/set', stickers)]);
			const builderPromise = this.#store.dispatch('messages/builder/set', messages);
			return Promise.all([dialogPromise, filesPromise, usersPromise, reactionsPromise, additionalMessagesPromise, commentInfoPromise, copilotPromise, stickersPromise, builderPromise]);
		}
		#setDialogInited(flag, wasInitedBefore = true) {
			const fields = {
				inited: flag,
				loading: !flag
			};
			if (flag === true && !wasInitedBefore) {
				delete fields.inited;
			}
			this.#store.dispatch('chats/update', {
				dialogId: this.#getDialog().dialogId,
				fields
			});
		}
		#prepareTariffRestrictions(restrictions) {
			const dialogId = this.#getDialog().dialogId;
			const chat = this.#store.getters['chats/get'](dialogId);
			if (!chat) {
				return restrictions;
			}
			const {
				tariffRestrictions: {
					isHistoryLimitExceeded
				}
			} = chat;
			if (isHistoryLimitExceeded === true) {
				return {
					...restrictions,
					isHistoryLimitExceeded: true
				};
			}
			return restrictions;
		}
		#getDialog() {
			return this.#store.getters['chats/getByChatId'](this.#chatId);
		}
		#sendAnalytics(error) {
			if (error.code !== im_v2_const.ErrorCode.message.notFound) {
				return;
			}
			const chat = this.#getDialog();
			const dialogId = chat.dialogId;
			im_v2_lib_analytics.Analytics.getInstance().messageDelete.onNotFoundNotification({
				dialogId
			});
		}
		#getStickerMessages(rawData) {
			const stickerMessages = [];
			rawData.messages.forEach(message => {
				const isSticker = Boolean(message.params.STICKER_PARAMS);
				if (!isSticker) {
					return;
				}
				stickerMessages.push({
					messageId: message.id,
					...message.params.STICKER_PARAMS
				});
			});
			return stickerMessages;
		}
	}

	// A page is asked for at the ceiling the server accepts (BaseController::MAX_LIMIT); a larger value
	// is silently replaced by the default of 50 and would only make the chain longer.
	const TAIL_PAGE_LIMIT = 200;
	// The chain is bounded: a chat that gathered more than this many pages of pins is read no further,
	// and the set stays marked as truncated instead of the reading running beside the chat unbounded.
	const TAIL_MAX_PAGES = 10;

	// One chain per chat and never two: the panel asks for the rest of the set while the reading of the
	// chat load may still be running, and a second chain would walk the same pages over again. The
	// service is made anew by every caller, so the chats being read are kept beside the instances.
	const chatsBeingRead = new Set();
	class PinService {
		#store;
		#restClient;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		pinMessage(chatId, messageId) {
			im_v2_lib_logger.Logger.warn(`Dialog: PinManager: pin message ${messageId}`);
			const payload = {
				chatId,
				messageId
			};
			void this.#store.dispatch('messages/pin/add', payload);
			return this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatMessagePin, {
				id: messageId
			}).then(() => true).catch(result => {
				this.#handlePinError(chatId, messageId, result);
				return false;
			});
		}
		unpinMessage(chatId, messageId) {
			im_v2_lib_logger.Logger.warn(`Dialog: PinManager: unpin message ${messageId}`);
			const payload = {
				chatId,
				messageId
			};
			void this.#store.dispatch('messages/pin/delete', payload);
			return this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatMessageUnpin, {
				id: messageId
			}).then(() => true).catch(() => {
				this.#handleUnpinError(chatId, messageId);
				return false;
			});
		}

		/**
		 * Only common pins are read this way. A personal set always arrives whole: its ceiling is twenty
		 * marks per chat against the fifty a block carries, so the server never raises the flag of a next
		 * page over it.
		 */
		loadPinsTail(chatId, dialogId, lastMessageId) {
			return this.#runTail(chatId, dialogId, lastMessageId);
		}

		/**
		 * The rest of a set the first reading did not reach the end of. The reading belongs to the chat on
		 * screen and stops the moment another one is opened, so a set left truncated that way is read to
		 * the end from the two surfaces that need the whole of it: the chat being shown and the panel of
		 * its pins being opened.
		 */
		resumePinsTail(chatId, dialogId) {
			if (this.#isPinsSetComplete(chatId)) {
				return Promise.resolve();
			}
			return this.#runTail(chatId, dialogId, this.#lastReadPinId(chatId));
		}
		#runTail(chatId, dialogId, lastMessageId) {
			if (chatsBeingRead.has(chatId)) {
				return Promise.resolve();
			}
			chatsBeingRead.add(chatId);
			return this.#readTail(chatId, dialogId, lastMessageId).finally(() => {
				chatsBeingRead.delete(chatId);
			});
		}

		/**
		 * The reading stops at the cursor, at the bound of pages, or with the chat. Only the last page of
		 * the set clears the flag of completeness; every other way out leaves it standing, so a set that
		 * was not read to the end stays truncated and the surfaces over it count nothing.
		 */
		async #readTail(chatId, dialogId, lastMessageId) {
			im_v2_lib_logger.Logger.warn(`MessageService: PinService: read pins tail of ${dialogId}`);
			let cursor = lastMessageId;
			let pagesRead = 0;
			while (cursor > 0) {
				// Asked before the request and not after it: the reading belongs to the chat on screen, so
				// another chat opened by now takes the next page off the wire altogether.
				if (!this.#isChatOpened(dialogId)) {
					this.#logStopByChat(dialogId);
					return;
				}

				// Sequential paging: a request is cursored by the last record of the previous answer.
				// eslint-disable-next-line no-await-in-loop
				const page = await this.#readTailPage(dialogId, cursor);
				if (!page) {
					return;
				}

				// The chat was left while the request was in flight: a page that belongs to a chat nobody
				// is looking at is dropped whole, and neither its records nor its messages, users and files
				// reach the store.
				if (!this.#isChatOpened(dialogId)) {
					this.#logStopByChat(dialogId);
					return;
				}
				const records = page.pins ?? [];
				this.#storeAdditionalData(page);
				// The whole page lands in one write: a record at a time searches the growing collection
				// once per record, which costs the square of the set.
				void this.#store.dispatch('messages/pin/addMany', {
					chatId,
					messageIds: records.map(pin => pin.messageId)
				});
				pagesRead++;

				// The last page of the set: this is the one and only way out that makes the set whole.
				if (page.hasNextPage !== true) {
					void this.#store.dispatch('messages/pin/setPinsPaging', {
						chatId,
						hasNextPage: false
					});
					return;
				}
				const nextCursor = records[records.length - 1]?.messageId ?? null;
				// An answer that did not move the cursor would be asked for again, so the reading stops -
				// and the set stays marked as truncated, because it is.
				if (nextCursor === null || nextCursor >= cursor) {
					im_v2_lib_logger.Logger.warn(`MessageService: PinService: pins tail of ${dialogId} stopped at ${cursor} - the answer` + ' did not move the cursor, the set stays truncated');
					return;
				}
				if (pagesRead >= TAIL_MAX_PAGES) {
					im_v2_lib_logger.Logger.warn(`MessageService: PinService: pins tail of ${dialogId} stopped at the bound of` + ` ${TAIL_MAX_PAGES} pages, the set stays truncated`);
					return;
				}
				cursor = nextCursor;
			}
		}
		#logStopByChat(dialogId) {
			im_v2_lib_logger.Logger.warn(`MessageService: PinService: ${dialogId} is not the chat on screen, pins tail stopped, the` + ' set stays truncated until the chat is shown again or the panel of its pins is opened');
		}
		#readTailPage(dialogId, lastMessageId) {
			// The search of the list is local, so paging goes without a search filter.
			const query = {
				dialogId,
				filter: {
					lastId: lastMessageId
				},
				order: {
					id: 'DESC'
				},
				limit: TAIL_PAGE_LIMIT
			};
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatPinTail, {
				data: query
			}).catch(error => {
				console.error('MessageService: PinService: error reading pins tail', error);
				return null;
			});
		}

		// The reading is nothing the user waits for, so it belongs only to the chat that is on screen.
		#isChatOpened(dialogId) {
			return this.#store.getters['application/isChatOpen'](dialogId);
		}
		#isPinsSetComplete(chatId) {
			return this.#store.getters['messages/pin/isPinsSetComplete'](chatId);
		}

		// The collection keeps the order of the server (messageId DESC), so the record to go on from is
		// the last one of it.
		#lastReadPinId(chatId) {
			const pinned = this.#store.getters['messages/pin/getPinned'](chatId);
			return pinned[pinned.length - 1]?.id ?? null;
		}
		#storeAdditionalData(page) {
			void this.#store.dispatch('messages/store', page.additionalMessages ?? []);
			void this.#store.dispatch('users/set', page.users ?? []);
			void this.#store.dispatch('files/set', page.files ?? []);
		}
		#handlePinError(chatId, messageId, result) {
			void this.#store.dispatch('messages/pin/delete', {
				chatId,
				messageId
			});
			im_v2_lib_notifier.Notifier.chat.handleMessagePinError(result.error(), {
				retry: () => {
					void this.pinMessage(chatId, messageId);
				}
			});
		}
		#handleUnpinError(chatId, messageId) {
			void this.#store.dispatch('messages/pin/add', {
				chatId,
				messageId
			});
			im_v2_lib_notifier.Notifier.chat.handleMessageUnpinError({
				retry: () => {
					void this.unpinMessage(chatId, messageId);
				}
			});
		}
	}

	const ALREADY_PERSONAL_PIN_ERROR = 'MESSAGE_IS_ALREADY_PERSONAL_PIN';

	// The server answers a mark with an empty body and sends the saved record by an event, so until that
	// event the record lives with a negative temporary id. The rollback deletes by that id, so a record
	// already replaced by the server one is not found by it.
	let lastTemporaryPinId = 0;
	const getTemporaryPinId = () => {
		lastTemporaryPinId--;
		return lastTemporaryPinId;
	};
	class PersonalPinService {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}

		/**
		 * Feature gate of the operation itself: two of the three callers are deferred `Undo` callbacks of
		 * a notification, which run long after the menu that carried the gate was built. The server does
		 * not forbid the operation, so an ungated call would write a record no chat load reads back.
		 */
		pinMessage(chatId, messageId) {
			if (!this.#isFeatureAvailable()) {
				return Promise.resolve(false);
			}
			im_v2_lib_logger.Logger.warn(`MessageService: PersonalPinService: pin message ${messageId}`);
			// The mark is already there, so there is nothing to ask the server for.
			if (this.#store.getters['messages/pin/isPersonalPinned']({
				chatId,
				messageId
			})) {
				return Promise.resolve(true);
			}
			const personalPin = this.#createTemporaryPin(chatId, messageId);
			void this.#store.dispatch('messages/pin/addPersonalPin', {
				chatId,
				personalPin
			});
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessagePinPersonal, {
				data: {
					messageId
				}
			}).then(() => true).catch(errors => {
				return this.#handleRefusedPin(chatId, messageId, personalPin.id, errors);
			});
		}
		unpinMessage(chatId, messageId) {
			if (!this.#isFeatureAvailable()) {
				return Promise.resolve(false);
			}
			im_v2_lib_logger.Logger.warn(`MessageService: PersonalPinService: unpin message ${messageId}`);
			const personalPin = this.#getPersonalPin(chatId, messageId);
			if (personalPin) {
				void this.#store.dispatch('messages/pin/deletePersonalPin', {
					chatId,
					id: personalPin.id
				});
			}
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageUnpinPersonal, {
				data: {
					messageId
				}
			}).then(() => true).catch(() => {
				this.#handleUnpinError(chatId, messageId, personalPin);
				return false;
			});
		}
		#isFeatureAvailable() {
			return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isPersonalPinAvailable);
		}

		/**
		 * A mark the server already keeps is the state the caller asked for, so the refusal that says so
		 * answers as a mark that went through. Every other refusal takes the optimistic record back and
		 * answers that nothing stands.
		 */
		#handleRefusedPin(chatId, messageId, temporaryPinId, errors) {
			if (this.#isAlreadyPersonalPin(errors)) {
				return true;
			}
			this.#rollbackPin(chatId, temporaryPinId);
			im_v2_lib_notifier.Notifier.chat.handleMessagePinError(errors, {
				retry: () => {
					void this.pinMessage(chatId, messageId);
				}
			});
			return false;
		}
		#handleUnpinError(chatId, messageId, personalPin) {
			this.#rollbackUnpin(chatId, personalPin);
			im_v2_lib_notifier.Notifier.chat.handleMessageUnpinError({
				retry: () => {
					void this.unpinMessage(chatId, messageId);
				}
			});
		}
		#rollbackPin(chatId, temporaryPinId) {
			if (!this.#hasPinWithId(chatId, temporaryPinId)) {
				return;
			}
			void this.#store.dispatch('messages/pin/deletePersonalPin', {
				chatId,
				id: temporaryPinId
			});
		}
		#isAlreadyPersonalPin(errors) {
			return errors.some(error => error.code === ALREADY_PERSONAL_PIN_ERROR);
		}
		#hasPinWithId(chatId, pinId) {
			const personalPins = this.#store.getters['messages/pin/getPersonalPinned'](chatId);
			return personalPins.some(pin => pin.id === pinId);
		}
		#rollbackUnpin(chatId, personalPin) {
			if (!personalPin) {
				return;
			}
			void this.#store.dispatch('messages/pin/addPersonalPin', {
				chatId,
				personalPin
			});
		}
		#createTemporaryPin(chatId, messageId) {
			return {
				id: getTemporaryPinId(),
				messageId,
				chatId,
				authorId: im_v2_application_core.Core.getUserId(),
				dateCreate: new Date().toISOString()
			};
		}
		#getPersonalPin(chatId, messageId) {
			const personalPins = this.#store.getters['messages/pin/getPersonalPinned'](chatId);
			return personalPins.find(pin => pin.messageId === messageId) ?? null;
		}
	}

	// the edit has no target any more: the message is deleted, the chat is gone or the author is out of it
	const EDIT_TARGET_GONE_CODES = new Set([im_v2_const.ErrorCode.message.notFound, im_v2_const.ErrorCode.message.accessDenied, im_v2_const.ErrorCode.chat.notFound, im_v2_const.ErrorCode.chat.accessDenied]);

	// a refusal on a saved message: rolling the model back would take away a published composition
	const APPLIED_DESPITE_ERROR_CODES = new Set([im_v2_const.ErrorCode.message.filesMismatch]);

	// mirrors FilesUpdater::EMPTY_COMPOSITION of the server, which owns this form of the field
	const EMPTY_COMPOSITION = '[]';
	class EditService {
		#attemptCountByMessageId = new Map();
		#chainByMessageId = new Map();
		async editMessageText(messageId, newText) {
			const attempt = this.#registerAttempt(messageId);
			im_v2_lib_logger.Logger.warn('MessageService: editMessageText', attempt.attemptId, newText);
			const message = this.#getMessage(messageId);
			if (!message) {
				return this.#buildResult(attempt, {
					success: false,
					textBeforeEdit: '',
					isEditedBeforeEdit: false
				});
			}
			this.#startAttempt(messageId, message);
			const isEditedAfterUpdate = this.#updateMessageModel(messageId, newText);
			const payload = {
				data: {
					id: messageId,
					fields: {
						message: newText
					}
				}
			};
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageUpdate, payload);
			} catch (errors) {
				// the snapshot is read when the answer comes, not when the attempt starts: an attempt
				// of the same chain may have been accepted meanwhile and moved the base forward
				const snapshot = this.#getSnapshot(messageId);
				this.#finishAttempt(messageId);
				return this.#buildResult(attempt, {
					success: false,
					...snapshot,
					reason: errors?.[0]
				});
			}
			const snapshot = this.#getSnapshot(messageId);
			// the server accepted this text, so it is what the attempts still in flight roll back to
			this.#finishAttempt(messageId, {
				textBeforeEdit: newText,
				isEditedBeforeEdit: isEditedAfterUpdate
			});
			return this.#buildResult(attempt, {
				success: true,
				...snapshot
			});
		}

		/**
		 * Saves the composition of an already sent message along with its text - one save for both. The server
		 * takes the composition as a full replacement, and the answer tells the caller what became of the edit.
		 *
		 * The save of a composition keeps a snapshot of its own and does not join the chain of text attempts:
		 * the chain rolls a refused text back, while a refused composition rolls back both halves at once.
		 */
		async editMessageFiles(messageId, params) {
			const {
				fileIds,
				text
			} = params;
			im_v2_lib_logger.Logger.warn('MessageService: editMessageFiles', messageId, fileIds, text);
			const message = this.#getMessage(messageId);
			if (!message) {
				// the message left the model while the batch was uploading: there is nothing to save into
				this.#showEditError();
				return {
					saved: false,
					isApplied: false,
					isEditTargetGone: true
				};
			}
			const snapshot = {
				files: [...message.files],
				text: message.text
			};
			const nextComposition = {
				files: fileIds,
				text
			};

			// an emptied composition of a message without text is a deletion: written to the model as it stands, it
			// would show a deleted message before the server has answered, so this one save leaves the model alone
			const isModelWritten = !this.#emptiesMessage(nextComposition);
			if (isModelWritten) {
				this.#applyComposition(messageId, nextComposition);
			}
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageUpdate, {
					data: {
						id: messageId,
						fields: {
							fileId: this.#serializeComposition(fileIds),
							message: text
						}
					}
				});
			} catch (errors) {
				const [error] = errors;
				return this.#handleRefusedComposition({
					messageId,
					error,
					snapshot: isModelWritten ? snapshot : null
				});
			}
			return {
				saved: true,
				isApplied: true,
				isEditTargetGone: false
			};
		}
		rollbackMessage(messageId, text, isEdited) {
			im_v2_lib_logger.Logger.warn('MessageService: rollbackMessage', messageId);
			im_v2_application_core.Core.getStore().dispatch('messages/update', {
				id: messageId,
				fields: {
					text,
					isEdited
				}
			});
		}
		#handleRefusedComposition(params) {
			const {
				messageId,
				error,
				snapshot
			} = params;
			const code = String(error?.code ?? '');
			const isApplied = APPLIED_DESPITE_ERROR_CODES.has(code);
			im_v2_lib_logger.Logger.error('MessageService: editMessageFiles error:', error);

			// a refusal that came back on a saved message keeps its composition: the server has published it already
			if (snapshot && !isApplied) {
				this.#applyComposition(messageId, snapshot);
			}
			this.#showEditError(error);
			return {
				saved: false,
				isApplied,
				isEditTargetGone: EDIT_TARGET_GONE_CODES.has(code)
			};
		}
		#emptiesMessage(composition) {
			return composition.files.length === 0 && composition.text === '';
		}

		/**
		 * An emptied composition travels as a list spelled out, not as an empty array. A form carries no empty list:
		 * the request is built by walking the keys of a value, and an empty array has none, so the field itself
		 * would not reach the server - and a request without the field means "the composition was not touched".
		 * The empty string is not the form to use: the server refuses it on purpose, because that is what a broken
		 * client sends by accident, and read as an emptied composition it would delete a message left without text.
		 */
		#serializeComposition(fileIds) {
			return fileIds.length > 0 ? fileIds : EMPTY_COMPOSITION;
		}
		#applyComposition(messageId, composition) {
			im_v2_application_core.Core.getStore().dispatch('messages/update', {
				id: messageId,
				fields: composition
			});
		}

		// the attempts of one message share a single snapshot: a later attempt starts on top of the
		// optimistic text of an earlier one, so its own view of "the text before the edit" is a value
		// the server never held. The shared snapshot lives while at least one attempt is in flight
		#startAttempt(messageId, message) {
			const chain = this.#chainByMessageId.get(messageId);
			if (chain) {
				chain.attemptsInFlight += 1;
				return chain.snapshot;
			}
			const snapshot = {
				textBeforeEdit: message.text,
				isEditedBeforeEdit: message.isEdited
			};
			this.#chainByMessageId.set(messageId, {
				snapshot,
				attemptsInFlight: 1
			});
			return snapshot;
		}
		#getSnapshot(messageId) {
			return this.#chainByMessageId.get(messageId)?.snapshot ?? {
				textBeforeEdit: '',
				isEditedBeforeEdit: false
			};
		}
		#finishAttempt(messageId, confirmed = null) {
			const chain = this.#chainByMessageId.get(messageId);
			if (!chain) {
				return;
			}
			chain.attemptsInFlight -= 1;
			if (chain.attemptsInFlight <= 0) {
				this.#chainByMessageId.delete(messageId);
				return;
			}
			if (confirmed) {
				chain.snapshot = confirmed;
			}
		}
		#registerAttempt(messageId) {
			const attemptNumber = (this.#attemptCountByMessageId.get(messageId) ?? 0) + 1;
			this.#attemptCountByMessageId.set(messageId, attemptNumber);
			return {
				messageId,
				attemptNumber,
				attemptId: `${messageId}:${attemptNumber}`
			};
		}
		#buildResult(attempt, result) {
			const {
				messageId,
				attemptNumber
			} = attempt;
			return {
				success: result.success,
				textBeforeEdit: result.textBeforeEdit,
				isEditedBeforeEdit: result.isEditedBeforeEdit,
				reason: result.reason ?? null,
				isLatestAttempt: this.#attemptCountByMessageId.get(messageId) === attemptNumber
			};
		}

		// every refusal carries its own phrase, and it names the file to remove. The content of a notification is
		// rendered as html, and nothing on the way promises the text from the server is free of markup
		#showEditError(error = null) {
			if (error?.message) {
				im_v2_lib_notifier.Notifier.file.showValidationError(main_core.Text.encode(error.message));
				return;
			}
			im_v2_lib_notifier.Notifier.onDefaultError();
		}
		#updateMessageModel(messageId, text) {
			const message = this.#getMessage(messageId);
			const isEdited = message.viewedByOthers;
			im_v2_application_core.Core.getStore().dispatch('messages/update', {
				id: messageId,
				fields: {
					text,
					isEdited
				}
			});
			return isEdited;
		}
		#getMessage(messageId) {
			return im_v2_application_core.Core.getStore().getters['messages/getById'](messageId);
		}
	}

	const canDeleteMessageCompletely = (messageId, chatId) => {
		const store = im_v2_application_core.Core.getStore();
		const message = store.getters['messages/getById'](messageId);
		const chat = store.getters['chats/getByChatId'](chatId);
		const neverCompleteDeleteChats = [im_v2_const.ChatType.comment, im_v2_const.ChatType.lines];
		if (neverCompleteDeleteChats.includes(chat.type)) {
			return false;
		}
		const isMyOwnMessage = message.authorId === im_v2_application_core.Core.getUserId();
		const action = isMyOwnMessage ? im_v2_const.ActionByRole.deleteCompleteOwnMessage : im_v2_const.ActionByRole.deleteOthersMessage;
		const hasPermission = im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(action, chat.dialogId);
		if (hasPermission) {
			return true;
		}
		return !message.isDeleted && !message.viewedByOthers;
	};
	class DeleteService {
		#store;
		#chatId;
		constructor(chatId) {
			this.#chatId = chatId;
			this.#store = im_v2_application_core.Core.getStore();
		}
		async deleteMessages(messageIds) {
			im_v2_lib_logger.Logger.warn('MessageService: deleteMessage', messageIds);
			const deleteMessageIds = [];
			messageIds.forEach(messageId => {
				if (im_v2_lib_utils.Utils.text.isUuidV4(messageId)) {
					this.#deleteTemporaryMessage(messageId);
					return;
				}
				this.#sendDeleteEvent(messageId);
				this.#updateModels(messageId);
				deleteMessageIds.push(messageId);
			});
			if (deleteMessageIds.length > 0) {
				void this.#deleteMessageOnServer(deleteMessageIds);
			}
		}
		#updateModels(messageId) {
			const message = this.#store.getters['messages/getById'](messageId);
			if (canDeleteMessageCompletely(messageId, this.#chatId)) {
				void this.#completeMessageDelete(message);
				return;
			}
			void this.#shallowMessageDelete(message);
		}
		#shallowMessageDelete(message) {
			this.#store.dispatch('messages/update', {
				id: message.id,
				fields: {
					text: '',
					isDeleted: true,
					files: [],
					attach: [],
					replyId: 0
				}
			});
		}
		#completeMessageDelete(message) {
			const chat = this.#getChat();
			if (message.id === chat.lastMessageId) {
				const newLastId = this.#getPreviousMessageId(message.id);
				this.#updateRecentForCompleteDelete(newLastId);
				this.#updateChatForCompleteDelete(newLastId);
			}
			this.#store.dispatch('messages/delete', {
				id: message.id
			});
		}
		#updateRecentForCompleteDelete(newLastId) {
			const chat = this.#getChat();
			if (!newLastId) {
				void this.#store.dispatch('recent/hide', {
					dialogId: chat.dialogId
				});
				return;
			}
			void this.#store.dispatch('recent/update', {
				dialogId: chat.dialogId,
				fields: {
					messageId: newLastId
				}
			});
		}
		#updateChatForCompleteDelete(newLastId) {
			const chat = this.#getChat();
			this.#store.dispatch('chats/update', {
				dialogId: chat.dialogId,
				fields: {
					lastMessageId: newLastId,
					lastId: newLastId
				}
			});
			this.#store.dispatch('chats/clearLastMessageViews', {
				dialogId: chat.dialogId
			});
		}
		#deleteMessageOnServer(messageIds) {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageDelete, {
				data: {
					messageIds
				}
			}).catch(error => {
				// eslint-disable-next-line no-console
				console.error('MessageService: deleteMessage error:', error);
			});
		}
		#deleteTemporaryMessage(messageId) {
			const chat = this.#getChat();
			const recentItem = this.#store.getters['recent/get'](chat.dialogId);
			if (recentItem.messageId === messageId) {
				const newLastId = this.#getPreviousMessageId(messageId);
				void this.#store.dispatch('recent/update', {
					dialogId: chat.dialogId,
					fields: {
						messageId: newLastId
					}
				});
			}
			void this.#store.dispatch('messages/delete', {
				id: messageId
			});
		}
		#getPreviousMessageId(messageId) {
			const previousMessage = this.#store.getters['messages/getPreviousMessage']({
				messageId,
				chatId: this.#chatId
			});
			return previousMessage?.id ?? 0;
		}
		#sendDeleteEvent(messageId) {
			main_core_events.EventEmitter.emit(im_v2_const.EventType.dialog.onMessageDeleted, {
				messageId
			});
		}
		#getChat() {
			return this.#store.getters['chats/getByChatId'](this.#chatId);
		}
	}

	// Both refusals mean the same for the user: the chat cannot be marked. The server tells them apart
	// because access to the message and a relation in the chat are not the same thing in an open channel
	// (CONTRACT-UNREAD-01).
	const AccessErrorCodes = new Set([im_v2_const.ErrorCode.chat.accessDenied, im_v2_const.ErrorCode.chat.readUserNotInChat]);
	class MarkService {
		#chatId;
		#store;
		#restClient;
		constructor(chatId) {
			this.#chatId = chatId;
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		markMessage(messageId) {
			im_v2_lib_logger.Logger.warn('MessageService: markMessage', messageId);
			const {
				dialogId
			} = this.#store.getters['chats/getByChatId'](this.#chatId);
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					markedId: messageId
				}
			});
			this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatMessageMark, {
				dialogId,
				id: messageId
			}).catch(result => {
				console.error('MessageService: error marking message', result.error());
			});
		}

		/**
		 * The read-later gesture of a chat without a recent row (AC-029). `markMessage` writes `markedId`
		 * through recent, which a thread has no row for, and a recent mark creates no unread anyway - while
		 * the thread plate needs exactly an unread to show its indicator. `markedId` of a thread therefore
		 * stays zero, and the indicator of the feed is drawn from `localMarkedId` - the mark the client
		 * keeps itself (CONTRACT-UNREAD-01). It is written before the server answers, so the plate appears
		 * on the gesture, and taken back if the chat turns out to be refused.
		 */
		unreadFromMessage(messageId) {
			im_v2_lib_logger.Logger.warn('MessageService: unreadFromMessage', messageId);
			const {
				dialogId,
				localMarkedId
			} = this.#store.getters['chats/getByChatId'](this.#chatId);
			this.#setLocalMark(dialogId, messageId);
			this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatMessageUnread, {
				id: messageId
			}).catch(result => {
				console.error('MessageService: error marking message unread', result.error());
				this.#setLocalMark(dialogId, localMarkedId);
				this.#notifyUnreadError(result);
			});
		}
		#setLocalMark(dialogId, markedId) {
			// remembered as well, so a reload of the page finds the mark where the user left it
			im_v2_lib_channel.ThreadManager.rememberLocalMark(dialogId, markedId);
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					localMarkedId: markedId
				}
			});
		}
		#notifyUnreadError(result) {
			// through the reader of the notifier: a transport failure answers with no `ex` at all, and reading
			// it by hand would replace the refusal with an exception thrown inside this very `catch`
			if (AccessErrorCodes.has(im_v2_lib_notifier.extractRestErrorCode(result.error()))) {
				im_v2_lib_notifier.Notifier.chat.onAccessDeniedError();
				return;
			}
			im_v2_lib_notifier.Notifier.onDefaultError();
		}
	}

	class FavoriteService {
		#chatId;
		#store;
		#restClient;
		constructor(chatId) {
			this.#chatId = chatId;
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		addMessageToFavorite(messageId) {
			im_v2_lib_logger.Logger.warn('MessageService: addMessageToFavorite', messageId);
			this.#restClient.callMethod(im_v2_const.RestMethod.imChatFavoriteAdd, {
				MESSAGE_ID: messageId
			}).catch(result => {
				console.error('MessageService: error adding message to favorite', result.error());
			});
			im_v2_lib_notifier.Notifier.message.onAddToFavoriteComplete();
		}
		removeMessageFromFavorite(messageId) {
			im_v2_lib_logger.Logger.warn('MessageService: removeMessageFromFavorite', messageId);
			void this.#store.dispatch('sidebar/favorites/deleteByMessageId', {
				chatId: this.#chatId,
				messageId
			});
			this.#restClient.callMethod(im_v2_const.RestMethod.imChatFavoriteDelete, {
				MESSAGE_ID: messageId
			}).catch(result => {
				console.error('MessageService: error removing message from favorite', result.error());
			});
		}
	}

	// How long a voice message waits for a transcription result before the wait is called off (Q-3 of
	// the feature). The result is delivered by a fire-once pull event from a queue the messenger does
	// not control, so a lost or endlessly delayed one would leave the spinner running forever.
	const TRANSCRIPTION_WATCHDOG_TIMEOUT = 5 * 60 * 1000;
	const TRANSCRIPTION_TIMEOUT_ERROR_CODE = 'TRANSCRIPTION_TIMEOUT';

	// the timers stand beside the service and not inside a player: a watchdog kept by the component
	// showing the wait measures how long that component stayed mounted, and a message scrolled out of
	// the list would start its five minutes over on every return to the screen
	const watchdogTimers = new Map();
	class TranscribeService {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		transcribe(fileId, messageId) {
			im_v2_lib_logger.Logger.warn('TranscribeService: transcribe:', fileId);
			const payload = {
				data: {
					messageId,
					fileId
				}
			};
			void this.#store.dispatch('files/setTranscription', {
				fileId,
				status: im_v2_const.TranscriptionStatus.PENDING,
				transcriptText: null,
				errorCode: null
			});
			this.#armWatchdog(fileId);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2DiskFileTranscribe, payload).then(result => {
				void this.#store.dispatch('files/setTranscription', result);
			}).catch(errors => {
				const [firstError] = errors;
				void this.#store.dispatch('files/setTranscription', {
					fileId,
					status: im_v2_const.TranscriptionStatus.ERROR,
					transcriptText: null,
					errorCode: firstError?.code
				});
				console.error('TranscribeService: transcribe error:', errors);
			});
		}
		#armWatchdog(fileId) {
			clearTimeout(watchdogTimers.get(fileId));
			const timerId = setTimeout(() => this.#giveUpWaiting(fileId, timerId), TRANSCRIPTION_WATCHDOG_TIMEOUT);
			watchdogTimers.set(fileId, timerId);
		}

		// a result reaches the model from this request, from a pull event or from another chat the record
		// was forwarded to, so the timer asks the model on its own instead of being called off from each
		// of those places
		#giveUpWaiting(fileId, timerId) {
			if (watchdogTimers.get(fileId) !== timerId) {
				return;
			}
			watchdogTimers.delete(fileId);
			if (this.#store.getters['files/getTranscription'](fileId)?.status !== im_v2_const.TranscriptionStatus.PENDING) {
				return;
			}

			// playback is untouched: only the transcription state turns into an explicit error
			void this.#store.dispatch('files/setTranscription', {
				fileId,
				status: im_v2_const.TranscriptionStatus.ERROR,
				transcriptText: null,
				errorCode: TRANSCRIPTION_TIMEOUT_ERROR_CODE
			});
		}
	}

	class MessageService {
		#loadService;
		#pinService;
		#personalPinService;
		#editService;
		#deleteService;
		#markService;
		#favoriteService;
		#transcribeService;
		static getMessageRequestLimit() {
			return LoadService.MESSAGE_REQUEST_LIMIT;
		}
		constructor(params) {
			const {
				chatId
			} = params;
			this.#initServices(chatId);
		}
		#initServices(chatId) {
			this.#loadService = new LoadService(chatId);
			this.#editService = new EditService();
			this.#deleteService = new DeleteService(chatId);
			this.#pinService = new PinService();
			this.#personalPinService = new PersonalPinService();
			this.#markService = new MarkService(chatId);
			this.#favoriteService = new FavoriteService(chatId);
			this.#transcribeService = new TranscribeService();
		}

		// region 'pagination'
		loadUnread() {
			return this.#loadService.loadUnread();
		}
		loadHistory() {
			return this.#loadService.loadHistory();
		}
		hasPreparedHistoryMessages() {
			return this.#loadService.hasPreparedHistoryMessages();
		}
		drawPreparedHistoryMessages() {
			return this.#loadService.drawPreparedHistoryMessages();
		}
		hasPreparedUnreadMessages() {
			return this.#loadService.hasPreparedUnreadMessages();
		}
		drawPreparedUnreadMessages() {
			return this.#loadService.drawPreparedUnreadMessages();
		}
		clearPreparedMessages(lastId) {
			this.#loadService.clearPreparedMessages(lastId);
		}
		isLoading() {
			return this.#loadService.isLoading();
		}
		// endregion 'pagination'

		// region 'context'
		loadContext(messageId) {
			return this.#loadService.loadContext(messageId);
		}
		loadContextByChatId(chatId) {
			return this.#loadService.loadContextByChatId(chatId);
		}
		loadFirstPage() {
			return this.#loadService.loadFirstPage();
		}
		// endregion 'context

		// region 'reload messages'
		reloadMessageList() {
			this.#loadService.reloadMessageList();
		}
		loadInitialMessages() {
			return this.#loadService.loadInitialMessages();
		}
		// endregion 'reload messages'

		// region 'pin'

		/**
		 * The four operations on a mark never reject: a refusal comes back as `false`. The optimistic
		 * write into the store is not the answer, so a notification of success waits for this one.
		 */
		pinMessage(chatId, messageId) {
			return this.#pinService.pinMessage(chatId, messageId);
		}
		unpinMessage(chatId, messageId) {
			return this.#pinService.unpinMessage(chatId, messageId);
		}
		loadPinsTail(chatId, dialogId, lastMessageId) {
			return this.#pinService.loadPinsTail(chatId, dialogId, lastMessageId);
		}
		// endregion 'pin'

		// region 'personal pin'
		pinMessagePersonally(chatId, messageId) {
			return this.#personalPinService.pinMessage(chatId, messageId);
		}
		unpinMessagePersonally(chatId, messageId) {
			return this.#personalPinService.unpinMessage(chatId, messageId);
		}
		// endregion 'personal pin'

		// region 'mark'
		markMessage(messageId) {
			this.#markService.markMessage(messageId);
		}
		unreadFromMessage(messageId) {
			this.#markService.unreadFromMessage(messageId);
		}
		// endregion 'mark'

		// region 'favorite'
		addMessageToFavorite(messageId) {
			this.#favoriteService.addMessageToFavorite(messageId);
		}
		removeMessageFromFavorite(messageId) {
			this.#favoriteService.removeMessageFromFavorite(messageId);
		}
		// endregion 'favorite'

		// region 'edit'
		editMessageText(messageId, text) {
			return this.#editService.editMessageText(messageId, text);
		}
		rollbackMessage(messageId, text, isEdited) {
			this.#editService.rollbackMessage(messageId, text, isEdited);
		}
		editMessageFiles(messageId, params) {
			return this.#editService.editMessageFiles(messageId, params);
		}
		// endregion 'edit'

		// region 'delete'
		deleteMessages(messageIds) {
			this.#deleteService.deleteMessages(messageIds);
		}
		// endregion 'delete'

		// region 'transcribe'
		transcribe(fileId, messageId) {
			return this.#transcribeService.transcribe(fileId, messageId);
		}
		// endregion 'delete'
	}

	exports.MessageService = MessageService;
	exports.PinService = PinService;
	exports.canDeleteMessageCompletely = canDeleteMessageCompletely;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX, BX.Event, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=message.bundle.js.map
