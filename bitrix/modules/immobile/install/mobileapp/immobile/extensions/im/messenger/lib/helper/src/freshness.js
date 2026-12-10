/**
 * @module im/messenger/lib/helper/freshness
 */
jn.define('im/messenger/lib/helper/freshness', (require, exports, module) => {
	const FRESH_WINDOW_MS = 300_000;

	/**
	 * Wall clock only: it keeps running while the device sleeps. A clock moved back gives a negative
	 * age, and such a record is treated as stale.
	 *
	 * @param {number} recordedAt
	 * @param {number} windowMs
	 * @param {number} [now]
	 * @return {boolean}
	 */
	function isFreshAt(recordedAt, windowMs, now = Date.now())
	{
		if (recordedAt <= 0)
		{
			return false;
		}

		const age = now - recordedAt;

		return age >= 0 && age < windowMs;
	}

	module.exports = {
		FRESH_WINDOW_MS,
		isFreshAt,
	};
});
