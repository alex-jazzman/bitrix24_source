/**
 * @module im/messenger/lib/background-cache/src/image-cache-state
 */
jn.define('im/messenger/lib/background-cache/src/image-cache-state', (require, exports, module) => {
	const ImageCacheStatus = Object.freeze({
		unknown: 'unknown',
		loading: 'loading',
		ready: 'ready',
		failed: 'failed',
		unsupported: 'unsupported',
	});

	class ImageCacheState
	{
		#statuses = new Map();

		#inFlight = new Map();

		getStatus(uri)
		{
			return this.#statuses.get(uri) ?? ImageCacheStatus.unknown;
		}

		isReady(uri)
		{
			return this.getStatus(uri) === ImageCacheStatus.ready;
		}

		warmAll(uris, adapter)
		{
			const uniqueUris = [...new Set(uris)];
			if (!adapter.isSupported)
			{
				uniqueUris.forEach((uri) => this.#statuses.set(uri, ImageCacheStatus.unsupported));

				return Promise.resolve(uris.map(() => ImageCacheStatus.unsupported));
			}

			const pendingUris = uniqueUris.filter((uri) => !this.isReady(uri) && !this.#inFlight.has(uri));
			const activePromises = uniqueUris
				.map((uri) => this.#inFlight.get(uri))
				.filter(Boolean)
			;

			pendingUris.forEach((uri) => this.#statuses.set(uri, ImageCacheStatus.loading));
			const batchPromise = Promise.all(activePromises)
				.then(async () => {
					const downloadUris = [];
					for (const uri of pendingUris)
					{
						let isCached = false;
						try
						{
							isCached = await adapter.isImageInCache(uri);
						}
						catch (error)
						{
							isCached = false;
						}

						if (isCached === true)
						{
							this.#statuses.set(uri, ImageCacheStatus.ready);
						}
						else
						{
							downloadUris.push(uri);
						}
					}

					if (downloadUris.length === 0)
					{
						return;
					}

					try
					{
						await adapter.downloadImages(downloadUris);
						downloadUris.forEach((uri) => this.#statuses.set(uri, ImageCacheStatus.ready));
					}
					catch (error)
					{
						downloadUris.forEach((uri) => this.#statuses.set(uri, ImageCacheStatus.failed));
					}
				})
			;

			pendingUris.forEach((uri) => {
				const warmPromise = batchPromise
					.then(() => this.getStatus(uri))
					.finally(() => {
						this.#inFlight.delete(uri);
					})
				;
				this.#inFlight.set(uri, warmPromise);
			});

			return Promise.all(uris.map((uri) => {
				return this.#inFlight.get(uri) ?? Promise.resolve(this.getStatus(uri));
			}));
		}
	}

	module.exports = { ImageCacheState, ImageCacheStatus };
});
