/**
 * @module im/messenger/application/messenger/src/startup
 */
jn.define('im/messenger/application/messenger/src/startup', (require, exports, module) => {
	async function initAfterViewLoaded(messenger, showUpdateAppScreenIfNeeded)
	{
		messenger.logger.log('initAfterViewLoaded');

		try
		{
			await messenger.initComponents();
			messenger.subscribeEvents();
			messenger.initPullHandlers();
			messenger.connectionService.updateStatus();
			void messenger.pushManager.executeStoredPullEvents();
			messenger.initManagers();
			messenger.preloadAssets();
			showUpdateAppScreenIfNeeded();
			messenger.showPromo();
		}
		catch (error)
		{
			messenger.logger.error('initAfterViewLoaded error:', error);
		}

		messenger.logger.log('initAfterViewLoaded complete');
	}

	function preloadAssets({
		chatAssets, sidebarFactory, backgroundCache, iconLoader, promotionAsset, logger, failedStatus,
	})
	{
		chatAssets.preloadAssets();
		sidebarFactory.preload();
		void backgroundCache.warmImagesWithFallback([
			...iconLoader.getImages(),
			...promotionAsset.folderAllOnboardingImages,
		])
			.then((statuses) => {
				if (statuses.includes(failedStatus))
				{
					logger.error('preloadAssets: failed to preload messenger WebP assets', statuses);
				}
			})
			.catch((error) => {
				logger.error('preloadAssets: failed to preload messenger WebP assets', error);
			})
		;
	}

	module.exports = { initAfterViewLoaded, preloadAssets };
});
