/**
 * @module vibecode/catalog/src/provider
 */
jn.define('vibecode/catalog/src/provider', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('loc');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { withCurrentDomain } = require('utils/url');
	const { CATALOG_TAB, CATALOG_SELECTION } = require('vibecode/catalog/src/const');
	const { normalizePositiveInteger } = require('vibecode/catalog/src/utils');

	const DEFAULT_ITEMS_LOAD_LIMIT = 20;
	const CHAT_AWARE_BACKEND_MARKER = 'itemClickOpensChat';
	const STATEFUL_LIST_CACHE_TTL = 3 * 86400;
	const CATALOG_DTO_VERSION = 'v2';
	const NO_ACCESS_ERROR_CODES = new Set(['ACCESS_DENIED', 'CATALOG_UNAVAILABLE']);
	const INVALID_CURSOR_ERROR_CODE = 'INVALID_CURSOR';
	const respondsWithChatAwareBackend = (responseData) => (
		Object.hasOwn(responseData, CHAT_AWARE_BACKEND_MARKER)
	);

	class VibeCodeCatalogProvider
	{
		constructor(params = {})
		{
			this.setParams(params);
			this.mutationRevision = 0;
			// null while every cached answer is trusted; after a mutation, the cache names refreshed since
			this.refreshedCacheNames = null;
		}

		setParams(params = {})
		{
			this.params = { ...params };
		}

		getDefaultListData()
		{
			return {
				isAvailable: true,
				title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_TITLE_TEXT'),
				showSortMenu: false,
				itemClickOpensChat: false,
				items: [],
				nextCursor: null,
				total: 0,
				pagination: {
					nextCursor: null,
					limit: DEFAULT_ITEMS_LOAD_LIMIT,
					hasNext: false,
				},
			};
		}

		getActionName()
		{
			return 'vibecodeconnector.Catalog.catalogSelection';
		}

		/**
		 * @param {VibeCodeCatalogRequestOptions} overrides
		 * @return {VibeCodeCatalogRequestContext}
		 */
		createRequestContext(overrides = {})
		{
			const params = { ...this.params, ...overrides };
			const selection = params.selection === undefined
				? (params.tab === CATALOG_TAB.SHELVES ? null : this.normalizeTab(params.tab))
				: params.selection;

			return Object.freeze({
				dtoVersion: CATALOG_DTO_VERSION,
				portal: String(params.portal ?? this.getPortalCacheKey()),
				user: String(params.user ?? this.getUserCacheKey()),
				previewUserId: normalizePositiveInteger(params.previewUserId),
				selection,
				q: String(params.q ?? params.searchQuery ?? '').trim(),
				generation: params.generation ?? 0,
				mutationRevision: params.mutationRevision ?? this.mutationRevision,
				cursor: params.cursor ?? null,
				limit: DEFAULT_ITEMS_LOAD_LIMIT,
			});
		}

		/**
		 * @param {VibeCodeCatalogPageParams} page
		 * @param {VibeCodeCatalogRequestContext} context
		 * @return {VibeCodeCatalogSelectionParams}
		 */
		getActionParams({ cursor = null } = {}, context = this.createRequestContext())
		{
			if (!Object.values(CATALOG_SELECTION).includes(context.selection))
			{
				throw this.normalizeError({ errors: [{ code: 'INVALID_SELECTION' }] });
			}

			const params = {
				selection: context.selection,
				limit: DEFAULT_ITEMS_LOAD_LIMIT,
			};

			if (context.q)
			{
				params.q = context.q;
			}

			if (cursor !== null)
			{
				params.cursor = cursor;
			}

			if (context.previewUserId !== null)
			{
				params.previewUserId = context.previewUserId;
			}

			return params;
		}

		/**
		 * @param {VibeCodeCatalogRequestContext} context
		 * @return {RunActionExecutor}
		 */
		createOverviewExecutor(context = this.createRequestContext())
		{
			const snapshot = this.createRequestContext(context);
			const params = snapshot.previewUserId === null ? {} : { previewUserId: snapshot.previewUserId };

			return new RunActionExecutor('vibecodeconnector.Catalog.catalogOverview', params)
				.setCacheId(this.getCacheName(snapshot, 'overview'))
				.setCacheTtl(STATEFUL_LIST_CACHE_TTL)
			;
		}

		/**
		 * @param {VibeCodeCatalogRequestContext} context
		 * @return {RunActionExecutor}
		 */
		createSelectionExecutor(context = this.createRequestContext())
		{
			const snapshot = this.createRequestContext(context);

			return new RunActionExecutor(this.getActionName(), this.getActionParams(snapshot, snapshot))
				.setCacheId(this.getCacheName(snapshot))
				.setCacheTtl(STATEFUL_LIST_CACHE_TTL)
			;
		}

		/**
		 * The request generation is not part of the key: it changes on every reload, so such a key
		 * would never be read back and would leave a new storage entry each time.
		 * Stale replies are rejected by the request context check instead.
		 *
		 * @param {VibeCodeCatalogRequestContext} context
		 * @param {string} kind
		 * @return {string}
		 */
		getCacheName(context = this.createRequestContext(), kind = 'selection')
		{
			return [
				'vibecode-catalog',
				CATALOG_DTO_VERSION,
				kind,
				context.portal,
				context.user,
				context.previewUserId ?? 'current',
				context.selection ?? 'none',
				context.q,
				context.cursor ?? '',
			].map((part) => encodeURIComponent(String(part))).join('/');
		}

		/**
		 * @param {unknown} response
		 * @return {VibeCodeCatalogOverview}
		 */
		normalizeOverviewResponse(response)
		{
			const data = this.getResponseData(response);
			const hasCounts = Object.values(CATALOG_TAB).every((tab) => (
				Number.isInteger(data.counts?.[tab]) && data.counts[tab] >= 0
			));
			if (
				!hasCounts
				|| !Array.isArray(data.shelves)
				|| ![CATALOG_TAB.SHELVES, CATALOG_TAB.ALL].includes(data.defaultTab)
			)
			{
				throw this.normalizeError({ errors: [{ code: 'INVALID_RESPONSE' }] });
			}

			return data;
		}

		/**
		 * @param {unknown} response
		 * @return {VibeCodeCatalogSelectionData}
		 */
		normalizeSelectionResponse(response)
		{
			const data = this.getResponseData(response);
			if (
				!Array.isArray(data.items)
				|| !(data.nextCursor === null || Type.isStringFilled(data.nextCursor))
				|| !Number.isInteger(data.total)
				|| data.total < 0
			)
			{
				throw this.normalizeError({ errors: [{ code: 'INVALID_RESPONSE' }] });
			}

			return data;
		}

		getResponseData(response)
		{
			if (response?.status === 'error' || (Array.isArray(response?.errors) && response.errors.length > 0))
			{
				throw this.normalizeError(response);
			}

			if (!Type.isPlainObject(response?.data))
			{
				throw this.normalizeError({ errors: [{ code: 'INVALID_RESPONSE' }] });
			}

			return response.data;
		}

		/**
		 * @param {unknown} response
		 * @return {VibeCodeCatalogErrorResponse}
		 */
		normalizeError(response)
		{
			const errors = Array.isArray(response?.errors) && response.errors.length > 0
				? response.errors : [response];

			return {
				status: 'error',
				data: null,
				errors: errors.map((error) => ({
					code: String(error?.code ?? 'NETWORK_ERROR'),
					message: String(error?.message ?? ''),
				})),
			};
		}

		/**
		 * The catalog is closed for the user: such an answer outranks every other error code in it.
		 *
		 * @param {unknown} response an error answer, normalized or not
		 * @return {boolean}
		 */
		isNoAccessError(response)
		{
			return this.normalizeError(response).errors.some(({ code }) => NO_ACCESS_ERROR_CODES.has(code));
		}

		/**
		 * @param {unknown} response an error answer, normalized or not
		 * @return {boolean}
		 */
		isInvalidCursorError(response)
		{
			return !this.isNoAccessError(response)
				&& this.normalizeError(response).errors.some(({ code }) => code === INVALID_CURSOR_ERROR_CODE);
		}

		/**
		 * @param {number} catalogItemId
		 * @param {boolean} pinned
		 * @return {Promise<object>} the confirmed answer; any error rejects
		 */
		setPinned(catalogItemId, pinned)
		{
			return this.runItemAction(pinned ? 'pin' : 'unpin', this.getItemActionData(catalogItemId));
		}

		/**
		 * Favorites always belong to the current user, so the preview user is never sent.
		 *
		 * @param {number} catalogItemId
		 * @param {boolean} favorite
		 * @return {Promise<object>}
		 */
		setFavorite(catalogItemId, favorite)
		{
			return this.runItemAction(favorite ? 'favorite' : 'unfavorite', { catalogItemId });
		}

		/**
		 * @param {number} catalogItemId
		 * @param {boolean} hidden
		 * @return {Promise<object>}
		 */
		setHidden(catalogItemId, hidden)
		{
			return this.runItemAction(hidden ? 'hide' : 'unhide', this.getItemActionData(catalogItemId));
		}

		getItemActionData(catalogItemId)
		{
			const previewUserId = this.getPreviewUserId();

			return previewUserId === null ? { catalogItemId } : { catalogItemId, previewUserId };
		}

		async runItemAction(action, data)
		{
			const response = await new RunActionExecutor(`vibecodeconnector.Catalog.${action}`, data).call(false);
			const errors = Array.isArray(response?.errors) ? response.errors : [];
			if (response?.status === 'error' || errors.length > 0)
			{
				throw this.normalizeError(response);
			}

			return response;
		}

		/**
		 * The signed creation layout of the embedded VibeCode: a form posted into a frame.
		 * The prompt goes in the POST body only, never into a URL.
		 *
		 * @param {string} initialPrompt
		 * @return {Promise<string>} the layout html; any other answer rejects
		 */
		async openCreateLayout(initialPrompt = '')
		{
			const data = { view: 'create' };
			if (Type.isStringFilled(String(initialPrompt ?? '').trim()))
			{
				data.initialPrompt = initialPrompt;
			}

			const response = await new RunActionExecutor('vibecodeconnector.Embed.openLayout', data).call(false);
			const html = this.getResponseData(response).html;
			if (!Type.isStringFilled(html))
			{
				throw this.normalizeError({ errors: [{ code: 'INVALID_RESPONSE' }] });
			}

			return html;
		}

		async setReaction(catalogItemId, selected)
		{
			const response = await new RunActionExecutor('vibecodeconnector.Catalog.setReaction', {
				catalogItemId, selected,
			}).call(false);
			const data = this.getResponseData(response);
			if (data.catalogItemId !== catalogItemId || !Type.isBoolean(data.isReacted)
				|| !Number.isInteger(data.reactionCount) || data.reactionCount < 0)
			{
				throw this.normalizeError({ errors: [{ code: 'INVALID_RESPONSE' }] });
			}

			return data;
		}

		/**
		 * Makes the app chat ready for the current user on the server (returns them to a chat they left,
		 * subscribes them best-effort) and resolves its id; any other answer rejects.
		 *
		 * @param {number} catalogItemId
		 * @return {Promise<number>}
		 */
		async openChat(catalogItemId)
		{
			const response = await new RunActionExecutor('vibecodeconnector.Catalog.openChat', {
				catalogItemId,
			}).call(false);
			const data = this.getResponseData(response);
			const chatId = normalizePositiveInteger(data.chatId);
			if (data.ok !== true || chatId === null)
			{
				throw this.normalizeError({ errors: [{ code: 'CHAT_UNAVAILABLE' }] });
			}

			return chatId;
		}

		/**
		 * A confirmed mutation leaves every stored answer stale (favorite, reaction, pin and archive
		 * state show in several selections). Each key is read from the network once and becomes
		 * trusted again after its fresh answer overwrites it.
		 */
		markCacheStale()
		{
			this.mutationRevision += 1;
			this.refreshedCacheNames = new Set();
		}

		/**
		 * @return {number} grows with every confirmed mutation of this screen
		 */
		getMutationRevision()
		{
			return this.mutationRevision;
		}

		/**
		 * @param {VibeCodeCatalogRequestContext} context
		 * @param {string} kind
		 * @return {boolean}
		 */
		canUseCache(context = this.createRequestContext(), kind = 'selection')
		{
			return this.refreshedCacheNames === null || this.refreshedCacheNames.has(this.getCacheName(context, kind));
		}

		/**
		 * @param {VibeCodeCatalogRequestContext} context
		 * @param {string} kind
		 */
		markCacheFresh(context = this.createRequestContext(), kind = 'selection')
		{
			this.refreshedCacheNames?.add(this.getCacheName(context, kind));
		}

		mergeLoadedListData(currentListData = {}, responseData = {})
		{
			return {
				...currentListData,
				...responseData,
				items: [],
				showSortMenu: false,
				itemClickOpensChat: (
					respondsWithChatAwareBackend(responseData)
					&& responseData.itemClickOpensChat === true
				),
				nextCursor: responseData.nextCursor,
				total: responseData.total,
				pagination: {
					nextCursor: responseData.nextCursor,
					limit: DEFAULT_ITEMS_LOAD_LIMIT,
					hasNext: responseData.nextCursor !== null,
				},
			};
		}

		isListMetadataChanged(currentListData = {}, nextListData = {})
		{
			return this.getComparableMetadata(currentListData) !== this.getComparableMetadata(nextListData);
		}

		getComparableMetadata(listData = {})
		{
			return JSON.stringify({
				isAvailable: listData.isAvailable,
				title: listData.title,
				showSortMenu: listData.showSortMenu,
				itemClickOpensChat: listData.itemClickOpensChat,
				pagination: listData.pagination,
				total: listData.total,
			});
		}

		isAllItemsLoaded({ response = {} } = {})
		{
			return response.nextCursor === null;
		}

		normalizeTab(value = null)
		{
			return Object.values(CATALOG_TAB).includes(value) ? value : CATALOG_TAB.ALL;
		}

		getPreviewUserId()
		{
			const value = Number(this.params.previewUserId ?? null);

			return (Number.isInteger(value) && value > 0 ? value : null);
		}

		getPortalCacheKey()
		{
			return String(withCurrentDomain('/'));
		}

		getUserCacheKey()
		{
			return String((typeof env === 'object' ? env.userId : null) ?? 'anonymous');
		}
	}

	module.exports = {
		CATALOG_DTO_VERSION,
		DEFAULT_ITEMS_LOAD_LIMIT,
		STATEFUL_LIST_CACHE_TTL,
		VibeCodeCatalogProvider,
	};
});
