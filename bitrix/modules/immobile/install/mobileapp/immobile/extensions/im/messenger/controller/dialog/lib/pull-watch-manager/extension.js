/**
 * @module im/messenger/controller/dialog/lib/pull-watch-manager
 */
jn.define('im/messenger/controller/dialog/lib/pull-watch-manager', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod, UserRole, DialogType, EventType, ConnectionStatus } = require('im/messenger/const');
	const { DialogHelper, isFreshAt, FRESH_WINDOW_MS } = require('im/messenger/lib/helper');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { runAction } = require('im/messenger/lib/rest');
	const { whenOnline } = require('im/messenger/lib/when-online');

	const logger = getLoggerWithContext('dialog--pull-watch-manager', 'PullWatchManager');

	const MESSAGES_TAG_PREFIX = 'IM_PUBLIC_';
	const COMMENTS_TAG_PREFIX = 'IM_PUBLIC_COMMENT_';
	const EXTEND_WATCH_INTERVAL = 600_000;

	const RenewalSource = Object.freeze({
		open: 'open',
		timer: 'timer',
		afterRefreshSuccess: 'afterRefreshSuccess',
		online: 'online',
	});

	/**
	 * Renewals on their way by chatId: dialogs of one chat share a request. Only the dialog that started a
	 * renewal still waiting for the network may cancel it.
	 *
	 * @type {Map<number, {promise: Promise<void>, owner: PullWatchManager, cancelWaiting: (() => void)|null}>}
	 */
	const renewalsInFlight = new Map();

	/**
	 * @class PullWatchManager
	 */
	class PullWatchManager
	{
		#dialogId;
		#dialog;
		/** @type {PullClient} */
		#pullClient;
		#timerId;
		/** @type {() => number} */
		#now;
		#isWatchingDiscussions = false;
		#seenGeneration = 0;

		/**
		 * @param {DialogId} dialogId
		 * @param {{now?: () => number}} [options] the wall clock, replaced in tests
		 */
		constructor(dialogId, { now = () => Date.now() } = {})
		{
			this.#dialogId = dialogId;
			this.#dialog = null;
			this.#pullClient = BX.PULL;
			this.#timerId = null;
			this.#now = now;
		}

		subscribe()
		{
			this.#dialog = this.#getStore().getters['dialoguesModel/getById'](this.#dialogId);

			// ahead of the guest branch on purpose: a reader of an open chat has no relation, so the
			// comment tag is his only source of live thread updates
			if (this.#hostsDiscussions())
			{
				this.#subscribeWithDiscussions();

				return;
			}

			if (this.#isCommentsChat() || !this.#isGuest())
			{
				return;
			}

			this.#subscribeOpenChat();
		}

		unsubscribe()
		{
			if (this.#isWatchingDiscussions)
			{
				this.#stopWatchingDiscussions();

				return;
			}

			if (Type.isNull(this.#timerId))
			{
				return;
			}

			clearInterval(this.#timerId);
			this.#timerId = null;
			this.#pullClient.clearWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);
			this.#pullClient.clearWatch(`${COMMENTS_TAG_PREFIX}${this.#dialog.chatId}`);
		}

		/**
		 * The REST renewal creates and extends the tags of the chat by itself, so the pull client extends
		 * nothing here.
		 */
		#subscribeWithDiscussions()
		{
			if (this.#isWatchingDiscussions)
			{
				this.#stopWatchingDiscussions();
			}

			this.#isWatchingDiscussions = true;
			this.#seenGeneration = this.#getStore().getters['applicationModel/getConnectionGeneration']();
			// before the first renewal: a renewal waiting for the network must be joined, not repeated, when
			// the connection returns
			serviceLocator.get('connection-service').onStatusChanged(this.#onConnectionStatusChanged);
			BX.addCustomEvent(EventType.messenger.afterRefreshSuccess, this.#onRefreshSuccess);
			this.#startTimer();

			void this.#renewIfNeeded(RenewalSource.open);
		}

		#stopWatchingDiscussions()
		{
			this.#isWatchingDiscussions = false;
			clearInterval(this.#timerId);
			this.#timerId = null;
			serviceLocator.get('connection-service').offStatusChanged(this.#onConnectionStatusChanged);
			BX.removeCustomEvent(EventType.messenger.afterRefreshSuccess, this.#onRefreshSuccess);

			const renewal = renewalsInFlight.get(this.#dialog.chatId);
			if (renewal?.owner === this)
			{
				renewal.cancelWaiting?.();
			}
		}

		#startTimer()
		{
			this.#timerId = setInterval(() => {
				void this.#renewIfNeeded(RenewalSource.timer);
			}, EXTEND_WATCH_INTERVAL);
		}

		#restartTimer()
		{
			if (!this.#isWatchingDiscussions)
			{
				return;
			}

			clearInterval(this.#timerId);
			this.#startTimer();
		}

		#onConnectionStatusChanged = (status) => {
			if (status !== ConnectionStatus.online)
			{
				return;
			}

			const generation = this.#getStore().getters['applicationModel/getConnectionGeneration']();
			if (generation === this.#seenGeneration)
			{
				return;
			}

			this.#seenGeneration = generation;
			void this.#renewIfNeeded(RenewalSource.online);
		};

		#onRefreshSuccess = () => {
			void this.#renewIfNeeded(RenewalSource.afterRefreshSuccess);
		};

		/**
		 * Every source skips a fresh renewal whose last attempt did not fail.
		 *
		 * @param {string} source
		 * @return {Promise<void>}
		 */
		#renewIfNeeded(source)
		{
			const chatId = this.#dialog.chatId;
			const running = renewalsInFlight.get(chatId);
			if (running)
			{
				return running.promise;
			}

			const { lastWatchRenewedAt, lastWatchRenewalFailed } = this.#getStore()
				.getters['applicationModel/getWatchRenewal'](chatId)
			;
			const now = this.#now();
			if (!lastWatchRenewalFailed && isFreshAt(lastWatchRenewedAt, FRESH_WINDOW_MS, now))
			{
				logger.info('threads watch renewal skipped', {
					chatId,
					ageSec: Math.round((now - lastWatchRenewedAt) / 1000),
					clockSource: 'wall',
					source,
				});

				return Promise.resolve();
			}

			return this.#renew(chatId);
		}

		/**
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		#renew(chatId)
		{
			const renewal = { promise: null, owner: this, cancelWaiting: null };
			renewal.promise = new Promise((resolve) => {
				let isSent = false;
				const stopWaiting = whenOnline(() => {
					isSent = true;
					renewal.cancelWaiting = null;
					// the 600 s interval counts from the renewal that left, whatever started it
					this.#restartTimer();

					this.#send(chatId)
						.then(resolve)
						.catch((error) => {
							logger.error('renewal state error', error);
							resolve();
						})
					;
				})();

				if (!isSent)
				{
					renewal.cancelWaiting = () => {
						renewal.cancelWaiting = null;
						stopWaiting();
						resolve();
					};
				}
			}).then(() => {
				if (renewalsInFlight.get(chatId) === renewal)
				{
					renewalsInFlight.delete(chatId);
				}
			});
			renewalsInFlight.set(chatId, renewal);

			return renewal.promise;
		}

		/**
		 * The user and the moment are those of sending; an answer for another user is not written.
		 *
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		async #send(chatId)
		{
			const userId = serviceLocator.get('core').getUserId();
			const sentAt = this.#now();

			let isRenewed = true;
			try
			{
				await runAction(RestMethod.imV2ChatExtendPullWatch, {
					data: {
						dialogId: this.#dialog.dialogId,
					},
				});
			}
			catch (error)
			{
				logger.error('renewal error', error);
				isRenewed = false;
			}

			const core = serviceLocator.get('core');
			if (core.getUserId() !== userId)
			{
				return;
			}

			if (isRenewed)
			{
				await core.getStore().dispatch('applicationModel/setWatchRenewed', { chatId, at: sentAt });

				return;
			}

			await core.getStore().dispatch('applicationModel/setWatchRenewalFailed', { chatId });
		}

		#subscribeOpenChat()
		{
			this.#requestWatchStart();
			this.#pullClient.extendWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);

			this.#timerId = setInterval(() => {
				this.#requestWatchStart();
				this.#pullClient.extendWatch(`${MESSAGES_TAG_PREFIX}${this.#dialog.chatId}`);
			}, EXTEND_WATCH_INTERVAL)
			;
		}

		#requestWatchStart()
		{
			runAction(RestMethod.imV2ChatExtendPullWatch, {
				data: {
					dialogId: this.#dialog.dialogId,
				},
			});
		}

		#isGuest()
		{
			return this.#dialog?.role === UserRole.guest && this.#dialog?.dialogId !== 'settings';
		}

		#hostsDiscussions()
		{
			if (!Type.isPlainObject(this.#dialog))
			{
				return false;
			}

			return Boolean(DialogHelper.createByModel(this.#dialog).hostsDiscussions);
		}

		#isCommentsChat()
		{
			return this.#dialog?.type === DialogType.comment;
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		#getStore()
		{
			return serviceLocator.get('core').getStore();
		}
	}

	module.exports = { PullWatchManager };
});
