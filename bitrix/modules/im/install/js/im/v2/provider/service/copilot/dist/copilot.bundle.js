/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_const, im_v2_lib_logger, im_v2_provider_service_chat, im_v2_application_core, im_v2_provider_service_recent, im_v2_lib_rest, im_v2_lib_utils) {
	'use strict';

	class CopilotChatService {
		async createChat({
			roleCode,
			parentChatId
		}) {
			const chatService = new im_v2_provider_service_chat.ChatService();
			try {
				const config = {
					type: im_v2_const.ChatType.copilot,
					copilotMainRole: roleCode
				};
				if (parentChatId) {
					config.parentChatId = parentChatId;
				}
				const {
					newDialogId
				} = await chatService.createChat(config);
				await chatService.loadChatWithMessages(newDialogId);
				return newDialogId;
			} catch (error) {
				console.error('CopilotChatService: create chat error', error);
				throw error;
			}
		}
		createDefaultChat(parentChatId) {
			return this.createChat({
				roleCode: im_v2_const.CopilotRole.universalCode,
				parentChatId
			});
		}
		async fetchDraftChat() {
			try {
				return await new im_v2_provider_service_chat.ChatService().loadCopilotDraftChat();
			} catch (error) {
				im_v2_lib_logger.Logger.warn('CopilotChatService: fetchDraftChat failed', error);
				throw error;
			}
		}
	}

	class CopilotRecentService extends im_v2_provider_service_recent.LegacyRecentService {
		getQueryParams(firstPage) {
			return {
				ONLY_COPILOT: 'Y',
				LIMIT: this.itemsPerPage,
				LAST_MESSAGE_DATE: firstPage ? null : this.getLastMessageDate(),
				GET_ORIGINAL_TEXT: 'Y',
				PARSE_TEXT: 'Y'
			};
		}
		saveRecentItems(recentItems) {
			return im_v2_application_core.Core.getStore().dispatch('recent/setCollection', {
				type: im_v2_const.RecentType.copilot,
				items: recentItems
			});
		}
		getExtractorOptions() {
			return {
				withBirthdays: false
			};
		}
	}

	// a save or a clear that started later supersedes the one still in flight; the counter is shared by
	// all instances, because every caller works through its own McpSelection
	const selectionGenerations = new Map();
	class McpSelection {
		#store;
		constructor() {
			this.#store = im_v2_application_core.Core.getStore();
		}

		// saving is all or nothing: the server either confirms the whole set or refuses it, so a refusal
		// always rolls the chat back to the last confirmed set
		async save({
			dialogId,
			mcpAuths
		}) {
			const generation = this.#startGeneration(dialogId);
			if (im_v2_lib_utils.Utils.dialog.isTempAiAssistantDialogId(dialogId)) {
				// a draft chat lives on the client only: it is saved once transferred onto the created chat
				this.#applySelection({
					dialogId,
					mcpAuths,
					status: im_v2_const.CopilotMcpSelectionStatus.ready,
					confirmed: true
				});
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.ready);
			}
			const chatId = this.#getChatId(dialogId);
			if (!chatId) {
				this.#applySelection({
					dialogId,
					mcpAuths,
					status: im_v2_const.CopilotMcpSelectionStatus.error,
					confirmed: false
				});
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.error);
			}
			const previous = this.#getStoredSelection(dialogId);
			this.#applySelection({
				dialogId,
				mcpAuths,
				status: im_v2_const.CopilotMcpSelectionStatus.saving,
				confirmed: false
			});
			try {
				const response = await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2McpSelectionSave, {
					data: {
						chatId,
						authIds: mcpAuths.map(mcpAuth => mcpAuth.id)
					}
				});
				if (this.#isSuperseded(dialogId, generation)) {
					return this.#buildCurrentResult(dialogId);
				}
				const confirmedAuths = this.#extractConfirmedAuths(response);
				const status = this.#describeAvailability(confirmedAuths);
				this.#applySelection({
					dialogId,
					mcpAuths: confirmedAuths,
					status,
					confirmed: true
				});
				return this.#buildResult(status);
			} catch (error) {
				im_v2_lib_logger.Logger.warn('McpSelection: save failed', error);
				if (this.#isSuperseded(dialogId, generation)) {
					return this.#buildCurrentResult(dialogId);
				}
				const result = this.#describeRefusal(error);
				this.#applySelection({
					dialogId,
					mcpAuths: previous.auths,
					status: result.status,
					confirmed: previous.confirmed
				});
				return result;
			}
		}
		async clear(dialogId) {
			const generation = this.#startGeneration(dialogId);
			if (im_v2_lib_utils.Utils.dialog.isTempAiAssistantDialogId(dialogId)) {
				this.#applySelection({
					dialogId,
					mcpAuths: [],
					status: im_v2_const.CopilotMcpSelectionStatus.ready,
					confirmed: false
				});
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.ready);
			}
			const chatId = this.#getChatId(dialogId);
			if (!chatId) {
				this.#applySelection({
					dialogId,
					mcpAuths: [],
					status: im_v2_const.CopilotMcpSelectionStatus.error,
					confirmed: false
				});
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.error);
			}
			const previous = this.#getStoredSelection(dialogId);
			this.#applySelection({
				dialogId,
				mcpAuths: [],
				status: im_v2_const.CopilotMcpSelectionStatus.saving,
				confirmed: false
			});
			try {
				await im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2McpSelectionClear, {
					data: {
						chatId
					}
				});
				if (this.#isSuperseded(dialogId, generation)) {
					return this.#buildCurrentResult(dialogId);
				}
				this.#applySelection({
					dialogId,
					mcpAuths: [],
					status: im_v2_const.CopilotMcpSelectionStatus.ready,
					confirmed: false
				});
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.ready);
			} catch (error) {
				im_v2_lib_logger.Logger.warn('McpSelection: clear failed', error);
				if (this.#isSuperseded(dialogId, generation)) {
					return this.#buildCurrentResult(dialogId);
				}
				this.#applySelection({
					dialogId,
					mcpAuths: previous.auths,
					status: im_v2_const.CopilotMcpSelectionStatus.error,
					confirmed: previous.confirmed
				});
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.error, this.#extractErrorCode(error));
			}
		}
		#startGeneration(dialogId) {
			const generation = (selectionGenerations.get(dialogId) ?? 0) + 1;
			selectionGenerations.set(dialogId, generation);
			return generation;
		}
		#isSuperseded(dialogId, generation) {
			return selectionGenerations.get(dialogId) !== generation;
		}
		#applySelection({
			dialogId,
			mcpAuths,
			status,
			confirmed
		}) {
			if (mcpAuths.length > 0) {
				void this.#store.dispatch('copilot/chats/setMcpAuths', {
					dialogId,
					mcpAuths,
					confirmed
				});
			} else {
				void this.#store.dispatch('copilot/chats/clearMcpAuths', dialogId);
			}
			void this.#store.dispatch('copilot/chats/setMcpSelectionStatus', {
				dialogId,
				status
			});
		}

		// an empty set carries no confirmation, so the pair stays consistent for a rollback
		#getStoredSelection(dialogId) {
			const auths = this.#store.getters['copilot/chats/getMcpAuths'](dialogId);
			return {
				auths,
				confirmed: auths.length > 0 && this.#store.getters['copilot/chats/areMcpAuthsConfirmed'](dialogId)
			};
		}
		#extractConfirmedAuths(response) {
			const auths = response?.auths ?? [];
			return auths.filter(auth => Boolean(auth?.id)).map(auth => {
				return {
					id: auth.id,
					name: auth.name,
					icon: auth.icon ?? null,
					available: auth.available !== false
				};
			});
		}

		// the same rule the chat payload is read by: the set is ready while every connection in it is
		// available, partial while only some are, and unavailable once none are
		#describeAvailability(mcpAuths) {
			const availableCount = mcpAuths.filter(mcpAuth => mcpAuth.available !== false).length;
			if (availableCount === mcpAuths.length) {
				return im_v2_const.CopilotMcpSelectionStatus.ready;
			}
			return availableCount > 0 ? im_v2_const.CopilotMcpSelectionStatus.partial : im_v2_const.CopilotMcpSelectionStatus.unavailable;
		}

		// a refusal never gives the partial status: the server either confirms the whole set or takes
		// none of it, so the partial status can only come from the availability of a confirmed set
		#describeRefusal(error) {
			const refusal = this.#extractError(error);

			// the only refusal that names a single connection: the server stops on the first unavailable
			// one, and every other code — the limit, a missing feature, an unknown one — is a plain error
			if (refusal?.code !== im_v2_const.CopilotMcpSelectionError.authNotAvailable) {
				return this.#buildResult(im_v2_const.CopilotMcpSelectionStatus.error, refusal?.code ?? null);
			}
			return {
				status: im_v2_const.CopilotMcpSelectionStatus.unavailable,
				errorCode: im_v2_const.CopilotMcpSelectionError.authNotAvailable,
				failedAuthId: refusal.customData?.mcpAuthId ?? null
			};
		}
		#extractErrorCode(error) {
			return this.#extractError(error)?.code ?? null;
		}
		#extractError(error) {
			return Array.isArray(error) ? error[0] : null;
		}
		#buildResult(status, errorCode = null) {
			return {
				status,
				errorCode,
				failedAuthId: null
			};
		}

		// a superseded request must not change anything, so it only reports what is shown now
		#buildCurrentResult(dialogId) {
			return this.#buildResult(this.#store.getters['copilot/chats/getMcpSelectionStatus'](dialogId));
		}
		#getChatId(dialogId) {
			return this.#store.getters['chats/get'](dialogId)?.chatId ?? null;
		}
	}

	exports.CopilotChatService = CopilotChatService;
	exports.CopilotRecentService = CopilotRecentService;
	exports.McpSelection = McpSelection;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Application, BX.Messenger.v2.Service, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=copilot.bundle.js.map
