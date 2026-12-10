/**
 * @module my-company/analytics/src/entry-attribution
 */
jn.define('my-company/analytics/src/entry-attribution', (require, exports, module) => {
	const { EntryPoint } = require('my-company/analytics/src/events');

	// The spotlight of an aha-moment leaves the entry plate under its hole, so one tap reaches both the
	// moment and the plate, in no known order. Until this long after the moment is hidden, an open from
	// the menu is still that same tap.
	const ENTRY_GRACE_MS = 1000;

	let activeAhaType = null;
	let hiddenAhaType = null;
	let hiddenAt = 0;

	/**
	 * @param {string} ahaType
	 */
	const setActiveAhaMoment = (ahaType) => {
		activeAhaType = ahaType;
		hiddenAhaType = null;
	};

	/**
	 * @param {number} [now]
	 */
	const clearActiveAhaMoment = (now = Date.now()) => {
		if (activeAhaType === null)
		{
			return;
		}

		hiddenAhaType = activeAhaType;
		hiddenAt = now;
		activeAhaType = null;
	};

	const isWithinGrace = (now) => {
		const sinceHidden = now - hiddenAt;

		return hiddenAhaType !== null && sinceHidden >= 0 && sinceHidden < ENTRY_GRACE_MS;
	};

	/**
	 * @param {number} [now]
	 * @return {{ entryPoint: string, ahaType?: string }}
	 */
	const resolveMenuEntry = (now = Date.now()) => {
		if (activeAhaType !== null)
		{
			return { entryPoint: EntryPoint.AHA_MOMENT, ahaType: activeAhaType };
		}

		if (isWithinGrace(now))
		{
			return { entryPoint: EntryPoint.AHA_MOMENT, ahaType: hiddenAhaType };
		}

		return { entryPoint: EntryPoint.MORE_MENU };
	};

	module.exports = {
		ENTRY_GRACE_MS,
		setActiveAhaMoment,
		clearActiveAhaMoment,
		resolveMenuEntry,
	};
});
