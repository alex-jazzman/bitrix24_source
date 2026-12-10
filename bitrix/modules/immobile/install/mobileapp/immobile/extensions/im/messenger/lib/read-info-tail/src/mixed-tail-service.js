/**
 * @module im/messenger/lib/read-info-tail/src/mixed-tail-service
 */
jn.define('im/messenger/lib/read-info-tail/src/mixed-tail-service', (require, exports, module) => {
	const { ReactionsTailService } = require('im/messenger/lib/read-info-tail/src/reactions-tail-service');
	const { ViewersTailService } = require('im/messenger/lib/read-info-tail/src/viewers-tail-service');
	const SOURCE_PAGES_PER_LOAD = 3;
	// A page of viewers that are all already-shown reactors yields no rows, so the list does not grow
	// and the native end-of-list event does not repeat: the caller has to ask for the next page itself.
	// Widening the request after such a page keeps that chain short — the same duplicates are skipped
	// in a few requests instead of dozens. The base size returns as soon as a page brings rows.
	const DEDUPLICATED_PAGE_GROWTH = 2;
	// A widened request already reads a page of its own, so the records budget, not the number of
	// requests, bounds a single load: three base pages as before, but one page of the widest size.
	const MAX_SOURCE_RECORDS_PER_LOAD = 200;

	/**
	 * @desc Unified list source: reactions first (each reaction is a row), then the people who only viewed
	 * the message. Viewers are appended strictly after the reactions list is exhausted, so the reactor id
	 * set is complete and reactors are safely dropped from the viewers tail (no duplicated people).
	 */
	class MixedTailService
	{
		#reactions;
		#viewers;
		#includeReactions;
		#includeViews;
		#reactorUserIds = new Set();
		#viewersStarted = false;
		#pendingRows = [];
		#skippedViewerCount = 0;

		/**
		 * @param {ReadInfoMixedTailOptions} options
		 */
		constructor(options)
		{
			const viewedCountState = { value: null };
			this.#includeReactions = options.includeReactions !== false;
			this.#includeViews = options.includeViews !== false;
			this.#reactions = options.reactionsSource ?? new ReactionsTailService({
				viewedCountState,
				actionRunner: options.actionRunner,
			});
			this.#viewers = options.viewersSource ?? new ViewersTailService({
				viewedCountState,
				actionRunner: options.actionRunner,
			});
		}

		/**
		 * @return {?number} actual viewed counter from the tail response that was requested
		 */
		getViewedCount()
		{
			return this.#viewers.viewedCount ?? this.#reactions.viewedCount ?? null;
		}

		/**
		 * @desc True when the last load lost a page to a request error: an empty result then means
		 * a break, not an exhausted list.
		 * @return {boolean}
		 */
		hasFailedRequest()
		{
			return (this.#includeReactions && this.#reactions.hasFailedRequest())
				|| (this.#includeViews && this.#viewers.hasFailedRequest());
		}

		/**
		 * @return {boolean}
		 */
		hasMoreItemsToLoad()
		{
			if (this.#pendingRows.length > 0)
			{
				return true;
			}

			if (this.#hasMoreReactionsToLoad())
			{
				return true;
			}

			return this.#includeViews && (!this.#viewersStarted || this.#viewers.hasMoreItemsToLoad());
		}

		/**
		 * @desc Total budget of the chain that follows a page fully spent on deduplication. Every skipped
		 * viewer is a reactor already shown, and a message keeps a single view row per user, so the whole
		 * chain cannot skip more rows than there are known reactors. A page that brings nothing past that
		 * budget means the source repeats itself: the chain stops instead of asking on forever.
		 * @return {boolean}
		 */
		hasDeduplicationBudget()
		{
			return this.#skippedViewerCount <= this.#reactorUserIds.size;
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<ReadInfoTailRow[]>}
		 */
		async loadFirstPage(messageId)
		{
			this.#reactorUserIds.clear();
			this.#viewersStarted = false;
			this.#pendingRows = [];
			this.#skippedViewerCount = 0;
			this.#viewers.setSourcePageSize(this.#viewers.getItemsPerPage());

			const rows = this.#includeReactions ? [...await this.#reactions.loadFirstPage(messageId)] : [];
			this.#registerReactors(rows);

			const remainingSourcePages = SOURCE_PAGES_PER_LOAD - (this.#includeReactions ? 1 : 0);

			return this.#fillWithViewers(messageId, rows, remainingSourcePages);
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<ReadInfoTailRow[]>}
		 */
		async loadNextPage(messageId)
		{
			if (this.#hasMoreReactionsToLoad())
			{
				const rows = [...await this.#reactions.loadNextPage(messageId)];
				this.#registerReactors(rows);

				return this.#fillWithViewers(messageId, rows, SOURCE_PAGES_PER_LOAD - 1);
			}

			return this.#fillWithViewers(messageId, [], SOURCE_PAGES_PER_LOAD);
		}

		/**
		 * @return {boolean}
		 */
		#hasMoreReactionsToLoad()
		{
			return this.#includeReactions && this.#reactions.hasMoreItemsToLoad();
		}

		/**
		 * @param {ReadInfoTailRow[]} rows
		 */
		#registerReactors(rows)
		{
			rows.forEach((row) => this.#reactorUserIds.add(row.userId));
		}

		/**
		 * @param {number} messageId
		 * @param {ReadInfoTailRow[]} rows
		 * @param {number} sourcePagesLimit
		 * @return {Promise<ReadInfoTailRow[]>}
		 */
		async #fillWithViewers(messageId, rows, sourcePagesLimit)
		{
			const pageSize = this.#viewers.getItemsPerPage();
			this.#takePendingRows(rows, pageSize);
			let remainingSourcePages = sourcePagesLimit;
			let readRecords = 0;

			while (
				this.#includeViews
				&& !this.#hasMoreReactionsToLoad()
				&& rows.length < pageSize
				&& remainingSourcePages > 0
				&& this.#fitsRecordsBudget(readRecords)
				&& this.hasDeduplicationBudget()
				&& (!this.#viewersStarted || this.#viewers.hasMoreItemsToLoad())
			)
			{
				readRecords += this.#viewers.getSourcePageSize();
				/* eslint-disable no-await-in-loop */
				const page = this.#viewersStarted
					? await this.#viewers.loadNextPage(messageId)
					: await this.#viewers.loadFirstPage(messageId, {
						resetViewedCount: !this.#includeReactions,
					});
				/* eslint-enable no-await-in-loop */
				remainingSourcePages -= 1;
				this.#viewersStarted = true;
				if (page.length === 0)
				{
					break;
				}

				const viewerRows = page.filter((row) => !this.#reactorUserIds.has(row.userId));
				this.#skippedViewerCount += page.length - viewerRows.length;
				if (viewerRows.length === 0)
				{
					this.#viewers.setSourcePageSize(this.#viewers.getSourcePageSize() * DEDUPLICATED_PAGE_GROWTH);
					continue;
				}

				this.#viewers.setSourcePageSize(this.#viewers.getItemsPerPage());

				const availableSlots = pageSize - rows.length;
				rows.push(...viewerRows.slice(0, availableSlots));
				this.#pendingRows.push(...viewerRows.slice(availableSlots));
			}

			return rows;
		}

		/**
		 * @desc The first request of a load is always allowed — otherwise a widened page would never be
		 * asked for and the duplicates behind it would stay unread.
		 * @param {number} readRecords
		 * @return {boolean}
		 */
		#fitsRecordsBudget(readRecords)
		{
			return readRecords === 0
				|| (readRecords + this.#viewers.getSourcePageSize()) <= MAX_SOURCE_RECORDS_PER_LOAD;
		}

		/**
		 * @param {ReadInfoTailRow[]} rows
		 * @param {number} pageSize
		 */
		#takePendingRows(rows, pageSize)
		{
			const count = Math.min(pageSize - rows.length, this.#pendingRows.length);
			rows.push(...this.#pendingRows.splice(0, count));
		}
	}

	module.exports = { MixedTailService };
});
