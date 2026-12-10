/**
 * @module vibecode/catalog/src/stateful-list
 */
jn.define('vibecode/catalog/src/stateful-list', (require, exports, module) => {
	const { StatefulList } = require('layout/ui/stateful-list');
	const { VibeCodeCatalogSelectionLoader } = require('vibecode/catalog/src/selection-loader');

	class VibeCodeCatalogStatefulList extends StatefulList
	{
		constructor(props)
		{
			super(props);
			this.loader = new VibeCodeCatalogSelectionLoader({
				provider: props.provider,
				isContextCurrent: props.isRequestContextCurrent,
				timeout: props.requestTimeoutInMilliseconds,
			});
			this.nextCursor = null;
			this.contextGeneration = null;
			this.invalidCursorRestarted = false;
			this.isDisposed = false;
		}

		abortPageRequests()
		{
			this.currentRequestUid = null;
			clearTimeout(this.requestRenderTimeout);
			this.requestRenderTimeout = null;
			this.loader.abort();
			this.cache.setRunActionExecutor(null);
		}

		componentWillUnmount()
		{
			this.isDisposed = true;
			this.abortPageRequests();
			super.componentWillUnmount();
		}

		// eslint-disable-next-line default-param-last -- Keep the StatefulList.reload argument order and defaults.
		reload(initialStateParams = {}, loadItemsParams = {}, callback)
		{
			if (!loadItemsParams.catalogContext)
			{
				return this.props.onReloadSelection();
			}

			this.abortPageRequests();
			const previousCursor = this.nextCursor;
			this.nextCursor = null;
			const visibleIndexes = this.simpleList?.visibleIndexes ?? [];
			const firstVisibleIndex = visibleIndexes[0] ?? 0;
			const limit = loadItemsParams.catalogContext.limit ?? this.itemsLoadLimit;
			const lastVisibleIndex = visibleIndexes.length > 0
				? Math.max(...visibleIndexes)
				: firstVisibleIndex + limit - 1
			;
			const refillParams = initialStateParams.skipItems ? {
				keepRows: true,
				previousCursor,
				targetCount: Math.min(this.state.items.length, lastVisibleIndex + 1 + limit),
				viewport: { firstVisibleIndex, itemId: this.state.items[firstVisibleIndex]?.id },
			} : {};

			return super.reload(initialStateParams, { ...loadItemsParams, ...refillParams }, callback);
		}

		loadItemsByIds(ids = [])
		{
			if (ids.length > 0)
			{
				this.props.onReloadSelection();
			}

			return Promise.resolve([]);
		}

		updateItems()
		{
			// The selection API has no ID filter; do not feed an empty ID response into row mutations.
			this.props.onReloadSelection();

			return Promise.resolve(false);
		}

		loadItems(blockPage = 1, append = true, params = {})
		{
			const baseContext = this.props.getRequestContext();
			if (this.isDisposed
				|| baseContext.selection === null
				|| !this.props.isRequestContextCurrent(baseContext)
				|| (params.catalogContext && params.catalogContext.generation !== baseContext.generation))
			{
				return;
			}

			const previousCursor = params.previousCursor ?? this.nextCursor;
			if (this.contextGeneration !== baseContext.generation)
			{
				this.abortPageRequests();
				this.contextGeneration = baseContext.generation;
				this.nextCursor = null;
				this.invalidCursorRestarted = false;
			}

			if (this.state.allItemsLoaded || (blockPage > 1 && this.nextCursor === null))
			{
				this.stopRefreshingList();

				return;
			}

			const provider = this.props.provider;
			const context = Object.freeze({ ...baseContext, cursor: blockPage === 1 ? null : this.nextCursor });
			const uid = `${context.generation}/${context.cursor ?? ''}`;
			if (this.currentRequestUid === uid)
			{
				return;
			}

			const useCache = blockPage === 1 && this.isCacheEnabled && params.useCache !== false;
			let offline = false;
			let drawnFromCache = false;
			const isCurrent = () => !this.isDisposed && this.currentRequestUid === uid;
			const draw = ({ data, context: pageContext, restarted }, fromCache) => {
				// one restart per generation: a cursor that keeps expiring ends with an error, not a loop
				if (restarted)
				{
					this.invalidCursorRestarted = true;
				}

				// an expired cursor restarts the selection: its first page replaces the rows
				const page = pageContext.cursor === null ? 1 : blockPage;
				const config = {
					context: pageContext,
					data: provider.getActionParams(pageContext, pageContext),
					navigation: { page, size: pageContext.limit },
				};
				this.nextCursor = data.nextCursor;
				this.props.actionCallbacks?.loadItems?.(data, fromCache ? 'cache' : 'ajax', config);
				if (!isCurrent())
				{
					return Promise.resolve();
				}

				const envelope = { status: 'success', errors: [], data };
				if (fromCache)
				{
					this.drawListFromCache(envelope, page, page > 1 && append);
					drawnFromCache = true;
				}
				else
				{
					this.drawListFromAjax(envelope, page, page > 1 && append);
					if (params.viewport)
					{
						return this.restoreViewport(params.viewport, pageContext, isCurrent).then(() => {
							if (isCurrent())
							{
								this.currentRequestUid = null;
								this.hideTitleLoader(false);
							}
						});
					}
					this.currentRequestUid = null;
				}

				this.hideTitleLoader(fromCache);

				return Promise.resolve();
			};

			this.currentRequestUid = uid;
			this.state.actionParams.loadItems = provider.getActionParams(context, context);
			this.showTitleLoader({ useCache, isDefaultBlockPage: blockPage === 1 });
			if (blockPage === 1)
			{
				// rows patched in place are written back into the stored first page
				this.cache.setRunActionExecutor(provider.createSelectionExecutor(context));
			}

			// eslint-disable-next-line consistent-return -- Skipped pages return synchronously without a request.
			return this.loadRange(context, params.targetCount ?? 0, {
				useCache,
				restartOnInvalidCursor: !this.invalidCursorRestarted,
				// the offline state of the base list: its toast and a reload when the device is back online
				onNetworkError: () => {
					offline = true;
					if (isCurrent())
					{
						this.triggerOfflineRequest();
					}
				},
				onCache: (page) => {
					if (isCurrent() && page.data.items.length >= (params.targetCount ?? 0))
					{
						draw(page, true);
					}
				},
			})
				.then((page) => {
					if (page && isCurrent())
					{
						return draw(page, false);
					}

					return null;
				})
				.catch((error) => {
					if (!isCurrent())
					{
						return;
					}

					this.currentRequestUid = null;
					this.stopRefreshingList();
					this.hideTitleLoader(false);
					const keepRows = (params.keepRows === true || drawnFromCache) && this.state.items.length > 0;
					if (keepRows && params.keepRows === true)
					{
						this.nextCursor = previousCursor;
					}

					// a next page that failed offline keeps the rows; the offline toast already told why
					if (!offline || context.cursor === null)
					{
						this.props.onCatalogError(error, context, { keepRows });
					}
				})
			;
		}

		async restoreViewport(viewport, context, isCurrent)
		{
			// The state queue completes this barrier after the replacing draw's native render.
			await new Promise((resolve) => {
				this.setState({}, resolve);
			});
			if (!isCurrent() || !this.props.isRequestContextCurrent(context) || this.state.items.length === 0)
			{
				return;
			}

			const anchor = this.hasItem(viewport.itemId)
				? viewport.itemId
				: this.state.items[Math.min(viewport.firstVisibleIndex, this.state.items.length - 1)].id;
			await this.scrollToTopItem([anchor], false, false, false);
		}

		async loadRange(context, targetCount, options)
		{
			const rows = new Map();
			let cursor = context.cursor;
			let result = null;
			do
			{
				// eslint-disable-next-line no-await-in-loop -- A cursor belongs to the preceding page.
				const page = await this.loader.load(Object.freeze({ ...context, cursor }), {
					...options,
					restartOnInvalidCursor: !this.invalidCursorRestarted,
				});
				if (!page)
				{
					return null;
				}

				if (page.restarted)
				{
					this.invalidCursorRestarted = true;
					rows.clear();
				}
				page.data.items.forEach((item) => rows.set(String(item.id), item));
				cursor = page.data.nextCursor;
				result = { ...page, context: page.restarted ? page.context : context };
			}
			while (cursor !== null && rows.size < targetCount);

			return { ...result, data: { ...result.data, items: [...rows.values()] } };
		}
	}

	module.exports = { VibeCodeCatalogStatefulList };
});
