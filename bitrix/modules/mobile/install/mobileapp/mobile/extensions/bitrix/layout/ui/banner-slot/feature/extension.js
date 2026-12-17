/**
 * @module layout/ui/banner-slot/feature
 */
jn.define('layout/ui/banner-slot/feature', (require, exports, module) => {
	const { checkFeatureFlag, FeatureFlagType } = require('feature-flag');

	/**
	 * Banner slots are shown only when the server flag answers strictly true:
	 * an absent flag, a failed request or any other value keeps them off.
	 *
	 * @param {(featureFlag: FeatureFlagValue) => Promise<boolean|undefined>} [check]
	 * @return {Promise<boolean>}
	 */
	async function isBannerSlotEnabled(check = checkFeatureFlag)
	{
		try
		{
			return (await check(FeatureFlagType.BANNER_SLOT)) === true;
		}
		catch
		{
			return false;
		}
	}

	module.exports = {
		isBannerSlotEnabled,
	};
});
