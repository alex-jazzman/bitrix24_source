/**
 * @module im/messenger/application/lib/refresher
 */
jn.define('im/messenger/application/lib/refresher', (require, exports, module) => {
	/* global include, InAppNotifier */
	include('InAppNotifier');

	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');
	const { EntityReady } = require('entity-ready');

	const {
		AppStatus,
		EventType,
		MessengerInitRestMethod,
		WaitingEntity,
		RefreshMode,
		RecentFilterId,
	} = require('im/messenger/const');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { Feature } = require('im/messenger/lib/feature');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { SmileManager } = require('im/messenger/lib/smile-manager');
	const { ReactionAssetsManager } = require('im/messenger/lib/reaction-assets-manager');
	const { Worker } = require('im/messenger/lib/helper');

	const { MessageQueueRequestManager } = require('im/messenger/application/lib/message-queue-request-manager');
	const { ReadyState } = require('im/messenger/application/lib/refresher/ready-state');

	const REFRESH_AFTER_ERROR_INTERVAL = 10000;

	// methods of the short form of the first page of a tab: a batch carrying one of them went light
	const LIGHT_FIRST_PAGE_METHODS = new Set([
		MessengerInitRestMethod.recentShape,
		MessengerInitRestMethod.folderRecentShape,
	]);

	/**
	 * @class Refresher
	 */
	class Refresher
	{
		static #instance;
		#initPerfPoint;

		/**
		 * Counter the label of every update is issued from. The label goes to the active tab with
		 * the handler of the answer and with a request of the full first page, and the tab guards
		 * by it: one update gets no more than one full request of the tab.
		 *
		 * @type {number}
		 */
		#refreshCounter = 0;

		/**
		 * @return {Refresher}
		 */
		static getInstance()
		{
			if (!this.#instance)
			{
				this.#instance = new this();
			}

			return this.#instance;
		}

		constructor()
		{
			this.logger = getLoggerWithContext('messenger--refresher', this);

			/** @type {ReadyState} */
			this.readyState = new ReadyState({
				onRuntimeReady: () => this.#publishRuntimeReady(),
				onStartupComplete: () => this.#completeStartup(),
			});

			this.core = serviceLocator.get('core');

			this.refreshAfterErrorInterval = REFRESH_AFTER_ERROR_INTERVAL;
			this.initAfterRefreshErrorWorker();

			// the subscription lives until the end of the context, so it stays out of ReadyState
			EntityReady.addCondition(WaitingEntity.chat, () => this.readyState.isRuntimeReady);

			/** @type {JSSharedStorage} */
			this.departmentColleaguesStore = Application.sharedStorage('immobileDepartmentColleagues');
		}

		/**
		 * @type {MessengerInitService|null}
		 */
		get #messengerInitService()
		{
			const messengerInitService = serviceLocator.get('messenger-init-service');
			if (messengerInitService)
			{
				return messengerInitService;
			}

			this.logger.error('messengerInitService is not initialized.');

			return null;
		}

		/**
		 * @type {SyncService|null}
		 */
		get syncService()
		{
			const syncService = serviceLocator.get('sync-service');
			if (syncService)
			{
				return syncService;
			}

			this.logger.error('syncService is not initialized.');

			return null;
		}

		/**
		 * @return {RecentManager|null}
		 */
		get #recentManager()
		{
			const recentManager = serviceLocator.get('recent-manager');
			if (recentManager)
			{
				return recentManager;
			}

			this.logger.error('recentManager is not initialized.');

			return null;
		}

		initAfterRefreshErrorWorker()
		{
			const notifyRefreshError = () => {
				this.refreshErrorNoticeFlag = true;
				const refreshErrorNotificationTime = this.refreshAfterErrorInterval / 1000 - 2;

				InAppNotifier.showNotification({
					message: Loc.getMessage('IMMOBILE_MESSENGER_APPLICATION_REFRESHER_REFRESH_ERROR'),
					backgroundColor: '#E6000000',
					time: refreshErrorNotificationTime,
				});
			};

			this.refreshErrorWorker = new Worker({
				frequency: 2000,
				callback: notifyRefreshError.bind(this),
				context: 'refreshErrorWorker',
			});
		}

		async refreshOnStartup()
		{
			this.logger.log('refreshOnStartup');

			return this.#refresh({
				shortMode: false,
				mode: RefreshMode.startUp,
			});
		}

		async refreshOnResume()
		{
			this.logger.log('refreshOnResume');

			return this.#refresh({
				shortMode: true,
				mode: RefreshMode.resume,
			});
		}

		async refreshOnScrollUp()
		{
			this.logger.log('refreshOnScrollUp');

			return this.#refresh({
				shortMode: false,
				mode: RefreshMode.scrollUp,
			});
		}

		async refreshOnRestoreConnection()
		{
			this.logger.log('refreshOnRestoreConnection');

			return this.#refresh({
				shortMode: false,
				mode: RefreshMode.restoreConnection,
			});
		}

		/**
		 * @private
		 * @param {boolean} shortMode
		 * @param {string} mode
		 * @param {RecentController} [activeRecent]
		 * @return {string[]}
		 */
		getInitRestMethods(shortMode, mode, activeRecent)
		{
			const initMethods = [];
			if (Type.isFunction(activeRecent?.getRefreshMethod))
			{
				// the tab answers with one method, with a set of them or with nothing at all
				initMethods.push(...[].concat(activeRecent.getRefreshMethod(mode) ?? []));
			}

			if (shortMode && Feature.isLocalStorageEnabled)
			{
				initMethods.push(...this.#getInitRestMethodsForRefresh());
			}
			else
			{
				initMethods.push(...this.#getInitRestMethodsForApplicationStartup());
			}

			return initMethods.filter(Boolean);
		}

		/**
		 * @return {string[]}
		 */
		#getInitRestMethodsForRefresh()
		{
			const methodList = [
				MessengerInitRestMethod.imCounters,
				MessengerInitRestMethod.anchors,
				MessengerInitRestMethod.activeCalls,
			];

			if (Feature.isChatFoldersAvailable)
			{
				methodList.push(MessengerInitRestMethod.folderList);
			}

			return methodList;
		}

		/**
		 * @return {string[]}
		 */
		#getInitRestMethodsForApplicationStartup()
		{
			const methodList = [
				...this.#getInitRestMethodsForRefresh(),
				MessengerInitRestMethod.promotion,
				MessengerInitRestMethod.tariffRestriction,
			];

			const isNeedDepartmentColleagues = !this.departmentColleaguesStore.get('isRequested');
			if (isNeedDepartmentColleagues)
			{
				methodList.push(MessengerInitRestMethod.departmentColleagues);
			}

			return methodList;
		}

		/**
		 * @param {object} params
		 * @param {boolean} params.shortMode
		 * @override
		 */
		async #refresh(params = {})
		{
			const {
				shortMode = false,
				mode,
			} = params;

			this.#initPerfPoint = serviceLocator.get('messenger-init-perf-point');

			this.syncService?.stopBackgroundSync();
			await this.core.setAppStatus(AppStatus.connection, true);
			this.smileManager = SmileManager.getInstance();
			void SmileManager.init();
			void serviceLocator.get('core').getStore().dispatch('stickerPackModel/markForClear');

			await MessageQueueRequestManager.getInstance().callBatch();

			this.#refreshCounter += 1;
			const refreshId = this.#refreshCounter;

			const activeRecent = this.#recentManager?.getActiveRecent();
			if (Type.isFunction(activeRecent?.getRefreshHandler))
			{
				this.#messengerInitService.onceOnInit(activeRecent.getRefreshHandler(mode, refreshId));
			}

			const methods = this.getInitRestMethods(shortMode, mode, activeRecent);
			const options = this.#prepareActionOptions(activeRecent, mode);
			const isLightBatch = methods.some((method) => LIGHT_FIRST_PAGE_METHODS.has(method));

			this.#initPerfPoint?.startPoint('connection');

			return this.#messengerInitService.runAction(methods, options)
				.then(() => {
					this.#initPerfPoint?.endPoint('connection');

					return this.#afterRefresh(mode, { refreshId, isLightBatch, activeRecent });
				})
				.catch((response) => {
					this.#initPerfPoint?.endPoint('connection', { error: 'refresh error' });

					return this.#afterRefreshError(response);
				})
				.finally(() => {
					this.#initPerfPoint?.end();
					MessengerEmitter.emit(EventType.dialog.external.scrollToFirstUnread);
				});
		}

		/**
		 * @param {RecentController} activeRecent
		 * @returns {object}
		 */
		#prepareActionOptions(activeRecent, mode)
		{
			if (Type.isFunction(activeRecent?.getRefreshOptions))
			{
				return activeRecent.getRefreshOptions(mode);
			}

			const options = {};

			const currentFilterId = activeRecent?.getCurrentFilterId();
			if (currentFilterId === RecentFilterId.unread)
			{
				options.unreadOnly = 'Y';
			}

			return options;
		}

		/**
		 * @param {RefreshModeType} [mode]
		 * @param {object} [update]
		 * @param {number} [update.refreshId] label of the update
		 * @param {boolean} [update.isLightBatch] the first page of the tab went out in its short form
		 * @param {RecentController} [update.activeRecent] the tab the update was made for
		 */
		async #afterRefresh(mode, { refreshId, isLightBatch = false, activeRecent = null } = {})
		{
			// Only on startup, and strictly before both status changes: pull interception holds on
			// "synchronization is running OR the status equals connection", and the synchronization
			// status does not participate in that condition. Any waiting inserted after the
			// connection status is dropped would open a window where pull events apply directly.
			if (mode === RefreshMode.startUp)
			{
				this.#initPerfPoint?.startPoint('init-handlers-wait');
				await this.#messengerInitService.waitOnceInitHandlers();
				this.#initPerfPoint?.endPoint('init-handlers-wait');
			}

			if (Feature.isLocalStorageEnabled)
			{
				// We're setting the state here to prevent a break between the "connection" and "sync" header text,
				// and to ensure that pull event handlers don't handle events during state changes.
				await this.core.setAppStatus(AppStatus.sync, true);
			}
			await this.core.setAppStatus(AppStatus.connection, false);

			// a single point for both local storage branches: the bootstrap response is already
			// laid out here, and the synchronization has not started yet
			this.readyState.markRuntimeReady();

			this.refreshErrorNoticeFlag = false;
			this.refreshErrorWorker.stop();

			const isRequestedDepartmentColleagues = this.departmentColleaguesStore.get('isRequested');
			if (!isRequestedDepartmentColleagues)
			{
				this.departmentColleaguesStore.set('isRequested', true);
			}

			if (!Feature.isLocalStorageEnabled)
			{
				return this.readyState.markStartupComplete();
			}

			this.#initPerfPoint?.startPoint('sync');

			return this.syncService?.startSync()
				.then(async () => {
					this.#initPerfPoint?.endPoint('sync');

					if (this.syncService?.isResetPending?.() === true)
					{
						return;
					}

					// not awaited: the startup completes without waiting for the page of one tab
					void this.requestFullFirstPageOnReset({ mode, refreshId, isLightBatch, activeRecent });

					await this.prewarmFavoriteReactionsCache();
					await this.readyState.markStartupComplete();

					return this.syncService?.startBackgroundSync();
				})
				.catch((error) => {
					this.#initPerfPoint?.endPoint('sync', { error: error?.message });
					this.logger.error('#afterRefresh error', error);
					throw error;
				})
			;
		}

		/**
		 * The changelog reports itself broken only in the answer of the synchronization, which comes
		 * after the batch: a short form already laid over the list leans on a changelog that does not
		 * bring what it leaves out. So on the first detection of the break the tab is asked for one
		 * full request of its first page - after the handlers of the batch are done, or the late short
		 * form would lie over the full page. While the break holds, the white list of the tab keeps the
		 * full page in the batch itself, so a repeated detection asks for nothing.
		 *
		 * A full batch - startUp, scrollUp, any update of a tab without the light path - needs nothing.
		 *
		 * @param {object} update
		 * @param {RefreshModeType} [update.mode]
		 * @param {number} [update.refreshId]
		 * @param {boolean} [update.isLightBatch]
		 * @param {RecentController} [update.activeRecent]
		 * @return {Promise<void>}
		 */
		async requestFullFirstPageOnReset({ mode, refreshId, isLightBatch = false, activeRecent = null } = {})
		{
			const isLightMode = mode === RefreshMode.resume || mode === RefreshMode.restoreConnection;
			if (!isLightBatch || !isLightMode || this.syncService?.isResetDetectedNow?.() !== true)
			{
				return;
			}

			try
			{
				this.logger.warn('requestFullFirstPageOnReset: the changelog is broken, the full page is requested');
				await this.#messengerInitService?.waitOnceInitHandlers();
				await activeRecent?.requestFullFirstPage?.(refreshId);
			}
			catch (error)
			{
				this.logger.error('requestFullFirstPageOnReset error', error);
			}
		}

		async #afterRefreshError(response)
		{
			this.logger.error('#afterRefreshError', response);
			const errorList = Type.isArray(response) ? response : [response];

			for (const error of errorList)
			{
				if (error?.code === 'REQUEST_CANCELED')
				{
					return;
				}
			}

			const secondsBeforeRefresh = this.refreshAfterErrorInterval / 1000;
			this.logger.error(`refresh error. Try again in ${secondsBeforeRefresh} seconds.`);

			clearTimeout(this.refreshTimeout);

			this.refreshTimeout = setTimeout(() => {
				if (!this.refreshErrorNoticeFlag && !Application.isBackground())
				{
					this.refreshErrorWorker.startOnce();
				}

				this.logger.warn('refresh after error');
				this.#refresh();
			}, this.refreshAfterErrorInterval);
		}

		#publishRuntimeReady()
		{
			this.logger.warn('runtime ready');
			EntityReady.ready(WaitingEntity.chat);
			this.#initPerfPoint?.endPoint('ready');
		}

		async #completeStartup()
		{
			serviceLocator.get('counters-update-system').enableReadingQueue();
			await serviceLocator.get('counters-update-system').startReadingQueue();

			return this.core.setAppStatus(AppStatus.running, true)
				.then(() => {
					this.#initPerfPoint?.endPoint('startup-complete');
					MessengerEmitter.emit(EventType.messenger.afterRefreshSuccess);

					this.logger.warn('refresh complete');
				})
				.catch((error) => {
					this.logger.error(error);
				})
			;
		}

		prewarmFavoriteReactionsCache()
		{
			try
			{
				ReactionAssetsManager.getInstance().prewarmFavoriteReactionsCache();
			}
			catch (error)
			{
				this.logger.error('prewarmFavoriteReactionsCache catch:', error);
			}
		}
	}

	module.exports = {
		Refresher,
	};
});
