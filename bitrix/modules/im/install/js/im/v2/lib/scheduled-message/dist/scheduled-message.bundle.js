/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_date, im_v2_application_core, im_v2_const, im_v2_lib_feature, im_v2_lib_permission) {
	'use strict';

	const {
		BrowserTime,
		UserTime
	} = main_date.Timezone;
	const MINUTE = 60;
	const HOUR = 60 * MINUTE;
	const DAY = 24 * HOUR;
	const DEFAULT_MIN_LEAD_SECONDS = 0;
	const DEFAULT_MAX_LEAD_SECONDS = 365 * DAY;
	const DEFAULT_LEAD_SECONDS = HOUR;
	const minLeadSeconds = () => {
		return main_core.Extension.getSettings('im.v2.lib.scheduled-message').get('minDelaySeconds', DEFAULT_MIN_LEAD_SECONDS);
	};
	const maxLeadSeconds = () => {
		return main_core.Extension.getSettings('im.v2.lib.scheduled-message').get('maxDelaySeconds', DEFAULT_MAX_LEAD_SECONDS);
	};
	const MORNING_HOUR = 9;
	const EVENING_HOUR = 18;
	const toPickerDate = utcSeconds => {
		return UserTime.getDate(utcSeconds);
	};
	const fromPickerDate = pickerDate => {
		const wall = new Date(pickerDate.getUTCFullYear(), pickerDate.getUTCMonth(), pickerDate.getUTCDate(), pickerDate.getUTCHours(), pickerDate.getUTCMinutes(), 0, 0);
		return UserTime.toUTCTimestamp(wall);
	};
	const nowUtc = () => {
		return BrowserTime.getTimestamp();
	};
	const minSendAt = () => {
		return nowUtc() + minLeadSeconds();
	};
	const maxSendAt = () => {
		return nowUtc() + maxLeadSeconds();
	};
	const isValid = utcSeconds => {
		return utcSeconds >= minSendAt() && utcSeconds <= maxSendAt();
	};
	const defaultSendAt = () => {
		return nowUtc() + DEFAULT_LEAD_SECONDS;
	};
	const presetInHour = () => {
		return defaultSendAt();
	};
	const presetTomorrowAt = hour => {
		const portalNow = UserTime.getDate();
		const wall = new Date(portalNow.getFullYear(), portalNow.getMonth(), portalNow.getDate() + 1, hour, 0, 0, 0);
		return UserTime.toUTCTimestamp(wall);
	};
	const presetTomorrowMorning = () => {
		return presetTomorrowAt(MORNING_HOUR);
	};
	const presetTomorrowEvening = () => {
		return presetTomorrowAt(EVENING_HOUR);
	};

	const isScheduledMessageAvailable = dialogId => {
		if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isScheduledMessagesAvailable)) {
			return false;
		}
		const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
		if (!im_v2_const.ScheduledMessageChatTypes.includes(dialog.type)) {
			return false;
		}
		if (!dialog.isTextareaEnabled) {
			return false;
		}
		return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.send, dialog.dialogId);
	};

	const LAST_MINUTE_OF_HOUR = 59;
	const SECONDS_IN_MINUTE = 60;
	const DAY_PARTS = ['year', 'month', 'day'];
	const HOUR_PARTS = [...DAY_PARTS, 'hour'];
	const wallTimeOf = utcSeconds => {
		const portalDate = toPickerDate(utcSeconds);
		return {
			year: portalDate.getFullYear(),
			month: portalDate.getMonth(),
			day: portalDate.getDate(),
			hour: portalDate.getHours(),
			minute: portalDate.getMinutes()
		};
	};
	const momentOf = wallTime => {
		const {
			year,
			month,
			day,
			hour,
			minute
		} = wallTime;
		return fromPickerDate(new Date(Date.UTC(year, month, day, hour, minute)));
	};
	const momentAt = (sendAt, hour, minute) => {
		return momentOf({
			...wallTimeOf(sendAt),
			hour,
			minute
		});
	};
	const closestInWindow = utcSeconds => {
		const firstMinute = Math.ceil(minSendAt() / SECONDS_IN_MINUTE) * SECONDS_IN_MINUTE;
		const lastMinute = Math.floor(maxSendAt() / SECONDS_IN_MINUTE) * SECONDS_IN_MINUTE;
		return Math.min(Math.max(utcSeconds, firstMinute), lastMinute);
	};
	const correctedWithin = (requested, unit) => {
		const requestedMoment = momentOf(requested);
		const closest = closestInWindow(requestedMoment);
		if (closest === requestedMoment) {
			return null;
		}
		const closestWallTime = wallTimeOf(closest);
		const staysInsideUnit = unit.every(part => closestWallTime[part] === requested[part]);
		return staysInsideUnit ? closest : null;
	};
	const isHourAvailable = (sendAt, hour) => {
		return momentAt(sendAt, hour, LAST_MINUTE_OF_HOUR) >= minSendAt() && momentAt(sendAt, hour, 0) <= maxSendAt();
	};
	const isMinuteAvailable = (sendAt, minute) => {
		const selectedHour = toPickerDate(sendAt).getHours();
		return isValid(momentAt(sendAt, selectedHour, minute));
	};
	const correctedSendAtInHour = (sendAt, hour) => {
		return correctedWithin({
			...wallTimeOf(sendAt),
			hour
		}, HOUR_PARTS);
	};
	const correctedSendAtOnDay = (sendAt, calendarDay) => {
		return correctedWithin({
			...wallTimeOf(sendAt),
			...calendarDay
		}, DAY_PARTS);
	};

	exports.correctedSendAtInHour = correctedSendAtInHour;
	exports.correctedSendAtOnDay = correctedSendAtOnDay;
	exports.defaultSendAt = defaultSendAt;
	exports.fromPickerDate = fromPickerDate;
	exports.isHourAvailable = isHourAvailable;
	exports.isMinuteAvailable = isMinuteAvailable;
	exports.isScheduledMessageAvailable = isScheduledMessageAvailable;
	exports.isValid = isValid;
	exports.maxSendAt = maxSendAt;
	exports.minSendAt = minSendAt;
	exports.presetInHour = presetInHour;
	exports.presetTomorrowEvening = presetTomorrowEvening;
	exports.presetTomorrowMorning = presetTomorrowMorning;
	exports.toPickerDate = toPickerDate;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Main, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=scheduled-message.bundle.js.map
