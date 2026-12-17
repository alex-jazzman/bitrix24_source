/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_lib_logger, im_v2_const, im_v2_lib_rest, im_v2_lib_notifier, im_v2_lib_playback, im_v2_application_core, main_core, call_lib_callTokenManager, im_public, im_v2_lib_copilot, im_v2_lib_feature, im_v2_lib_layout, im_v2_lib_user, im_v2_lib_utils, im_v2_provider_service_message, im_v2_lib_analytics, im_v2_lib_roleManager, ui_uploader_core, im_v2_lib_uuid, im_v2_lib_channel, im_v2_lib_counter, main_core_events) {
	'use strict';

	class DeleteService {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		async deleteChat(dialogId) {
			im_v2_lib_logger.Logger.warn(`ChatService: deleteChat, dialogId: ${dialogId}`);
			const deleteResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatDelete, {
				data: {
					dialogId
				}
			}).catch(([error]) => {
				console.error('ChatService: deleteChat error:', error);
				im_v2_lib_notifier.Notifier.chat.onDeleteError();
			});
			await this.#updateModels(dialogId);
			return deleteResult;
		}
		async deleteCollab(dialogId) {
			im_v2_lib_logger.Logger.warn(`ChatService: deleteCollab, dialogId: ${dialogId}`);
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.socialnetworkCollabDelete, {
					data: {
						dialogId
					}
				});
				await this.#updateModels(dialogId);
				return Promise.resolve();
			} catch (errors) {
				const [firstError] = errors;
				console.error('ChatService: deleteCollab error:', firstError);
				im_v2_lib_notifier.Notifier.collab.handleDeleteError(firstError);
				return Promise.resolve();
			}
		}
		#updateModels(dialogId) {
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					inited: false
				}
			});
			void this.#store.dispatch('recent/delete', {
				dialogId
			});
			const chat = this.#store.getters['chats/get'](dialogId, true);
			void this.#store.dispatch('messages/clearChatCollection', {
				chatId: chat.chatId
			});
			im_v2_lib_playback.PlaybackService.getInstanceIfCreated()?.handleChatAccessLost(dialogId);
			im_v2_lib_playback.PlaybackQueue.getInstanceIfCreated()?.handleChatAccessLost(dialogId);
		}
	}

	class ChatDataExtractor {
		#restResult;
		constructor(restResult) {
			this.#restResult = restResult;
		}
		getChatId() {
			return this.#restResult.chat.id;
		}
		getDialogId() {
			return this.#restResult.chat.dialogId;
		}
		isOpenlinesChat() {
			return this.#restResult.chat.type === im_v2_const.ChatType.lines;
		}
		isCopilotChat() {
			return this.#restResult.chat.type === im_v2_const.ChatType.copilot;
		}
		isCollabChat() {
			return this.#restResult.chat.type === im_v2_const.ChatType.collab;
		}
		getParentChat() {
			return this.#restResult.parentChat;
		}
		getChats() {
			const mainChat = {
				...this.#restResult.chat,
				hasPrevPage: this.#restResult.hasPrevPage,
				hasNextPage: this.#restResult.hasNextPage,
				tariffRestrictions: this.#restResult.tariffRestrictions
			};
			const chats = {
				[this.#restResult.chat.dialogId]: mainChat
			};
			this.#restResult.users.forEach(user => {
				if (chats[user.id]) {
					chats[user.id] = {
						...chats[user.id],
						...im_v2_lib_user.UserManager.getDialogForUser(user)
					};
				} else {
					chats[user.id] = im_v2_lib_user.UserManager.getDialogForUser(user);
				}
			});
			const parentChat = this.getParentChat();
			if (parentChat) {
				chats[parentChat.dialogId] = parentChat;
			}
			return Object.values(chats);
		}
		getFiles() {
			return this.#restResult.files ?? [];
		}
		getUsers() {
			return this.#restResult.users ?? [];
		}
		getAdditionalUsers() {
			return this.#restResult.usersShort ?? [];
		}
		getMessages() {
			return this.#restResult.messages ?? [];
		}
		getCommentInfo() {
			return this.#restResult.commentInfo ?? [];
		}
		getStickerMessages() {
			const stickerMessages = [];
			if (!this.#restResult.messages) {
				return stickerMessages;
			}
			this.#restResult.messages.forEach(message => {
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
		getStickers() {
			return this.#restResult.stickers ?? [];
		}
		getCollabInfo() {
			return this.#restResult.collabInfo ?? null;
		}
		getMessagesToStore() {
			return this.#restResult.additionalMessages ?? [];
		}
		getPinnedMessageIds() {
			const pinnedMessageIds = [];
			const pins = this.#restResult.pins ?? [];
			pins.forEach(pin => {
				pinnedMessageIds.push(pin.messageId);
			});
			return pinnedMessageIds;
		}

		// No block at all - a shallow load or an older server - says nothing about the marks of the chat;
		// an empty block is an answer, the chat has none left.
		hasPersonalPinsBlock() {
			return Array.isArray(this.#restResult.personalPins);
		}

		// Feature gate of the data entry: with the feature down the collection stays empty, so no surface
		// over it needs a check of its own.
		getPersonalPins() {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isPersonalPinAvailable)) {
				return [];
			}
			return this.#restResult.personalPins ?? [];
		}
		hasNextPinsPage() {
			return this.#restResult.pinsHasNextPage ?? false;
		}

		// The block arrives ordered by the pinned message descending, so the cursor is its last record.
		getLastPinnedMessageId() {
			const pins = this.#restResult.pins ?? [];
			return pins[pins.length - 1]?.messageId ?? null;
		}
		getReactions() {
			return this.#restResult.reactions ?? [];
		}
		getCopilot() {
			return this.#restResult.copilot;
		}
		getCopilotGenerationState() {
			return this.#restResult.chat.copilotGenerationState ?? null;
		}
		getAutoDeleteConfig() {
			return this.#restResult.messagesAutoDeleteConfigs;
		}
	}

	const {
		callInstalled
	} = main_core.Extension.getSettings('im.v2.lib.call');
	class LoadService {
		#store;

		// static: every component creates its own service instance, but the memory of the asked posts
		// must be app-wide
		static #requestedCommentInfoIds = new Set();
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		loadChat(dialogId, options = {}) {
			const params = {
				dialogId
			};
			return this.#requestChat(im_v2_const.RestMethod.imV2ChatShallowLoad, params, options);
		}
		loadChatByChatId(chatId) {
			const params = {
				chatId,
				messageLimit: im_v2_provider_service_message.MessageService.getMessageRequestLimit()
			};
			return this.#requestChat(im_v2_const.RestMethod.imV2ChatLoad, params);
		}
		loadChatWithMessages(dialogId) {
			const params = {
				dialogId,
				messageLimit: im_v2_provider_service_message.MessageService.getMessageRequestLimit()
			};
			const method = this.getLoadRestMethodName();
			return this.#requestChat(method, params);
		}
		loadCopilotDraftChat() {
			return this.#requestChat(im_v2_const.RestMethod.imV2CopilotDraftChatGet, {
				messageLimit: im_v2_provider_service_message.MessageService.getMessageRequestLimit()
			});
		}
		loadChatWithContext(dialogId, messageId) {
			const params = {
				dialogId,
				messageId,
				messageLimit: im_v2_provider_service_message.MessageService.getMessageRequestLimit()
			};
			return this.#requestChat(im_v2_const.RestMethod.imV2ChatLoadInContext, params);
		}
		prepareDialogId(dialogId) {
			if (!im_v2_lib_utils.Utils.dialog.isExternalId(dialogId)) {
				return Promise.resolve(dialogId);
			}
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatGetDialogId, {
				data: {
					externalId: dialogId
				}
			}).then(result => {
				return result.dialogId;
			}).catch(error => {
				console.error('ChatService: Load: error preparing external id', error);
			});
		}
		async loadComments(postId) {
			const params = {
				postId,
				messageLimit: im_v2_provider_service_message.MessageService.getMessageRequestLimit(),
				autoJoin: true,
				createIfNotExists: true
			};
			const {
				chatId
			} = await this.#requestChat(im_v2_const.RestMethod.imV2ChatLoad, params);
			return this.#store.dispatch('messages/comments/set', {
				messageId: postId,
				chatId
			});
		}
		async loadCommentInfo(channelDialogId) {
			const dialog = this.#store.getters['chats/get'](channelDialogId, true);
			const messageIds = this.#getMessageIdsToRefresh(dialog);
			if (messageIds.length === 0) {
				return;
			}
			messageIds.forEach(messageId => LoadService.#requestedCommentInfoIds.add(messageId));
			let result;
			try {
				result = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageCommentInfoList, {
					data: {
						messageIds
					}
				});
			} catch (error) {
				// the ids return to the pool: without a second attempt the plates of these posts would stay empty
				messageIds.forEach(messageId => LoadService.#requestedCommentInfoIds.delete(messageId));
				console.error('ChatService: Load: error loading comment info', error);
				return;
			}
			const {
				commentInfo,
				usersShort
			} = result;
			const userManager = new im_v2_lib_user.UserManager();
			void this.#store.dispatch('messages/comments/set', commentInfo);
			void userManager.addUsersToModel(usersShort);
		}
		clearChat(dialogId) {
			const dialog = this.#store.getters['chats/get'](dialogId, true);
			this.#store.dispatch('messages/clearChatCollection', {
				chatId: dialog.chatId
			});
			this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					inited: false
				}
			});
		}
		getLoadRestMethodName() {
			return im_v2_const.RestMethod.imV2ChatLoad;
		}
		updateChatCustomModels(restResult) {
			return [];
		}

		// The server answers with a cell only for a post that really has a discussion, so in the model a
		// post without one looks exactly like a post never asked about. That is why the asked ids are
		// remembered: otherwise every reopening would ask about the same discussion-less posts again.
		//
		// The memory does not cover what the user has in front of them right after the chat opens: the tail
		// of the feed and the surroundings of the message the feed is positioned at. Their metadata is
		// exactly what changes while the chat is left: the tag of the comments is dropped on leaving
		// (PullWatchManager.unsubscribe), so no thread event reaches this chat, and a first reply or a new
		// count of replies would otherwise never show up on the return.
		#getMessageIdsToRefresh(dialog) {
			const messages = this.#store.getters['messages/getByChatId'](dialog.chatId);
			const pageSize = im_v2_provider_service_message.MessageService.getMessageRequestLimit();
			// the feed is ordered oldest first, so its last page is the tail - one page of messages is what
			// the chat itself is loaded with
			const tailFrom = Math.max(messages.length - pageSize, 0);
			// one page around the open position as well: split in halves, because the feed opens with that
			// message at the top of the viewport and is read downwards, but the posts above it are seen too
			const openPositionIndex = this.#getOpenPositionIndex(messages, dialog);
			const halfPage = Math.floor(pageSize / 2);
			return messages.filter((message, index) => {
				if (index >= tailFrom) {
					return true;
				}
				if (openPositionIndex >= 0 && Math.abs(index - openPositionIndex) <= halfPage) {
					return true;
				}
				if (LoadService.#requestedCommentInfoIds.has(message.id)) {
					return false;
				}
				const commentInfo = this.#store.getters['messages/comments/getByMessageId'](message.id);
				return commentInfo.chatId === 0;
			}).map(message => message.id);
		}
		#getOpenPositionIndex(messages, dialog) {
			const openPositionMessageId = this.#getOpenPositionMessageId(dialog);
			if (openPositionMessageId === 0) {
				return -1;
			}
			return messages.findIndex(message => message.id === openPositionMessageId);
		}

		// Where the feed stands right after a loaded chat is reopened, resolved in the order the chat itself
		// resolves it (ChatDialog.scrollOnStart, MessageService.reloadMessageList): a mark set by the user,
		// then the position saved on leaving, then the last read message. chats/getInitialMessageId answers
		// for the first and the last of them - for a marked chat it is min(lastReadId, markedId) - so only
		// the saved position is left to ask about. Its zero means the chat was left at the bottom, and that
		// is what the tail window already covers.
		#getOpenPositionMessageId(dialog) {
			const initialMessageId = this.#store.getters['chats/getInitialMessageId'](dialog.dialogId);
			if (dialog.markedId > 0) {
				return initialMessageId;
			}
			return dialog.savedPositionMessageId || initialMessageId;
		}
		#requestChat(actionName, params, options = {}) {
			const snapshot = this.#getCopilotLoadStateSnapshot(params.dialogId, params.chatId);
			let unsubscribe = () => {};
			if (this.#store.getters['chats/get']?.(snapshot.dialogId)?.type === im_v2_const.ChatType.copilot) {
				let canApplyAutomaticTitle = this.#store.getters['copilot/chats/canApplyDefaultTitle'](snapshot.dialogId);
				unsubscribe = this.#store.subscribe(({
					type,
					payload
				}) => {
					if (!['copilot/chats/update', 'copilot/chats/add'].includes(type) || payload?.dialogId !== snapshot.dialogId) {
						return;
					}
					if (main_core.Type.isString(payload.confirmedTitle) && (!payload.titleIsAutomatic || canApplyAutomaticTitle)) {
						snapshot.hasTitleTransition = true;
						snapshot.titleTransitionCount = (snapshot.titleTransitionCount ?? 0) + 1;
					}
					canApplyAutomaticTitle = this.#store.getters['copilot/chats/canApplyDefaultTitle'](snapshot.dialogId);
				});
			}
			return this.#loadChat(actionName, params, options, snapshot).finally(unsubscribe);
		}
		async #loadChat(actionName, params, options, copilotLoadStateSnapshot) {
			const {
				dialogId,
				messageId
			} = params;
			const {
				silent = false
			} = options;
			if (this.#affectsDialogLoadingState(actionName)) {
				this.#markDialogAsLoading(dialogId);
			}
			let actionResult = await im_v2_lib_rest.runAction(actionName, {
				data: params
			}).catch(([error]) => {
				console.error('ChatService: Load: error loading chat', error);
				if (this.#isTariffError(error)) {
					return error;
				}
				if (!silent) {
					this.#markDialogAsNotLoaded(dialogId);
					im_v2_lib_notifier.Notifier.chat.handleLoadError(error);
				}
				throw error;
			});
			if (this.#checkFeatureDisabled(actionResult)) {
				await this.#markDialogAsNotLoaded(dialogId);
				await im_public.Messenger.openChat();
				return this.#openFeatureSlider(actionResult);
			}
			if (this.#needLayoutRedirect(actionResult)) {
				return this.#redirectToLayout(actionResult, messageId);
			}
			let refreshedTitle = false;
			if (this.#needsCopilotTitleRefresh(actionResult, copilotLoadStateSnapshot)) {
				const titleBeforeRefresh = this.#store.getters['chats/get']?.(copilotLoadStateSnapshot.dialogId)?.name;
				const titleStateBeforeRefresh = this.#store.state?.copilot?.chats.collection[copilotLoadStateSnapshot.dialogId];
				const wasCustom = titleStateBeforeRefresh?.titleIsCustom;
				const wasDefault = titleStateBeforeRefresh?.titleIsDefault;
				const transitionsBeforeRefresh = copilotLoadStateSnapshot.titleTransitionCount ?? 0;
				try {
					const refreshedResult = await im_v2_lib_rest.runAction(actionName, {
						data: params
					});
					const titleStateAfterRefresh = this.#store.state?.copilot?.chats.collection[copilotLoadStateSnapshot.dialogId];
					if (!this.#checkFeatureDisabled(refreshedResult) && !this.#needLayoutRedirect(refreshedResult) && this.#store.getters['chats/get']?.(copilotLoadStateSnapshot.dialogId)?.name === titleBeforeRefresh && titleStateAfterRefresh?.titleIsCustom === wasCustom && titleStateAfterRefresh?.titleIsDefault === wasDefault && (copilotLoadStateSnapshot.titleTransitionCount ?? 0) === transitionsBeforeRefresh) {
						actionResult = refreshedResult;
						refreshedTitle = true;
					}
				} catch (error) {
					console.error('ChatService: Load: error refreshing Copilot title', error);
				}
			}
			const {
				dialogId: loadedDialogId,
				chatId
			} = await this.#updateModels(actionResult, copilotLoadStateSnapshot, refreshedTitle);
			const {
				callInfo
			} = actionResult;
			if (callInstalled) {
				call_lib_callTokenManager.CallTokenManager.setToken(callInfo.chatId, callInfo.token);
			}
			if (this.#affectsDialogLoadingState(actionName)) {
				await this.#markDialogAsLoaded(loadedDialogId);
			}
			return {
				dialogId: loadedDialogId,
				chatId
			};
		}
		#getCopilotLoadStateSnapshot(dialogId, chatId) {
			const storedDialogId = main_core.Type.isStringFilled(dialogId) ? dialogId : this.#store.getters['chats/getByChatId'](chatId)?.dialogId ?? null;
			if (!storedDialogId) {
				return {
					dialogId: null,
					generationState: null,
					inputActions: []
				};
			}
			const titleState = this.#store.state?.copilot?.chats.collection[storedDialogId];
			return {
				dialogId: storedDialogId,
				titleIsCustom: titleState?.titleIsCustom,
				titleIsDefault: titleState?.titleIsDefault,
				title: this.#store.getters['chats/get']?.(storedDialogId)?.name,
				generationState: this.#store.getters['copilot/chats/getGenerationState']?.(storedDialogId) ?? null,
				inputActions: [...(this.#store.getters['chats/inputActions/getByDialogId']?.(storedDialogId) ?? [])]
			};
		}
		#needsCopilotTitleRefresh(restResult, snapshot) {
			if (!snapshot.dialogId) {
				return false;
			}
			const currentTitleState = this.#store.state?.copilot?.chats.collection[snapshot.dialogId];
			const currentTitle = this.#store.getters['chats/get']?.(snapshot.dialogId)?.name;
			if (currentTitleState?.titleIsCustom !== true || currentTitleState.titleIsDefault !== false || currentTitle === snapshot.title) {
				return false;
			}
			const extractor = new ChatDataExtractor(restResult);
			const loadedChat = extractor.getChats().find(chat => chat.dialogId === snapshot.dialogId);
			const loadedTitleState = extractor.getCopilot()?.chats?.find(chat => chat.dialogId === snapshot.dialogId);
			return main_core.Type.isStringFilled(loadedChat?.name) && loadedTitleState?.titleIsCustom === true && loadedTitleState.titleIsDefault === false && loadedChat?.name !== snapshot.title && loadedChat?.name !== currentTitle;
		}
		#markDialogAsLoading(dialogId) {
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					loading: true
				}
			});
		}
		#markDialogAsLoaded(dialogId) {
			return this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					inited: true,
					loading: false
				}
			});
		}
		#markDialogAsNotLoaded(dialogId) {
			return this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					loading: false
				}
			});
		}
		#affectsDialogLoadingState(actionName) {
			return actionName !== im_v2_const.RestMethod.imV2ChatShallowLoad;
		}
		#reconcileCopilotTitle(chats, copilotData, snapshot, refreshedTitle) {
			const currentTitleState = this.#store.state?.copilot?.chats.collection[snapshot.dialogId];
			const currentTitle = this.#store.getters['chats/get']?.(snapshot.dialogId)?.name;
			const loadedChat = chats.find(chat => chat.dialogId === snapshot.dialogId && chat.type === im_v2_const.ChatType.copilot);
			const loadedTitleState = copilotData?.chats?.find(chat => chat.dialogId === snapshot.dialogId);
			const titleChangedDuringLoad = snapshot.hasTitleTransition || currentTitleState?.titleIsCustom !== snapshot.titleIsCustom || currentTitleState?.titleIsDefault !== snapshot.titleIsDefault || currentTitle !== snapshot.title;
			const newServerTitle = main_core.Type.isStringFilled(loadedChat?.name) && loadedTitleState?.titleIsCustom === true && loadedTitleState.titleIsDefault === false && loadedChat.name !== snapshot.title && (currentTitleState?.titleIsDefault || refreshedTitle);
			if (currentTitleState?.titleIsCustom && titleChangedDuringLoad && !newServerTitle && loadedChat && main_core.Type.isString(currentTitle)) {
				loadedChat.name = currentTitle;
				if (currentTitleState.titleIsDefault && loadedTitleState) {
					loadedTitleState.titleIsCustom = true;
					loadedTitleState.titleIsDefault = true;
				}
			}
		}
		async #updateModels(restResult, copilotLoadStateSnapshot, refreshedTitle = false) {
			const extractor = new ChatDataExtractor(restResult);
			const chats = extractor.getChats();
			const copilotData = extractor.getCopilot();
			this.#reconcileCopilotTitle(chats, copilotData, copilotLoadStateSnapshot, refreshedTitle);
			const chatsPromise = this.#store.dispatch('chats/set', chats);
			const filesPromise = this.#store.dispatch('files/set', extractor.getFiles());
			const autoDeletePromise = this.#store.dispatch('chats/autoDelete/set', extractor.getAutoDeleteConfig());
			const userManager = new im_v2_lib_user.UserManager();
			const usersPromise = Promise.all([this.#store.dispatch('users/set', extractor.getUsers()), userManager.addUsersToModel(extractor.getAdditionalUsers())]);
			const messages = extractor.getMessages();
			const messageSnapshotsPromise = Promise.all(messages.map(message => this.#store.dispatch('messages/applyRecentGenerationSnapshot', {
				message,
				block: message.block,
				source: 'rest',
				addToChatCollection: false
			})));
			const messagesPromise = messageSnapshotsPromise.then(() => Promise.all([this.#store.dispatch('messages/setChatCollection', {
				messages: messages.map(message => this.#store.getters['messages/getById'](message.id)).filter(Boolean),
				clearCollection: true,
				preservePreviewEvidence: true
			}), this.#store.dispatch('messages/store', extractor.getMessagesToStore()), this.#store.dispatch('messages/pin/setPinned', {
				chatId: extractor.getChatId(),
				pinnedMessages: extractor.getPinnedMessageIds()
			}),
			// An empty block empties the set of the chat, so an answer that carries no block at all
			// - a shallow load, a server older than the client - must not reach the set.
			extractor.hasPersonalPinsBlock() ? this.#store.dispatch('messages/pin/setPersonalPinned', {
				chatId: extractor.getChatId(),
				personalPins: extractor.getPersonalPins()
			}) : null, this.#store.dispatch('messages/reactions/set', extractor.getReactions()), this.#store.dispatch('messages/comments/set', extractor.getCommentInfo())]));
			const copilotManager = new im_v2_lib_copilot.CopilotManager();
			const dialogId = extractor.getDialogId();
			const copilotGenerationState = extractor.getCopilotGenerationState();
			const isCopilotLoadStateActual = this.#isCopilotLoadStateActual(dialogId, copilotLoadStateSnapshot);
			// chat-load is the source of truth for the generation state, but there is nothing to sync when
			// the server sends none and the store has none either — skip the dispatch on every regular chat load
			const hasStoredGenerationState = this.#store.getters['copilot/chats/getGenerationState'](dialogId) !== null;
			const copilotPromise = Promise.all([copilotManager.handleChatLoadResponse(copilotData), isCopilotLoadStateActual && (copilotGenerationState || hasStoredGenerationState) ? this.#store.dispatch('copilot/chats/setGenerationState', {
				dialogId,
				generationState: copilotGenerationState
			}) : null]);
			const collabPromise = this.#store.dispatch('chats/collabs/set', {
				chatId: extractor.getChatId(),
				collabInfo: extractor.getCollabInfo()
			});
			const stickersPromise = Promise.all([this.#store.dispatch('stickers/messages/set', extractor.getStickerMessages()), this.#store.dispatch('stickers/set', extractor.getStickers())]);
			const customPromises = this.updateChatCustomModels(restResult);
			await Promise.all([chatsPromise, filesPromise, usersPromise, messagesPromise, copilotPromise, collabPromise, autoDeletePromise, stickersPromise, ...customPromises]);
			if (extractor.isCopilotChat() && isCopilotLoadStateActual && copilotGenerationState?.status !== im_v2_const.CopilotGenerationStatus.generating) {
				copilotManager.stopCopilotTyping(dialogId, copilotLoadStateSnapshot.inputActions);
			}
			this.#readIncompletePinBlock(extractor);
			return {
				dialogId: extractor.getDialogId(),
				chatId: extractor.getChatId()
			};
		}
		#isCopilotLoadStateActual(dialogId, snapshot) {
			if (!snapshot.dialogId) {
				return true;
			}
			return snapshot.dialogId === dialogId && this.#store.getters['copilot/chats/getGenerationState'](dialogId) === snapshot.generationState;
		}

		/**
		 * The pin block is capped by the controller limit, so the rest is read beside the chat load and
		 * does not hold it back. The truncation reaches the model before the reading starts: until the
		 * set is whole the surfaces over it show the pins but count nothing. Only the common block needs
		 * a tail - a personal set stays under its ceiling of twenty marks per chat.
		 */
		#readIncompletePinBlock(extractor) {
			const chatId = extractor.getChatId();
			const hasNextPage = extractor.hasNextPinsPage();

			// Written for a whole block too: a set that shrank below the cap must stop counting as truncated.
			void this.#store.dispatch('messages/pin/setPinsPaging', {
				chatId,
				hasNextPage
			});
			if (!hasNextPage) {
				return;
			}
			void new im_v2_provider_service_message.PinService().loadPinsTail(chatId, extractor.getDialogId(), extractor.getLastPinnedMessageId());
		}
		#needLayoutRedirect(actionResult) {
			return this.#needRedirectToOpenLinesLayout(actionResult);
		}
		#redirectToLayout(actionResult) {
			const extractor = new ChatDataExtractor(actionResult);
			const layoutManager = im_v2_lib_layout.LayoutManager.getInstance();
			layoutManager.setLastOpenedElement(layoutManager.getLayout().name, '');
			if (this.#needRedirectToOpenLinesLayout(actionResult)) {
				return im_public.Messenger.openLines(extractor.getDialogId());
			}
			return Promise.resolve();
		}
		#needRedirectToOpenLinesLayout(actionResult) {
			const optionOpenLinesV2Activated = im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.openLinesV2);
			if (optionOpenLinesV2Activated) {
				return false;
			}
			const extractor = new ChatDataExtractor(actionResult);
			return extractor.isOpenlinesChat() && main_core.Type.isStringFilled(extractor.getDialogId());
		}
		#isTariffError(actionResult) {
			const errors = new Set([im_v2_const.ErrorCode.collabV2.tariffRestricted]);
			return errors.has(actionResult.code);
		}
		#checkCollabFeatureDisabled(actionResult) {
			const extractor = new ChatDataExtractor(actionResult);
			return extractor.isCollabChat() && !im_v2_lib_feature.TariffManager.collab.isAvailable();
		}
		#checkFeatureDisabled(actionResult) {
			return this.#isTariffError(actionResult) || this.#checkCollabFeatureDisabled(actionResult);
		}
		#openFeatureSlider(actionResult) {
			if (actionResult.code === im_v2_const.ErrorCode.collabV2.tariffRestricted) {
				im_v2_lib_feature.TariffManager.collabV2.openFeatureSlider();
				return;
			}
			im_v2_lib_feature.TariffManager.collab.openFeatureSlider();
		}
	}

	class CreateService {
		async createChat(chatConfig) {
			im_v2_lib_logger.Logger.warn('ChatService: createChat', chatConfig);
			const preparedFields = await this.#prepareFields(chatConfig);
			const payload = {
				data: {
					fields: preparedFields
				}
			};
			const createResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatAdd, payload).catch(([error]) => {
				console.error('ChatService: createChat error:', error);
				im_v2_lib_notifier.Notifier.chat.handleCreateError(error.error());
				throw error;
			});
			const {
				chatId: newChatId
			} = createResult;
			im_v2_lib_logger.Logger.warn('ChatService: createChat result', newChatId);
			const newDialogId = im_v2_lib_utils.Utils.dialog.buildChatDialogId(newChatId);
			this.#addChatToModel(newDialogId, chatConfig);
			im_v2_lib_analytics.Analytics.getInstance().ignoreNextChatOpen(newDialogId);
			return {
				newDialogId,
				newChatId
			};
		}
		async createCollab(collabConfig) {
			im_v2_lib_logger.Logger.warn('ChatService: createCollab', collabConfig);
			const preparedFields = await this.#prepareFields(collabConfig);
			const params = {
				ownerId: preparedFields.ownerId,
				name: preparedFields.title,
				description: preparedFields.description,
				avatarId: preparedFields.avatar,
				moderatorMembers: im_v2_lib_utils.Utils.user.prepareSelectorIds(collabConfig.moderatorMembers),
				permissions: collabConfig.permissions,
				options: {
					...collabConfig.options,
					messagesAutoDeleteDelay: preparedFields.messagesAutoDeleteDelay
				}
			};
			const createResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.socialnetworkCollabCreate, {
				data: params
			}).catch(([error]) => {
				console.error('ChatService: createCollab error:', error);
				im_v2_lib_notifier.Notifier.collab.handleCreateError(error);
				throw error;
			});
			const {
				chatId: newChatId
			} = createResult;
			im_v2_lib_logger.Logger.warn('ChatService: createCollab result', newChatId);
			const newDialogId = im_v2_lib_utils.Utils.dialog.buildChatDialogId(newChatId);
			this.#addCollabToModel(newDialogId, preparedFields);
			im_v2_lib_analytics.Analytics.getInstance().ignoreNextChatOpen(newDialogId);
			return {
				newDialogId,
				newChatId
			};
		}
		async #prepareFields(chatConfig) {
			const preparedConfig = {
				...chatConfig
			};
			if (preparedConfig.type) {
				preparedConfig.type = this.#prepareType(preparedConfig.type);
			}
			if (preparedConfig.entityType) {
				preparedConfig.entityType = this.#prepareType(preparedConfig.entityType);
			}
			if (preparedConfig.avatar) {
				preparedConfig.avatar = await im_v2_lib_utils.Utils.file.getBase64(chatConfig.avatar);
			}
			return preparedConfig;
		}
		#addCollabToModel(newDialogId, collabConfig) {
			void im_v2_application_core.Core.getStore().dispatch('chats/set', {
				dialogId: newDialogId,
				type: im_v2_const.ChatType.collab,
				name: collabConfig.title
			});
		}
		#addChatToModel(newDialogId, chatConfig) {
			let chatType = chatConfig.searchable ? im_v2_const.ChatType.open : im_v2_const.ChatType.chat;
			if (main_core.Type.isStringFilled(chatConfig.entityType)) {
				chatType = chatConfig.entityType;
			}
			if (main_core.Type.isStringFilled(chatConfig.type)) {
				chatType = chatConfig.type;
			}
			void im_v2_application_core.Core.getStore().dispatch('chats/set', {
				dialogId: newDialogId,
				type: chatType,
				name: chatConfig.title,
				role: im_v2_lib_roleManager.getChatRoleForUser(chatConfig),
				parentChatId: chatConfig.parentChatId ?? 0,
				permissions: {
					manageUi: chatConfig.manageUi,
					manageSettings: chatConfig.manageSettings,
					manageUsersAdd: chatConfig.manageUsersAdd,
					manageUsersDelete: chatConfig.manageUsersDelete,
					manageMessages: chatConfig.manageMessages,
					manageGuestInvites: chatConfig.manageGuestInvites
				}
			});
		}
		#prepareType(type) {
			return im_v2_lib_utils.Utils.text.convertCamelToSnakeCase(type).toUpperCase();
		}
	}

	class UpdateService {
		detachToParent(dialogId) {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatDetachToParent, {
				data: {
					dialogId
				}
			}).then(() => {
				this.#updateParentChatInModels(dialogId, im_v2_const.ParentChatScope.topLevel);
			}).catch(([error]) => {
				console.error('ChatService: detachToParent error:', error);
			});
		}
		attachToParent(dialogId, parentChatId) {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatAttachToParent, {
				data: {
					dialogId,
					parentChatId
				}
			}).then(() => {
				this.#updateParentChatInModels(dialogId, parentChatId);
			}).catch(([error]) => {
				console.error('ChatService: attachToParent error:', error);
			});
		}
		async prepareAvatar(avatarFile) {
			if (!ui_uploader_core.isResizableImage(avatarFile)) {
				return Promise.reject(new Error('UpdateService: prepareAvatar: incorrect image'));
			}
			const MAX_AVATAR_SIZE = 180;
			const {
				preview: resizedAvatar
			} = await ui_uploader_core.resizeImage(avatarFile, {
				width: MAX_AVATAR_SIZE,
				height: MAX_AVATAR_SIZE
			});
			return resizedAvatar;
		}
		async changeAvatar(chatId, avatarFile) {
			im_v2_lib_logger.Logger.warn('ChatService: changeAvatar', chatId, avatarFile);
			const avatarInBase64 = await im_v2_lib_utils.Utils.file.getBase64(avatarFile);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatUpdateAvatar, {
				data: {
					id: chatId,
					avatar: avatarInBase64
				}
			}).catch(([error]) => {
				console.error('ChatService: changeAvatar error:', error);
			});
		}
		async updateChat(chatId, chatConfig) {
			im_v2_lib_logger.Logger.warn(`ChatService: updateChat, chatId: ${chatId}`, chatConfig);
			const preparedFields = await this.#prepareFields(chatConfig);
			const payload = {
				id: chatId,
				fields: preparedFields
			};
			const updateResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatUpdate, {
				data: payload
			}).catch(([error]) => {
				console.error('ChatService: updateChat error:', error);
				im_v2_lib_notifier.Notifier.chat.onUpdateError();
				throw error;
			});
			im_v2_lib_logger.Logger.warn('ChatService: updateChat result', updateResult);
			const dialogId = im_v2_lib_utils.Utils.dialog.buildChatDialogId(chatId);
			await this.#updateChatInModel(dialogId, chatConfig);
			return updateResult;
		}
		async updateCollab(dialogId, collabConfig) {
			im_v2_lib_logger.Logger.warn(`ChatService: updateCollab, dialogId: ${dialogId}`, collabConfig);
			const preparedFields = await this.#prepareFields(collabConfig);
			let payload = {
				dialogId,
				name: preparedFields.title,
				description: preparedFields.description,
				avatarId: preparedFields.avatar
			};
			if (collabConfig.groupSettings) {
				const groupSettings = collabConfig.groupSettings;
				payload = {
					...payload,
					ownerId: groupSettings.ownerId,
					addModeratorMembers: im_v2_lib_utils.Utils.user.prepareSelectorIds(groupSettings.addModeratorMembers),
					deleteModeratorMembers: im_v2_lib_utils.Utils.user.prepareSelectorIds(groupSettings.deleteModeratorMembers),
					permissions: groupSettings.permissions,
					options: groupSettings.options
				};
			}
			const updateResult = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.socialnetworkCollabUpdate, {
				data: payload
			}).catch(([error]) => {
				console.error('ChatService: updateCollab error:', error);
				im_v2_lib_notifier.Notifier.collab.handleUpdateError(error);
				throw error;
			});
			im_v2_lib_logger.Logger.warn('ChatService: updateCollab result', updateResult);
			return updateResult;
		}
		async getMemberEntities(chatId) {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMemberEntitiesList, {
				data: {
					chatId
				}
			}).catch(([error]) => {
				console.error('ChatService: getMemberEntities error:', error);
			});
		}
		async #prepareFields(chatConfig) {
			const preparedConfig = {
				...chatConfig
			};
			if (preparedConfig.avatar) {
				preparedConfig.avatar = await im_v2_lib_utils.Utils.file.getBase64(chatConfig.avatar);
			}
			return preparedConfig;
		}
		#updateChatInModel(dialogId, chatConfig) {
			const permissions = {
				manageUi: chatConfig.manageUi,
				manageSettings: chatConfig.manageSettings,
				manageUsersAdd: chatConfig.manageUsersAdd,
				manageUsersDelete: chatConfig.manageUsersDelete,
				manageMessages: chatConfig.manageMessages,
				manageGuestInvites: chatConfig.manageGuestInvites
			};
			// do not pass keys the form did not set: during the deep merge in the model
			// undefined would overwrite previously stored values (manageGuestInvites/manageSettings)
			Object.keys(permissions).forEach(key => {
				if (permissions[key] === undefined) {
					delete permissions[key];
				}
			});
			return im_v2_application_core.Core.getStore().dispatch('chats/update', {
				dialogId,
				fields: {
					name: chatConfig.title,
					description: chatConfig.description,
					ownerId: chatConfig.ownerId,
					role: im_v2_lib_roleManager.getChatRoleForUser(chatConfig),
					permissions
				}
			});
		}
		#updateParentChatInModels(dialogId, parentChatId) {
			void im_v2_application_core.Core.getStore().dispatch('chats/update', {
				dialogId,
				fields: {
					parentChatId
				}
			});
			void im_v2_application_core.Core.getStore().dispatch('recent/hide', {
				dialogId
			});
		}
	}

	class RenameService {
		#store;
		#restClient;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		renameChat(dialogId, newName) {
			im_v2_lib_logger.Logger.warn('ChatService: renameChat', dialogId, newName);
			if (newName === '') {
				return Promise.resolve();
			}
			const dialog = this.#store.getters['chats/get'](dialogId);
			const oldName = dialog.name;
			const isCopilot = dialog.type === im_v2_const.ChatType.copilot;
			const previousCopilot = isCopilot ? this.#store.state.copilot?.chats.collection[dialogId] : null;
			const previousFlags = {
				titleIsCustom: previousCopilot?.titleIsCustom ?? false,
				titleIsDefault: previousCopilot?.titleIsDefault ?? false
			};
			let confirmedTitle = null;
			let hasConfirmedManualTitle = previousFlags.titleIsCustom && !previousFlags.titleIsDefault;
			let unsubscribe = () => {};
			this.#updateChatTitleInModel(dialogId, newName);
			const optimisticName = this.#store.getters['chats/get'](dialogId).name;
			if (isCopilot) {
				this.#store.dispatch('copilot/chats/setTitleIsDefault', {
					dialogId,
					titleIsDefault: false
				});
				unsubscribe = this.#store.subscribe(mutation => {
					const payload = mutation.payload;
					if (payload?.dialogId !== dialogId) {
						return;
					}
					if (['copilot/chats/update', 'copilot/chats/add'].includes(mutation.type) && main_core.Type.isString(payload.confirmedTitle) && (!payload.titleIsAutomatic || !hasConfirmedManualTitle)) {
						confirmedTitle = payload.confirmedTitle;
						hasConfirmedManualTitle ||= !payload.titleIsAutomatic;
					}
				});
			}
			return this.#restClient.callMethod(im_v2_const.RestMethod.imChatUpdateTitle, {
				dialog_id: dialogId,
				title: newName
			}).then(result => {
				unsubscribe();
				return result;
			}, result => {
				try {
					if (!isCopilot) {
						this.#updateChatTitleInModel(dialogId, oldName);
					} else if (this.#store.getters['chats/get'](dialogId)?.name === optimisticName) {
						this.#updateChatTitleInModel(dialogId, confirmedTitle ?? oldName);
						if (confirmedTitle === null) {
							const current = this.#store.state.copilot.chats.collection[dialogId];
							this.#store.commit('copilot/chats/delete', dialogId);
							this.#store.commit('copilot/chats/add', {
								dialogId,
								fields: {
									...current,
									...previousFlags
								}
							});
						}
					}
					console.error('ChatService: renameChat error', result.error());
					im_v2_lib_notifier.Notifier.chat.onRenameError();
				} finally {
					unsubscribe();
				}
				return null;
			});
		}
		#updateChatTitleInModel(dialogId, title) {
			this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					name: title
				}
			});
		}
	}

	class MuteService {
		#store;
		#restClient;
		#sendMuteRequestDebounced;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
			const DEBOUNCE_TIME = 500;
			this.#sendMuteRequestDebounced = main_core.Runtime.debounce(this.#sendMuteRequest, DEBOUNCE_TIME);
		}
		muteChat(dialogId) {
			im_v2_lib_logger.Logger.warn('ChatService: muteChat', dialogId);
			void this.#store.dispatch('chats/mute', {
				dialogId
			});
			const queryParams = {
				dialog_id: dialogId,
				action: 'Y'
			};
			this.#sendMuteRequestDebounced(queryParams);
		}
		unmuteChat(dialogId) {
			im_v2_lib_logger.Logger.warn('ChatService: unmuteChat', dialogId);
			void this.#store.dispatch('chats/unmute', {
				dialogId
			});
			const queryParams = {
				dialog_id: dialogId,
				action: 'N'
			};
			this.#sendMuteRequestDebounced(queryParams);
		}
		#sendMuteRequest(queryParams) {
			const {
				dialog_id: dialogId,
				action
			} = queryParams;
			return this.#restClient.callMethod(im_v2_const.RestMethod.imChatMute, queryParams).catch(result => {
				const actionText = action === 'Y' ? 'muting' : 'unmuting';
				console.error(`Im.RecentList: error ${actionText} chat`, result.error());
				const actionType = action === 'Y' ? 'chats/unmute' : 'chats/mute';
				void this.#store.dispatch(actionType, {
					dialogId
				});
			});
		}
	}

	class PinService {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		pinChat(dialogId, folderId = null) {
			im_v2_lib_logger.Logger.warn('PinService: pinChat', dialogId, folderId);
			this.#writePinnedState(dialogId, folderId, true);
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2RecentPin, {
				data: this.#getRequestData(dialogId, folderId)
			}).catch(([error]) => {
				console.error('PinService: error pinning chat', error);
				im_v2_lib_notifier.Notifier.recent.handlePinError(error);
				this.#writePinnedState(dialogId, folderId, false);
			});
		}
		unpinChat(dialogId, folderId = null) {
			im_v2_lib_logger.Logger.warn('PinService: unpinChat', dialogId, folderId);
			this.#writePinnedState(dialogId, folderId, false);
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2RecentUnpin, {
				data: this.#getRequestData(dialogId, folderId)
			}).catch(([error]) => {
				console.error('PinService: error unpinning chat', error);
				im_v2_lib_notifier.Notifier.recent.onUnpinError();
				this.#writePinnedState(dialogId, folderId, true);
			});
		}

		// The same rule the reading side follows (see RecentManager.getPinnedIds): the set of a folder is
		// touched only while the server writes pins per folder. The scope of the gesture bounds both the
		// optimistic write and its rollback, so a pin made inside a folder is taken back from the set of
		// that folder and never from the flag of the row. With the feature off the folder named by the
		// gesture is ignored by the server, which fans the pin out instead - the flag of the row is then
		// the only state worth writing.
		#writePinnedState(dialogId, folderId, pinned) {
			const useFolderSet = main_core.Type.isNumber(folderId) && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderScopedPinsAvailable);
			if (useFolderSet) {
				this.#store.commit('recent/pinned/toggleInFolder', {
					folderId,
					dialogId: String(dialogId),
					pinned
				});
				return;
			}
			void this.#store.dispatch('recent/pin', {
				dialogId,
				action: pinned
			});
		}

		// The folder rides the request only when the caller named one. Without it the server resolves the
		// scope by the chat itself - that is what the sidebar header menu relies on.
		#getRequestData(dialogId, folderId) {
			if (main_core.Type.isNumber(folderId)) {
				return {
					dialogId,
					folderId
				};
			}
			return {
				dialogId
			};
		}
	}

	const READ_TIMEOUT = 300;
	class ReadService {
		#store;
		#restClient;
		#messagesToRead = {};
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		readAllByRecentType(recentType, parentChatId) {
			this.#clearSectionOnClient(recentType, parentChatId);
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatReadByRecentType, {
				data: {
					recentSection: recentType,
					parentId: parentChatId
				}
			}).catch(([error]) => {
				console.error('ReadService: readAllByRecentType error', error);
			});
		}
		readAllByFolder(folderId, definitions) {
			im_v2_lib_logger.Logger.warn('ReadService: readAllByFolder', folderId);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2FolderReadAll, {
				data: {
					folderId
				}
			}).then(() => {
				definitions.forEach(({
					recentSection,
					parentChatId
				}) => {
					this.#clearSectionOnClient(recentSection, parentChatId);
				});
			}, ([error]) => {
				console.error('ReadService: readAllByFolder error', error);
				im_v2_lib_notifier.Notifier.folder.onReadAllError();
			});
		}
		readAll() {
			im_v2_lib_logger.Logger.warn('ReadService: readAll');
			im_v2_lib_counter.CounterManager.clearAllCounters();
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatReadAll).catch(([error]) => {
				console.error('ReadService: readAll error', error);
			});
		}
		readDialog(dialogId) {
			im_v2_lib_logger.Logger.warn('ReadService: readDialog', dialogId);
			const {
				chatId
			} = this.#store.getters['chats/get'](dialogId);
			void this.#store.dispatch('counters/clearById', {
				chatId,
				keepNonAnswered: true
			});
			this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatRead, {
				dialogId
			}).catch(result => {
				console.error('ReadService: error reading chat', result.error());
			});
		}
		unreadDialog(dialogId) {
			im_v2_lib_logger.Logger.warn('ReadService: unreadDialog', dialogId);
			this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatUnread, {
				dialogId
			}).catch(result => {
				console.error('ReadService: error setting chat as unread', result.error());
			});
		}
		readMessage(chatId, messageId) {
			if (!this.#messagesToRead[chatId]) {
				this.#messagesToRead[chatId] = new Set();
			}
			this.#messagesToRead[chatId].add(messageId);
			clearTimeout(this.readTimeout);
			this.readTimeout = setTimeout(() => {
				Object.entries(this.#messagesToRead).forEach(([rawChatId, messageIds]) => {
					void this.#readMessagesForChat(rawChatId, messageIds);
				});
			}, READ_TIMEOUT);
		}
		async readChatQueuedMessages(chatId) {
			if (!this.#messagesToRead[chatId]) {
				return;
			}
			clearTimeout(this.readTimeout);
			void this.#readMessagesForChat(chatId, this.#messagesToRead[chatId]);
		}
		clearDialogMark(dialogId) {
			im_v2_lib_logger.Logger.warn('ReadService: clear dialog mark', dialogId);
			const {
				markedId,
				chatId
			} = this.#store.getters['chats/get'](dialogId);
			const unreadStatus = this.#store.getters['counters/getUnreadStatus'](chatId);
			if (markedId === 0 && !unreadStatus) {
				return;
			}
			void this.#store.dispatch('counters/setUnreadStatus', {
				chatId,
				status: false
			});
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					markedId: 0
				}
			});
			this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatRead, {
				dialogId,
				onlyRecent: 'Y'
			}).catch(result => {
				console.error('ReadService: error clearing dialog mark', result.error());
			});
		}
		#clearSectionOnClient(recentType, parentChatId) {
			im_v2_lib_counter.CounterManager.clearCountersByRecentType(recentType, parentChatId);
		}
		async #readMessagesForChat(rawChatId, messageIds) {
			const queueChatId = Number.parseInt(rawChatId, 10);
			im_v2_lib_logger.Logger.warn('ReadService: readMessages', messageIds);
			if (messageIds.size === 0) {
				return true;
			}
			const copiedMessageIds = [...messageIds];
			delete this.#messagesToRead[queueChatId];
			const readMessagesCount = await this.#readMessageOnClient(queueChatId, copiedMessageIds);
			im_v2_lib_logger.Logger.warn('ReadService: readMessage, need to reduce counter by', readMessagesCount);
			await this.#decreaseChatCounter(queueChatId, readMessagesCount);
			const readResult = await this.#readMessageOnServer(queueChatId, copiedMessageIds).catch(([error]) => {
				console.error('ReadService: error reading message', error);
			});
			this.#checkChatCounter(readResult);
			return true;
		}
		#readMessageOnClient(chatId, messageIds) {
			const maxMessageId = Math.max(...messageIds);
			const dialog = this.#getDialogByChatId(chatId);
			const fields = {};
			if (maxMessageId > dialog.lastReadId) {
				fields.lastId = maxMessageId;
			}

			// the local mark stands for the unread the server created for it, so it ends where that unread
			// does - on the marked message being read out (CONTRACT-UNREAD-01)
			if (dialog.localMarkedId > 0 && maxMessageId >= dialog.localMarkedId) {
				fields.localMarkedId = 0;
				im_v2_lib_channel.ThreadManager.forgetLocalMark(dialog.dialogId);
			}
			if (Object.keys(fields).length > 0) {
				void this.#store.dispatch('chats/update', {
					dialogId: this.#getDialogIdByChatId(chatId),
					fields
				});
			}
			return this.#store.dispatch('messages/readMessages', {
				chatId,
				messageIds
			});
		}
		#decreaseChatCounter(chatId, readMessagesCount) {
			const currentCounter = this.#store.getters['counters/getCounterByChatId'](chatId);
			const shouldSkipLocalUpdate = currentCounter >= im_v2_lib_counter.CounterManager.getCounterDisplayLimit();
			if (shouldSkipLocalUpdate) {
				return Promise.resolve();
			}
			let newCounter = currentCounter - readMessagesCount;
			if (newCounter < 0) {
				newCounter = 0;
			}
			return this.#store.dispatch('counters/setCounter', {
				chatId,
				counter: newCounter
			});
		}
		#readMessageOnServer(chatId, messageIds) {
			im_v2_lib_logger.Logger.warn('ReadService: readMessages on server', messageIds);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatMessageRead, {
				data: {
					chatId,
					ids: messageIds,
					actionUuid: im_v2_lib_uuid.UuidManager.getInstance().getActionUuid()
				}
			});
		}
		#checkChatCounter(readResult) {
			if (!readResult) {
				return;
			}
			const {
				chatId,
				counter
			} = readResult;
			const currentCounter = this.#store.getters['counters/getCounterByChatId'](chatId);
			if (currentCounter > counter) {
				im_v2_lib_logger.Logger.warn('ReadService: counter from server is lower than local one', currentCounter, counter);
				void this.#store.dispatch('counters/setCounter', {
					chatId,
					counter
				});
			}
		}
		#getDialogIdByChatId(chatId) {
			const dialog = this.#store.getters['chats/getByChatId'](chatId);
			if (!dialog) {
				return 0;
			}
			return dialog.dialogId;
		}
		#getDialogByChatId(chatId) {
			return this.#store.getters['chats/getByChatId'](chatId);
		}
	}

	const UNREPORTED_CALL_ERROR = {
		code: '',
		customData: null,
		message: ''
	};
	class UserService {
		#store;
		#restClient;

		// static: every component creates its own service instance, but in-flight guards must be app-wide
		static #joiningChats = new Set();
		static #leavingChats = new Set();
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
		}
		async leaveChat(dialogId) {
			if (UserService.#leavingChats.has(dialogId)) {
				return;
			}
			UserService.#leavingChats.add(dialogId);
			const queryParams = {
				dialogId,
				userId: im_v2_application_core.Core.getUserId()
			};
			try {
				await this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatDeleteUser, queryParams);
				this.#onChatLeave(dialogId);
			} catch (result) {
				console.error('UserService: leave chat error', result.error());
				im_v2_lib_notifier.Notifier.chat.handleLeaveError(result.error());
			} finally {
				UserService.#leavingChats.delete(dialogId);
			}
		}
		async leaveCollab(dialogId) {
			const payload = {
				data: {
					dialogId
				}
			};
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.socialnetworkMemberLeave, payload);
				this.#onChatLeave(dialogId);
			} catch (errors) {
				console.error('UserService: leave collab error', errors[0]);
				im_v2_lib_notifier.Notifier.collab.onLeaveError(errors[0]);
			}
		}
		async kickUserFromChat(dialogId, userId) {
			const queryParams = {
				dialogId,
				userId
			};
			await this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatDeleteUser, queryParams).catch(result => {
				console.error('UserService: error kicking from chat', result.error());
				im_v2_lib_notifier.Notifier.chat.handleUserKickError(result.error());
			});
		}
		async kickUserFromCollab(dialogId, userId) {
			const members = im_v2_lib_utils.Utils.user.prepareSelectorIds(userId);
			const payload = {
				data: {
					dialogId,
					members
				}
			};
			await im_v2_lib_rest.runAction(im_v2_const.RestMethod.socialnetworkMemberDelete, payload).catch(([error]) => {
				console.error('UserService: error kicking from collab', error);
				im_v2_lib_notifier.Notifier.collab.onKickUserError(error);
			});
		}
		addToChat(addConfig) {
			const {
				chatId,
				members,
				showHistory
			} = addConfig;
			const payload = {
				data: {
					chatId,
					userIds: members,
					hideHistory: !showHistory
				}
			};
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatAddUsers, payload).catch(([error]) => {
				console.error('UserService: error adding to chat', error);
				throw error;
			});
		}
		async addSelection(selectionConfig) {
			const {
				chatId,
				userIds,
				nodes,
				showHistory
			} = selectionConfig;
			const [usersError, nodesError] = await Promise.all([this.#addUsers(chatId, userIds, showHistory), this.#linkNodes(chatId, nodes)]);
			if (!usersError && !nodesError) {
				return true;
			}
			im_v2_lib_notifier.Notifier.chat.handleSelectionAddError(usersError, nodesError);
			return false;
		}
		async joinChat(dialogId) {
			if (UserService.#joiningChats.has(dialogId)) {
				return false;
			}
			UserService.#joiningChats.add(dialogId);
			im_v2_lib_logger.Logger.warn(`UserService: join chat ${dialogId}`);
			const {
				role: previousRole,
				type
			} = this.#store.getters['chats/get'](dialogId, true);
			const isChannelSubscription = this.#isChannelSubscription(dialogId, type);
			const isThreadSubscription = type === im_v2_const.ChatType.comment && !isChannelSubscription;
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					role: im_v2_const.UserRole.member
				}
			});
			try {
				await this.#restClient.callMethod(im_v2_const.RestMethod.imV2ChatJoin, {
					dialogId
				});
				if (isChannelSubscription) {
					im_v2_lib_notifier.Notifier.chat.onChannelSubscribeComplete();
				} else if (isThreadSubscription) {
					im_v2_lib_notifier.Notifier.chat.onThreadSubscribeComplete();
				}
				return true;
			} catch (result) {
				console.error('UserService: error joining chat', result.error());
				void this.#store.dispatch('chats/update', {
					dialogId,
					fields: {
						role: previousRole
					}
				});
				im_v2_lib_notifier.Notifier.chat.handleJoinError(isChannelSubscription);
				return false;
			} finally {
				UserService.#joiningChats.delete(dialogId);
			}
		}
		addManager(dialogId, userId) {
			im_v2_lib_logger.Logger.warn(`UserService: add manager ${userId} to ${dialogId}`);
			const {
				managerList
			} = this.#store.getters['chats/get'](dialogId);
			if (managerList.includes(userId)) {
				return;
			}
			const newManagerList = [...managerList, userId];
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					managerList: newManagerList
				}
			});
			const payload = {
				data: {
					dialogId,
					userIds: [userId]
				}
			};
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatAddManagers, payload).catch(([error]) => {
				console.error('UserService: add manager error', error);
			});
		}
		removeManager(dialogId, userId) {
			im_v2_lib_logger.Logger.warn(`UserService: remove manager ${userId} from ${dialogId}`);
			const {
				managerList
			} = this.#store.getters['chats/get'](dialogId);
			if (!managerList.includes(userId)) {
				return;
			}
			const newManagerList = managerList.filter(managerId => managerId !== userId);
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					managerList: newManagerList
				}
			});
			const payload = {
				data: {
					dialogId,
					userIds: [userId]
				}
			};
			im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatDeleteManagers, payload).catch(([error]) => {
				console.error('UserService: remove manager error', error);
			});
		}

		// Joining the comments of a post cascades into the channel itself, so the subscription is announced
		// as a channel one. A thread of any other parent gives no such cascade (LBS 96) and is announced as
		// a subscription to the discussion: the parent decides, never the type of the discussion chat.
		#isChannelSubscription(dialogId, type) {
			if (type !== im_v2_const.ChatType.comment) {
				return im_v2_lib_channel.ChannelManager.isChannel(dialogId);
			}
			const parentChat = this.#store.getters['chats/getParent'](dialogId);
			return Boolean(parentChat) && im_v2_lib_channel.ChannelManager.isChannel(parentChat.dialogId);
		}
		async #addUsers(chatId, userIds, showHistory) {
			if (userIds.length === 0) {
				return null;
			}
			return this.addToChat({
				chatId,
				members: userIds,
				showHistory
			}).then(() => null).catch(error => error ?? UNREPORTED_CALL_ERROR);
		}
		async #linkNodes(chatId, nodes) {
			if (nodes.length === 0) {
				return null;
			}
			const payload = {
				data: {
					chatId,
					entities: nodes
				}
			};
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatStructureLink, payload).then(() => null).catch(([error]) => {
				console.error('UserService: error linking structure nodes to chat', error);
				return error ?? UNREPORTED_CALL_ERROR;
			});
		}
		#onChatLeave(dialogId) {
			// open channel stays readable after unsubscribe: keep its load state and show the join CTA again
			const {
				type
			} = this.#store.getters['chats/get'](dialogId, true);
			const isOpenChannel = type === im_v2_const.ChatType.openChannel;
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: isOpenChannel ? {
					role: im_v2_const.UserRole.guest
				} : {
					inited: false,
					role: im_v2_const.UserRole.guest
				}
			});
			void this.#store.dispatch('recent/pin', {
				dialogId,
				action: false
			});
			void this.#store.dispatch('recent/hide', {
				dialogId
			});
			if (!isOpenChannel) {
				im_v2_lib_layout.LayoutManager.getInstance().clearCurrentChat(dialogId);
			}
		}
	}

	const RECENT_SERVICE_EXTENSION = 'im.v2.provider.service.recent';

	// What the server managed to report while the request was in flight: anything that makes the snapshot
	// of the counter outdated - the read of the chat, a new message - and the cleanup it did apply.

	class ClearChatHistoryService {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		clearHistoryForSelf(dialogId) {
			return this.#clearHistory(dialogId, im_v2_const.RestMethod.imV2ChatClearHistory);
		}
		clearHistoryForAll(dialogId) {
			return this.#clearHistory(dialogId, im_v2_const.RestMethod.imV2ChatClearHistoryForAll);
		}
		#clearHistory(dialogId, method) {
			im_v2_lib_logger.Logger.warn(`ClearChatHistoryService: clearHistory, dialogId: ${dialogId}, method: ${method}`);
			const chat = this.#store.getters['chats/get'](dialogId, true);
			const {
				chatId
			} = chat;
			if (!chatId) {
				return Promise.resolve();
			}
			const lastId = this.#getKnownLastMessageId(chat);
			const snapshot = this.#getChatSnapshot(chatId, dialogId, lastId);
			this.#clearChatStores(chatId, dialogId, lastId);
			main_core_events.EventEmitter.emit(im_v2_const.EventType.dialog.onHistoryCleared, {
				chatId,
				lastId
			});

			// the optimistic writes are committed by now, so the watch only sees what comes after them
			const serverWatch = this.#watchServerUpdates(chatId);
			return im_v2_lib_rest.runAction(method, {
				data: {
					dialogId
				}
			}).then(() => {
				serverWatch.stop();
			}).catch(([error]) => {
				im_v2_lib_logger.Logger.error('ClearChatHistoryService: clearHistory error:', error);
				const restore = () => {
					const serverUpdates = serverWatch.getUpdates();
					serverWatch.stop();
					this.#restoreChatState(chatId, dialogId, snapshot, serverUpdates);
				};
				im_v2_lib_notifier.Notifier.chat.onClearError(restore, serverWatch.stop);
			});
		}

		/**
		 * The optimistic clear is kept as it is; the recovery re-requests what the client dropped, so
		 * the messenger opened as a slider does not take the page under it down with a reload. A cleanup
		 * the server did apply and reported by pull meanwhile is the state of the server itself, so what
		 * that event has written is left alone and only the rest is put back.
		 */
		#restoreChatState(chatId, dialogId, snapshot, serverUpdates) {
			const {
				counterChanged,
				historyCleared
			} = serverUpdates;

			// the borders have to be gone before the requests go out: the responses are written through
			// messages/setChatCollection, recent/set and the panels, each of which drops what its border covers
			this.#restoreHistoryBorder(chatId, dialogId, snapshot, historyCleared);
			new im_v2_provider_service_message.MessageService({
				chatId
			}).reloadMessageList();
			this.#restoreLastMessageId(dialogId, snapshot, historyCleared);
			this.#restoreCounterState(chatId, snapshot, counterChanged);
			void this.#reloadRecentList();

			// the emptied panels ask the server for their data only while the chat is off the inited list
			void this.#store.dispatch('sidebar/resetInited', chatId);
		}

		/**
		 * The clear wrote the border through Math.max, so the value it left is the higher of the two, and
		 * expectedLastId keeps the restore off a border somebody has moved since. The value alone tells a
		 * confirmed cleanup apart no more though - the pull event of the server takes the newest message
		 * of the chat just as the optimistic clear did - so that one is recognised by the mutation it
		 * commits, and its border stays: the messages behind it are gone for good.
		 *
		 * The sidebar panels are taken back by the border of the messages: the two are written by the same
		 * callers with the same value - this clear and the pull event of a cleanup - so a panel holds no
		 * border of its own to snapshot. The recent list is keyed by dialog and keeps a border of its own.
		 */
		#restoreHistoryBorder(chatId, dialogId, snapshot, historyCleared) {
			if (historyCleared) {
				return;
			}
			const expectedLastId = Math.max(snapshot.historyBorder, snapshot.lastMessageId);
			void this.#store.dispatch('messages/revertHistoryBorder', {
				chatId,
				expectedLastId,
				lastId: snapshot.historyBorder
			});
			void this.#store.dispatch('sidebar/revertHistoryBorder', {
				chatId,
				expectedLastId,
				lastId: snapshot.historyBorder
			});
			void this.#store.dispatch('recent/revertHistoryBorder', {
				dialogId,
				expectedLastId: Math.max(snapshot.recentHistoryBorder, snapshot.lastMessageId),
				lastId: snapshot.recentHistoryBorder
			});
		}

		/**
		 * Neither the message list nor the recent list is asked for this field - the first one requests
		 * messages, the second one reaches the chat only while it is on the first page - so the recovery
		 * puts it back itself. The field only grows, so a message that arrived while the request was in
		 * flight already raised it above the snapshot and stays untouched. A confirmed cleanup is the one
		 * case the snapshot is wrong: it names a message the server has deleted, while the pull event has
		 * already written the id of what is left of the chat.
		 */
		#restoreLastMessageId(dialogId, snapshot, historyCleared) {
			if (historyCleared) {
				return;
			}
			const chat = this.#store.getters['chats/get'](dialogId, true);
			const restoredId = Math.max(chat.lastMessageId, snapshot.lastMessageId);
			if (restoredId === chat.lastMessageId) {
				return;
			}
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					lastMessageId: restoredId
				}
			});
		}

		/**
		 * The counter has no request of its own - it comes with the init data and the pull event - so the
		 * recovery puts back the value the clear found instead of reading it from the server. Anything
		 * that has written the counter meanwhile is newer than the snapshot and is left as it is: a zero
		 * of its own is indistinguishable from the zero of the optimistic clear.
		 */
		#restoreCounterState(chatId, snapshot, counterChanged) {
			if (counterChanged) {
				return;
			}
			const {
				counter,
				isMarkedAsUnread
			} = this.#getCounterState(chatId);
			if (counter !== 0 || isMarkedAsUnread) {
				return;
			}
			void this.#store.dispatch('counters/setCounter', {
				chatId,
				counter: snapshot.counter
			});
			void this.#store.dispatch('counters/setUnreadStatus', {
				chatId,
				status: snapshot.isMarkedAsUnread
			});
		}

		/**
		 * The watch ends with the operation, and every way out of it stops the watch: the answer of the
		 * server, the restore, the notification of the refusal closing - nothing can ask for the updates
		 * after that - and both of its bits being set, they are all the restore reads. Any of them can
		 * come first, so stopping again does nothing.
		 */
		#watchServerUpdates(chatId) {
			const updates = {
				counterChanged: false,
				historyCleared: false
			};
			let unsubscribe = null;
			const stop = () => {
				unsubscribe?.();
				unsubscribe = null;
			};
			unsubscribe = this.#store.subscribe(mutation => {
				if (this.#updatesChatCounter(mutation, chatId)) {
					updates.counterChanged = true;
				}
				if (this.#clearsChatHistory(mutation, chatId)) {
					updates.historyCleared = true;
				}
				if (updates.counterChanged && updates.historyCleared) {
					stop();
				}
			});
			return {
				getUpdates: () => ({
					...updates
				}),
				stop
			};
		}

		/**
		 * The border of a cleanup is written by messages/clearChatCollection alone, and only by the calls
		 * that carry one: leaving a chat, deleting it and loading it empty the same collection without the
		 * server removing anything. So a border committed after the optimistic clear can only come from
		 * the pull event of a cleanup the server did apply.
		 */
		#clearsChatHistory(mutation, chatId) {
			return mutation.type === 'messages/setHistoryBorder' && mutation.payload.chatId === chatId;
		}
		#updatesChatCounter(mutation, chatId) {
			const {
				type,
				payload
			} = mutation;
			switch (type) {
				case 'counters/clearCollection':
					return true;
				case 'counters/delete':
				case 'counters/resetToIndicator':
					return payload === chatId;
				case 'counters/setCounters':
					return payload.some(counterItem => counterItem.chatId === chatId);
				case 'counters/setCounter':
				case 'counters/setUnreadStatus':
					return payload.chatId === chatId;
				default:
					return false;
			}
		}
		#getChatSnapshot(chatId, dialogId, lastId) {
			return {
				...this.#getCounterState(chatId),
				lastMessageId: lastId,
				historyBorder: this.#store.getters['messages/getHistoryBorder'](chatId),
				recentHistoryBorder: this.#store.getters['recent/getHistoryBorder'](dialogId)
			};
		}
		#getCounterState(chatId) {
			return {
				counter: this.#store.getters['counters/getCounterByChatId'](chatId),
				isMarkedAsUnread: this.#store.getters['counters/getUnreadStatus'](chatId)
			};
		}

		// the recent service is needed on this failure branch alone, so the bundle does not depend on it
		async #reloadRecentList() {
			try {
				const {
					BaseRecentService
				} = await main_core.Runtime.loadExtension(RECENT_SERVICE_EXTENSION);
				await new BaseRecentService().loadFirstPage();
			} catch (error) {
				im_v2_lib_logger.Logger.error('ClearChatHistoryService: recent restore error:', error);
			}
		}

		/**
		 * The border of the cleanup comes with the pull event, which is not here yet, so the optimistic
		 * clear takes the newest message this client knows about. A message that arrives later gets a
		 * bigger id and is left alone; the pull event then repeats the clear with the border of the server.
		 */
		#getKnownLastMessageId(chat) {
			const lastLoadedMessageId = this.#store.getters['messages/getLastId'](chat.chatId);
			return Math.max(chat.lastMessageId, lastLoadedMessageId);
		}

		/**
		 * Cleared optimistically is only what {@link #restoreChatState} can put back: the request may be
		 * refused, and a store emptied with nothing to refill it stays empty until the page is reloaded.
		 * Pins and anchors have no such request, so they wait for the pull event, which reaches the
		 * initiator of the cleanup as well.
		 *
		 * The border goes to every collection the clear empties, not to the messages alone: a request of a
		 * panel or of the recent list that went out before the clear answers after it, and a collection
		 * without the border would take the cleared items back from that answer.
		 */
		#clearChatStores(chatId, dialogId, lastId) {
			// the border is the newest message this client knows, so nothing of the chat is left above it
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: {
					lastMessageId: 0
				}
			});
			void this.#store.dispatch('counters/setCounter', {
				chatId,
				counter: 0
			});
			void this.#store.dispatch('counters/setUnreadStatus', {
				chatId,
				status: false
			});
			void this.#store.dispatch('messages/clearChatCollection', {
				chatId,
				lastId
			});
			void this.#store.dispatch('sidebar/clear', {
				chatId,
				lastId
			});
			void this.#store.dispatch('recent/setHistoryBorder', {
				dialogId,
				lastId
			});
			void this.#store.dispatch('recent/delete', {
				dialogId
			});
		}
	}

	class MessagesAutoDeleteService {
		#store;
		#sendRequestDebounced;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
			const DEBOUNCE_TIME = 500;
			this.#sendRequestDebounced = main_core.Runtime.debounce(this.#sendRequest, DEBOUNCE_TIME);
		}
		setDelay(dialogId, delay) {
			im_v2_lib_logger.Logger.warn('MessagesAutoDeleteService: setDelay', dialogId, delay);
			const chatId = this.#getChatId(dialogId);
			const previousDelay = this.#store.getters['chats/autoDelete/getDelay'](chatId);
			if (previousDelay === delay) {
				return;
			}
			void this.#store.dispatch('chats/autoDelete/set', {
				chatId,
				delay
			});
			this.#sendRequestDebounced({
				dialogId,
				delay,
				previousDelay
			});
		}
		async #sendRequest(queryParams) {
			const {
				dialogId,
				delay,
				previousDelay
			} = queryParams;
			try {
				const response = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatSetMessagesAutoDeleteDelay, {
					data: {
						dialogId,
						hours: delay
					}
				});
				this.#handleResponse(delay, response);
			} catch (error) {
				console.error('MessagesAutoDeleteService: Error setting auto delete delay', error);
				void this.#store.dispatch('chats/autoDelete/set', {
					chatId: this.#getChatId(dialogId),
					delay: previousDelay
				});
			}
		}
		#handleResponse(delay, response) {
			const [config] = response.messagesAutoDeleteConfigs;
			// if we set some delay and server returns 0 delay, then auto delete is disabled by admin
			if (delay !== config.delay && config.delay === im_v2_const.AutoDeleteDelay.Off) {
				im_v2_lib_feature.TariffManager.messagesAutoDelete.openFeatureSlider();
			}
			void this.#store.dispatch('chats/autoDelete/set', {
				chatId: config.chatId,
				delay: config.delay
			});
		}
		#getChatId(dialogId) {
			return this.#store.getters['chats/get'](dialogId).chatId;
		}
	}

	class ChatService {
		#loadService;
		#createService;
		#updateService;
		#renameService;
		#muteService;
		#pinService;
		#readService;
		#userService;
		#deleteService;
		#messagesAutoDeleteService;
		#clearChatHistoryService;
		constructor() {
			this.#initServices();
		}
		createLoadService() {
			return new LoadService();
		}

		// region 'load'
		loadChat(dialogId, options = {}) {
			return this.#loadService.loadChat(dialogId, options);
		}
		loadChatByChatId(chatId) {
			return this.#loadService.loadChatByChatId(chatId);
		}
		loadChatWithMessages(dialogId) {
			return this.#loadService.loadChatWithMessages(dialogId);
		}
		loadChatWithContext(dialogId, messageId) {
			return this.#loadService.loadChatWithContext(dialogId, messageId);
		}
		loadCopilotDraftChat() {
			return this.#loadService.loadCopilotDraftChat();
		}
		loadComments(postId) {
			return this.#loadService.loadComments(postId);
		}
		loadCommentInfo(channelDialogId) {
			return this.#loadService.loadCommentInfo(channelDialogId);
		}
		prepareDialogId(dialogId) {
			return this.#loadService.prepareDialogId(dialogId);
		}
		clearChat(dialogId) {
			return this.#loadService.clearChat(dialogId);
		}
		// endregion 'load'

		// region 'create'
		createChat(chatConfig) {
			return this.#createService.createChat(chatConfig);
		}
		createCollab(collabConfig) {
			return this.#createService.createCollab(collabConfig);
		}
		extendToGroupChat(chatConfig) {
			const config = {
				title: null,
				description: null,
				...chatConfig
			};
			return this.#createService.createChat(config);
		}
		// endregion 'create'

		// region 'update'
		prepareAvatar(avatarFile) {
			return this.#updateService.prepareAvatar(avatarFile);
		}
		changeAvatar(chatId, avatarFile) {
			return this.#updateService.changeAvatar(chatId, avatarFile);
		}
		updateCollab(dialogId, collabConfig) {
			return this.#updateService.updateCollab(dialogId, collabConfig);
		}
		updateChat(chatId, chatConfig) {
			return this.#updateService.updateChat(chatId, chatConfig);
		}
		getMemberEntities(chatId) {
			return this.#updateService.getMemberEntities(chatId);
		}
		detachToParent(dialogId) {
			return this.#updateService.detachToParent(dialogId);
		}
		attachToParent(dialogId, parentChatId) {
			return this.#updateService.attachToParent(dialogId, parentChatId);
		}
		// endregion 'update'

		// region 'delete'
		deleteChat(dialogId) {
			return this.#deleteService.deleteChat(dialogId);
		}
		deleteCollab(dialogId) {
			return this.#deleteService.deleteCollab(dialogId);
		}
		// endregion 'delete'

		// region 'rename'
		renameChat(dialogId, newName) {
			return this.#renameService.renameChat(dialogId, newName);
		}
		// endregion 'rename'

		// region 'mute'
		muteChat(dialogId) {
			this.#muteService.muteChat(dialogId);
		}
		unmuteChat(dialogId) {
			this.#muteService.unmuteChat(dialogId);
		}
		// endregion 'mute'

		// region 'pin'
		pinChat(dialogId, folderId = null) {
			this.#pinService.pinChat(dialogId, folderId);
		}
		unpinChat(dialogId, folderId = null) {
			this.#pinService.unpinChat(dialogId, folderId);
		}
		// endregion 'pin'

		// region 'read'
		readAll() {
			this.#readService.readAll();
		}
		readAllByRecentType(recentType, parentChatId) {
			this.#readService.readAllByRecentType(recentType, parentChatId);
		}
		readAllByFolder(folderId, definitions) {
			return this.#readService.readAllByFolder(folderId, definitions);
		}
		readDialog(dialogId) {
			this.#readService.readDialog(dialogId);
		}
		unreadDialog(dialogId) {
			this.#readService.unreadDialog(dialogId);
		}
		readMessage(chatId, messageId) {
			this.#readService.readMessage(chatId, messageId);
		}
		readChatQueuedMessages(chatId) {
			this.#readService.readChatQueuedMessages(chatId);
		}
		clearDialogMark(dialogId) {
			this.#readService.clearDialogMark(dialogId);
		}
		// endregion 'read'

		// region 'user'
		leaveChat(dialogId) {
			this.#userService.leaveChat(dialogId);
		}
		leaveCollab(dialogId) {
			this.#userService.leaveCollab(dialogId);
		}
		kickUserFromChat(dialogId, userId) {
			this.#userService.kickUserFromChat(dialogId, userId);
		}
		kickUserFromCollab(dialogId, userId) {
			this.#userService.kickUserFromCollab(dialogId, userId);
		}
		addToChat(addConfig) {
			return this.#userService.addToChat(addConfig);
		}
		addSelection(selectionConfig) {
			return this.#userService.addSelection(selectionConfig);
		}
		joinChat(dialogId) {
			return this.#userService.joinChat(dialogId);
		}
		addManager(dialogId, userId) {
			this.#userService.addManager(dialogId, userId);
		}
		removeManager(dialogId, userId) {
			this.#userService.removeManager(dialogId, userId);
		}
		// endregion 'user

		// region 'messages auto delete'
		setMessagesAutoDeleteDelay(dialogId, delay) {
			this.#messagesAutoDeleteService.setDelay(dialogId, delay);
		}
		// endregion 'messages auto delete'

		clearChatHistoryForSelf(dialogId) {
			return this.#clearChatHistoryService.clearHistoryForSelf(dialogId);
		}
		clearChatHistoryForAll(dialogId) {
			return this.#clearChatHistoryService.clearHistoryForAll(dialogId);
		}
		#initServices() {
			this.#loadService = this.createLoadService();
			this.#createService = new CreateService();
			this.#updateService = new UpdateService();
			this.#renameService = new RenameService();
			this.#muteService = new MuteService();
			this.#pinService = new PinService();
			this.#readService = new ReadService();
			this.#userService = new UserService();
			this.#deleteService = new DeleteService();
			this.#clearChatHistoryService = new ClearChatHistoryService();
			this.#messagesAutoDeleteService = new MessagesAutoDeleteService();
		}
	}

	exports.ChatDataExtractor = ChatDataExtractor;
	exports.ChatService = ChatService;
	exports.LoadService = LoadService;
})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Const??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Application??{}, BX??{}, BX?.Call?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Service??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.UI?.Uploader??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Messenger?.v2?.Lib??{}, BX?.Event??{});;
//# sourceMappingURL=registry.bundle.js.map
