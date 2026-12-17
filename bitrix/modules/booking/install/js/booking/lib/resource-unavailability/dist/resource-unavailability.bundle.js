/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_date, booking_lib_timezone) {
	'use strict';

	const millisecondsInSecond$1 = 1000;
	class ResourceUnavailability {
		unavailableRange(resource, nowTs) {
			const toTs = this.#toMs(resource.unavailableUntil);
			if (toTs === null || toTs <= nowTs) {
				return null;
			}
			const fromTs = Math.max(this.#toMs(resource.unavailableFrom) ?? nowTs, nowTs);
			return fromTs < toTs ? {
				fromTs,
				toTs
			} : null;
		}
		isUnavailableNow(resource, nowTs) {
			const range = this.unavailableRange(resource, nowTs);
			return range !== null && range.fromTs <= nowTs;
		}
		isUnavailabilityScheduled(resource, nowTs) {
			const range = this.unavailableRange(resource, nowTs);
			return range !== null && range.fromTs > nowTs;
		}
		hits(fromTs, toTs, resource, nowTs) {
			const range = this.unavailableRange(resource, nowTs);
			return range !== null && toTs > range.fromTs && fromTs < range.toTs;
		}
		boundaryTsList(resource) {
			const untilTs = this.#toMs(resource.unavailableUntil);
			if (untilTs === null) {
				return [];
			}
			const fromTs = this.#toMs(resource.unavailableFrom);
			return fromTs === null ? [untilTs] : [fromTs, untilTs];
		}
		#toMs(seconds) {
			if (seconds === null || !Number.isFinite(seconds)) {
				return null;
			}
			return seconds * millisecondsInSecond$1;
		}
	}
	const resourceUnavailability = new ResourceUnavailability();

	const millisecondsInSecond = 1000;
	function formatUnavailableUntil(resource, timeZone) {
		return formatMoment(resource.unavailableUntil, timeZone);
	}
	function formatUnavailableFrom(resource, timeZone) {
		return formatMoment(resource.unavailableFrom, timeZone);
	}
	function formatMoment(momentSeconds, timeZone) {
		if (momentSeconds === null) {
			return '';
		}
		const shownTs = booking_lib_timezone.Timezone.toShownTs(momentSeconds * millisecondsInSecond, timeZone);
		const shownNowTs = booking_lib_timezone.Timezone.toShownTs(Date.now(), timeZone);
		const seconds = shownTs / millisecondsInSecond;
		const isCurrentYear = new Date(shownTs).getFullYear() === new Date(shownNowTs).getFullYear();
		const dateFormat = main_date.DateTimeFormat.getFormat(isCurrentYear ? 'DAY_MONTH_FORMAT' : 'LONG_DATE_FORMAT');
		const date = main_date.DateTimeFormat.format(dateFormat, seconds);
		const time = main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT'), seconds);
		return `${date} ${time}`;
	}

	exports.formatUnavailableFrom = formatUnavailableFrom;
	exports.formatUnavailableUntil = formatUnavailableUntil;
	exports.resourceUnavailability = resourceUnavailability;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX.Main, BX.Booking.Lib);
//# sourceMappingURL=resource-unavailability.bundle.js.map
