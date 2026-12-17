/**
 * @module layout/ui/banner-slot/prefetch
 */
jn.define('layout/ui/banner-slot/prefetch', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');

	const pending = new Map();

	/**
	 * @param {string} placement
	 * @return {Promise<BannerSlotPreparation|null>} null while the flag is off
	 */
	const load = async (placement) => {
		const { isBannerSlotEnabled } = await requireLazy('layout/ui/banner-slot/feature', false);
		if (!(await isBannerSlotEnabled()))
		{
			return null;
		}

		const core = await requireLazy('layout/ui/banner-slot', false);
		const api = new core.BannerSlotApi();
		const response = await api.getBanner(placement);

		return { core, response, api };
	};

	/**
	 * Share only an in-flight request: reopening a list asks again, and only an empty answer waits until its
	 * retryAt in the cache of the API.
	 *
	 * @param {string} placement
	 * @return {Promise<BannerSlotPreparation|null>} null while the flag is off or the request failed
	 */
	const prefetchBanner = (placement) => {
		const key = `${currentDomain}:${env.userId}:${placement}`;
		if (!pending.has(key))
		{
			const request = load(placement)
				.catch((error) => {
					console.error(error);

					return null;
				})
				.finally(() => pending.delete(key));
			pending.set(key, request);
		}

		return pending.get(key);
	};

	/**
	 * Keep the early result for one list mount; subsequent mounts select against the current server state.
	 *
	 * @param {string} placement
	 * @return {BannerSlotPrepare}
	 */
	const createBannerPreparation = (placement) => {
		let request = prefetchBanner(placement);

		return () => {
			const preparation = request ?? prefetchBanner(placement);
			request = null;

			return preparation;
		};
	};

	module.exports = { prefetchBanner, createBannerPreparation };
});
