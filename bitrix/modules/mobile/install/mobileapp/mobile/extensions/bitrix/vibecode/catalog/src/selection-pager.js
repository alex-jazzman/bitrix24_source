/**
 * @module vibecode/catalog/src/selection-pager
 */
jn.define('vibecode/catalog/src/selection-pager', (require, exports, module) => {
	const { VibeCodeCatalogSelectionLoader } = require('vibecode/catalog/src/selection-loader');

	/**
	 * The rows of one selection read page by page: a shelf or a search section. It is the only owner
	 * of these rows; views read them and send intents (next page, retry, refresh), and every change
	 * is reported through onChange.
	 */
	class VibeCodeCatalogSelectionPager
	{
		/**
		 * @param {object} params
		 * @param {string} params.selection
		 * @param {VibeCodeCatalogProvider} params.provider
		 * @param {function(): VibeCodeCatalogRequestContext} params.getRequestContext
		 * @param {function(VibeCodeCatalogRequestContext): boolean} params.isContextCurrent
		 * @param {function(VibeCodeCatalogSelectionData, VibeCodeCatalogRequestContext, boolean): void} [params.onPage]
		 *     sees every page before its rows are kept
		 * @param {function(VibeCodeCatalogErrorResponse, VibeCodeCatalogRequestContext): void} [params.onNoAccess]
		 * @param {function(): void} [params.onChange]
		 * @param {number} [params.timeout]
		 */
		constructor(params)
		{
			this.params = params;
			this.selection = params.selection;
			this.loader = new VibeCodeCatalogSelectionLoader({
				provider: params.provider,
				isContextCurrent: params.isContextCurrent,
				timeout: params.timeout,
			});
			this.onChange = params.onChange ?? null;
			this.operation = null;
			this.items = [];
			this.cursor = null;
			this.total = 0;
			this.loaded = false;
			this.loading = false;
			this.error = false;
			this.dirty = false;
			this.retryRefresh = false;
			// one restart from the first page per refresh: a cursor that keeps expiring ends with an error
			this.invalidCursorRestarted = false;
			// where the view stood, kept across its remounts
			this.viewport = {};
		}

		/**
		 * @param {object} [options]
		 * @param {number} [options.targetCount] a refresh reads pages until it has this many rows again
		 * @return {Promise<void>}
		 */
		refresh({ targetCount = 0 } = {})
		{
			return this.load(true, targetCount);
		}

		/**
		 * @return {Promise<void>}
		 */
		loadNext()
		{
			if (this.error || (this.loaded && this.cursor === null))
			{
				return Promise.resolve();
			}

			return this.load(false, 0);
		}

		/**
		 * @return {Promise<void>}
		 */
		retry()
		{
			return this.load(this.retryRefresh || !this.loaded, 0);
		}

		hasNextPage()
		{
			return this.cursor !== null;
		}

		abort()
		{
			this.operation = null;
			this.loader.abort();
			this.loading = false;
		}

		markDirty()
		{
			this.dirty = true;
		}

		/**
		 * @param {number} total
		 */
		setTotal(total)
		{
			if (this.loaded && Number.isInteger(total) && total !== this.total)
			{
				this.total = total;
				this.notify();
			}
		}

		/**
		 * @param {object} viewport
		 */
		setViewport(viewport)
		{
			this.viewport = { ...this.viewport, ...viewport };
		}

		/**
		 * @param {number|string} itemId
		 * @param {object} patch
		 * @return {boolean} a row of this selection was changed
		 */
		patchItem(itemId, patch)
		{
			let changed = false;
			const items = this.items.map((item) => {
				if (String(item.id) !== String(itemId))
				{
					return item;
				}

				changed = true;

				return { ...item, ...patch };
			});
			if (changed)
			{
				this.items = items;
				this.notify();
			}

			return changed;
		}

		/**
		 * @param {number|string} itemId
		 * @return {boolean} a row of this selection was removed
		 */
		removeItem(itemId, { adjustTotal = true } = {})
		{
			const items = this.items.filter((item) => String(item.id) !== String(itemId));
			if (items.length === this.items.length)
			{
				return false;
			}

			this.items = items;
			if (adjustTotal)
			{
				this.total = Math.max(0, this.total - 1);
			}
			this.notify();

			return true;
		}

		notify()
		{
			this.onChange?.();
		}

		/**
		 * @private
		 */
		async load(refresh, targetCount)
		{
			if (this.loading)
			{
				return;
			}

			const { provider, getRequestContext, onPage, onNoAccess } = this.params;
			const operation = {};
			const baseContext = getRequestContext();
			this.operation = operation;
			this.loading = true;
			this.error = false;
			this.notify();
			const rows = new Map((refresh ? [] : this.items).map((item) => [String(item.id), item]));
			let cursor = refresh ? null : this.cursor;
			let total = this.total;
			let context = baseContext;
			if (refresh)
			{
				this.invalidCursorRestarted = false;
			}

			const onCache = (cachedPage) => {
				if (this.operation !== operation || cachedPage.data.items.length < targetCount)
				{
					return;
				}

				onPage?.(cachedPage.data, cachedPage.context, true);
				Object.assign(this, {
					items: cachedPage.data.items,
					cursor: cachedPage.data.nextCursor,
					total: cachedPage.data.total,
					loaded: true,
				});
				this.notify();
			};

			try
			{
				do
				{
					context = provider.createRequestContext({ ...baseContext, selection: this.selection, cursor });
					// eslint-disable-next-line no-await-in-loop -- Each cursor is returned by the preceding page.
					const page = await this.loader.load(context, {
						useCache: context.cursor === null,
						onCache,
						restartOnInvalidCursor: !this.invalidCursorRestarted,
					});
					if (!page || this.operation !== operation)
					{
						return;
					}

					if (page.restarted)
					{
						this.invalidCursorRestarted = true;
						rows.clear();
					}

					onPage?.(page.data, page.context, false);
					page.data.items.forEach((item) => rows.set(String(item.id), item));
					cursor = page.data.nextCursor;
					total = page.data.total;
				}
				while (cursor !== null && rows.size < targetCount);

				Object.assign(this, {
					items: [...rows.values()],
					cursor,
					total,
					loaded: true,
					dirty: false,
				});
			}
			catch (error)
			{
				if (this.operation !== operation)
				{
					return;
				}

				this.error = true;
				this.retryRefresh = refresh;
				if (provider.isNoAccessError(error))
				{
					onNoAccess?.(error, context);
				}
			}
			finally
			{
				if (this.operation === operation)
				{
					this.operation = null;
					this.loading = false;
					this.notify();
				}
			}
		}
	}

	module.exports = { VibeCodeCatalogSelectionPager };
});
