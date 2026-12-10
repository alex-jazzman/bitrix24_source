/**
 * @module im/messenger/lib/chat-search/src/provider
 */
jn.define('im/messenger/lib/chat-search/src/provider', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { DialogHelper, DateHelper } = require('im/messenger/lib/helper');
	const { DialogType } = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { debounce } = require('utils/function');
	const { getWordsFromText } = require('im/messenger/lib/chat-search/src/helper/get-words-from-text');
	const { getQueryLength } = require('im/messenger/lib/chat-search/src/helper/get-query-length');
	const {
		MESSAGE_SEARCH_MIN_SIZE,
	} = require('im/messenger/lib/chat-search/src/strategy/server/message-server-search-strategy');

	const nothing = () => {};

	const MESSAGE_SEARCH_BADGE = 'IM Search Messages';

	class ChatSearchProvider
	{
		/**
		 * @param {object} params
		 * @param {LocalSearchStrategy} params.localStrategy
		 * @param {ServerSearchStrategy} params.serverStrategy
		 * @param {function(): void} [params.loadLatestSearchProcessed]
		 * @param {function(Array<string>): void} [params.loadLatestSearchComplete]
		 * @param {function(Array<string>, boolean): void} [params.loadSearchProcessed]
		 * @param {function(Array<string>, string): void} [params.loadSearchComplete]
		 * @param {function(): MessageSearchStrategy | null} [params.messageStrategyFactory]
		 *        - null while the message search feature is off; consulted on every server search tick
		 * @param {function(string): void} [params.loadMessageSearchProcessed]
		 * @param {function(MessageSearchState, string): void} [params.loadMessageSearchComplete]
		 * @param {function(MessageSearchError, string): void} [params.loadMessageSearchFailed]
		 */
		constructor(params)
		{
			this.logger = getLoggerWithContext('chat-search', this);

			/**
			 * @private
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();

			/**
			 * @protected
			 * @type {LocalSearchStrategy}
			 */
			this.localStrategy = params.localStrategy;
			/**
			 * @protected
			 * @type {ServerSearchStrategy}
			 */
			this.serverStrategy = params.serverStrategy;
			/**
			 * @protected
			 * @type {(function(): MessageSearchStrategy | null)|null}
			 */
			this.messageStrategyFactory = Type.isFunction(params.messageStrategyFactory)
				? params.messageStrategyFactory
				: null
			;
			/**
			 * @protected
			 * @type {MessageSearchStrategy|null}
			 */
			this.messageStrategy = null;
			/**
			 * @protected
			 * @type {string}
			 */
			this.messageSearchQuery = '';

			/**
			 * @protected
			 * @type {(function(Array<string>, string): Promise<Array<string>>)}
			 */
			this.searchOnServerDelayed = debounce(this.searchOnServer, 400, this);
			/**
			 * @protected
			 * @type {boolean}
			 */
			this.isDelayedSearchCancelled = false;

			/**
			 * @protected
			 * @type {number}
			 */
			this.minSearchSize = MessengerParams.get('SEARCH_MIN_SIZE', 3);
			/**
			 * @protected
			 * @type {function(): void}
			 */
			this.loadLatestSearchProcessedCallback = nothing;
			/**
			 * @protected
			 * @type {function(Array<string>): void}
			 */
			this.loadLatestSearchCompleteCallback = nothing;
			/**
			 * @protected
			 * @type {function(Array<string>, boolean): void}
			 */
			this.loadSearchProcessedCallback = nothing;
			/**
			 * @protected
			 * @type {function(Array<string>, string): void}
			 */
			this.loadSearchCompleteCallBack = nothing;
			/**
			 * @protected
			 * @type {function(string): void}
			 */
			this.loadMessageSearchProcessedCallback = nothing;
			/**
			 * @protected
			 * @type {function(MessageSearchState, string): void}
			 */
			this.loadMessageSearchCompleteCallback = nothing;
			/**
			 * @protected
			 * @type {function(MessageSearchError, string): void}
			 */
			this.loadMessageSearchFailedCallback = nothing;

			this.setCallbacks(params);

			/**
			 * @protected
			 * @type {Map<string, Date|null>}
			 */
			this.searchDateCache = new Map();

			window.messengerDebug.localSearchDebugInfo = {};
		}

		/**
		 * @param {object} callbacks
		 * @param {function(): void} [callbacks.loadLatestSearchProcessed]
		 * @param {function(Array<string>): void} [callbacks.loadLatestSearchComplete]
		 * @param {function(Array<string>, boolean): void} [callbacks.loadSearchProcessed]
		 * @param {function(Array<string>, string): void} [callbacks.loadSearchComplete]
		 * @param {function(string): void} [callbacks.loadMessageSearchProcessed]
		 * @param {function(MessageSearchState, string): void} [callbacks.loadMessageSearchComplete]
		 * @param {function(MessageSearchError, string): void} [callbacks.loadMessageSearchFailed]
		 */
		setCallbacks(callbacks = {})
		{
			if (Type.isFunction(callbacks.loadLatestSearchProcessed))
			{
				this.loadLatestSearchProcessedCallback = callbacks.loadLatestSearchProcessed;
			}

			if (Type.isFunction(callbacks.loadLatestSearchComplete))
			{
				this.loadLatestSearchCompleteCallback = callbacks.loadLatestSearchComplete;
			}

			if (Type.isFunction(callbacks.loadSearchProcessed))
			{
				this.loadSearchProcessedCallback = callbacks.loadSearchProcessed;
			}

			if (Type.isFunction(callbacks.loadSearchComplete))
			{
				this.loadSearchCompleteCallBack = callbacks.loadSearchComplete;
			}

			if (Type.isFunction(callbacks.loadMessageSearchProcessed))
			{
				this.loadMessageSearchProcessedCallback = callbacks.loadMessageSearchProcessed;
			}

			if (Type.isFunction(callbacks.loadMessageSearchComplete))
			{
				this.loadMessageSearchCompleteCallback = callbacks.loadMessageSearchComplete;
			}

			if (Type.isFunction(callbacks.loadMessageSearchFailed))
			{
				this.loadMessageSearchFailedCallback = callbacks.loadMessageSearchFailed;
			}
		}

		/**
		 * @param {string} text
		 */
		async doSearch(text)
		{
			try
			{
				await this.doSearchInternal(text);
			}
			catch (error)
			{
				// TODO: remove after solving local search error
				const errorText = `doSearch(${text}) error 🚨: ${error.name}: ${error.message}`;
				this.logger.error(errorText);

				window.messengerDebug.localSearchDebugInfo.doSearchErrorText = errorText;
				window.messengerDebug.localSearchDebugInfo.doSearchError = error;
			}
		}

		/**
		 * @protected
		 * @param text
		 * @return {Promise<void>}
		 */
		async doSearchInternal(text)
		{
			if (text.length === 0)
			{
				this.loadSearchProcessedCallback([], false);
				this.stopMessageSearch();

				return;
			}

			const wordsFromText = getWordsFromText(text);

			let localSearchResult = [];
			try
			{
				localSearchResult = await this.localStrategy.search({
					searchText: wordsFromText.join(' '),
				});
			}
			catch (error)
			{
				// TODO: remove after solving local search error
				const errorText = `localStrategy.search(${text}) error 🚨: ${error.name}: ${error.message}`;
				this.logger.error(errorText);

				window.messengerDebug.localSearchDebugInfo.localSearchErrorText = errorText;
				window.messengerDebug.localSearchDebugInfo.localSearchError = error;
			}

			const localSearchingIds = this.sortByDate(localSearchResult);
			const needSearchFromServer = this.queryReachedChatsThreshold(text);
			const needSearchMessages = this.hasMessageSearch() && this.queryReachedMessagesThreshold(text);

			this.loadSearchProcessedCallback(localSearchingIds, needSearchFromServer);

			if (!needSearchMessages)
			{
				this.stopMessageSearch();
			}

			if (!needSearchFromServer && !needSearchMessages)
			{
				return;
			}

			this.isDelayedSearchCancelled = false;
			void this.searchOnServerDelayed(wordsFromText, text, localSearchingIds);
		}

		/**
		 * The two sections are gated apart: the chats one by the portal SEARCH_MIN_SIZE, which the
		 * administrator may set either side of three, and the messages one by the fixed minimum of
		 * im.v2.Search.Message.search. A query is allowed to reach one of them without the other.
		 *
		 * @protected
		 * @param {string} query
		 * @return {boolean}
		 */
		queryReachedChatsThreshold(query)
		{
			return query.length >= this.minSearchSize;
		}

		/**
		 * @protected
		 * @param {string} query
		 * @return {boolean}
		 */
		queryReachedMessagesThreshold(query)
		{
			return getQueryLength(query) >= MESSAGE_SEARCH_MIN_SIZE;
		}

		/**
		 * A provider built without the factory has no messages section at all, so its threshold
		 * decides nothing: the delayed tick of such a provider is scheduled by the chats one alone.
		 *
		 * @protected
		 * @return {boolean}
		 */
		hasMessageSearch()
		{
			return this.messageStrategyFactory !== null;
		}

		/**
		 * `debounce` of the stdlib gives no handle to drop the pending call, so the delayed tick
		 * itself checks whether the session it was scheduled in is still open.
		 */
		cancelDelayedSearch()
		{
			this.isDelayedSearchCancelled = true;
		}

		/**
		 * @return {Promise<void>}
		 */
		async loadLatestSearch()
		{
			this.loadLatestSearchProcessedCallback();
			this.serverStrategy.loadRecent()
				.then((recentIds) => {
					this.loadLatestSearchCompleteCallback(recentIds);
				})
				.catch((error) => {
					this.logger.error(error);
				})
			;
		}

		loadRecentUsers()
		{
			/**
			 * @type {Array<string>}
			 */
			const recentUsers = [];
			recentUsers.push(MessengerParams.getUserId());
			this.store.getters['recentModel/getSortedCollection']().forEach((recentItem) => {
				if (DialogHelper.isDialogId(recentItem.id))
				{
					return;
				}
				const user = this.store.getters['usersModel/getById'](recentItem.id);

				if (!user || user.bot || user.active === false || Number(user.id) === MessengerParams.getUserId())
				{
					return;
				}

				if (user)
				{
					recentUsers.push(user.id);
				}
			});

			return recentUsers;
		}

		async saveItemToRecent(dialogId)
		{
			return this.serverStrategy.saveItemToRecent(dialogId);
		}

		/**
		 * @protected
		 * @param {Array<string>} searchingWords
		 * @param {string} originalQuery
		 * @param {Array<string>} localSearchingIds
		 */
		searchOnServer(searchingWords, originalQuery, localSearchingIds)
		{
			if (this.isDelayedSearchCancelled)
			{
				this.logger.log('searchOnServer: the session is closed, the delayed call is dropped');

				return;
			}

			if (this.queryReachedMessagesThreshold(originalQuery))
			{
				this.searchMessagesOnServer(searchingWords, originalQuery);
			}

			if (!this.queryReachedChatsThreshold(originalQuery))
			{
				return;
			}

			void this.serverStrategy.search(searchingWords, originalQuery)
				.then((response) => {
					const { items } = response.dialog;
					this.logger.warn('searchOnServer response', items);

					this.fillSearchDateCache(items);

					return items.map((item) => item.id);
				})
				.then((remoteDialogIds) => {
					const mergedDialogIds = this.merge(localSearchingIds, remoteDialogIds);
					const resultedDialogIds = this.sortByDate(mergedDialogIds);

					this.loadSearchCompleteCallBack(resultedDialogIds, originalQuery);
				})
				.catch((error) => {
					this.logger.error(error);
				})
			;
		}

		/**
		 * @protected
		 * @param {Array<RecentProviderItem>} items
		 */
		fillSearchDateCache(items)
		{
			items.forEach((item) => {
				this.searchDateCache.set(item.id, item.customData?.dateMessage ?? null);
			});
		}

		closeSession()
		{
			this.cancelDelayedSearch();
			this.searchDateCache.clear();
			this.stopMessageSearch();
		}

		// region message search

		/**
		 * The section is asked for the query already typed: the tick that builds the strategy comes
		 * with the next keystroke only, and the feature turned on has to bring the section back
		 * without one.
		 *
		 * @param {string} query
		 * @return {boolean} whether the search started; its state reaches the consumer by callback
		 */
		startMessageSearch(query)
		{
			return this.searchMessagesOnServer(getWordsFromText(query), query);
		}

		loadMoreMessages()
		{
			if (!this.messageStrategy)
			{
				return;
			}

			const loadedCount = this.messageStrategy.getState().items.length;
			const point = new PerfPoint(MESSAGE_SEARCH_BADGE, `next portion offset ${loadedCount}`).start();

			void this.publishMessageSearchState(this.messageStrategy.loadNext(point), point);
		}

		/**
		 * @param {MessageSearchSort} sort
		 */
		setMessageSort(sort)
		{
			if (!this.messageStrategy)
			{
				return;
			}

			const point = new PerfPoint(MESSAGE_SEARCH_BADGE, `sort ${sort}`).start();

			void this.publishMessageSearchState(this.messageStrategy.setSort(sort), point);
		}

		retryMessageSearch()
		{
			if (!this.messageStrategy)
			{
				return;
			}

			const point = new PerfPoint(MESSAGE_SEARCH_BADGE, 'retry').start();

			void this.publishMessageSearchState(this.messageStrategy.retry(), point);
		}

		abortMessageSearch()
		{
			this.messageStrategy?.abort();
		}

		/**
		 * The accumulated section outlives the search overlay, so the snapshot is asked for by
		 * the consumer that draws it again ([P1.T11]).
		 *
		 * @return {MessageSearchState|null}
		 */
		getMessageSearchState()
		{
			return this.messageStrategy?.getState() ?? null;
		}

		/**
		 * The query the accumulated state belongs to. The state alone does not say: the strategy
		 * is asked only after the delayed tick, so between a keystroke and that tick it still
		 * holds the portions of the previous query, and a consumer drawing them beside the chats
		 * of the current one would show two answers to two different questions.
		 *
		 * @return {string}
		 */
		getMessageSearchQuery()
		{
			return this.messageSearchQuery;
		}

		resetMessageSearch()
		{
			this.messageStrategy?.reset();
		}

		/**
		 * @param {number} messageId
		 */
		removeMessageResult(messageId)
		{
			if (!this.messageStrategy)
			{
				return;
			}

			this.messageStrategy.removeItem(messageId);
			this.loadMessageSearchCompleteCallback(this.messageStrategy.getState(), this.messageSearchQuery);
		}

		/**
		 * @protected
		 * @param {Array<string>} searchingWords
		 * @param {string} originalQuery
		 * @return {boolean}
		 */
		searchMessagesOnServer(searchingWords, originalQuery)
		{
			const strategy = this.resolveMessageStrategy();
			if (!strategy)
			{
				return false;
			}

			this.messageSearchQuery = originalQuery;
			this.loadMessageSearchProcessedCallback(originalQuery);

			const point = new PerfPoint(MESSAGE_SEARCH_BADGE, 'first portion').start();

			void this.publishMessageSearchState(strategy.search(searchingWords, originalQuery, point), point);

			return true;
		}

		/**
		 * The strategy is built lazily, on the first server search tick that the factory answers:
		 * this is what makes turning the feature on without an application restart work.
		 * The instance is kept for the whole provider lifetime — accumulated portions, offset
		 * and seen ids must survive every following tick.
		 *
		 * @private
		 * @return {MessageSearchStrategy|null}
		 */
		resolveMessageStrategy()
		{
			if (!this.messageStrategyFactory)
			{
				return null;
			}

			const strategy = this.messageStrategyFactory();
			if (!strategy)
			{
				return null;
			}

			this.messageStrategy ??= strategy;

			return this.messageStrategy;
		}

		/**
		 * @private
		 * @param {Promise<void>} request
		 * @param {PerfPoint} [point] - closed here: the complete callback draws the section synchronously
		 * @return {Promise<void>}
		 */
		async publishMessageSearchState(request, point = null)
		{
			try
			{
				await request;
			}
			catch (error)
			{
				this.logger.error('publishMessageSearchState', error);
			}

			try
			{
				const state = this.messageStrategy.getState();
				if (state.error)
				{
					this.loadMessageSearchFailedCallback(state.error, this.messageSearchQuery);
				}

				this.loadMessageSearchCompleteCallback(state, this.messageSearchQuery);
			}
			finally
			{
				point?.end();
			}
		}

		/**
		 * @private
		 */
		stopMessageSearch()
		{
			this.abortMessageSearch();
			this.resetMessageSearch();
		}

		// endregion

		/**
		 * @private
		 * @param {Array<string>} dialogIds
		 * @return {Array<string>}
		 */
		sortByDate(dialogIds)
		{
			if (!Type.isArrayFilled(dialogIds))
			{
				return [];
			}

			dialogIds.sort((firstId, secondId) => {
				const firstItem = this.store.getters['recentModel/getById'](firstId);
				const secondItem = this.store.getters['recentModel/getById'](secondId);

				const firstDate = DateHelper.cast(firstItem?.dateMessage ?? this.searchDateCache.get(firstId), null);
				const secondDate = DateHelper.cast(secondItem?.dateMessage ?? this.searchDateCache.get(secondId), null);

				if (!firstDate || !secondDate)
				{
					if (!firstDate && !secondDate)
					{
						if (this.isExtranet(firstId))
						{
							return 1;
						}

						if (this.isExtranet(secondId))
						{
							return -1;
						}

						return 0;
					}

					return firstDate ? -1 : 1;
				}

				return secondDate - firstDate;
			});

			return dialogIds;
		}

		/**
		 * @private
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		isExtranet(dialogId)
		{
			const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
			if (!dialog)
			{
				return false;
			}

			if (dialog.type === DialogType.user)
			{
				const user = this.store.getters['usersModel/getById'](dialogId);

				return user && user.extranet;
			}

			return dialog.extranet;
		}

		/**
		 * @private
		 * @param {Array<string>} localDialogIds
		 * @param {Array<string>} remoteDialogIds
		 * @return {Array<string>}
		 */
		merge(localDialogIds, remoteDialogIds)
		{
			const result = [...remoteDialogIds];

			localDialogIds.forEach((localDialogId) => {
				if (!remoteDialogIds.includes(localDialogId))
				{
					result.push(localDialogId);
				}
			});

			return result;
		}
	}

	module.exports = { ChatSearchProvider };
});
