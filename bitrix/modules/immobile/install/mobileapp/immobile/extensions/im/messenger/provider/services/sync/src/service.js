/**
 * @module im/messenger/provider/services/sync/service
 */
jn.define('im/messenger/provider/services/sync/service', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');

	const { AppStatus } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const {
		ResetSignalKind,
		ResetIntentStorage,
		parseResetSignal,
	} = require('im/messenger/lib/cache-reset');
	const { DateService } = require('im/messenger/provider/services/sync/date-service');
	const { SyncLoader } = require('im/messenger/provider/services/sync/loader');
	const { SyncFiller } = require('im/messenger/provider/services/sync/filler');

	const BACKGROUND_SYNC_INTERVAL = 120_000;
	const CRITICAL_AWAIT_TIMEOUT_COMMON = 3000;
	const CRITICAL_AWAIT_TIMEOUT_REQUEST_SERVER = 15000;

	const ChangelogOutcome = Object.freeze({
		complete: 'complete',
		reset: 'reset',
	});

	/**
	 * @implements {Unsubscribable}
	 * @class SyncService
	 */
	class SyncService
	{
		/**
		 * Whether the changelog reported itself broken (`navigationData.resetRequired`) in the last
		 * completed run, in the run before it and in the run going on now. The sign is sticky - the
		 * answer of a reset hands back the previous cursor and the next run gets the reset again -
		 * so the first detection is told apart from a repetition.
		 */
		#isResetRequiredInLastRun = false;
		#isResetRequiredInPreviousRun = false;
		#isResetRequiredInCurrentRun = false;
		#isResetPending = false;

		constructor()
		{
			this.syncInProgress = false;
			this.appStatus = null;
			this.backgroundTimerId = null;
			this.currentSyncPromise = null;

			this.syncStartDate = null;
			this.syncFinishDate = null;
			this.lastSyncDuration = null;

			this.syncPageCount = 0;
			this.syncItemCount = 0;
			/** @type {PerfPoint|null} */
			this.syncPerfPoint = null;

			this.logList = [];

			this.logger = getLoggerWithContext('sync-service', this);

			this.#initServices();
		}

		unsubscribeEvents()
		{
			this.stopBackgroundSync();
			this.syncFiller.unsubscribeEvents();
		}

		#initServices()
		{
			this.dateService = new DateService();
			this.syncLoader = new SyncLoader();
			this.syncFiller = new SyncFiller();
			this.intentStorage = new ResetIntentStorage();
			this.relogin = () => Application.relogin();
		}

		/**
		 * @return {MessageRepository}
		 */
		get #messageRepository()
		{
			return serviceLocator.get('core').getRepository().message;
		}

		/**
		 * @desc Wraps a promise with a timeout; If the timeout is exceeded, logs a warning and rejects with an error.
		 *
		 * @param {Promise} promise
		 * @param {number} timeoutMs
		 * @param {string} context
		 * @returns {Promise<*>}
		 */
		async #withTimeout(promise, timeoutMs, context)
		{
			if (!Feature.isChatBetaEnabled)
			{
				return promise;
			}

			let timeoutId = null;
			const timeoutPromise = new Promise((_resolve, reject) => {
				timeoutId = setTimeout(() => {
					this.#processWarning(`Timeout exceeded (${timeoutMs}ms) in: ${context}`);
					reject(new Error(`Timeout exceeded (${timeoutMs}ms) in: ${context}`));
				}, timeoutMs);
			});

			try
			{
				return await Promise.race([promise, timeoutPromise]);
			}
			finally
			{
				clearTimeout(timeoutId);
			}
		}

		/**
		 * @param {AppStatusType} appStatus
		 * @return {Promise<*>}
		 */
		async startSync(appStatus = AppStatus.sync)
		{
			if (!Feature.isLocalStorageEnabled)
			{
				this.#processWarning('local storage is disabled, startSync is stopped');

				return null;
			}

			if (![AppStatus.sync, AppStatus.backgroundSync].includes(appStatus))
			{
				this.#processError('invalid appStatus, startSync is stopped, status:', appStatus);

				return null;
			}

			if (this.syncInProgress)
			{
				this.#processWarning('synchronization is already in progress, startSync is stopped', appStatus);

				return this.currentSyncPromise;
			}

			this.currentSyncPromise = this.#performSync(appStatus);

			return this.currentSyncPromise;
		}

		/**
		 * The changelog was broken in the last completed run. Holds until the next run and keeps the
		 * full first page in the request of the recent tab while it holds.
		 *
		 * @return {boolean}
		 */
		wasResetRequired()
		{
			return this.#isResetRequiredInLastRun;
		}

		/**
		 * The changelog became broken in the last completed run and was not in the run before it.
		 *
		 * @return {boolean}
		 */
		isResetDetectedNow()
		{
			return this.#isResetRequiredInLastRun && !this.#isResetRequiredInPreviousRun;
		}

		/** @return {boolean} */
		isResetPending()
		{
			return this.#isResetPending;
		}

		/**
		 * @param {AppStatusType} appStatus
		 * @return {Promise<void>}
		 */
		async #performSync(appStatus)
		{
			this.syncInProgress = true;
			this.appStatus = appStatus;
			this.syncStartDate = Date.now();

			this.syncPageCount = 0;
			this.syncItemCount = 0;
			this.syncPerfPoint = new PerfPoint('sync-changelog', appStatus).start();

			try
			{
				this.logger.warn(`performSync: ${this.#isBackgroundSync() ? 'background synchronization' : 'synchronization'} started`);
				await this.#setAppStatus(appStatus, true);

				const lastSyncServerDate = await this.#getLastSyncServerDate();
				const lastSyncDate = await this.#getLastSyncDate();

				this.#isResetRequiredInCurrentRun = false;
				const outcome = await this.#loadChangelog({ fromDate: lastSyncDate, fromServerDate: lastSyncServerDate });
				this.#completeResetRequiredRun();
				if (outcome === ChangelogOutcome.reset)
				{
					await this.#setAppStatus(appStatus, false);

					return;
				}

				await this.#syncComplete();
			}
			catch (error)
			{
				this.#processError('performSync catch:', error);
				await this.#setAppStatus(appStatus, false);

				throw error;
			}
			finally
			{
				this.syncPerfPoint.end();
				this.syncPerfPoint = null;

				this.syncInProgress = false;
				this.appStatus = null;
				this.currentSyncPromise = null;

				this.syncStartDate = null;
				this.syncFinishDate = null;
			}
		}

		startBackgroundSync()
		{
			this.stopBackgroundSync();

			this.logger.log('startBackgroundSync');
			const handler = async () => {
				if (!Application.isBackground())
				{
					try
					{
						await this.startSync(AppStatus.backgroundSync);
					}
					catch (error)
					{
						this.#processError('background sync catch:', error);
						if (this.#isNetworkWaiting())
						{
							this.stopBackgroundSync();
						}

						throw error;
					}

					this.backgroundTimerId = setTimeout(handler, BACKGROUND_SYNC_INTERVAL);
				}
			};
			this.backgroundTimerId = setTimeout(handler, BACKGROUND_SYNC_INTERVAL);
		}

		stopBackgroundSync()
		{
			this.logger.log('stopBackgroundSync');
			clearTimeout(this.backgroundTimerId);
			this.backgroundTimerId = null;
		}

		/**
		 * @desc Handles app pause event: stops background sync timer and promotes any
		 * ongoing background sync to a foreground sync so its results can be used
		 * on app resume without triggering a second sync request.
		 */
		updateStateForAppPausedEvent()
		{
			this.stopBackgroundSync();
			if (!this.#isBackgroundSyncInProgress())
			{
				return;
			}

			this.convertBackgroundSyncToSync()
				.then(() => {
					this.#processWarning('backgroundSync converted to sync, current status -', this.appStatus);
				})
				.catch((error) => this.#processError('convertBackgroundSyncToSync catch:', error));
		}

		convertBackgroundSyncToSync()
		{
			this.#processWarning('backgroundSync start converting to sync, current status -', this.appStatus);

			return this.#setAppStatus(this.appStatus, false)
				.then(() => {
					return this.#setAppStatus(AppStatus.sync, true);
				})
				.then(() => {
					this.appStatus = AppStatus.sync;
				});
		}

		#getLastSyncServerDate()
		{
			return this.#withTimeout(
				this.dateService.getLastSyncServerDate(),
				CRITICAL_AWAIT_TIMEOUT_COMMON,
				'dateService.getLastSyncServerDate',
			);
		}

		#getLastSyncDate()
		{
			return this.#withTimeout(
				this.dateService.getLastSyncDate(),
				CRITICAL_AWAIT_TIMEOUT_COMMON,
				'dateService.getLastSyncDate',
			);
		}

		/**
		 * @param {string} fromDate
		 * @param {string} fromServerDate
		 * @param {?number} lastId
		 * @return {Promise<'complete'|'reset'>}
		 */
		async #loadChangelog({ fromDate, fromServerDate, lastId })
		{
			this.syncPageCount += 1;
			const pageNumber = this.syncPageCount;
			const loadPointKey = `page-load-${pageNumber}`;
			const applyPointKey = `page-apply-${pageNumber}`;

			let result = null;
			this.syncPerfPoint?.startPoint(loadPointKey, `page ${pageNumber}`);
			try
			{
				result = await this.#loadPage(fromDate, fromServerDate, lastId);
			}
			catch (error)
			{
				this.syncPerfPoint?.endPoint(loadPointKey, { error: error?.message });

				throw error;
			}

			const pageItemCount = this.#getPageItemCount(result);
			this.syncItemCount += pageItemCount;
			this.syncPerfPoint?.endPoint(loadPointKey, {
				itemCount: pageItemCount,
				totalItemCount: this.syncItemCount,
			});

			// the signal is checked before the page is applied: a gap page must not move the cursor
			const signal = parseResetSignal(result?.navigationData ?? null);
			if (signal.kind === ResetSignalKind.invalid)
			{
				throw new Error(signal.reason);
			}

			if (signal.kind === ResetSignalKind.reset)
			{
				this.#isResetRequiredInCurrentRun = true;
				this.#requestReset(signal.resetServerDate, fromServerDate);

				return ChangelogOutcome.reset;
			}

			this.syncPerfPoint?.startPoint(
				applyPointKey,
				`page ${pageNumber}: ${pageItemCount} items, ${this.syncItemCount} total`,
			);
			try
			{
				await this.#applyData(result);
			}
			finally
			{
				this.syncPerfPoint?.endPoint(applyPointKey);
			}

			// an answer without navigationData ends the cycle and keeps the cursor
			const navigationData = result?.navigationData ?? null;
			if (navigationData === null)
			{
				return ChangelogOutcome.complete;
			}

			await this.#updateServerDate(navigationData.lastServerDate);

			const hasMore = navigationData.hasMore === true
				&& Type.isStringFilled(navigationData.lastServerDate)
				&& Boolean(navigationData.lastId)
			;

			if (hasMore)
			{
				return this.#loadChangelog({
					fromServerDate: navigationData.lastServerDate,
					lastId: navigationData.lastId,
				});
			}

			return ChangelogOutcome.complete;
		}

		/**
		 * @desc Writes the intent to reset the local cache and restarts the messenger: the cache is
		 * cleared on the next start, before the store is loaded. Without a written intent there is
		 * no relogin, and an intent left by a failed start is not written twice - no restart loop.
		 * A signal to the date of the applied reset for a request from that very date is not obeyed:
		 * one more reset would bring the same answer again.
		 * @param {string} resetServerDate
		 * @param {string} fromServerDate the cursor of the page request
		 */
		#requestReset(resetServerDate, fromServerDate)
		{
			if (!Feature.isLocalStorageEnabled || Feature.isLocalStorageReadOnlyModeEnable)
			{
				throw new Error('sync reset signal: local storage is not writable, the cache is not reset');
			}

			const pendingIntent = this.intentStorage.getIntent();
			if (pendingIntent !== null)
			{
				throw new Error(`sync reset signal: the reset to ${pendingIntent.resetServerDate} is not applied yet`);
			}

			if (resetServerDate === this.intentStorage.getLastApplied() && fromServerDate === resetServerDate)
			{
				throw new Error(`sync reset signal: the reset to ${resetServerDate} is already applied`);
			}

			this.intentStorage.setIntent(resetServerDate);
			this.#isResetPending = true;
			this.#processWarning('sync reset signal: the cache reset is requested, relogin', resetServerDate);
			this.relogin();
		}

		#completeResetRequiredRun()
		{
			this.#isResetRequiredInPreviousRun = this.#isResetRequiredInLastRun;
			this.#isResetRequiredInLastRun = this.#isResetRequiredInCurrentRun;
			this.#isResetRequiredInCurrentRun = false;

			if (this.#isResetRequiredInLastRun)
			{
				this.#processWarning('the changelog requires a reset', { detectedNow: this.isResetDetectedNow() });
			}
		}

		/**
		 * @param {string} fromDate
		 * @param {string} fromServerDate
		 * @param {?number} lastId
		 */
		async #loadPage(fromDate, fromServerDate, lastId)
		{
			return this.#withTimeout(
				this.syncLoader.loadPage({
					lastId,
					fromDate,
					fromServerDate,
				}),
				CRITICAL_AWAIT_TIMEOUT_REQUEST_SERVER,
				'syncLoader.loadPage',
			);
		}

		/**
		 * @param {SyncListResult} result
		 */
		async #applyData(result)
		{
			await this.#withTimeout(
				this.syncFiller.applyData(result, this.#isBackgroundSync()),
				CRITICAL_AWAIT_TIMEOUT_COMMON,
				'syncFiller.applyData',
			);
		}

		/**
		 * @param {SyncListResult} result
		 * @return {number}
		 */
		#getPageItemCount(result)
		{
			const sizeOf = (section) => (Type.isArray(section) ? section.length : 0);

			return sizeOf(result?.messages) + sizeOf(result?.recentItems) + sizeOf(result?.chats);
		}

		/**
		 * @param {string} lastServerDate
		 */
		async #updateServerDate(lastServerDate)
		{
			if (Type.isStringFilled(lastServerDate))
			{
				await this.#withTimeout(
					this.dateService.setLastSyncServerDate(lastServerDate),
					CRITICAL_AWAIT_TIMEOUT_COMMON,
					'dateService.setLastSyncServerDate',
				);
			}
		}

		async #syncComplete()
		{
			await this.#withTimeout(
				this.dateService.updateLastSyncDate(),
				CRITICAL_AWAIT_TIMEOUT_COMMON,
				'dateService.updateLastSyncDate',
			);

			await this.#withTimeout(
				this.#messageRepository.clearPushMessages(),
				CRITICAL_AWAIT_TIMEOUT_COMMON,
				'messageRepository.clearPushMessages',
			);

			await this.#withTimeout(
				this.#setAppStatus(this.appStatus, false),
				CRITICAL_AWAIT_TIMEOUT_COMMON,
				'syncComplete.setAppStatus',
			);

			this.syncInProgress = false;
			this.appStatus = null;

			this.#logSyncDuration();
		}

		/**
		 * @param {AppStatusType} appStatus
		 * @param {boolean} value
		 */
		async #setAppStatus(appStatus, value)
		{
			return serviceLocator.get('core').setAppStatus(appStatus, value);
		}

		/**
		 * @returns {boolean}
		 */
		checkPullEventNeedsIntercept()
		{
			if (!Feature.isLocalStorageEnabled || this.#isBackgroundSyncInProgress())
			{
				return false;
			}

			return this.syncInProgress || serviceLocator.get('core').getAppStatus() === AppStatus.connection;
		}

		/**
		 * @return {boolean}
		 */
		#isNetworkWaiting()
		{
			return serviceLocator.get('core').getAppStatus() === AppStatus.networkWaiting;
		}

		/**
		 * @return {boolean}
		 */
		#isBackgroundSync()
		{
			return this.appStatus === AppStatus.backgroundSync;
		}

		/**
		 * @return {boolean}
		 */
		#isBackgroundSyncInProgress()
		{
			return this.syncInProgress && this.appStatus === AppStatus.backgroundSync;
		}

		/**
		 * @param {string} message
		 * @param {*} [data]
		 */
		#processError(message, data = null)
		{
			this.logger.error(message, data);

			const logEntry = {
				type: 'error',
				message,
			};
			if (!Type.isNil(data))
			{
				logEntry.data = data;
			}
			this.logList.push(logEntry);
		}

		/**
		 * @param {string} message
		 * @param {*} [data]
		 */
		#processWarning(message, data = null)
		{
			this.logger.warn(message, data);

			const logEntry = {
				type: 'warning',
				message,
			};
			if (!Type.isNil(data))
			{
				logEntry.data = data;
			}
			this.logList.push(logEntry);
		}

		#logSyncDuration()
		{
			this.syncFinishDate = Date.now();
			this.lastSyncDuration = this.syncFinishDate - this.syncStartDate;

			this.logger.warn(`syncComplete: changelog pages: ${this.syncPageCount}, items: ${this.syncItemCount}`);
			this.logger.warn(`syncComplete: synchronization completed in ${this.lastSyncDuration / 1000} seconds.`);

			this.syncStartDate = null;
			this.syncFinishDate = null;
		}

		/**
		 * @desc use in devtools, helpful for debug
		 */
		printAllLogs()
		{
			this.getFormattedLogs().forEach((err) => console.error(err));
		}

		/**
		 * @returns {Array<string>}
		 */
		getFormattedLogs()
		{
			return this.logList.map((entry, idx) => {
				const { type, message, data } = entry;
				let errorMsg = `[${idx}] [${type.toUpperCase()}] ${message}`;

				if (!Type.isUndefined(data))
				{
					if (Type.isString(data))
					{
						errorMsg += ` | ${data}`;
					}
					else if (data instanceof Error)
					{
						errorMsg += ` | ${data.name}: ${data.message}\n${data.stack}`;
					}
					else if (Type.isObject(data))
					{
						if (data && (data.message || data.stack))
						{
							errorMsg += ` | ${data.name || ''}: ${data.message || ''}\n${data.stack || ''}`;
						}
						else
						{
							errorMsg += ` | ${JSON.stringify(data)}`;
						}
					}
					else
					{
						errorMsg += ` | ${String(data)}`;
					}
				}

				return errorMsg;
			});
		}
	}

	module.exports = {
		SyncService,
	};
});
