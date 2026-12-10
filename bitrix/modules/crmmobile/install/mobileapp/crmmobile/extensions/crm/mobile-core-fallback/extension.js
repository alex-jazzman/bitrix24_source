/**
 * @module crm/mobile-core-fallback
 */
jn.define('crm/mobile-core-fallback', (require, exports, module) => {
	/**
	 * Extensions of the mobile core that came with a newer core than this module requires. The caller passes its
	 * own `require`, so this module stays free of dependencies and an absent extension is a value, not an error.
	 */

	/**
	 * The banner prefetch arrived with mobile 26.1700.0: without it the lists go without a banner.
	 *
	 * @param {function(string): object} load the `require` of the caller
	 * @return {{prefetchBanner: Function, createBannerPreparation: Function}|null}
	 */
	const loadBannerPrefetch = (load) => {
		try
		{
			return load('layout/ui/banner-slot/prefetch');
		}
		catch
		{
			return null;
		}
	};

	/**
	 * The file icons moved from assets/icons to assets/icons/disk in mobile 26.1700.0: an older core still resolves
	 * them through assets/icons.
	 *
	 * @param {function(string): object} load the `require` of the caller
	 * @return {Function}
	 */
	const loadFileIconResolver = (load) => {
		try
		{
			return load('assets/icons/disk').resolveFileIcon;
		}
		catch
		{
			return load('assets/icons').resolveFileIcon;
		}
	};

	module.exports = { loadBannerPrefetch, loadFileIconResolver };
});
