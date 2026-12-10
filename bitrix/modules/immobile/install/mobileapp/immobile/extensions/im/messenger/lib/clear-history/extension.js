/**
 * @module im/messenger/lib/clear-history
 */
jn.define('im/messenger/lib/clear-history', (require, exports, module) => {
	const { Type } = require('type');
	const { EventType, DialogType } = require('im/messenger/const');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { getLogger } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatDataProvider, MessageDataProvider, RecentDataProvider } = require('im/messenger/provider/data');
	const {
		DeleteMessagePullAction,
	} = require('im/messenger/lib/counters/update-system/action/delete-message/pull');

	const logger = getLogger('clear-history');

	// a dialogId addresses collections of the store and rows of the local database by key, and these
	// values reach the prototype of a collection instead of a chat
	const UNSAFE_DIALOG_IDS = new Set(['__proto__', 'constructor', 'prototype']);

	/**
	 * @class ClearChatHistory
	 */
	class ClearChatHistory
	{
		/**
		 * @param {DialogId} dialogId
		 * @param {?number} [lastId] the border the server cleared up to: messages above it stay.
		 * Without a border the whole history of the chat goes.
		 * @param {?number} [counter] the counter the server counted for this recipient after the
		 * cleanup. A recipient without a relation of their own has none, nor has the sync pass of a
		 * server that does not send it yet.
		 */
		static async clear(dialogId, lastId = null, counter = null)
		{
			if (!this.#isUsableDialogId(dialogId))
			{
				logger.warn('ClearChatHistory.clear: dialogId cannot address a chat', dialogId);

				return;
			}

			const chatData = (await (new ChatDataProvider()).get({ dialogId })).getData();
			if (!Type.isNumber(chatData?.chatId) || chatData.chatId <= 0)
			{
				// the "cleared for all" event of an open channel goes out by the public tag of the chat,
				// and most of the portal has never opened it: an unknown chat here is a normal state
				logger.warn('ClearChatHistory.clear: chat is not found', dialogId);

				return;
			}

			const { chatId } = chatData;
			const store = serviceLocator.get('core').getStore();

			const border = this.#normalizeBorder(lastId);

			// Remembered ahead of everything below: the answer to a send the server accepted before the
			// clear arrives after it, and the model turns that answer away by this border
			await store.dispatch('messagesModel/setHistoryBorder', {
				chatId,
				border: border ?? this.#borderFromChat(chatData),
			});

			const modelMessages = store.getters['messagesModel/getByChatId'](chatId);
			const hasMessagesAboveBorder = await this.#hasMessagesAboveBorder(chatData, chatId, border, modelMessages);

			// The bounded path suits a chat that keeps something: what stays above the border, or a
			// message that is still being sent, which no border covers. Everything else is emptied
			// as a whole: only the full path emits messagesModel/deleteByChatId, and the open dialog
			// resets its interface on that mutation alone (controller/dialog/chat/src/dialog.js:795),
			// in one native call instead of one per message.
			const isBoundedClear = hasMessagesAboveBorder || await this.#hasUnsentMessages(chatId, modelMessages);

			const dialogHelper = DialogHelper.createByModel(chatData);
			if (dialogHelper?.isChannel)
			{
				await this.#closeOpenedComments(chatId, border);
			}

			await this.#deleteMessages(store, { dialogId, chatId, border, isBoundedClear });

			await this.#updateDialoguesModel(store, dialogId, border, hasMessagesAboveBorder);

			// a surviving message keeps the chat in the recent list, so its row is not dropped
			if (!hasMessagesAboveBorder)
			{
				await this.#deleteRecentItem(dialogId);
			}

			await this.#updateCounter(chatId, counter, hasMessagesAboveBorder);
		}

		/**
		 * The unread of a cleared chat is counted by the server: the rows below the border are gone
		 * there, the ones above it stay, and the answer carries what is left. Without that value the
		 * chat keeps the counter it had, which counts the cleared history in as well, until the next
		 * counter event - unless nothing survived the clear at all.
		 *
		 * @param {number} chatId
		 * @param {?number} counter
		 * @param {boolean} hasMessagesAboveBorder
		 */
		static async #updateCounter(chatId, counter, hasMessagesAboveBorder)
		{
			const countersUpdateSystem = serviceLocator.get('counters-update-system');

			if (Type.isNumber(counter))
			{
				// a chat with no counter state of its own carries no badge to correct, and the state of
				// one is built by the counter events rather than by the fields of this event
				const counterState = countersUpdateSystem.getChatCounterRepository().getCounterState(chatId);
				if (counterState)
				{
					// the same action a bulk delete of messages goes through: a read the app has not
					// sent to the server yet is taken off the value the answer carries
					await countersUpdateSystem.dispatch(new DeleteMessagePullAction({
						chatId,
						incomingCounterState: { ...counterState, counter },
						deletedMessageIds: [],
					}));

					return;
				}
			}

			if (!hasMessagesAboveBorder)
			{
				await countersUpdateSystem.readChat(chatId);
			}
		}

		/**
		 * The pull event and the sync pass both take the dialogId out of a server payload, so the check
		 * belongs to the entry every path goes through rather than to each caller.
		 * @param {DialogId} dialogId
		 * @return {boolean}
		 */
		static #isUsableDialogId(dialogId)
		{
			const isDialogId = Type.isNumber(dialogId) || Type.isStringFilled(dialogId);

			return isDialogId && !UNSAFE_DIALOG_IDS.has(dialogId);
		}

		/**
		 * EVENT-01 declares lastId as int. The manual action and the sync pass no border at all, and
		 * that legitimately means a full clear; anything else non-integer breaks the contract and is
		 * reported instead of silently widening the clear.
		 * @param {?number|string} lastId
		 * @return {?number} the border, or null when the whole history goes
		 */
		static #normalizeBorder(lastId)
		{
			if (Type.isNil(lastId) || lastId === 0)
			{
				return null;
			}

			const border = Number(lastId);
			if (!Type.isInteger(border) || border <= 0)
			{
				logger.warn('ClearChatHistory: lastId is not a border, clearing the whole history', lastId);

				return null;
			}

			if (!Type.isNumber(lastId))
			{
				logger.warn('ClearChatHistory: lastId is not a number, EVENT-01 declares int', lastId);
			}

			return border;
		}

		/**
		 * The border a clear that has none of its own still writes down. A server that sends no border
		 * (the compatibility path of the sync pass, provider/services/sync/src/fillers/base.js) leaves
		 * the model nothing to turn away a page of history asked for before the clear and answered
		 * after it: written back, it would return the cleared messages to the model and to the local
		 * database, where nothing takes them down any more. The chat knows its last message, and a
		 * clear without a border hides everything up to it, so that id is the border - what arrives
		 * afterwards carries a higher id and passes.
		 *
		 * The path of the clear is not decided by this value: a chat cleared whole is emptied whole,
		 * the way it is without a border at all.
		 *
		 * @param {DialoguesModelState} chatData
		 * @return {?number}
		 */
		static #borderFromChat(chatData)
		{
			// a chat with no server history has nothing to write down: the clear takes everything the
			// app knows of it, and what has not been sent yet no border covers anyway
			return Type.isNumber(chatData?.lastMessageId) && chatData.lastMessageId > 0
				? chatData.lastMessageId
				: null;
		}

		/**
		 * The chat of the store shadows the row of the local database (provider/data/chat/getter.js),
		 * and a background pass writes messages into the database alone: a model left behind would send
		 * the clear down the full path, which knows no border and takes down what the server still shows.
		 * The database is asked last, and for a single row rather than for the range.
		 *
		 * @param {DialoguesModelState} chatData
		 * @param {number} chatId
		 * @param {?number} border
		 * @param {Array<MessagesModelState>} modelMessages
		 * @return {Promise<boolean>}
		 */
		static async #hasMessagesAboveBorder(chatData, chatId, border, modelMessages)
		{
			if (!Type.isNumber(border))
			{
				return false;
			}

			const hasModelMessageAboveBorder = modelMessages
				.some((message) => Type.isNumber(message.id) && message.id > border);

			if (chatData.lastMessageId > border || hasModelMessageAboveBorder)
			{
				return true;
			}

			return serviceLocator.get('core').getRepository().message
				.hasMessagesAbove(chatId, border)
				.catch((error) => {
					// a chat kept whole costs a redraw, a chat emptied by mistake costs its history
					logger.error('ClearChatHistory: hasMessagesAbove', error);

					return true;
				})
			;
		}

		/**
		 * A message with a non-numeric id has not reached the server yet, so no border covers it and
		 * the full path, which drops the whole chat, would take it down with the cleared history.
		 *
		 * Such a message is kept in three places, and the chat holds it in any one of them alone: the
		 * collection of the chat while the dialog is open, the temporary collection of the model that
		 * a restart fills from the local table (provider/services/message/src/load.js), and that table
		 * itself - a chat the app has not opened since its start has the row and nothing else. The
		 * full path drops the table by chat, so the table is asked last, and for a single row.
		 *
		 * @param {number} chatId
		 * @param {Array<MessagesModelState>} modelMessages
		 * @return {Promise<boolean>}
		 */
		static async #hasUnsentMessages(chatId, modelMessages)
		{
			if (modelMessages.some((message) => !Type.isNumber(message.id)))
			{
				return true;
			}

			const core = serviceLocator.get('core');
			const temporaryMessages = core.getStore().getters['messagesModel/getTemporaryMessagesMessages'];
			if (Object.values(temporaryMessages).some((message) => message.chatId === chatId))
			{
				return true;
			}

			return core.getRepository().tempMessage
				.hasByChatId(chatId)
				.catch((error) => {
					// a chat kept on the bounded path costs a redraw, a message dropped by mistake costs its text
					logger.error('ClearChatHistory: tempMessage.hasByChatId', error);

					return true;
				})
			;
		}

		/**
		 * @param {MessengerCoreStore} store
		 * @param {{
		 *   dialogId: DialogId,
		 *   chatId: number,
		 *   border: ?number,
		 *   isBoundedClear: boolean,
		 * }} params
		 */
		static async #deleteMessages(store, { dialogId, chatId, border, isBoundedClear })
		{
			if (!isBoundedClear)
			{
				await (new MessageDataProvider()).deleteByChat({ dialogId });

				return;
			}

			await this.#disableSelectMessagesMode(chatId);

			// The local database keeps pages the model does not hold, so it clears itself by the border
			// and goes first: messagesModel/deleteByIdList mirrors its own ids back into the same rows
			// through MessageWriter, and a row already gone leaves that pass nothing to relink.
			await serviceLocator.get('core').getRepository().message.deleteByChatIdUpTo(chatId, border);

			// a non-numeric id belongs to a message that has not been sent yet: it has no border to fall under
			const modelIdList = store.getters['messagesModel/getByChatId'](chatId)
				.map((message) => message.id)
				.filter((messageId) => Type.isNumber(messageId) && this.#isUnderBorder(messageId, border))
			;
			if (Type.isArrayFilled(modelIdList))
			{
				await store.dispatch('messagesModel/deleteByIdList', { idList: modelIdList });
			}

			// a pinned copy of a message outlives the loaded window, so pins go by the same border
			await store.dispatch('messagesModel/pinModel/deleteMessagesByChatIdUpTo', { chatId, border });

			await this.#deleteSidebarFiles(store, chatId, border);
			await this.#deleteSidebarLinks(store, chatId, border);
		}

		/**
		 * Without a border the bounded path still clears the whole server history: it is taken only to
		 * keep the messages that have not reached the server, and every sent one falls under the clear.
		 * @param {number} messageId
		 * @param {?number} border
		 * @return {boolean}
		 */
		static #isUnderBorder(messageId, border)
		{
			return !Type.isNumber(border) || messageId <= border;
		}

		/**
		 * The full path leaves the select mode in the deleteMessagesByChatId handler of the dialog, and
		 * the bounded path never reaches it: it deletes message by message. Without this the selection
		 * stays on messages that are already gone.
		 * @param {number} chatId
		 */
		static async #disableSelectMessagesMode(chatId)
		{
			const dialog = serviceLocator.get('dialog-manager')?.getLastOpenDialog();
			if (dialog?.getChatId() !== chatId)
			{
				return;
			}

			const selectManager = dialog.locator?.get('select-manager');
			if (!selectManager?.isSelectMessagesModeEnabled())
			{
				return;
			}

			await selectManager.disableSelectMessagesMode()
				.catch((error) => logger.error('ClearChatHistory: disableSelectMessagesMode', error));
		}

		/**
		 * The cascade of messagesModel/deleteByIdList reaches the sidebar with the ids of the files, while
		 * the sidebar keeps its records by their own id, and a message of a page the model never held
		 * reaches no cascade at all. So the records go by the border, the way the pins do.
		 * @param {MessengerCoreStore} store
		 * @param {number} chatId
		 * @param {?number} border
		 */
		static #deleteSidebarFiles(store, chatId, border)
		{
			return store.dispatch('sidebarModel/sidebarFilesModel/deleteByChatIdUpTo', { chatId, border });
		}

		/**
		 * Sidebar links are kept by their own id and reach the border only through the message they came
		 * from, so the clear drops them itself.
		 * @param {MessengerCoreStore} store
		 * @param {number} chatId
		 * @param {?number} border
		 */
		static async #deleteSidebarLinks(store, chatId, border)
		{
			const { links } = store.getters['sidebarModel/sidebarLinksModel/get'](chatId);
			if (!Type.isMap(links))
			{
				return;
			}

			// the getter may hand out the collection of the model itself, so the ids are taken before
			// the first delete instead of walking a collection that is being changed
			const idList = [...links.entries()]
				.filter(([, link]) => this.#isUnderBorder(link.messageId, border))
				.map(([id]) => id)
			;

			if (!Type.isArrayFilled(idList))
			{
				return;
			}

			// one mutation for the whole batch: a delete per link would drive both sidebar panels
			// through a redraw and a native row operation each time
			await store.dispatch('sidebarModel/sidebarLinksModel/deleteByIdList', { chatId, idList });
		}

		/**
		 * The provider drops the row of a chat outside the model too: recentModel/delete leaves such a
		 * row in the local database, and the recent list keeps the preview of a deleted message.
		 * @param {DialogId} dialogId
		 */
		static #deleteRecentItem(dialogId)
		{
			return (new RecentDataProvider()).delete({ dialogId });
		}

		/**
		 * The model knows the chat by what it holds itself, and a background pass writes the messages
		 * into the local database alone: what survived the clear is decided here, over the store and
		 * the database both, and the model is told the answer instead of taking its own.
		 *
		 * @param {MessengerCoreStore} store
		 * @param {DialogId} dialogId
		 * @param {?number} border
		 * @param {boolean} hasMessagesAboveBorder
		 */
		static #updateDialoguesModel(store, dialogId, border, hasMessagesAboveBorder)
		{
			return store.dispatch('dialoguesModel/clearHistory', {
				dialogId,
				lastId: border,
				hasMessagesAboveBorder,
			});
		}

		/**
		 * @param {number} channelChatId
		 * @param {?number} border
		 */
		static async #closeOpenedComments(channelChatId, border)
		{
			const lastOpenedDialog = serviceLocator.get('dialog-manager').getLastOpenDialog();
			if (lastOpenedDialog?.internalState?.parentChatId !== channelChatId)
			{
				return;
			}

			if (this.#isPostAboveBorder(lastOpenedDialog.dialogId, border))
			{
				return;
			}

			MessengerEmitter.emit(EventType.dialog.external.delete, {
				dialogId: lastOpenedDialog.dialogId,
				shouldShowAlert: true,
				shouldSendDeleteAnalytics: false,
				chatType: DialogType.comment,
			});
		}

		/**
		 * A post above the border survives the clear, and its comments stay open with it. An unknown
		 * parent post keeps the previous behaviour and closes: parentMessageId is not restored from
		 * the local database (model/dialogues/src/default-element.js:72).
		 * @param {DialogId} commentDialogId
		 * @param {?number} border
		 * @return {boolean}
		 */
		static #isPostAboveBorder(commentDialogId, border)
		{
			if (!Type.isNumber(border))
			{
				return false;
			}

			const store = serviceLocator.get('core').getStore();
			const commentChat = store.getters['dialoguesModel/getById'](commentDialogId);

			return Type.isNumber(commentChat?.parentMessageId) && commentChat.parentMessageId > border;
		}
	}

	module.exports = {
		ClearChatHistory,
	};
});
