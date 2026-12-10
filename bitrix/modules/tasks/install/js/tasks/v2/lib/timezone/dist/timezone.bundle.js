/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core) {
	'use strict';

	const settings = main_core.Extension.getSettings('tasks.v2.lib.timezone');
	const dayDuration = 24 * 60 * 60 * 1000;
	const transitionProbeDays = [-2, -1, 0, 1, 2];
	const timezoneFormatters = new Map();
	let browserFormatter = null;
	class Timezone {
		getOffset(dateTs, timeZone = this.getTimezone()) {
			const targetWallTimeTs = dateTs + this.getTimezoneOffset(dateTs, timeZone);
			const browserTimeZone = getBrowserTimeZone();
			if (!browserTimeZone) {
				return targetWallTimeTs - dateTs + new Date(dateTs).getTimezoneOffset() * 60 * 1000;
			}
			return this.getTimestampFromLocalTime(targetWallTimeTs, browserTimeZone) - dateTs;
		}
		getTimezoneOffset(dateTs, timeZone = this.getTimezone()) {
			const date = new Date(dateTs);
			const parts = getTimezoneFormatter(timeZone).formatToParts(date);
			const values = Object.fromEntries(parts.filter(({
				type
			}) => type !== 'literal').map(({
				type,
				value
			}) => [type, Number(value)]));
			const dateInTimezone = new Date(0);
			dateInTimezone.setUTCFullYear(values.year, values.month - 1, values.day);
			dateInTimezone.setUTCHours(values.hour, values.minute, values.second, 0);
			return dateInTimezone.getTime() - (date.getTime() - date.getUTCMilliseconds());
		}
		getTimestampFromLocalTime(localTimeTs, timeZone = this.getTimezone()) {
			const offsets = new Set(transitionProbeDays.map(day => this.getTimezoneOffset(localTimeTs + day * dayDuration, timeZone)));
			const candidates = [...offsets].map(offset => localTimeTs - offset);
			const exactCandidates = candidates.filter(candidate => {
				return candidate + this.getTimezoneOffset(candidate, timeZone) === localTimeTs;
			});

			// Match the server: use the later instant in a fold and shift forward across a gap.
			return Math.max(...(exactCandidates.length > 0 ? exactCandidates : candidates));
		}
		getTimezone() {
			return settings.timeZone || getBrowserTimeZone();
		}
	}
	function getBrowserTimeZone() {
		browserFormatter ??= new Intl.DateTimeFormat();
		return browserFormatter.resolvedOptions().timeZone;
	}
	function getTimezoneFormatter(timeZone) {
		if (!timezoneFormatters.has(timeZone)) {
			timezoneFormatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
				timeZone,
				year: 'numeric',
				month: '2-digit',
				day: '2-digit',
				hour: '2-digit',
				minute: '2-digit',
				second: '2-digit',
				hourCycle: 'h23'
			}));
		}
		return timezoneFormatters.get(timeZone);
	}
	const timezone = new Timezone();

	exports.timezone = timezone;

})(this.BX.Tasks.V2.Lib = this.BX.Tasks.V2.Lib || {}, BX);
//# sourceMappingURL=timezone.bundle.js.map
