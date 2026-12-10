/**
 * @module timeman/workday-intent/src/check-record
 */
jn.define('timeman/workday-intent/src/check-record', (require, exports, module) => {
	const CHECK_EVENT = {
		SHOWN: 'timeman.workday-intent-box.shown',
		SKIPPED: 'timeman.workday-intent-box.skipped',
	};

	const CHECK_TRIGGER = {
		LAUNCH: 'launch',
		FOREGROUND: 'foreground',
		NAVIGATION: 'navigation',
	};

	const CLIENT_REASON = {
		ROLLOUT_UNKNOWN: 'rolloutUnknown',
		NEW_CHECK_IN_DISABLED: 'newCheckInDisabled',
		REQUEST_FAILED: 'requestFailed',
		SLOT_BUSY: 'slotBusy',
		SLOT_LOST: 'slotLost',
		ALREADY_OPEN: 'alreadyOpen',
		LAYOUT_NOT_LOADED: 'layoutNotLoaded',
		APP_IN_BACKGROUND: 'appInBackground',
		ALREADY_SHOWN: 'alreadyShown',
		SHOWN_IN_SESSION: 'shownInSession',
	};

	const UNSPECIFIED_REASON = 'unspecified';
	const TOO_EARLY_REASON = 'tooEarly';

	const SOURCE = {
		SERVER: 'server',
		CLIENT: 'client',
	};

	const MS_IN_SECOND = 1000;
	const MS_IN_MINUTE = 60 * MS_IN_SECOND;
	const MINUTES_IN_HOUR = 60;

	const pad = (value, length = 2) => String(value).padStart(length, '0');

	const getDeviceOffsetMinutes = (ms) => -new Date(ms).getTimezoneOffset();

	const formatOffset = (offsetMinutes) => {
		const sign = offsetMinutes < 0 ? '-' : '+';
		const minutes = Math.abs(offsetMinutes);

		return `${sign}${pad(Math.floor(minutes / MINUTES_IN_HOUR))}:${pad(minutes % MINUTES_IN_HOUR)}`;
	};

	/**
	 * The moment as the copy of the journal shows it, to seconds.
	 *
	 * @param {number} ms
	 * @param {number} [offsetMinutes] offset from UTC, the one of the device at that moment by default
	 * @return {string} YYYY-MM-DDTHH:mm:ss±HH:MM
	 */
	const formatLocalTime = (ms, offsetMinutes = getDeviceOffsetMinutes(ms)) => {
		// UTC fields of the shifted moment are the wall clock at the offset
		const shifted = new Date(ms + offsetMinutes * MS_IN_MINUTE);
		const date = [
			pad(shifted.getUTCFullYear(), 4),
			pad(shifted.getUTCMonth() + 1),
			pad(shifted.getUTCDate()),
		].join('-');
		const clock = [
			pad(shifted.getUTCHours()),
			pad(shifted.getUTCMinutes()),
			pad(shifted.getUTCSeconds()),
		].join(':');

		return `${date}T${clock}${formatOffset(offsetMinutes)}`;
	};

	/**
	 * The moment from which a navigation starts a check again: the end of the wait after a failure, or the timer
	 * without a wait.
	 *
	 * @param {{ timerAt: number, waitUntil: number, now: number }} moments in ms, waitUntil 0 without a wait
	 * @return {number} ms
	 */
	const resolveNextCheckAt = ({ timerAt, waitUntil, now }) => {
		const moment = waitUntil > 0 ? waitUntil : timerAt;

		return Number.isFinite(moment) ? Math.max(now, moment) : now;
	};

	/**
	 * @param {{ variant: string, isFallback: boolean, trigger: string }} show
	 * @return {{ variant: string, isFallback: boolean, trigger: string }}
	 */
	const buildShownData = ({ variant, isFallback, trigger }) => ({ variant, isFallback, trigger });

	/**
	 * @param {{
	 *     trigger: string,
	 *     boxData: WorkdayIntentBoxData,
	 *     nextCheckAt: number,
	 * }} skip nextCheckAt in ms, the moments of the answer in seconds
	 * @return {{
	 *     trigger: string,
	 *     source: string,
	 *     reason: string,
	 *     nextCheckAt: string,
	 *     now?: string,
	 *     openAt?: string,
	 *     basis?: string,
	 * }}
	 */
	const buildServerSkipData = ({ trigger, boxData, nextCheckAt }) => {
		const { refusalReason, checkedAt, schedule } = boxData;
		const reason = refusalReason || UNSPECIFIED_REASON;
		const data = {
			trigger,
			source: SOURCE.SERVER,
			reason,
			nextCheckAt: formatLocalTime(nextCheckAt),
		};

		// A server without the field leaves it out: the record has the time of the device anyway.
		if (checkedAt > 0)
		{
			data.now = formatLocalTime(checkedAt * MS_IN_SECOND);
		}

		if (reason === TOO_EARLY_REASON && schedule)
		{
			data.openAt = formatLocalTime(schedule.targetStartTimestamp * MS_IN_SECOND);
			data.basis = schedule.targetStartBasis || schedule.mode;
		}

		return data;
	};

	/**
	 * @param {{
	 *     trigger: string,
	 *     reason: string,
	 *     nextCheckAt: number,
	 *     details?: { errorCodes?: Array<string|number>, busyWith?: string },
	 * }} skip nextCheckAt in ms
	 * @return {{ trigger: string, source: string, reason: string, nextCheckAt: string }}
	 */
	const buildClientSkipData = ({ trigger, reason, nextCheckAt, details = {} }) => ({
		trigger,
		source: SOURCE.CLIENT,
		reason,
		nextCheckAt: formatLocalTime(nextCheckAt),
		...details,
	});

	module.exports = {
		CHECK_EVENT,
		CHECK_TRIGGER,
		CLIENT_REASON,
		UNSPECIFIED_REASON,
		buildClientSkipData,
		buildServerSkipData,
		buildShownData,
		formatLocalTime,
		resolveNextCheckAt,
	};
});
