/**
 * @module utils/dismiss/src/dismiss-loader
 */
jn.define('utils/dismiss/src/dismiss-loader', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { unique } = require('utils/array');

	// The list cache is shared by every JS context and isolated by portal user.
	const CACHE_ID_PREFIX = 'mobile-dismiss-list';
	const CACHE_TTL = 24 * 60 * 60;

	/** @type {Promise<string[]>|null} the request in flight, shared by every caller of the context */
	let request = null;
	let requestCacheId = null;

	/**
	 * @return {number|null} null while the user of the session is unknown
	 */
	const readUserId = () => {
		const userId = Number(globalThis.env?.userId);

		return Number.isInteger(userId) && userId > 0 ? userId : null;
	};

	/**
	 * The record lies in the storage the whole app shares, and that storage is split neither by portal
	 * nor by user: both belong in its name, or the list closed on one account would hide the same
	 * elements on the next one signed in on this device. Read at every call, because a name taken
	 * before the session is known would keep that emptiness.
	 *
	 * @return {string|null} null while the portal or the user of the session is unknown
	 */
	const getCacheId = () => {
		const domain = globalThis.currentDomain;
		const userId = readUserId();

		if (typeof domain !== 'string' || domain === '' || userId === null)
		{
			return null;
		}

		return `${CACHE_ID_PREFIX}_${domain}_${userId}`;
	};

	/**
	 * Bitrix\Mobile\Infrastructure\Controller\Dismiss extends JsonController, and that base allows `application/json`
	 * alone: without the flag the transport sends the payload as a form and the prefilter refuses the
	 * request with `invalid_content_type` before the action runs at all.
	 *
	 * @param {string} action
	 * @param {Record<string, unknown>} [options]
	 * @return {RunActionExecutor}
	 */
	const createExecutor = (action, options) => new RunActionExecutor(action, options).enableJson();

	const createListExecutor = (cacheId = getCacheId()) => {
		const executor = createExecutor('mobile.v2.Dismiss.getList');

		// An empty name is what turns the cache off, in every path of the executor including the one
		// that saves the answer on its own. A name left unset does the opposite: the executor falls
		// back to the uid of the request, and for this action with an empty payload that uid is one
		// and the same for every portal and user of the device.
		return cacheId === null
			? executor.setCacheId('')
			: executor.setCacheId(cacheId).setCacheTtl(CACHE_TTL)
		;
	};

	const createRequestExecutor = (cacheId) => {
		const executor = createExecutor('mobile.v2.Dismiss.getList');

		return executor.setCacheId(`${cacheId}_request`).setCacheTtl(1).setSkipDuplicateRequests();
	};

	/**
	 * @param {?{ data: ?{ codes: ?string[] } }} response
	 * @return {string[]}
	 */
	const extractCodes = (response) => {
		const codes = response?.data?.codes;

		return Array.isArray(codes) ? [...codes] : [];
	};

	const extractRevision = (response) => {
		const revision = response?.data?.revision;

		return Number.isInteger(revision) && revision >= 0 ? revision : 0;
	};

	class DismissLoader
	{
		static async loadSnapshot()
		{
			const codes = await DismissLoader.loadCodes();
			const cached = createListExecutor().getCache().getData();

			return {
				codes: cached?.data ? extractCodes(cached) : codes,
				revision: extractRevision(cached),
			};
		}

		/**
		 * @return {Promise<string[]>} the cached list, or the answer of the only request of the context
		 */
		static loadCodes()
		{
			const cacheId = getCacheId();
			if (cacheId === null)
			{
				return Promise.resolve([]);
			}

			const cached = createListExecutor(cacheId).getCache().getData();

			if (cached?.data)
			{
				return Promise.resolve(extractCodes(cached));
			}

			if (request === null || requestCacheId !== cacheId)
			{
				requestCacheId = cacheId;
				request = DismissLoader.#requestCodes(cacheId);
			}

			return request;
		}

		/**
		 * @param {string} code
		 * @return {Promise<string[]>} the list from the answer, empty when the request failed
		 */
		static async sendDismiss(code)
		{
			return (await DismissLoader.sendDismissSnapshot(code)).codes;
		}

		static async sendDismissSnapshot(code)
		{
			try
			{
				const response = await createExecutor('mobile.v2.Dismiss.dismiss', { code }).call(false);

				return { codes: extractCodes(response), revision: extractRevision(response) };
			}
			catch (error)
			{
				console.error(error);

				return { codes: [], revision: 0 };
			}
		}

		/**
		 * @param {string[]} codes
		 */
		static saveCodes(codes, revision = 0)
		{
			const cache = createListExecutor().getCache();
			if (revision >= extractRevision(cache.getData()))
			{
				cache.saveData({ data: { codes, revision } });
			}
		}

		static getCacheId()
		{
			return getCacheId();
		}

		static markConfirmed(code, revision = 0)
		{
			const cacheId = getCacheId();
			if (cacheId !== null)
			{
				createListExecutor(`${cacheId}_confirmed_${code}`).getCache().saveData({ data: { revision } });
			}
		}

		static hasConfirmed(code)
		{
			const cacheId = getCacheId();

			if (cacheId === null)
			{
				return false;
			}

			const marker = createListExecutor(`${cacheId}_confirmed_${code}`).getCache().getData()?.data;
			const markerRevision = marker === true ? 0 : marker?.revision;
			if (!Number.isInteger(markerRevision))
			{
				return false;
			}

			const cached = createListExecutor(cacheId).getCache().getData();

			return extractRevision(cached) <= markerRevision || extractCodes(cached).includes(code);
		}

		static reset()
		{
			request = null;
			requestCacheId = null;
		}

		/**
		 * @return {Promise<string[]>}
		 */
		static async #requestCodes(cacheId)
		{
			try
			{
				const response = await createRequestExecutor(cacheId).call(false);
				if (Array.isArray(response?.errors) && response.errors.length > 0)
				{
					throw new Error('Dismiss list request failed');
				}

				if (getCacheId() !== cacheId)
				{
					return [];
				}

				const cached = createListExecutor(cacheId).getCache().getData();
				const revision = extractRevision(response);
				const cachedRevision = extractRevision(cached);
				let codes = extractCodes(response);
				if (revision < cachedRevision)
				{
					codes = extractCodes(cached);
				}
				else if (revision === 0)
				{
					codes = unique([...codes, ...extractCodes(cached)]).slice(-200);
				}

				DismissLoader.saveCodes(codes, Math.max(revision, cachedRevision));

				return codes;
			}
			catch (error)
			{
				console.error(error);

				return [];
			}
			finally
			{
				// A settled answer lives in the cache from now on: once it expires, the next caller asks again.
				if (requestCacheId === cacheId)
				{
					request = null;
					requestCacheId = null;
				}
			}
		}
	}

	module.exports = { DismissLoader, CACHE_ID_PREFIX, CACHE_TTL, getCacheId };
});
