/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
this.BX.OpenLines.v2.Provider = this.BX.OpenLines.v2.Provider || {};
(function (exports, im_v2_application_core, im_v2_lib_notifier, im_v2_lib_rest, im_v2_lib_logger, imopenlines_v2_const, main_core, ui_notification, im_public, im_v2_const, im_v2_lib_layout, im_v2_provider_service_chat, im_v2_provider_service_search, imopenlines_v2_lib_search, im_v2_lib_utils) {
	'use strict';

	class RecentService {
		firstPageIsLoaded = false;
		#itemsPerPage = 50;
		#isLoading = false;
		#hasMoreItemsToLoad = true;
		#sortPointer = 0;
		#lastStatusGroup = '';
		async loadFirstPage() {
			this.#isLoading = true;
			const result = await this.#requestItems({
				firstPage: true
			});
			this.firstPageIsLoaded = true;
			return result;
		}
		loadNextPage() {
			if (this.#isLoading || !this.#hasMoreItemsToLoad) {
				return Promise.resolve();
			}
			this.#isLoading = true;
			return this.#requestItems();
		}
		hasMoreItemsToLoad() {
			return this.#hasMoreItemsToLoad;
		}
		async #requestItems({
			firstPage = false
		} = {}) {
			const queryParams = {
				data: {
					cursor: {
						sortPointer: firstPage ? null : this.#sortPointer,
						statusGroup: firstPage ? null : this.#lastStatusGroup
					},
					limit: this.#itemsPerPage
				}
			};
			const result = await im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2RecentList, queryParams).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.OpenlinesList: page request error', error);
			});
			const {
				messages,
				recentItems,
				sessions,
				hasNextPage
			} = result;
			if (!hasNextPage) {
				this.#hasMoreItemsToLoad = false;
			}
			this.#isLoading = false;
			if (recentItems.length === 0) {
				return Promise.resolve();
			}
			this.#lastStatusGroup = this.#getLastStatusGroup(sessions, recentItems);
			if (this.#lastStatusGroup === imopenlines_v2_const.StatusGroup.answered) {
				this.#sortPointer = this.#getLastDate(messages, recentItems);
			} else {
				this.#sortPointer = recentItems[recentItems.length - 1].sessionId;
			}
			return this.#updateModel(result);
		}
		#updateModel(restResult) {
			const {
				users,
				chats,
				messages,
				files,
				recentItems,
				sessions
			} = restResult;
			const stickers = this.#getStickerMessages(messages);
			const usersPromise = im_v2_application_core.Core.getStore().dispatch('users/set', users);
			const dialoguesPromise = im_v2_application_core.Core.getStore().dispatch('chats/set', chats);
			const messagesPromise = im_v2_application_core.Core.getStore().dispatch('messages/store', messages);
			const filesPromise = im_v2_application_core.Core.getStore().dispatch('files/set', files);
			const openLinesPromise = im_v2_application_core.Core.getStore().dispatch('openLines/recent/set', recentItems);
			const sessionsPromise = im_v2_application_core.Core.getStore().dispatch('openLines/sessions/set', sessions);
			const stickersPromise = im_v2_application_core.Core.getStore().dispatch('stickers/messages/set', stickers);
			return Promise.all([usersPromise, dialoguesPromise, messagesPromise, filesPromise, openLinesPromise, sessionsPromise, stickersPromise]);
		}
		#getStickerMessages(messages) {
			const stickerMessages = [];
			messages.forEach(message => {
				const isSticker = Boolean(message.params?.STICKER_PARAMS);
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
		#getLastDate(messages, recentItems) {
			const lastItemMessageId = recentItems[recentItems.length - 1].messageId;
			return messages.find(message => message.id === lastItemMessageId).date;
		}
		#getLastStatusGroup(sessions, recentItems) {
			const lastItemSessionId = recentItems[recentItems.length - 1].sessionId;
			return sessions.find(session => session.id === lastItemSessionId).status;
		}
	}

	const ANSWER_RACE_ERROR_CODES = new Set(['IMOL_CHAT_ERROR_ANSWER_ALREADY_RESPONSIBLE', 'IMOL_CHAT_ERROR_ANSWER_COMPETITIVE_REQUEST']);
	class AnswerService {
		requestAnswer(dialogId) {
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionAnswer, queryParams).catch(errors => {
				const errorList = Array.isArray(errors) ? errors : [errors];
				if (errorList.some(error => ANSWER_RACE_ERROR_CODES.has(error?.code))) {
					BX.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('IMOL_CONTENT_ANSWER_ALREADY_RESPONSIBLE')
					});
					return;
				}
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.OperatorAnswer: request error', errors);
			});
		}
	}

	class SessionFinishService {
		markSpamChat(dialogId) {
			return this.#runFinishAction(imopenlines_v2_const.RestMethod.linesV2SessionMarkSpam, 'MarkSpam', dialogId);
		}
		finishChat(dialogId) {
			return this.#runFinishAction(imopenlines_v2_const.RestMethod.linesV2SessionFinish, 'Finish', dialogId);
		}
		finishAnotherChat(dialogId) {
			return this.#runFinishAction(imopenlines_v2_const.RestMethod.linesV2SessionFinishAnother, 'FinishAnother', dialogId);
		}
		#runFinishAction(restMethod, logMarker, dialogId) {
			this.#updateModel(dialogId);
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(restMethod, queryParams).catch(error => {
				im_v2_lib_logger.Logger.error(`Imol.${logMarker}: request error`, error);
				throw error;
			});
		}
		#updateModel(dialogId) {
			void im_v2_application_core.Core.getStore().dispatch('openLines/currentSession/set', {
				dialogId,
				data: {
					silentMode: false
				}
			});
			const chatIsOpened = im_v2_application_core.Core.getStore().getters['application/isLinesChatOpen'](dialogId);
			const chatId = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId).chatId;
			const session = im_v2_application_core.Core.getStore().getters['openLines/sessions/getByChatId'](chatId);
			if (chatIsOpened) {
				void im_public.Messenger.openLines();
				this.#clearLastOpenedElement();
			}
			void im_v2_application_core.Core.getStore().dispatch('openLines/sessions/set', {
				...session,
				isClosed: true
			});
			void im_v2_application_core.Core.getStore().dispatch('openLines/recent/delete', {
				id: dialogId
			});
			void im_v2_application_core.Core.getStore().dispatch('recent/delete', {
				dialogId
			});
		}
		#clearLastOpenedElement() {
			im_v2_lib_layout.LayoutManager.getInstance().setLastOpenedElement(im_v2_const.Layout.openlinesV2, '');
		}
	}

	class PinService {
		pinChat(dialogId) {
			return this.#sendRequest({
				dialogId,
				action: true,
				restMethod: imopenlines_v2_const.RestMethod.linesV2SessionPin
			});
		}
		unpinChat(dialogId) {
			return this.#sendRequest({
				dialogId,
				action: false,
				restMethod: imopenlines_v2_const.RestMethod.linesV2SessionUnpin
			});
		}
		#sendRequest(actionParams) {
			const session = im_v2_application_core.Core.getStore().getters['openLines/recent/getSession'](actionParams.dialogId);
			void im_v2_application_core.Core.getStore().dispatch('openLines/sessions/pin', {
				id: session.id,
				chatId: session.chatId,
				action: actionParams.action
			});
			const queryParams = {
				data: {
					dialogId: actionParams.dialogId
				}
			};
			return im_v2_lib_rest.runAction(actionParams.restMethod, queryParams).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.Pin/UnpinDialog: request error', error);
				void im_v2_application_core.Core.getStore().dispatch('openLines/sessions/pin', {
					id: session.id,
					action: !actionParams.action
				});
			});
		}
	}

	class InterceptService {
		interceptDialog(dialogId) {
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionIntercept, queryParams).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.InterceptDialog: request error', error);
			});
		}
	}

	class SkipService {
		requestSkip(dialogId) {
			const chatIsOpened = im_v2_application_core.Core.getStore().getters['application/isLinesChatOpen'](dialogId);
			if (chatIsOpened) {
				void im_public.Messenger.openLines();
			}
			void im_v2_application_core.Core.getStore().dispatch('openLines/recent/delete', {
				id: dialogId
			});
			im_v2_lib_layout.LayoutManager.getInstance().setLastOpenedElement(im_v2_const.Layout.openlinesV2, '');
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionSkip, queryParams).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.SkipDialog: request error', error);
			});
		}
	}

	class StartService {
		startDialog(dialogId) {
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionStart, queryParams).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.start: request error', error);
			});
		}
	}

	class TransferService {
		chatTransfer(dialogId, transferId) {
			void im_public.Messenger.openLines();
			im_v2_lib_layout.LayoutManager.getInstance().setLastOpenedElement(im_v2_const.Layout.openlinesV2, '');
			const queryParams = {
				data: {
					dialogId,
					transferId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionTransfer, queryParams).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.transfer: request error', error);
			});
		}
	}

	class JoinService {
		joinToDialog(dialogId) {
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionJoin, queryParams).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.join: request error', error);
			});
		}
	}

	// the server already explains these errors with a system message in the chat
	const ErrorCodeShownInChat = new Set(['VERSION_LOWER_THEN_REQUIRED', 'MULTIDIALOG_CREATE_ERROR']);
	const isShownInChat = errors => {
		if (!main_core.Type.isArray(errors)) {
			return false;
		}
		return errors.some(error => ErrorCodeShownInChat.has(error.code));
	};
	const showError = errors => {
		const errorWithText = main_core.Type.isArray(errors) ? errors.find(error => main_core.Type.isStringFilled(error.message)) : null;
		if (errorWithText) {
			BX.UI.Notification.Center.notify({
				content: errorWithText.message
			});
			return;
		}
		im_v2_lib_notifier.Notifier.onDefaultError();
	};
	class MessageService {
		addSession(dialogId, messageId) {
			const queryParams = {
				data: {
					dialogId,
					messageId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2MessageAddSession, queryParams).catch(errors => {
				im_v2_lib_logger.Logger.error('Imol.StartMultidialog: request error', errors);
				if (!isShownInChat(errors)) {
					showError(errors);
				}
			});
		}
		startSession(dialogId, messageId, errorMessageId = 0) {
			const queryParams = {
				data: {
					dialogId,
					messageId,
					errorMessageId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2MessageStartSession, queryParams).catch(errors => {
				im_v2_lib_logger.Logger.error('Imol.StartSessionByMessage: request error', errors);
				showError(errors);
				return null;
			});
		}
	}

	class OpenLinesDataExtractor {
		#restResult;
		constructor(restResult) {
			this.#restResult = restResult;
		}
		getDialogId() {
			return this.#restResult.chat.dialogId;
		}
		getSession() {
			return this.#restResult.session;
		}
		getConnectorData() {
			return this.#restResult.openlines.connector;
		}
		getCrmData() {
			return this.#restResult.openlines.crm;
		}
		getCurrentSessionData() {
			return this.#restResult.openlines.currentSession;
		}
		getLineSettingsData() {
			return this.#restResult.openlines.lineSettings ?? null;
		}
	}

	class LoadServiceOl extends im_v2_provider_service_chat.LoadService {
		getLoadRestMethodName() {
			return imopenlines_v2_const.RestMethod.linesV2ChatLoad;
		}
		updateChatCustomModels(restResult) {
			const extractor = new OpenLinesDataExtractor(restResult);
			const store = im_v2_application_core.Core.getStore();
			const dialogId = extractor.getDialogId();
			const actions = [{
				path: 'openLines/sessions/set',
				payload: extractor.getSession() || null
			}, {
				path: 'openLines/connector/set',
				payload: {
					dialogId,
					data: extractor.getConnectorData()
				}
			}, {
				path: 'openLines/crm/set',
				payload: {
					dialogId,
					data: extractor.getCrmData()
				}
			}, {
				path: 'openLines/currentSession/set',
				payload: {
					dialogId,
					data: extractor.getCurrentSessionData()
				}
			},
			// line settings are keyed by their own lineId, so the payload is the raw element
			{
				path: 'openLines/lineSettings/set',
				payload: extractor.getLineSettingsData()
			}];
			return actions.map(({
				path,
				payload
			}) => store.dispatch(path, payload));
		}
	}

	class ChatServiceOl extends im_v2_provider_service_chat.ChatService {
		createLoadService() {
			return new LoadServiceOl();
		}
		addMembers(chatId, userIds, departmentIds) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2ChatAddMembers, {
				data: {
					chatId,
					userIds,
					departmentIds
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.error('ChatServiceOl.addMembers: request error', error);
				throw error;
			});
		}
	}

	class SilentModeService {
		set(dialogId, silentMode) {
			const data = {
				dialogId,
				silentMode
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionSetSilentMode, {
				data
			}).then(() => {
				void im_v2_application_core.Core.getStore().dispatch('openLines/currentSession/set', {
					dialogId,
					data: {
						silentMode
					}
				});
			}).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.SilentMode.set: request error', error);
			});
		}
	}

	const SEARCH_CONFIG = {
		entityId: 'imol-chat',
		contextId: 'IM_OPENLINES_SEARCH',
		searchDialogId: 'im-openlines-search',
		searchRecentSection: im_v2_const.RecentType.openlines
	};
	class SearchService extends im_v2_provider_service_search.SearchService {
		#storeUpdater;
		constructor() {
			super(SEARCH_CONFIG);
			this.#storeUpdater = new imopenlines_v2_lib_search.StoreUpdater();
		}
		updateCustomStore(items) {
			return this.#storeUpdater.update(items);
		}
		async loadLatestResults() {
			const items = await super.loadLatestResults();
			return this.#withoutClosedDialogs(items);
		}
		searchLocal(query) {
			return this.#withoutClosedDialogs(super.searchLocal(query));
		}
		#withoutClosedDialogs(items) {
			return items.filter(item => !this.#isClosedDialog(item.dialogId));
		}
		#isClosedDialog(dialogId) {
			const store = im_v2_application_core.Core.getStore();
			const chat = store.getters['chats/get'](dialogId);
			if (!chat?.chatId) {
				return false;
			}
			const session = store.getters['openLines/sessions/getByChatId'](chat.chatId);
			return Boolean(session?.isClosed);
		}
	}

	class CrmFormService {
		loadForms() {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2CrmFormList).then(result => {
				const forms = result.forms ?? [];
				void im_v2_application_core.Core.getStore().dispatch('openLines/crmForm/set', forms);
				return forms;
			}).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.CrmForm.loadForms: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
				return [];
			});
		}
		sendForm(dialogId, formId) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2CrmFormSend, {
				data: {
					dialogId,
					formId
				}
			}).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.CrmForm.sendForm: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
			});
		}
	}

	class CrmService {
		saveToCrm(dialogId) {
			const queryParams = {
				data: {
					dialogId
				}
			};
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2DialogCrmSave, queryParams).then(result => {
				this.#updateModel(dialogId, result.dialogCrm);
			}).catch(error => {
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('Imol.SaveToCrm: request error', error);
			});
		}
		#updateModel(dialogId, dialogCrm) {
			if (!dialogCrm) {
				return;
			}
			void im_v2_application_core.Core.getStore().dispatch('openLines/crm/set', {
				dialogId,
				data: {
					leadId: dialogCrm.lead?.id ?? null,
					contactId: dialogCrm.contact?.id ?? null,
					dealId: dialogCrm.deal?.id ?? null,
					companyId: dialogCrm.company?.id ?? null
				}
			});
		}
	}

	class QuickReplyService {
		loadList(params) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2QuickReplyList, {
				data: params
			}).then(result => {
				return result;
			}).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.QuickReply.loadList: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
				return {
					replies: [],
					sections: [],
					totalCount: 0,
					manageUrl: '',
					permissions: {
						canView: false,
						canCreate: false
					}
				};
			});
		}
		save(params) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2QuickReplySave, {
				data: params
			}).then(result => {
				return result.reply;
			}).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.QuickReply.save: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
				return null;
			});
		}
		saveFromMessage(params) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2QuickReplySaveFromMessage, {
				data: params
			}).then(result => {
				return result?.id ?? null;
			}).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.QuickReply.saveFromMessage: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
				return null;
			});
		}
		incrementRating(params) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2QuickReplyIncrementRating, {
				data: params
			}).then(() => true).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.QuickReply.incrementRating: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
				return false;
			});
		}
		delete(params) {
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2QuickReplyDelete, {
				data: params
			}).then(() => true).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.QuickReply.delete: request error', error);
				im_v2_lib_notifier.Notifier.onDefaultError();
				return false;
			});
		}
	}

	let loadPromise = null;
	class DepartmentService {
		loadList() {
			const store = im_v2_application_core.Core.getStore();
			const departmentList = store.getters['openLines/department/getList']();
			if (departmentList.length > 0) {
				return Promise.resolve(departmentList);
			}
			if (loadPromise) {
				return loadPromise;
			}
			loadPromise = im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2DepartmentList, {
				data: {}
			}).then(result => {
				const departments = result.departments ?? [];
				void store.dispatch('openLines/department/set', departments);
				return departments;
			}).catch(error => {
				im_v2_lib_logger.Logger.error('Imol.Department.loadList: request error', error);
				return [];
			}).finally(() => {
				loadPromise = null;
			});
			return loadPromise;
		}
	}

	// The session slice is rendered as a synthetic chat duplicate, so the store models of the
	// live chat are never touched: chat and message ids of the payload are shifted by this
	// offset before dispatching, and the whole duplicate is deleted when the window closes.
	// The split holds as long as real chat and message ids stay below the offset.
	const SYNTHETIC_ID_OFFSET = 10 ** 12;

	// Owns the synthetic identity of one session window: id mapping of the rest payload
	// and the cleanup of everything the mapping has put into the store.
	class SyntheticChat {
		#store;
		#chatId;
		#dialogId;
		#loadedMessageIds = new Set();
		constructor(sessionId) {
			this.#store = im_v2_application_core.Core.getStore();
			// Derived from the session, so two windows of one session would share the message
			// collection. Unreachable for now: SliderManager does not open a second slider
			// with the same url.
			this.#chatId = SYNTHETIC_ID_OFFSET + sessionId;
			// A UUID makes `im` treat the chat as a local demo one (DemoChatBuilder.isDemoDialogId):
			// PullWatchManager skips the subscription, so no extendPullWatch request is sent for
			// the synthetic dialogId.
			this.#dialogId = im_v2_lib_utils.Utils.text.getUuidV4();
		}
		getChatId() {
			return this.#chatId;
		}
		getDialogId() {
			return this.#dialogId;
		}
		toRealId(id) {
			return id > SYNTHETIC_ID_OFFSET ? id - SYNTHETIC_ID_OFFSET : id;
		}
		makeResult(restResult) {
			const messages = (restResult.messages ?? []).map(message => this.#makeMessage(message));
			const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : 0;
			const pins = (restResult.pins ?? []).map(pin => this.#makePin(pin));
			const pinnedMessages = pins.map(pin => pin.message).filter(Boolean);
			return {
				...restResult,
				chat: this.#makeChat(restResult.chat, lastMessageId),
				messages,
				additionalMessages: [...(restResult.additionalMessages ?? []).map(message => this.#makeMessage(message)), ...pinnedMessages],
				pins,
				reactions: this.#makeReactions(restResult.reactions),
				hasPrevPage: false,
				hasNextPage: false
			};
		}
		makePage(restResult) {
			return {
				...restResult,
				messages: (restResult.messages ?? []).map(message => this.#makeMessage(message)),
				additionalMessages: (restResult.additionalMessages ?? []).map(message => this.#makeMessage(message)),
				reactions: this.#makeReactions(restResult.reactions)
			};
		}

		// Deletes the synthetic duplicate from the store.
		// Users, files and sticker packs are left as is on purpose: they carry real ids
		// shared with the live chat under the slider, deleting them would break the main window.
		async unload() {
			const pinnedMessages = this.#store.getters['messages/pin/getPinned'](this.#chatId);
			await Promise.all(pinnedMessages.map(message => {
				return this.#store.dispatch('messages/pin/delete', {
					chatId: this.#chatId,
					messageId: message.id
				});
			}));
			const messageIds = new Set([...this.#loadedMessageIds, ...this.#store.getters['messages/getByChatId'](this.#chatId).map(message => message.id)]);
			await Promise.all([...messageIds].flatMap(id => [this.#store.dispatch('messages/delete', {
				id
			}), this.#store.dispatch('messages/reactions/delete', {
				messageId: id
			}), this.#store.dispatch('stickers/messages/delete', {
				messageId: id
			})]));
			this.#loadedMessageIds.clear();
			await this.#store.dispatch('chats/delete', {
				dialogId: this.#dialogId
			});
		}
		#toSyntheticId(id) {
			return id > 0 ? SYNTHETIC_ID_OFFSET + id : id;
		}

		// A normal chat entry for the components, but under synthetic ids and in the state
		// of a read-only fully read chat: guest role, no unread, no native pagination.
		// The guest role also switches off the read path in ChatDialog, so no read request
		// with synthetic message ids is sent.
		// `lastId` is the read cursor (mapped to `lastReadId` by the chats model): pointing it
		// at the newest message is what marks the whole window as read.
		#makeChat(chat, lastMessageId) {
			return {
				...chat,
				id: this.#chatId,
				dialogId: this.#dialogId,
				role: im_v2_const.UserRole.guest,
				markedId: 0,
				lastId: lastMessageId,
				lastMessageId,
				textFieldEnabled: false
			};
		}
		#makeMessage(message) {
			const synthetic = {
				...message,
				id: this.#toSyntheticId(message.id),
				chat_id: this.#chatId,
				chatId: this.#chatId
			};
			if (main_core.Type.isPlainObject(message.params)) {
				synthetic.params = this.#makeParams(message.params);
			}
			if (message.replyId) {
				synthetic.replyId = this.#toSyntheticId(Number(message.replyId));
			}
			this.#loadedMessageIds.add(synthetic.id);
			return synthetic;
		}

		// The rest payload carries message params under the server-side key (REPLY_ID);
		// the camelCase variant is handled as well in case the payload was already normalized.
		#makeParams(params) {
			const synthetic = {
				...params
			};
			['REPLY_ID', 'replyId'].forEach(key => {
				if (synthetic[key]) {
					synthetic[key] = this.#toSyntheticId(Number(synthetic[key]));
				}
			});
			return synthetic;
		}
		#makePin(pin) {
			return {
				...pin,
				chatId: this.#chatId,
				messageId: this.#toSyntheticId(pin.messageId),
				message: main_core.Type.isPlainObject(pin.message) ? this.#makeMessage(pin.message) : pin.message
			};
		}
		#makeReactions(reactions) {
			return (reactions ?? []).map(reaction => {
				return {
					...reaction,
					messageId: this.#toSyntheticId(reaction.messageId)
				};
			});
		}
	}

	const PAGE_MESSAGE_LIMIT = 25;
	class HistoryLoadService {
		#store;
		#sessionId = 0;
		#syntheticChat = null;
		#isLoading = false;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}
		async load(historyId) {
			const sessionId = this.#extractSessionId(historyId);
			if (!sessionId) {
				im_v2_lib_logger.Logger.error(`LinesHistory: can not extract sessionId from "${historyId}"`);
				return null;
			}
			const restResult = await this.#requestHistory({
				sessionId
			});
			if (!restResult) {
				return null;
			}
			this.#sessionId = sessionId;
			this.#syntheticChat = new SyntheticChat(sessionId);
			const extractor = new im_v2_provider_service_chat.ChatDataExtractor(this.#syntheticChat.makeResult(restResult));
			await this.#updateModels(extractor);
			return {
				dialogId: this.getDialogId(),
				chatId: this.#syntheticChat.getChatId(),
				sessionBlock: this.#buildSessionBlock(restResult),
				hasMoreHistory: Boolean(restResult.hasPrevPage)
			};
		}
		async loadHistory() {
			if (this.#isLoading || !this.#syntheticChat) {
				return false;
			}
			const lastId = this.#store.getters['messages/getFirstId'](this.#syntheticChat.getChatId());
			if (!lastId) {
				return false;
			}
			this.#isLoading = true;
			try {
				const restResult = await this.#requestHistory({
					sessionId: this.#sessionId,
					lastId: this.#syntheticChat.toRealId(lastId),
					limit: PAGE_MESSAGE_LIMIT
				});
				if (!restResult) {
					return null;
				}
				await this.#updateMessageModels(this.#syntheticChat.makePage(restResult));
				return Boolean(restResult.hasPrevPage);
			} finally {
				this.#isLoading = false;
			}
		}

		// Deletes the synthetic duplicate from the store
		async unload() {
			await this.#syntheticChat?.unload();
		}
		getDialogId() {
			return this.#syntheticChat?.getDialogId() ?? '';
		}
		async #requestHistory(data) {
			try {
				return await im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2SessionGetHistory, {
					data
				});
			} catch (error) {
				const [restError] = Array.isArray(error) ? error : [error];
				im_v2_lib_logger.Logger.error('LinesHistory: error loading session history', restError, data);
				return null;
			}
		}
		#extractSessionId(historyId) {
			if (!main_core.Type.isStringFilled(historyId)) {
				return 0;
			}
			const [type, id] = historyId.split('|');
			const rawId = main_core.Type.isUndefined(id) ? type : id;
			return Number.parseInt(rawId, 10) || 0;
		}
		async #updateModels(extractor) {
			await Promise.all([this.#store.dispatch('chats/set', extractor.getChats()), this.#store.dispatch('files/set', extractor.getFiles()), this.#store.dispatch('users/set', extractor.getUsers()), this.#store.dispatch('messages/setChatCollection', {
				messages: extractor.getMessages(),
				clearCollection: true
			}), this.#store.dispatch('messages/store', extractor.getMessagesToStore()), this.#store.dispatch('messages/pin/setPinned', {
				chatId: extractor.getChatId(),
				pinnedMessages: extractor.getPinnedMessageIds()
			}), this.#store.dispatch('messages/reactions/set', extractor.getReactions()), this.#store.dispatch('stickers/messages/set', extractor.getStickerMessages()), this.#store.dispatch('stickers/set', extractor.getStickers()), this.#store.dispatch('messages/builder/set', extractor.getMessages())]);
			await this.#store.dispatch('chats/update', {
				dialogId: extractor.getDialogId(),
				fields: {
					inited: true,
					loading: false
				}
			});
		}
		async #updateMessageModels(restResult) {
			await Promise.all([this.#store.dispatch('users/set', restResult.users ?? []), this.#store.dispatch('files/set', restResult.files ?? []), this.#store.dispatch('messages/reactions/set', restResult.reactions ?? []), this.#store.dispatch('stickers/messages/set', this.#getStickerMessages(restResult.messages ?? [])), this.#store.dispatch('stickers/set', restResult.stickers ?? []), this.#store.dispatch('messages/store', restResult.additionalMessages ?? []), this.#store.dispatch('messages/setChatCollection', {
				messages: restResult.messages ?? []
			}), this.#store.dispatch('messages/builder/set', restResult.messages ?? [])]);
		}

		// Mirrors ChatDataExtractor.getStickerMessages for the older-page payload,
		// which is dispatched without an extractor.
		#getStickerMessages(messages) {
			const stickerMessages = [];
			messages.forEach(message => {
				if (!main_core.Type.isPlainObject(message.params) || !message.params.STICKER_PARAMS) {
					return;
				}
				stickerMessages.push({
					messageId: message.id,
					...message.params.STICKER_PARAMS
				});
			});
			return stickerMessages;
		}
		#buildSessionBlock(restResult) {
			const session = restResult.session;
			return {
				sessionId: session?.sessionId ?? 0,
				canJoin: Boolean(session?.canJoin),
				canVoteAsHead: Boolean(session?.canVoteAsHead),
				sessionVoteHead: session?.sessionVoteHead ?? 0,
				sessionCommentHead: session?.sessionCommentHead ?? '',
				entityId: String(restResult.chat?.entityId ?? '')
			};
		}
	}

	class VoteHeadService {
		async save(params) {
			const outcomes = await Promise.allSettled([this.#saveRating(params), this.#saveComment(params)]);
			const failures = outcomes.filter(outcome => outcome.status === 'rejected');
			failures.forEach(failure => {
				im_v2_lib_logger.Logger.error('Imol.VoteHead.save: request error', failure.reason);
			});
			if (failures.length > 0) {
				im_v2_lib_notifier.Notifier.onDefaultError();
			}
			const [rating, comment] = outcomes;
			return {
				rating: rating.status === 'fulfilled',
				comment: comment.status === 'fulfilled'
			};
		}
		#saveRating(params) {
			if (params.rating === params.previousRating || params.rating <= 0) {
				return Promise.resolve();
			}
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2VoteHeadVote, {
				data: {
					sessionId: params.sessionId,
					rating: params.rating
				}
			});
		}
		#saveComment(params) {
			if (params.comment === params.previousComment) {
				return Promise.resolve();
			}
			return im_v2_lib_rest.runAction(imopenlines_v2_const.RestMethod.linesV2VoteHeadComment, {
				data: {
					sessionId: params.sessionId,
					comment: params.comment
				}
			});
		}
	}

	exports.AnswerService = AnswerService;
	exports.ChatServiceOl = ChatServiceOl;
	exports.CrmFormService = CrmFormService;
	exports.CrmService = CrmService;
	exports.DepartmentService = DepartmentService;
	exports.HistoryLoadService = HistoryLoadService;
	exports.InterceptService = InterceptService;
	exports.JoinService = JoinService;
	exports.MessageService = MessageService;
	exports.PinService = PinService;
	exports.QuickReplyService = QuickReplyService;
	exports.RecentService = RecentService;
	exports.SearchService = SearchService;
	exports.SessionFinishService = SessionFinishService;
	exports.SilentModeService = SilentModeService;
	exports.SkipService = SkipService;
	exports.StartService = StartService;
	exports.TransferService = TransferService;
	exports.VoteHeadService = VoteHeadService;

})(this.BX.OpenLines.v2.Provider.Service = this.BX.OpenLines.v2.Provider.Service || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.OpenLines.v2.Const, BX, BX.UI.Notification, BX.Messenger.v2.Lib, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Service, BX.OpenLines.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=service.bundle.js.map
