/* eslint-disable */
this.BX = this.BX || {};
this.BX.OpenLines = this.BX.OpenLines || {};
this.BX.OpenLines.v2 = this.BX.OpenLines.v2 || {};
this.BX.OpenLines.v2.Provider = this.BX.OpenLines.v2.Provider || {};
(function (exports, im_public, im_v2_application_core, im_v2_const, im_v2_lib_layout, imopenlines_v2_const, imopenlines_v2_lib_quickReply) {
	'use strict';

	class LinesPullHandler {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
		}
		getModuleId() {
			return 'im';
		}
		handleMessage(params, extra) {
			this.handleMessageAdd(params, extra);
		}
		handleMessageChat(params) {
			this.handleMessageAdd(params);
		}
		handleMessageAdd(params) {
			if (!params.lines) {
				return;
			}
			const userId = im_v2_application_core.Core.getUserId();
			const userInChat = params.userInChat[params.chatId] ?? [];
			const localSession = this.store.getters['openLines/sessions/getByChatId'](params.chatId);
			const isClosed = params.lines.isClosed || Boolean(localSession?.id === params.lines.id && localSession.isClosed);
			if (userInChat.includes(userId) && !isClosed) {
				void this.store.dispatch('openLines/recent/set', {
					id: params.dialogId,
					messageId: params.message.id,
					sessionId: params.lines.id
				});
			} else {
				void this.store.dispatch('openLines/recent/delete', {
					id: params.dialogId
				});
				void this.store.dispatch('recent/delete', {
					dialogId: params.dialogId
				});
			}
			void this.store.dispatch('openLines/sessions/set', {
				...params.lines,
				chatId: params.chatId,
				status: params.lines.statusGroup,
				isClosed
			});
		}
		handleChatHide(params) {
			const recentItem = this.store.getters['openLines/recent/get'](params.dialogId);
			if (!recentItem) {
				return;
			}
			void this.store.dispatch('openLines/recent/delete', {
				id: params.dialogId
			});
		}
		handleChatUserLeave(params) {
			const recentItem = this.store.getters['openLines/recent/get'](params.dialogId);
			const chatIsOpened = im_v2_application_core.Core.getStore().getters['application/isLinesChatOpen'](params.dialogId);
			const userId = im_v2_application_core.Core.getUserId();
			if (chatIsOpened && params.userId === userId) {
				void im_public.Messenger.openLines();
				im_v2_lib_layout.LayoutManager.getInstance().setLastOpenedElement(im_v2_const.Layout.openlinesV2, '');
			}
			if (!recentItem || params.userId !== im_v2_application_core.Core.getUserId()) {
				return;
			}
			void this.store.dispatch('openLines/recent/delete', {
				id: params.dialogId
			});
		}
	}

	class SessionPullHandler {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
		}
		getModuleId() {
			return 'imopenlines';
		}
		handleUpdateSessionStatus(params) {
			const sessionItem = params.session;

			// Closing a dialog produces intermediate status events (marking a dialog as spam first moves
			// the session to the "in work" status), while the final closing event never reaches the
			// operator - the relation is already dropped. So a status of the operator side group can not
			// revive a dialog we know to be finished: only client activity can.
			const isClosed = sessionItem.isClosedForOperator || this.#isClosedLocally(sessionItem) && sessionItem.status === imopenlines_v2_const.StatusGroup.answered;
			if (isClosed) {
				void this.store.dispatch('openLines/recent/delete', {
					id: params.chat.dialogId
				});
				void this.store.dispatch('recent/delete', {
					dialogId: params.chat.dialogId
				});
			} else {
				void this.store.dispatch('openLines/recent/set', {
					id: params.chat.dialogId,
					messageId: params.message.id,
					sessionId: sessionItem.id
				});
			}
			void this.store.dispatch('openLines/sessions/set', {
				...sessionItem,
				isClosed
			});
		}
		#isClosedLocally(sessionItem) {
			const localSession = this.store.getters['openLines/sessions/getByChatId'](sessionItem.chatId);
			return Boolean(localSession?.id === sessionItem.id && localSession.isClosed);
		}
		handleUpdateSilentMode(params) {
			void this.store.dispatch('openLines/currentSession/set', {
				dialogId: params.dialogId,
				data: {
					silentMode: params.silentMode
				}
			});
		}
	}

	class QueuePullHandler {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
		}
		getModuleId() {
			return 'imopenlines';
		}
		handleQueueItemUpdate(params) {
			void this.store.dispatch('openLines/queue/set', params);
		}
		handleQueueItemDelete(params) {
			void this.store.dispatch('openLines/queue/delete', params.id);
		}
	}

	class CrmPullHandler {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
		}
		getModuleId() {
			return 'imopenlines';
		}
		handleUpdateCrm(params) {
			if (!params.dialogId || !params.crm) {
				return;
			}
			void this.store.dispatch('openLines/crm/set', {
				dialogId: params.dialogId,
				data: params.crm
			});
		}
	}

	class ConnectorPullHandler {
		constructor() {
			this.store = im_v2_application_core.Core.getStore();
		}
		getModuleId() {
			return 'imopenlines';
		}
		handleUpdateConnector(params) {
			const {
				chatId,
				dialogId,
				connector,
				lineSettings
			} = params;
			void this.store.dispatch('openLines/connector/set', {
				dialogId,
				data: connector
			});

			// the element is self-describing, an empty payload is ignored by the model
			void this.store.dispatch('openLines/lineSettings/set', lineSettings);
			this.#applyLineToSession(chatId, connector?.lineId ?? 0);
			imopenlines_v2_lib_quickReply.QuickReplyManager.getInstance().resetCache(dialogId);
		}

		// the event carries no session fields, while queueId of the session is the same line
		#applyLineToSession(chatId, lineId) {
			if (lineId <= 0) {
				return;
			}
			const session = this.store.getters['openLines/sessions/getByChatId'](chatId);
			if (!session) {
				return;
			}
			void this.store.dispatch('openLines/sessions/set', {
				id: session.id,
				queueId: lineId
			});
		}
	}

	const OpenLinesHandlers = [LinesPullHandler, SessionPullHandler, QueuePullHandler, CrmPullHandler, ConnectorPullHandler];

	exports.OpenLinesHandlers = OpenLinesHandlers;

})(this.BX.OpenLines.v2.Provider.Pull = this.BX.OpenLines.v2.Provider.Pull || {}, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.OpenLines.v2.Const, BX.OpenLines.v2.Lib);
//# sourceMappingURL=registry.bundle.js.map
