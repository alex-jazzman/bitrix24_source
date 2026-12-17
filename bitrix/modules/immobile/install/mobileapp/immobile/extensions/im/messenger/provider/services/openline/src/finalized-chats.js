/**
 * @module im/messenger/provider/services/openline/src/finalized-chats
 */
jn.define('im/messenger/provider/services/openline/src/finalized-chats', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenlineStatus } = require('im/messenger/const');
	const { OpenlineHelper } = require('im/messenger/lib/helper');
	const { MessengerParams } = require('im/messenger/lib/params');

	// The closing action is followed by the pull of its system message and by the intermediate
	// statuses of the session: within this window every event of the finalized session is late.
	const FINALIZED_CHAT_GRACE_MS = 10000;

	// The pulls of the closing action itself come within this window, and they may still describe the
	// session before the action: the skip message is sent before the session moves to the next operator.
	const FINALIZED_CHAT_ECHO_MS = 3000;

	/**
	 * Remembers the chats taken out of the store by the finalizer, so that a late pull of the closed
	 * session does not bring the chat back. A new session or an explicit load of the chat releases it.
	 */
	class OpenlineFinalizedChats
	{
		/** @type {Map<number, { sessionId: number, finalizedAt: number }>} */
		#chats = new Map();
		/**
		 * The stamp of the last finalization of every chat: a release does not make a load requested
		 * before the finalization current.
		 * @type {Map<number, number>}
		 */
		#finalizationStampByChatId = new Map();
		#stamp = 0;
		#now;
		#graceMs;
		#echoMs;
		#getUserId;

		/**
		 * @param {OpenlineFinalizedChatsOptions} [options]
		 */
		constructor({
			now = () => Date.now(),
			graceMs = FINALIZED_CHAT_GRACE_MS,
			echoMs = FINALIZED_CHAT_ECHO_MS,
			getUserId = () => MessengerParams.getUserId(),
		} = {})
		{
			this.#now = now;
			this.#graceMs = graceMs;
			this.#echoMs = echoMs;
			this.#getUserId = getUserId;
		}

		/**
		 * @param {number} chatId
		 * @param {number} sessionId
		 */
		mark(chatId, sessionId)
		{
			this.#stamp++;
			this.#finalizationStampByChatId.set(Number(chatId), this.#stamp);
			this.#chats.set(Number(chatId), { sessionId: Number(sessionId) || 0, finalizedAt: this.#now() });
		}

		/**
		 * Zero before the first finalization: a chat load requested before the registry was created
		 * compares against zero.
		 * @return {number}
		 */
		getStamp()
		{
			return this.#stamp;
		}

		/**
		 * @param {number} chatId
		 * @param {number} stamp
		 * @return {boolean}
		 */
		isFinalizedAfter(chatId, stamp)
		{
			return (this.#finalizationStampByChatId.get(Number(chatId)) ?? 0) > stamp;
		}

		/**
		 * @param {number} chatId
		 */
		release(chatId)
		{
			this.#chats.delete(Number(chatId));
		}

		/**
		 * A late event is dropped. An event of a new session, or an event of the same session open
		 * for the operator after the grace window releases the chat and is taken. Once the pulls of
		 * the action itself are over (the echo window), a session open again for the current operator
		 * releases the chat too, and a chat marked without its session id is released by the first
		 * open event that names a session. Within the echo window such an event only tells the session id.
		 *
		 * @param {number} chatId
		 * @param {OpenlineFinalizedChatEventSession | null} session
		 * @return {boolean}
		 */
		isLateEvent(chatId, session)
		{
			const entry = this.#chats.get(Number(chatId));
			if (!entry)
			{
				return false;
			}

			const incomingSessionId = Number(session?.id) || 0;
			if (incomingSessionId > 0 && entry.sessionId > 0 && incomingSessionId !== entry.sessionId)
			{
				this.release(chatId);

				return false;
			}

			const elapsedMs = this.#now() - entry.finalizedAt;
			const isOpenAfterEcho = elapsedMs >= this.#echoMs && this.#isOpenForOperator(session);
			if (entry.sessionId === 0 && incomingSessionId > 0)
			{
				if (isOpenAfterEcho)
				{
					this.release(chatId);

					return false;
				}

				entry.sessionId = incomingSessionId;
			}

			const operatorId = Number(session?.operatorId) || 0;
			if (isOpenAfterEcho && operatorId > 0 && operatorId === Number(this.#getUserId()))
			{
				this.release(chatId);

				return false;
			}

			if (elapsedMs < this.#graceMs || !this.#isOpenForOperator(session))
			{
				return true;
			}

			this.release(chatId);

			return false;
		}

		/**
		 * The status of the message pull is numeric, the status of the session pull is its group.
		 *
		 * @param {OpenlineFinalizedChatEventSession | null} session
		 * @return {boolean}
		 */
		#isOpenForOperator(session)
		{
			if (!Type.isPlainObject(session) || session.isClosed === true || session.isClosedForOperator === true)
			{
				return false;
			}

			const status = session.status ?? session.statusGroup;
			if (OpenlineHelper.isNumericSessionStatus(status))
			{
				return !OpenlineHelper.isNumericStatusClosedForOperator(status);
			}

			return Type.isStringFilled(status) && status.toLowerCase() !== OpenlineStatus.answered;
		}
	}

	module.exports = { OpenlineFinalizedChats };
});
