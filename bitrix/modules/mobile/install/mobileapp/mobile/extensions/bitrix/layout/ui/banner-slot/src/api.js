/**
 * @module layout/ui/banner-slot/src/api
 */
jn.define('layout/ui/banner-slot/src/api', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { EmptyAnswerCache } = require('layout/ui/banner-slot/src/empty-answer-cache');

	const Action = {
		GET_BANNER: 'mobile.v2.Marketing.getBanner',
		MARK_SHOWN: 'mobile.v2.Marketing.markBannerShown',
		DISMISS: 'mobile.v2.Marketing.dismissBanner',
	};

	/**
	 * @type {BannerSlotExecutorFactory}
	 */
	const createExecutor = (action, options) => new RunActionExecutor(action, options);

	/**
	 * The only place that knows the HTTP contract of the banner slots (C1). Each method resolves with the data
	 * of a successful answer and rejects on anything else: a refused action as well as a request that never
	 * reached the server. It is also the one point of the empty answer cache: the controller and the prefetch
	 * both ask through `getBanner`.
	 */
	class BannerSlotApi
	{
		#createExecutor;

		#emptyAnswerCache;

		/**
		 * @param {BannerSlotExecutorFactory} [executorFactory]
		 * @param {IBannerSlotEmptyAnswerCache} [emptyAnswerCache]
		 */
		constructor(executorFactory = createExecutor, emptyAnswerCache = new EmptyAnswerCache())
		{
			this.#createExecutor = executorFactory;
			this.#emptyAnswerCache = emptyAnswerCache;
		}

		/**
		 * While an empty answer of the place still holds, answers `{ banner: null }` without the network.
		 * A new empty answer is kept until the `retryAt` the server named; an answer with a banner, even one
		 * the client will drop, and a failed request neither write nor extend the record.
		 *
		 * @param {string} placement
		 * @return {Promise<unknown>} the raw answer of the place, read by normalizeBannerResponse
		 */
		async getBanner(placement)
		{
			if (this.#emptyAnswerCache.isFresh(placement))
			{
				return { banner: null };
			}

			const data = await this.#run(Action.GET_BANNER, { placement });
			if (data?.banner === null)
			{
				this.#emptyAnswerCache.remember(placement, { now: data.now, retryAt: data.retryAt });
			}

			return data;
		}

		/**
		 * @param {string} code
		 * @param {string} [impressionId] stable identifier for retries of one showing
		 * @return {Promise<unknown>}
		 */
		markShown(code, impressionId)
		{
			return this.#run(Action.MARK_SHOWN, { code, ...(impressionId ? { impressionId } : {}) });
		}

		/**
		 * @param {string} code
		 * @return {Promise<unknown>}
		 */
		dismiss(code)
		{
			return this.#run(Action.DISMISS, { code });
		}

		/**
		 * Marketing is a JsonController, and its prefilter lets a JSON body through only. The answers are
		 * personal and of the day, so none of them goes to the cache the executor shares across accounts.
		 *
		 * @param {string} action
		 * @param {Record<string, string>} options
		 * @return {Promise<unknown>}
		 */
		async #run(action, options)
		{
			const response = await this.#createExecutor(action, options)
				.enableJson()
				.setCacheId('')
				.call(false)
			;

			const errors = Array.isArray(response?.errors) ? response.errors : [];
			if (response?.status !== 'success' || errors.length > 0)
			{
				const codes = errors.map((error) => error?.code).filter(Boolean);
				const reason = codes.length > 0 ? `: ${codes.join(', ')}` : '';

				throw new Error(`${action} failed${reason}`);
			}

			return response.data;
		}
	}

	module.exports = { BannerSlotApi };
});
