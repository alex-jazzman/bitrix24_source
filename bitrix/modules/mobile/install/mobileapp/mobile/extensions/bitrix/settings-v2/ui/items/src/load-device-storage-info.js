/**
 * @module settings-v2/ui/items/src/load-device-storage-info
 */
jn.define('settings-v2/ui/items/src/load-device-storage-info', (require, exports, module) => {
	const { Feature } = require('feature');
	const { checkFeatureFlag, FeatureFlagType } = require('feature-flag');
	const { getStorageZone } = require('settings-v2/ui/items/src/device-storage-format');

	/**
	 * @return {Promise<{totalMb: number, freeMb: number, zone: string}|null>}
	 */
	async function loadStorageInfo()
	{
		if (!Feature.isDeviceStorageInfoSupported())
		{
			return null;
		}

		try
		{
			const isBackendFeatureEnabled = await checkFeatureFlag(FeatureFlagType.DEVICE_STORAGE_INFO);
			if (!isBackendFeatureEnabled)
			{
				return null;
			}

			const { totalMb, freeMb } = await device.getStorageInfo();

			return { totalMb, freeMb, zone: getStorageZone(freeMb) };
		}
		catch
		{
			return null;
		}
	}

	module.exports = {
		loadStorageInfo,
	};
});
