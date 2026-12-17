/**
 * @module im/messenger/provider/services/openline/service
 */
jn.define('im/messenger/provider/services/openline/src/service', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenlineStatus } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { RecentRest } = require('im/messenger/provider/rest');
	const { OpenlineChatFinalizer } = require('im/messenger/provider/services/openline/src/finalizer');
	const { OpenlineFinalizedChats } = require('im/messenger/provider/services/openline/src/finalized-chats');

	const logger = getLoggerWithContext('provider--services--openline', 'OpenlineService');

	/**
	 * @typedef {object} OpenlineOptimisticState
	 * @property {Partial<OpenlinesSessionModelState>} session
	 * @property {number} [owner]
	 */

	/**
	 * @typedef {object} OpenlineActionParams
	 * @property {(dialog: DialoguesModelState) => OpenlineOptimisticState} optimistic
	 * @property {(chatId: number) => Promise<RestResult>} request
	 * @property {string} actionName
	 */

	class OpenlineService
	{
		/**
		 * Fields written by the server while the action of the chat is pending.
		 * @type {Map<number, Set<OpenlineServerConfirmedField>>}
		 */
		#serverConfirmedFieldsByChatId = new Map();

		/**
		 * @param {{ finalizedChats?: OpenlineFinalizedChats, finalizer?: OpenlineChatFinalizer }} [options]
		 */
		constructor({
			finalizedChats = new OpenlineFinalizedChats(),
			finalizer = new OpenlineChatFinalizer({ finalizedChats }),
		} = {})
		{
			this.finalizedChats = finalizedChats;
			this.finalizer = finalizer;
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * The hook of the closing actions: called only after the server has confirmed the action. Never rejects.
		 * @param {DialogId} dialogId
		 * @return {Promise<boolean>} whether the screens of the chat were closed
		 */
		async finalizeClosedChat(dialogId)
		{
			try
			{
				return await this.finalizer.finalize(dialogId) === true;
			}
			catch (error)
			{
				logger.error('finalizeClosedChat error:', error, dialogId);

				return false;
			}
		}

		/**
		 * A late pull of a chat finalized here must not bring its row, session or counter back.
		 * @param {number} chatId
		 * @param {OpenlineFinalizedChatEventSession | null} session
		 * @return {boolean}
		 */
		isLateFinalizedChatEvent(chatId, session)
		{
			return this.finalizedChats.isLateEvent(chatId, session);
		}

		/**
		 * @param {number} chatId
		 */
		releaseFinalizedChat(chatId)
		{
			this.finalizedChats.release(chatId);
		}

		/**
		 * Taken before a chat load request: the answer of a request sent before the chat was finalized
		 * describes the closed session.
		 * @return {number}
		 */
		captureChatLoadStamp()
		{
			return this.finalizedChats.getStamp();
		}

		/**
		 * @param {number} chatId
		 * @param {number} chatLoadStamp
		 * @return {boolean}
		 */
		isFinalizedAfterChatLoadStamp(chatId, chatLoadStamp)
		{
			return this.finalizedChats.isFinalizedAfter(chatId, chatLoadStamp);
		}

		/**
		 * A failed request does not roll back these fields: the server has already written them.
		 * @param {number} chatId
		 * @param {Array<OpenlineServerConfirmedField>} fields
		 */
		markServerConfirmed(chatId, fields)
		{
			const confirmedFields = this.#serverConfirmedFieldsByChatId.get(chatId);
			if (!confirmedFields)
			{
				return;
			}

			fields.forEach((field) => confirmedFields.add(field));
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async answer(dialogId)
		{
			const userId = MessengerParams.getUserId();

			return this.#run(dialogId, {
				actionName: 'answer',
				optimistic: () => ({
					session: { status: OpenlineStatus.work, operatorId: userId },
					owner: userId,
				}),
				request: (chatId) => RecentRest.answerOpenline(chatId),
			});
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async skip(dialogId)
		{
			return this.#runClosing(dialogId, 'skip', (chatId) => RecentRest.skipOpenline(chatId));
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async spam(dialogId)
		{
			return this.#runClosing(dialogId, 'spam', (chatId) => RecentRest.spamOpenline(chatId));
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async finish(dialogId)
		{
			return this.#runClosing(dialogId, 'finish', (chatId) => RecentRest.finishOpenline(chatId));
		}

		/**
		 * @param {string} dialogId
		 * @param {number|string} transferId user id or queue<N>
		 * @return {Promise<boolean>}
		 */
		async transfer(dialogId, transferId)
		{
			if (!this.#isTransferTarget(transferId))
			{
				return false;
			}

			return this.#runClosing(dialogId, 'transfer', (chatId) => RecentRest.transferOpenline(chatId, transferId));
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async pin(dialogId)
		{
			return this.#run(dialogId, {
				actionName: 'pin',
				optimistic: () => ({ session: { pinned: true } }),
				request: (chatId) => RecentRest.pinOpenline(chatId),
			});
		}

		/**
		 * @param {string} dialogId
		 * @return {Promise<boolean>}
		 */
		async unpin(dialogId)
		{
			return this.#run(dialogId, {
				actionName: 'unpin',
				optimistic: () => ({ session: { pinned: false } }),
				request: (chatId) => RecentRest.unpinOpenline(chatId),
			});
		}

		/**
		 * @param {number|string} transferId
		 * @return {boolean}
		 */
		#isTransferTarget(transferId)
		{
			if (Type.isInteger(transferId))
			{
				return transferId > 0;
			}

			if (!Type.isString(transferId))
			{
				return false;
			}

			if (/^\d+$/.test(transferId))
			{
				return Number(transferId) > 0;
			}

			return /^queue\d+$/.test(transferId);
		}

		/**
		 * @param {string} dialogId
		 * @param {string} actionName
		 * @param {(chatId: number) => Promise<RestResult>} request
		 * @return {Promise<boolean>}
		 */
		#runClosing(dialogId, actionName, request)
		{
			return this.#run(dialogId, {
				actionName,
				optimistic: () => ({ session: { isClosed: true } }),
				request,
			});
		}

		/**
		 * @param {string} dialogId
		 * @return {DialoguesModelState | null}
		 */
		#getDialog(dialogId)
		{
			return this.store.getters['dialoguesModel/getById'](dialogId) ?? null;
		}

		/**
		 * @param {number} chatId
		 * @return {OpenlinesSessionModelState | null}
		 */
		#getSession(chatId)
		{
			return this.store.getters['dialoguesModel/openlinesModel/getSession'](chatId);
		}

		/**
		 * @param {string} dialogId
		 * @param {OpenlineActionParams} params
		 * @return {Promise<boolean>}
		 */
		async #run(dialogId, { optimistic, request, actionName })
		{
			const dialog = this.#getDialog(dialogId);
			const chatId = dialog?.chatId;
			if (!Type.isNumber(chatId) || chatId <= 0)
			{
				return false;
			}

			if (this.#serverConfirmedFieldsByChatId.has(chatId))
			{
				return false;
			}

			const confirmedFields = new Set();
			this.#serverConfirmedFieldsByChatId.set(chatId, confirmedFields);

			const { session: optimisticSession, owner: optimisticOwner } = optimistic(dialog);
			const hasOwner = !Type.isUndefined(optimisticOwner);
			const sessionSnapshot = this.#takeSessionSnapshot(chatId, optimisticSession);
			const ownerSnapshot = dialog.owner;

			if (sessionSnapshot)
			{
				void this.store.dispatch('dialoguesModel/openlinesModel/update', { chatId, fields: optimisticSession });
			}

			if (hasOwner)
			{
				void this.store.dispatch('dialoguesModel/update', { dialogId, fields: { owner: optimisticOwner } });
			}

			try
			{
				await request(chatId);

				return true;
			}
			catch (error)
			{
				logger.error(`${actionName} error`, error);

				this.#rollbackSession(chatId, optimisticSession, sessionSnapshot, confirmedFields);
				if (hasOwner && !confirmedFields.has('owner'))
				{
					this.#rollbackOwner(dialogId, optimisticOwner, ownerSnapshot);
				}

				return false;
			}
			finally
			{
				this.#serverConfirmedFieldsByChatId.delete(chatId);
			}
		}

		/**
		 * @param {number} chatId
		 * @param {Partial<OpenlinesSessionModelState>} optimisticSession
		 * @return {Partial<OpenlinesSessionModelState> | null}
		 */
		#takeSessionSnapshot(chatId, optimisticSession)
		{
			const session = this.#getSession(chatId);
			if (!session)
			{
				return null;
			}

			const snapshot = {};
			Object.keys(optimisticSession).forEach((field) => {
				snapshot[field] = session[field];
			});

			return snapshot;
		}

		/**
		 * @param {number} chatId
		 * @param {Partial<OpenlinesSessionModelState>} optimisticSession
		 * @param {Partial<OpenlinesSessionModelState> | null} snapshot
		 * @param {Set<OpenlineServerConfirmedField>} confirmedFields
		 */
		#rollbackSession(chatId, optimisticSession, snapshot, confirmedFields)
		{
			const session = this.#getSession(chatId);
			if (!snapshot || !session)
			{
				return;
			}

			const fields = {};
			Object.keys(snapshot).forEach((field) => {
				if (!confirmedFields.has(field) && session[field] === optimisticSession[field])
				{
					fields[field] = snapshot[field];
				}
			});

			if (Object.keys(fields).length > 0)
			{
				void this.store.dispatch('dialoguesModel/openlinesModel/update', { chatId, fields });
			}
		}

		/**
		 * @param {string} dialogId
		 * @param {number} optimisticOwner
		 * @param {number} snapshot
		 */
		#rollbackOwner(dialogId, optimisticOwner, snapshot)
		{
			const dialog = this.#getDialog(dialogId);
			if (dialog?.owner === optimisticOwner)
			{
				void this.store.dispatch('dialoguesModel/update', { dialogId, fields: { owner: snapshot } });
			}
		}
	}

	module.exports = {
		OpenlineService,
	};
});
