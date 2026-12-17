/**
 * @module im/messenger/lib/cache-reset/signal
 */
jn.define('im/messenger/lib/cache-reset/signal', (require, exports, module) => {
	const { Type } = require('type');

	const ResetSignalKind = Object.freeze({
		none: 'none',
		reset: 'reset',
		invalid: 'invalid',
	});

	const RFC3339_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

	/**
	 * @desc Only a date with an explicit time zone: the cursor is compared with the server clock,
	 * so a date read in the device time zone would move it.
	 * @param {*} value
	 * @return {boolean}
	 */
	function isResetServerDate(value)
	{
		return Type.isStringFilled(value)
			&& RFC3339_DATE_TIME.test(value)
			&& !Number.isNaN(Date.parse(value))
		;
	}

	/**
	 * @desc Reads the journal gap signal of an im.v2.Sync.list page. A server that does not know
	 * the signal sends no resetRequired, so its pages are applied as before.
	 * @param {object|null} navigationData
	 * @return {{ kind: 'none' } | { kind: 'reset', resetServerDate: string } | { kind: 'invalid', reason: string }}
	 */
	function parseResetSignal(navigationData)
	{
		if (!Type.isPlainObject(navigationData) || Type.isUndefined(navigationData.resetRequired))
		{
			return { kind: ResetSignalKind.none };
		}

		const { resetRequired, resetServerDate } = navigationData;
		if (resetRequired === false)
		{
			return { kind: ResetSignalKind.none };
		}

		if (resetRequired !== true)
		{
			return {
				kind: ResetSignalKind.invalid,
				reason: `sync reset signal: unexpected resetRequired ${JSON.stringify(resetRequired)}`,
			};
		}

		if (!isResetServerDate(resetServerDate))
		{
			return {
				kind: ResetSignalKind.invalid,
				reason: `sync reset signal: invalid resetServerDate ${JSON.stringify(resetServerDate)}`,
			};
		}

		return {
			kind: ResetSignalKind.reset,
			resetServerDate,
		};
	}

	module.exports = {
		ResetSignalKind,
		parseResetSignal,
		isResetServerDate,
	};
});
