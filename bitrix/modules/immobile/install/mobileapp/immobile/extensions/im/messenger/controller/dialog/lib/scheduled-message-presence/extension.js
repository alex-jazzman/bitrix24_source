/**
 * @module im/messenger/controller/dialog/lib/scheduled-message-presence
 */
jn.define('im/messenger/controller/dialog/lib/scheduled-message-presence', (require, exports, module) => {
	const { Type } = require('type');
	const { EventType } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { isFreshAt, FRESH_WINDOW_MS } = require('im/messenger/lib/helper');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { whenOnline } = require('im/messenger/lib/when-online');
	const { ScheduledMessageService } = require('im/messenger/provider/services/scheduled-message');

	const logger = getLoggerWithContext('dialog--scheduled-message-presence', 'ScheduledMessagePresenceManager');

	const PRESENCE_MUTATIONS = [
		'scheduledMessageModel/set',
		'scheduledMessageModel/setFromPagination',
		'scheduledMessageModel/add',
		'scheduledMessageModel/delete',
		'scheduledMessageModel/clearByChatId',
		'scheduledMessageModel/setPresence',
		'scheduledMessageModel/touchPresence',
		'scheduledMessageModel/resetPresence',
	];

	const Outcome = Object.freeze({
		written: 'written',
		dropped: 'dropped',
		failed: 'failed',
		cancelled: 'cancelled',
	});

	/**
	 * Whether the open chat holds scheduled messages of the current user. The answer lives in
	 * scheduledMessageModel: the manager reads it there and asks the server only when the record of
	 * the chat is missing or stale, and the pull handler and the service keep it current meanwhile.
	 */
	class ScheduledMessagePresenceManager
	{
		#isActive = false;
		#shownValue = false;
		/** @type {Promise<void>|null} */
		#inFlight = null;
		/** @type {(() => void)|null} */
		#cancelWaiting = null;
		/** @type {MessengerCoreStoreManager|null} */
		#storeManager = null;

		/**
		 * @param {ScheduledMessagePresenceManagerParams} params
		 */
		constructor({ getChatId, isAvailable, onChange, now = () => Date.now() })
		{
			this.getChatId = getChatId;
			this.isAvailable = isAvailable;
			this.onChange = onChange;
			this.now = now;
		}

		/**
		 * @return {boolean}
		 */
		hasScheduledMessages()
		{
			const chatId = this.getChatId();
			if (chatId <= 0)
			{
				return false;
			}

			return this.#getStore().getters['scheduledMessageModel/hasScheduledMessages'](chatId);
		}

		/**
		 * The value the button is drawn with: remembered as shown, so onChange fires only when the
		 * store moves away from what the button really carries.
		 *
		 * @return {boolean}
		 */
		getButtonValue()
		{
			this.#shownValue = this.hasScheduledMessages();

			return this.#shownValue;
		}

		subscribeExternalEvents()
		{
			if (this.#isActive)
			{
				return;
			}

			this.#isActive = true;
			this.#storeManager = serviceLocator.get('core').getStoreManager();
			PRESENCE_MUTATIONS.forEach((mutation) => this.#storeManager.on(mutation, this.#onPresenceMutation));
			BX.addCustomEvent(EventType.messenger.afterRefreshSuccess, this.#onRefreshSuccess);
		}

		unsubscribeExternalEvents()
		{
			if (!this.#isActive)
			{
				return;
			}

			this.#isActive = false;
			PRESENCE_MUTATIONS.forEach((mutation) => this.#storeManager?.off(mutation, this.#onPresenceMutation));
			this.#storeManager = null;
			BX.removeCustomEvent(EventType.messenger.afterRefreshSuccess, this.#onRefreshSuccess);
			this.#cancelWaiting?.();
		}

		/**
		 * @desc Asks nothing while the record answers by itself: a value checked less than the window
		 * ago within the current connection generation. A loaded list gets no exception.
		 * @return {Promise<void>}
		 */
		load()
		{
			return this.#load(1);
		}

		/**
		 * @param {number} retriesLeft answers dropped for a moved epoch that are asked again at once
		 * @return {Promise<void>}
		 */
		#load(retriesLeft)
		{
			const chatId = this.getChatId();
			if (!this.#isActive || chatId <= 0 || !this.isAvailable())
			{
				return Promise.resolve();
			}

			// a stale record is shown as it is until the answer comes
			this.#notifyIfChanged();

			if (this.#isRecordFresh(chatId))
			{
				return Promise.resolve();
			}

			return this.request(retriesLeft);
		}

		/**
		 * @param {number} [retriesLeft] answers dropped for a moved epoch that are asked again at once
		 * @return {Promise<void>}
		 */
		request(retriesLeft = 1)
		{
			if (this.#inFlight)
			{
				return this.#inFlight;
			}

			// set before sending: the write of the request itself reaches the mutation listener
			let settle = null;
			this.#inFlight = new Promise((resolve) => {
				settle = resolve;
			});

			void this.#waitAndSend().then((outcome) => {
				this.#inFlight = null;
				settle();
				// the retry goes the way of a load: a record written meanwhile answers while fresh
				if (outcome === Outcome.dropped && retriesLeft > 0)
				{
					void this.#load(retriesLeft - 1);
				}
			});

			return this.#inFlight;
		}

		/**
		 * @return {Promise<string>}
		 */
		#waitAndSend()
		{
			return new Promise((resolve) => {
				let isSent = false;
				const stopWaiting = whenOnline(() => {
					isSent = true;
					this.#cancelWaiting = null;
					void this.#send().then(resolve);
				})();

				if (!isSent)
				{
					this.#cancelWaiting = () => {
						this.#cancelWaiting = null;
						stopWaiting();
						resolve(Outcome.cancelled);
					};
				}
			});
		}

		/**
		 * The user, the epoch, the moment and the generation are those of sending: an answer to a
		 * request sent before a drop of the connection is written already stale.
		 *
		 * @return {Promise<string>}
		 */
		async #send()
		{
			const chatId = this.getChatId();
			if (chatId <= 0)
			{
				return Outcome.cancelled;
			}

			const core = serviceLocator.get('core');
			const store = core.getStore();
			this.#makeChatKnown(store, chatId);
			const { epoch } = store.getters['scheduledMessageModel/getPresence'](chatId);
			const userId = core.getUserId();
			const sentAt = this.now();
			const generation = store.getters['applicationModel/getConnectionGeneration']();

			let hasScheduled = false;
			try
			{
				hasScheduled = await ScheduledMessageService.hasScheduledMessages({ chatId });
			}
			catch (error)
			{
				logger.error('request error', error);

				return Outcome.failed;
			}

			if (serviceLocator.get('core').getUserId() !== userId)
			{
				return Outcome.cancelled;
			}

			const isWritten = await store.dispatch('scheduledMessageModel/setPresence', {
				chatId,
				epoch,
				hasScheduled,
				checkedAt: sentAt,
				checkedGeneration: generation,
			});

			return isWritten ? Outcome.written : Outcome.dropped;
		}

		/**
		 * A delete that names no chat moves the epochs of the chats the model holds, so a chat
		 * without a record gets one before its epoch is taken.
		 *
		 * @param {MessengerCoreStore} store
		 * @param {number} chatId
		 */
		#makeChatKnown(store, chatId)
		{
			if (store.getters['scheduledMessageModel/getPresence'](chatId).epoch === 0)
			{
				void store.dispatch('scheduledMessageModel/touchPresence', { chatId });
			}
		}

		#onPresenceMutation = (mutation) => {
			const chatId = this.getChatId();
			const mutatedChatId = mutation?.payload?.data?.chatId;
			if (!this.#isActive || chatId <= 0 || (Type.isNumber(mutatedChatId) && mutatedChatId !== chatId))
			{
				return;
			}

			this.#notifyIfChanged();

			const { hasScheduled } = this.#getStore().getters['scheduledMessageModel/getPresence'](chatId);
			if (hasScheduled === null)
			{
				void this.load();
			}
		};

		#onRefreshSuccess = () => {
			void this.load();
		};

		#notifyIfChanged()
		{
			const value = this.hasScheduledMessages();
			if (value === this.#shownValue)
			{
				return;
			}

			this.#shownValue = value;
			if (this.#isActive)
			{
				this.onChange();
			}
		}

		/**
		 * @param {number} chatId
		 * @return {boolean}
		 */
		#isRecordFresh(chatId)
		{
			const store = this.#getStore();
			const {
				hasScheduled,
				checkedAt,
				checkedGeneration,
			} = store.getters['scheduledMessageModel/getPresence'](chatId);

			return hasScheduled !== null
				&& isFreshAt(checkedAt, FRESH_WINDOW_MS, this.now())
				&& checkedGeneration === store.getters['applicationModel/getConnectionGeneration']()
			;
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		#getStore()
		{
			return serviceLocator.get('core').getStore();
		}
	}

	module.exports = { ScheduledMessagePresenceManager };
});
