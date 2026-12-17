/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports) {
	'use strict';

	// The offset is asked per moment, so the map is dropped whole instead of growing with the session.
	const maxCacheSize = 1000;
	class Timezone {
		static #cache = new Map();
		static getOffsetFromUtc(dateTs, timeZone) {
			const key = `${dateTs}-${timeZone}`;
			if (!this.#cache.has(key)) {
				if (this.#cache.size >= maxCacheSize) {
					this.#cache.clear();
				}
				const date = new Date(dateTs);
				const dateInTimezone = new Date(date.toLocaleString('en-US', {
					timeZone
				}));
				const dateInUTC = new Date(date.toLocaleString('en-US', {
					timeZone: 'UTC'
				}));
				this.#cache.set(key, (dateInTimezone.getTime() - dateInUTC.getTime()) / 1000);
			}
			return this.#cache.get(key);
		}
		static getOffsetFromClientTimezone(dateTs, timeZone) {
			return (this.getOffsetFromUtc(dateTs, timeZone) + new Date(dateTs).getTimezoneOffset() * 60) * 1000;
		}

		// Carries the wall clock of `timeZone` into the client one, so the plain browser calendar shows it right.
		static toShownTs(dateTs, timeZone) {
			return dateTs + this.getOffsetFromClientTimezone(dateTs, timeZone);
		}

		// Two offsets, not one: across a DST change the first only says which side the answer lies on.
		static fromShownTs(shownTs, timeZone) {
			const approximateTs = shownTs - this.getOffsetFromClientTimezone(shownTs, timeZone);
			return shownTs - this.getOffsetFromClientTimezone(approximateTs, timeZone);
		}
	}

	exports.Timezone = Timezone;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {});
//# sourceMappingURL=timezone.bundle.js.map
