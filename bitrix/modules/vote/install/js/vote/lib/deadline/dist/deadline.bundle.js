/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
this.BX.Vote.Lib = this.BX.Vote.Lib || {};
(function (exports) {
	'use strict';

	const DeadlineType = Object.freeze({
		none: 'none',
		hour: 'hour',
		endOfDay: 'end_of_day',
		day: 'day',
		threeDays: 'three_days',
		week: 'week',
		custom: 'custom'
	});
	const HOUR_MS = 60 * 60 * 1000;
	const PRESET_HOURS = {
		[DeadlineType.hour]: 1,
		[DeadlineType.day]: 24,
		[DeadlineType.threeDays]: 72,
		[DeadlineType.week]: 168
	};
	const ISO_STRING_END_OF_SECONDS = 19;
	const RFC3339_UTC_OFFSET = '+00:00';
	const getEndOfDay = now => {
		return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
	};
	const calculateDeadline = (type, now, customDate = null) => {
		if (type === DeadlineType.endOfDay) {
			return getEndOfDay(now);
		}
		if (type === DeadlineType.custom) {
			return customDate;
		}
		const hours = PRESET_HOURS[type];
		if (hours) {
			return new Date(now.getTime() + hours * HOUR_MS);
		}
		return null;
	};
	const isCustomDeadlineValid = (date, now) => {
		if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
			return false;
		}
		const maxDate = new Date(now.getTime());
		maxDate.setFullYear(now.getFullYear() + 1);
		return date.getTime() > now.getTime() && date.getTime() <= maxDate.getTime();
	};
	const fromPickerDate = pickerDate => {
		return new Date(pickerDate.getUTCFullYear(), pickerDate.getUTCMonth(), pickerDate.getUTCDate(), pickerDate.getUTCHours(), pickerDate.getUTCMinutes(), 0, 0);
	};
	const toRfc3339 = date => {
		return `${date.toISOString().slice(0, ISO_STRING_END_OF_SECONDS)}${RFC3339_UTC_OFFSET}`;
	};

	exports.DeadlineType = DeadlineType;
	exports.calculateDeadline = calculateDeadline;
	exports.fromPickerDate = fromPickerDate;
	exports.isCustomDeadlineValid = isCustomDeadlineValid;
	exports.toRfc3339 = toRfc3339;

})(this.BX.Vote.Lib.Deadline = this.BX.Vote.Lib.Deadline || {});
//# sourceMappingURL=deadline.bundle.js.map
