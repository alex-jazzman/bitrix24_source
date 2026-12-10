/**
 * @module settings-v2/diagnostic-log/src/period
 */
jn.define('settings-v2/diagnostic-log/src/period', (require, exports, module) => {
	const MS_IN_SECOND = 1000;

	const getStartOfDayMs = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
	const getEndOfDayMs = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - 1;
	const msToSeconds = (ms) => Math.floor(ms / MS_IN_SECOND);

	/**
	 * The same day of the previous month, or the last day of that month when it is shorter.
	 *
	 * @param {Date} date
	 * @return {Date}
	 */
	const getSameDayMonthAgo = (date) => {
		const year = date.getFullYear();
		const month = date.getMonth() - 1;
		const daysInMonth = new Date(year, month + 1, 0).getDate();

		return new Date(year, month, Math.min(date.getDate(), daysInMonth));
	};

	/**
	 * From the start of the day a month ago to the end of today, in seconds as DateTimeInput keeps them.
	 *
	 * @param {number} nowMs
	 * @return {{ fromSeconds: number, toSeconds: number }}
	 */
	const getDefaultPeriod = (nowMs) => {
		const today = new Date(nowMs);

		return {
			fromSeconds: msToSeconds(getStartOfDayMs(getSameDayMonthAgo(today))),
			toSeconds: msToSeconds(getEndOfDayMs(today)),
		};
	};

	/**
	 * Whole local days from the start of the earlier date to the end of the later one, in milliseconds.
	 *
	 * @param {{ fromSeconds: number, toSeconds: number }} period
	 * @return {{ from: number, to: number }}
	 */
	const resolvePeriod = ({ fromSeconds, toSeconds }) => {
		const earlier = new Date(Math.min(fromSeconds, toSeconds) * MS_IN_SECOND);
		const later = new Date(Math.max(fromSeconds, toSeconds) * MS_IN_SECOND);

		return {
			from: getStartOfDayMs(earlier),
			to: getEndOfDayMs(later),
		};
	};

	module.exports = {
		getDefaultPeriod,
		resolvePeriod,
	};
});
