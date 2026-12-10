/**
 * @module im/messenger/lib/background-cache/src/background-cache
 */
jn.define('im/messenger/lib/background-cache/src/background-cache', (require, exports, module) => {
	const { Type } = require('type');
	const { ImageCacheState, ImageCacheStatus } = require('im/messenger/lib/background-cache/src/image-cache-state');

	class BackgroundCache
	{
		#imageCacheState = new ImageCacheState();

		#assetsManager;

		constructor(assetsManager)
		{
			this.#assetsManager = assetsManager;
		}

		get isSupported()
		{
			return Boolean(this.#assetsManager);
		}

		isImageReady(uri)
		{
			return this.#imageCacheState.isReady(uri);
		}

		/**
		 * @returns {Promise}
		 */
		downloadImages(imageList = [])
		{
			if (!this.isSupported)
			{
				const errorText = 'AssetsManager is not supported by your app';

				return Promise.reject(new Error(errorText));
			}

			if (!Type.isArrayFilled(imageList))
			{
				return Promise.resolve();
			}

			return this.#assetsManager.downloadImages(imageList);
		}

		/**
		 * @returns {Promise<string[]>}
		 */
		warmImages(imageList = [])
		{
			if (!Type.isArrayFilled(imageList))
			{
				return Promise.resolve([]);
			}

			return this.#imageCacheState.warmAll(imageList, {
				isSupported: this.isSupported,
				isImageInCache: (uri) => {
					if (!this.#assetsManager.isImageInCache)
					{
						return Promise.resolve(null);
					}

					return this.#assetsManager.isImageInCache(uri);
				},
				downloadImages: (uris) => this.#assetsManager.downloadImages(uris),
			});
		}

		/**
		 * @param {{uri: string, fallbackUri?: string}[]} images
		 * @return {Promise<string[]>}
		 */
		async warmImagesWithFallback(images = [])
		{
			const statuses = await this.warmImages(images.map(({ uri }) => uri));
			const fallbackUris = images
				.filter(({ fallbackUri }, index) => fallbackUri && (
					statuses[index] === ImageCacheStatus.failed
					|| statuses[index] === ImageCacheStatus.unsupported
				))
				.map(({ fallbackUri }) => fallbackUri)
			;
			await this.warmImages(fallbackUris);

			return statuses;
		}

		/**
		 * @returns {Promise}
		 */
		downloadLottieAnimations(lottieAnimationList = [])
		{
			if (!this.isSupported)
			{
				const errorText = 'AssetsManager is not supported by your app';

				return Promise.reject(new Error(errorText));
			}

			if (!Type.isArrayFilled(lottieAnimationList))
			{
				return Promise.resolve();
			}

			return this.#assetsManager.downloadLottieAnimations(lottieAnimationList);
		}
	}

	module.exports = { BackgroundCache };
});
