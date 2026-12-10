/**
 * @module statemanager/redux/slices/whats-new/thunk/data-provider
 */
jn.define('statemanager/redux/slices/whats-new/thunk/data-provider', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');

	const URL_PARAMS_ENDPOINT = 'mobile.WhatsNew.getParams';
	const DAY_IN_SECONDS = 86400;

	/**
	 * @return {RunActionExecutor}
	 */
	function getRunActionExecutor()
	{
		return (
			new RunActionExecutor(URL_PARAMS_ENDPOINT, {
				userId: env.userId,
			})
				.setCacheTtl(DAY_IN_SECONDS)
		);
	}

	function getUrlParamsFromCache()
	{
		const executor = getRunActionExecutor();
		const cache = executor.getCache();

		return cache.getData()?.data ?? {};
	}

	/**
	 * The next launch takes its counter from this cache before the server answers, so a saved counter
	 * goes into the cache too: otherwise the launch starts from what the server held before the save.
	 *
	 * @param {{count: number, lastNewsCheckTime: number}} params
	 */
	function saveUrlParamsToCache(params)
	{
		const cache = getRunActionExecutor().getCache();
		const cached = cache.getData();

		if (!cached?.data)
		{
			return;
		}

		cache.saveData({
			...cached,
			data: {
				...cached.data,
				...params,
			},
		});
	}

	function loadUrlParamsFromServer()
	{
		return new Promise((resolve) => {
			getRunActionExecutor()
				.setHandler((result) => resolve(result))
				.call(false)
				.catch(console.error);
		});
	}

	module.exports = {
		getUrlParamsFromCache,
		saveUrlParamsToCache,
		loadUrlParamsFromServer,
	};
});
