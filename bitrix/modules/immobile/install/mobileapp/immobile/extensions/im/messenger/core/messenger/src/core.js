/**
 * @module im/messenger/core/messenger/core
 */
jn.define('im/messenger/core/messenger/core', (require, exports, module) => {
	const { CoreApplication } = require('im/messenger/core/base');

	const { ReadMessageQueueRepository } = require('im/messenger/db/repository');
	const { updateDatabase, Version } = require('im/messenger/db/update');

	const { recentModel } = require('im/messenger/model');

	const { Feature } = require('im/messenger/lib/feature');
	const { ResetIntentOutcome, applyResetIntent } = require('im/messenger/lib/cache-reset');
	const { MessengerParamsWriter } = require('im/messenger/lib/params');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('core');

	/**
	 * @class MessengerCore
	 */
	class MessengerCore extends CoreApplication
	{
		async init()
		{
			await MessengerParamsWriter.dump();
			await super.init();
		}

		async initDatabase()
		{
			this.cacheResetApplied = false;

			if (!this.config.localStorage.enable)
			{
				Feature.disableLocalStorage();
			}

			if (this.config.localStorage.readOnly)
			{
				Feature.enableLocalStorageReadOnlyMode();
			}
			else
			{
				Feature.disableLocalStorageReadOnlyMode();
			}

			const isClearDatabase = await this.isClearDatabase();

			await this.updateDatabase();

			this.initRepository();

			if (isClearDatabase)
			{
				this.createDatabaseTableInstances();
			}

			await this.applyResetIntent();
		}

		async initStoreManager()
		{
			await super.initStoreManager();
			await this.restorePreservedDrafts();
		}

		async restorePreservedDrafts()
		{
			if (!this.cacheResetApplied)
			{
				return;
			}

			try
			{
				const drafts = await this.repository.draft.getDraftList();
				if (drafts?.length > 0)
				{
					await this.store.dispatch('draftModel/setFromLocalDatabase', drafts);
				}
			}
			catch (error)
			{
				logger.error('MessengerCore.initStoreManager: preserved drafts load failed', error);
			}
		}

		/**
		 * @desc Clears the recoverable cache requested by the sync reset signal before the store is
		 * loaded from the database. A failure is logged only: the intent stays and is applied on the
		 * next start.
		 * @param {object} [params]
		 * @param {ResetIntentStorage} [params.intentStorage]
		 * @return {Promise<void>}
		 */
		async applyResetIntent({ intentStorage } = {})
		{
			if (!Feature.isLocalStorageEnabled || Feature.isLocalStorageReadOnlyModeEnable)
			{
				return;
			}

			try
			{
				const outcome = await applyResetIntent({ repository: this.repository, intentStorage });
				this.cacheResetApplied = outcome === ResetIntentOutcome.applied;
				logger.log('MessengerCore.applyResetIntent:', outcome);
			}
			catch (error)
			{
				logger.error('MessengerCore.applyResetIntent error', error);
			}
		}

		createRepository()
		{
			super.createRepository();

			this.repository.readMessageQueue = new ReadMessageQueueRepository();

			const baseDrop = this.repository.drop;

			this.repository.drop = () => {
				baseDrop();

				this.repository.readMessageQueue.queueTable.drop();
			};
		}

		/**
		 * @return {object}
		 */
		getStoreModules()
		{
			const storeModules = super.getStoreModules();

			return {
				...storeModules,
				recentModel,
			};
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		getMessengerStore()
		{
			return this.getStore();
		}

		/**
		 * @return {Promise<boolean>}
		 */
		async isClearDatabase()
		{
			const version = new Version();
			try
			{
				const versionData = await version.getWithoutCache();
				logger.log(`MessengerCore.isClearDatabase = ${versionData === 0}, versionData:`, versionData);

				return versionData === 0;
			}
			catch (error)
			{
				logger.warn(error);

				return false;
			}
		}

		async updateDatabase()
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return false;
			}

			/** @type {PerfPoint|null} */
			const initPerfPoint = serviceLocator.get('messenger-init-perf-point');
			initPerfPoint?.startPoint('db-migrations');

			try
			{
				return await updateDatabase();
			}
			finally
			{
				initPerfPoint?.endPoint('db-migrations');
			}
		}
	}

	module.exports = { MessengerCore };
});
