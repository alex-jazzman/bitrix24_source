/**
 * @module im/messenger/lib/background-cache
 */
jn.define('im/messenger/lib/background-cache', (require, exports, module) => {
	const { BackgroundCache } = require('im/messenger/lib/background-cache/src/background-cache');
	const { ImageCacheStatus } = require('im/messenger/lib/background-cache/src/image-cache-state');
	const assetManager = require('asset-manager');

	const NativeAssets = require('native/assets');
	const AssetsManager = NativeAssets?.AssetsManager ?? null;

	module.exports = {
		BackgroundCache,
		ImageCacheStatus,
		backgroundCache: new BackgroundCache(AssetsManager ? assetManager : null),
	};
});
