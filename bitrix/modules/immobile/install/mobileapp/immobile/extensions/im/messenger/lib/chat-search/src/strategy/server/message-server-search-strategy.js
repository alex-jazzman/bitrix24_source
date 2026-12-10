/**
 * @module im/messenger/lib/chat-search/src/strategy/server/message-server-search-strategy
 */
jn.define('im/messenger/lib/chat-search/src/strategy/server/message-server-search-strategy', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { runAbortableAction, ABORT_ERROR } = require('im/messenger/lib/rest');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { StoreUpdater } = require('im/messenger/lib/chat-search/src/store-updater');
	const { getQueryLength } = require('im/messenger/lib/chat-search/src/helper/get-query-length');

	const logger = getLoggerWithContext('chat-search', 'MessageServerSearchStrategy');

	const PORTION_SIZE = 20;

	/**
	 * The section keeps its own threshold instead of the portal SEARCH_MIN_SIZE: the portal value
	 * may be 2, while im.v2.Search.Message.search answers SEARCH_QUERY_TOO_SHORT below 3.
	 * It is counted in code points, as mb_strlen() of that method does.
	 */
	const MESSAGE_SEARCH_MIN_SIZE = 3;

	const DEFAULT_SORT = 'relevance';

	const VALIDATION_ERROR_CODES = new Set(['SEARCH_QUERY_TOO_SHORT', 'SEARCH_WRONG_SORT', 'SEARCH_QUERY_TOO_LONG']);

	const FETCH_POINT_KEY = 'server-fetch';
	const STORE_POINT_KEY = 'store-update';

	/**
	 * @class MessageServerSearchStrategy
	 * @implements {MessageSearchStrategy}
	 */
	class MessageServerSearchStrategy
	{
		constructor()
		{
			/**
			 * @private
			 * @type {StoreUpdater}
			 */
			this.storeUpdater = new StoreUpdater();

			/**
			 * @private
			 * @type {string}
			 */
			this.query = '';
			/**
			 * A restart ends the generation the request in flight belongs to. The sort switch keeps
			 * the query, so a late answer is told apart by this counter and not by the query text.
			 *
			 * @private
			 * @type {number}
			 */
			this.generation = 0;
			/**
			 * @private
			 * @type {MessageSearchSort}
			 */
			this.sort = DEFAULT_SORT;
			/**
			 * @private
			 * @type {number}
			 */
			this.offset = 0;
			/**
			 * @private
			 * @type {Array<MessageSearchRow>}
			 */
			this.items = [];
			/**
			 * @private
			 * @type {Set<number>}
			 */
			this.seenMessageIds = new Set();
			/**
			 * @private
			 * @type {boolean}
			 */
			this.hasNextPage = false;
			/**
			 * @private
			 * @type {boolean}
			 */
			this.loading = false;
			/**
			 * @private
			 * @type {MessageSearchError|null}
			 */
			this.error = null;
			/**
			 * @private
			 * @type {(function(): void)|null}
			 */
			this.abortAction = null;
		}

		/**
		 * @param {Array<string>} searchingWords - not sent: API-01 takes the raw query
		 * @param {string} query
		 * @param {PerfPoint} [point]
		 * @return {Promise<void>}
		 */
		search(searchingWords, query, point = null)
		{
			return this.restart(query, point);
		}

		/**
		 * @param {PerfPoint} [point]
		 * @return {Promise<void>}
		 */
		loadNext(point = null)
		{
			if (this.loading || !this.hasNextPage || this.error)
			{
				return Promise.resolve();
			}

			return this.request(this.query, point);
		}

		/**
		 * @param {MessageSearchSort} sort
		 * @return {Promise<void>}
		 */
		setSort(sort)
		{
			if (sort === this.sort)
			{
				return Promise.resolve();
			}

			const { query } = this;
			this.sort = sort;

			return this.restart(query);
		}

		/**
		 * Repeats the request that failed: same offset, same query, same sort.
		 *
		 * @return {Promise<void>}
		 */
		retry()
		{
			if (this.loading || !this.error)
			{
				return Promise.resolve();
			}

			return this.request(this.query);
		}

		abort()
		{
			this.abortAction?.();
			this.abortAction = null;
		}

		reset()
		{
			this.generation += 1;
			this.query = '';
			this.offset = 0;
			this.items = [];
			this.seenMessageIds.clear();
			this.hasNextPage = false;
			this.loading = false;
			this.error = null;
		}

		/**
		 * ERR-001: the row leaves the accumulated portions, but stays in seenMessageIds
		 * so that the next portion does not bring it back.
		 *
		 * @param {number} messageId
		 */
		removeItem(messageId)
		{
			this.items = this.items.filter((item) => item.messageId !== messageId);
		}

		/**
		 * @return {MessageSearchState}
		 */
		getState()
		{
			return {
				items: [...this.items],
				sort: this.sort,
				loading: this.loading,
				hasNextPage: this.hasNextPage,
				error: this.error,
			};
		}

		/**
		 * @private
		 * @param {string} query
		 * @param {PerfPoint} [point]
		 * @return {Promise<void>}
		 */
		restart(query, point = null)
		{
			this.abort();
			this.reset();

			if (getQueryLength(query) < MESSAGE_SEARCH_MIN_SIZE)
			{
				return Promise.resolve();
			}

			this.query = query;
			this.offset = 0;

			return this.request(query, point);
		}

		/**
		 * @private
		 * @param {string} query
		 * @param {PerfPoint} [point]
		 * @return {Promise<void>}
		 */
		request(query, point = null)
		{
			const generation = this.generation;
			this.loading = true;
			this.error = null;

			const { promise, abort } = runAbortableAction(RestMethod.imV2SearchMessageSearch, {
				data: {
					query,
					sort: this.sort,
					offset: this.offset,
					limit: PORTION_SIZE,
				},
			});
			this.abortAction = abort;
			point?.startPoint(FETCH_POINT_KEY);

			return promise
				.then((response) => {
					point?.endPoint(FETCH_POINT_KEY, {
						itemsCount: response.messages?.length ?? 0,
						hasNextPage: response.hasNextPage === true,
						sort: this.sort,
						source: 'server',
					});

					return this.applyResponse(response, generation, point);
				})
				.catch((error) => {
					// endPoint is idempotent: a throw of applyResponse lands here with the fetch already closed
					point?.endPoint(FETCH_POINT_KEY, { error: error?.[0]?.code ?? error?.message });

					return this.applyError(error, generation);
				})
				.finally(() => {
					if (generation === this.generation)
					{
						this.loading = false;
					}

					if (this.abortAction === abort)
					{
						this.abortAction = null;
					}
				})
			;
		}

		/**
		 * @private
		 * @param {MessageSearchResponse} response
		 * @param {number} generation
		 * @param {PerfPoint} [point]
		 * @return {Promise<void>}
		 */
		async applyResponse(response, generation, point = null)
		{
			if (generation !== this.generation)
			{
				return;
			}

			point?.startPoint(STORE_POINT_KEY);
			try
			{
				await this.storeUpdater.setUsersToModel(response.users ?? []);
			}
			finally
			{
				point?.endPoint(STORE_POINT_KEY, { usersCount: response.users?.length ?? 0 });
			}

			if (generation !== this.generation)
			{
				return;
			}

			for (const item of response.messages ?? [])
			{
				if (this.seenMessageIds.has(item.messageId))
				{
					continue;
				}

				this.seenMessageIds.add(item.messageId);
				this.items.push(item);
			}

			if (Type.isNumber(response.nextOffset))
			{
				this.offset = response.nextOffset;
				this.hasNextPage = response.hasNextPage === true;

				return;
			}

			this.hasNextPage = false;
		}

		/**
		 * @private
		 * @param {MessageSearchError} error
		 * @param {number} generation
		 */
		applyError(error, generation)
		{
			if (error?.message === ABORT_ERROR)
			{
				return;
			}

			if (generation !== this.generation)
			{
				return;
			}

			if (VALIDATION_ERROR_CODES.has(error?.[0]?.code))
			{
				logger.warn('applyError: validation code, the section stays empty', error);
				this.hasNextPage = false;

				return;
			}

			this.error = error;
		}
	}

	module.exports = { MessageServerSearchStrategy, MESSAGE_SEARCH_MIN_SIZE };
});
