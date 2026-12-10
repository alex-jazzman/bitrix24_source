/**
 * @module settings-v2/ui/items/src/device-storage-format
 */
jn.define('settings-v2/ui/items/src/device-storage-format', (require, exports, module) => {
	const StorageZone = {
		NORMAL: 'normal',
		LOW: 'low',
		CRITICAL: 'critical',
	};

	const CRITICAL_BELOW_MB = 1000;
	const LOW_BELOW_MB = 5000;

	/**
	 * @param {number} freeMb
	 * @return {string}
	 */
	function getStorageZone(freeMb)
	{
		if (freeMb < CRITICAL_BELOW_MB)
		{
			return StorageZone.CRITICAL;
		}

		return freeMb < LOW_BELOW_MB ? StorageZone.LOW : StorageZone.NORMAL;
	}

	/**
	 * @param {number} mb
	 * @return {{value: string, unit: string}}
	 */
	function formatStorageSize(mb)
	{
		if (mb < 1000)
		{
			return { value: String(mb), unit: 'MB' };
		}

		const gb = Math.floor(mb / 100) / 10;

		return { value: Number.isInteger(gb) ? String(gb) : gb.toFixed(1), unit: 'GB' };
	}

	/**
	 * @param {number} freeMb
	 * @param {number} totalMb
	 * @return {number}
	 */
	function getFuelFillPercent(freeMb, totalMb)
	{
		if (!Number.isFinite(freeMb) || !Number.isFinite(totalMb) || totalMb <= 0)
		{
			return 0;
		}

		return Math.max(0, Math.min(100, (freeMb / totalMb) * 100));
	}

	module.exports = {
		StorageZone,
		CRITICAL_BELOW_MB,
		LOW_BELOW_MB,
		getStorageZone,
		formatStorageSize,
		getFuelFillPercent,
	};
});
