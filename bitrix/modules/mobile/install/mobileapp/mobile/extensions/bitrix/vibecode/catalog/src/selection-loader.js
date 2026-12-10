/**
 * @module vibecode/catalog/src/selection-loader
 */
jn.define('vibecode/catalog/src/selection-loader', (require, exports, module) => {
	const DEFAULT_REQUEST_TIMEOUT = 60000;

	/**
	 * Reads one page of a catalog selection by cursor. The rules are the same for the flat list,
	 * the shelves and the search: the cache is read only for a first page the provider trusts,
	 * a fresh answer makes its key trusted again, an expired cursor restarts the selection from
	 * the first page once, a timeout is a network error, and an answer for a request context that
	 * is no longer current is dropped.
	 */
	class VibeCodeCatalogSelectionLoader
	{
		/**
		 * @param {object} params
		 * @param {VibeCodeCatalogProvider} params.provider
		 * @param {function(VibeCodeCatalogRequestContext): boolean} params.isContextCurrent
		 * @param {number} [params.timeout]
		 */
		constructor({ provider, isContextCurrent, timeout = DEFAULT_REQUEST_TIMEOUT })
		{
			this.provider = provider;
			this.isContextCurrent = isContextCurrent;
			this.timeout = timeout;
			/** @type {Map<RunActionExecutor, function(): void>} */
			this.pending = new Map();
		}

		/**
		 * @param {VibeCodeCatalogRequestContext} context the selection and the cursor of the page
		 * @param {object} [options]
		 * @param {boolean} [options.useCache] read the stored first page before the network one
		 * @param {function(VibeCodeCatalogSelectionPage): void} [options.onCache] gets the stored page
		 * @param {function(): void} [options.onNetworkError] the device is offline
		 * @param {boolean} [options.restartOnInvalidCursor] false once the caller has spent its restart
		 * @return {Promise<?VibeCodeCatalogSelectionPage>} null once aborted or out of date;
		 *     rejects with a normalized error
		 */
		async load(context, options = {})
		{
			try
			{
				return await this.request(context, options);
			}
			catch (error)
			{
				if (
					context.cursor === null
					|| options.restartOnInvalidCursor === false
					|| !this.provider.isInvalidCursorError(error)
				)
				{
					throw error;
				}

				const page = await this.request(Object.freeze({ ...context, cursor: null }), {
					onNetworkError: options.onNetworkError,
				});

				return page && { ...page, restarted: true };
			}
		}

		/**
		 * Stops every page in flight; their promises resolve with null.
		 */
		abort()
		{
			const pending = [...this.pending.entries()];
			this.pending.clear();
			pending.forEach(([executor, cancel]) => {
				executor.abortCurrentRequest();
				cancel();
			});
		}

		/**
		 * @private
		 */
		request(context, { useCache = false, onCache = null, onNetworkError = null } = {})
		{
			const provider = this.provider;
			const executor = provider.createSelectionExecutor(context);
			const isCurrent = () => this.pending.has(executor) && this.isContextCurrent(context);

			return new Promise((resolve, reject) => {
				let settled = false;
				const settle = (callback, value) => {
					if (settled)
					{
						return;
					}

					settled = true;
					this.pending.delete(executor);
					callback(value);
				};

				const fail = (error) => {
					if (isCurrent())
					{
						settle(reject, provider.normalizeError(error));
					}
					else
					{
						settle(resolve, null);
					}
				};

				this.pending.set(executor, () => settle(resolve, null));
				if (onCache)
				{
					executor.setCacheHandler((response) => {
						if (!isCurrent())
						{
							return;
						}

						try
						{
							onCache({ data: provider.normalizeSelectionResponse(response), context, restarted: false });
						}
						catch
						{
							// A stored answer of another shape is ignored: the network answer follows it.
						}
					});
				}

				if (onNetworkError)
				{
					executor.setNetworkErrorHandler(() => {
						if (isCurrent())
						{
							onNetworkError();
						}
					});
				}

				executor.setTimeoutHandler(this.timeout, () => {
					executor.abortCurrentRequest();
					fail({ errors: [{ code: 'NETWORK_ERROR' }] });
				});

				const readFromCache = useCache && context.cursor === null && provider.canUseCache(context);
				executor.call(readFromCache)
					.then((response) => {
						if (!isCurrent())
						{
							settle(resolve, null);

							return;
						}

						const data = provider.normalizeSelectionResponse(response);
						provider.markCacheFresh(context);
						settle(resolve, { data, context, restarted: false });
					})
					.catch(fail)
				;
			});
		}
	}

	module.exports = { VibeCodeCatalogSelectionLoader };
});
