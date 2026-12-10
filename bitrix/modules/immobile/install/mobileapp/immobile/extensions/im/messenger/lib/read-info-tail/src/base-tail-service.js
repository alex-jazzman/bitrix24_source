/**
 * @module im/messenger/lib/read-info-tail/src/base-tail-service
 */
jn.define('im/messenger/lib/read-info-tail/src/base-tail-service', (require, exports, module) => {
	const { Type } = require('type');
	const { runAction } = require('im/messenger/lib/rest');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('dialog--message-menu');
	const ITEMS_PER_PAGE = 20;
	// im.v2.Chat.Message.tail* clamps the limit by BaseController::MAX_LIMIT.
	const MAX_SOURCE_PAGE_SIZE = 200;

	/**
	 * @abstract
	 */
	class BaseTailService
	{
		#sourcePageSize = ITEMS_PER_PAGE;
		#isLoading = false;
		#hasMoreItemsToLoad = true;
		#lastRequestFailed = false;
		#lastId = null;
		#viewedCountState;
		#actionRunner;

		/**
		 * @param {ReadInfoTailServiceOptions} [options]
		 */
		constructor(options = {})
		{
			this.#viewedCountState = options.viewedCountState ?? { value: null };
			this.#actionRunner = options.actionRunner ?? runAction;
		}

		get viewedCount()
		{
			return this.#viewedCountState.value;
		}

		set viewedCount(value)
		{
			this.#viewedCountState.value = value;
		}

		/**
		 * @return {string}
		 */
		getRestMethodName()
		{
			throw new Error('BaseTailService: "getRestMethodName" must be implemented in a child class');
		}

		/**
		 * @param {number} messageId
		 * @return {ReadInfoTailMessageIdParam}
		 */
		getMessageIdParam(messageId)
		{
			throw new Error('BaseTailService: "getMessageIdParam" must be implemented in a child class');
		}

		/**
		 * @param {ReadInfoTailResponse} result
		 * @return {ReadInfoTailSourceItem[]}
		 */
		extractItems(result)
		{
			throw new Error('BaseTailService: "extractItems" must be implemented in a child class');
		}

		/**
		 * @param {ReadInfoTailSourceItem} item
		 * @return {ReadInfoTailRow}
		 */
		mapItem(item)
		{
			throw new Error('BaseTailService: "mapItem" must be implemented in a child class');
		}

		/**
		 * @param {ReadInfoTailResponse} result
		 */
		onResult(result)
		{
			if (Type.isNumber(result.viewedCount))
			{
				this.viewedCount = result.viewedCount;
			}
		}

		/**
		 * @desc How many rows one list page shows. Not the request size: a caller that drops rows
		 * (deduplication) may read a wider source page and keep the surplus for the following pages.
		 * @return {number}
		 */
		getItemsPerPage()
		{
			return ITEMS_PER_PAGE;
		}

		/**
		 * @return {number} rows asked from the server in one request
		 */
		getSourcePageSize()
		{
			return this.#sourcePageSize;
		}

		/**
		 * @param {number} size rows to ask from the server; clamped to the server limit
		 */
		setSourcePageSize(size)
		{
			this.#sourcePageSize = Math.min(Math.max(Math.trunc(size), ITEMS_PER_PAGE), MAX_SOURCE_PAGE_SIZE);
		}

		/**
		 * @return {boolean}
		 */
		hasMoreItemsToLoad()
		{
			return this.#hasMoreItemsToLoad;
		}

		/**
		 * @desc A failed request returns an empty page, so the caller cannot tell a break from an
		 * exhausted list by the rows alone.
		 * @return {boolean}
		 */
		hasFailedRequest()
		{
			return this.#lastRequestFailed;
		}

		/**
		 * @param {number} messageId
		 * @param {{resetViewedCount?: boolean}} [options]
		 * @return {Promise<ReadInfoTailRow[]>}
		 */
		loadFirstPage(messageId, options = {})
		{
			this.#hasMoreItemsToLoad = true;
			this.#lastId = null;
			if (options.resetViewedCount !== false)
			{
				this.viewedCount = null;
			}

			return this.#requestItems(messageId, true);
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<ReadInfoTailRow[]>}
		 */
		loadNextPage(messageId)
		{
			if (this.#isLoading || !this.#hasMoreItemsToLoad)
			{
				return Promise.resolve([]);
			}

			return this.#requestItems(messageId, false);
		}

		/**
		 * @param {number} messageId
		 * @param {boolean} firstPage
		 * @return {ReadInfoTailRequestData}
		 */
		buildRequestData(messageId, firstPage)
		{
			/** @type {ReadInfoTailFilter} */
			const filter = {};
			if (!firstPage && this.#lastId !== null)
			{
				filter.lastId = this.#lastId;
			}

			return {
				...this.getMessageIdParam(messageId),
				includeViewedCount: Type.isNumber(this.viewedCount) ? 'N' : 'Y',
				limit: this.getSourcePageSize(),
				order: { id: 'DESC' },
				filter,
			};
		}

		/**
		 * @param {number} messageId
		 * @param {boolean} firstPage
		 * @return {Promise<ReadInfoTailRow[]>}
		 */
		async #requestItems(messageId, firstPage)
		{
			this.#isLoading = true;
			this.#lastRequestFailed = false;

			const result = await this.#actionRunner(this.getRestMethodName(), {
				data: this.buildRequestData(messageId, firstPage),
			}).catch((error) => {
				logger.error('BaseTailService: page request error', error);
				this.#lastRequestFailed = true;

				return null;
			});

			this.#isLoading = false;

			if (!result)
			{
				return [];
			}

			this.#hasMoreItemsToLoad = Boolean(result.hasNextPage);

			this.onResult(result);

			await this.#saveUsers(result.users);

			const rows = this.extractItems(result).map((item) => this.mapItem(item));
			if (rows.length > 0)
			{
				this.#lastId = Math.min(...rows.map((row) => row.id));
			}

			return rows;
		}

		/**
		 * @param {UsersModelState[]|undefined} users
		 * @return {Promise<void>}
		 */
		#saveUsers(users)
		{
			if (!Array.isArray(users) || users.length === 0)
			{
				return Promise.resolve();
			}

			return serviceLocator.get('core').getStore().dispatch('usersModel/set', users);
		}
	}

	module.exports = { BaseTailService };
});
