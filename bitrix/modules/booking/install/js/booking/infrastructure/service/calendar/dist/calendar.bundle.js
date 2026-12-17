/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, booking_lib_requestCache) {
	'use strict';

	function mapBookingsDatesDtoToModel(dto) {
		return {
			foundDates: dto.foundDates,
			foundDatesWithCounters: dto.foundDatesWithCounters
		};
	}
	function mapBookingsDatesCountDtoToModel(dto) {
		return {
			count: dto.count,
			minDate: dto.minDate,
			maxDate: dto.maxDate
		};
	}
	function mapFreeMarksQueryToKey({
		dateTs,
		resources
	}) {
		const sortedResources = resources.map(ids => {
			return ids.sort((a, b) => a - b);
		}).sort((a, b) => a[0] - b[0]);
		return JSON.stringify({
			dateTs,
			sortedResources
		});
	}

	class CalendarService {
		#freeMarksRequests = new booking_lib_requestCache.RequestCache();
		#freeDatesForResourceRequests = new booking_lib_requestCache.RequestCache();
		#filterMarksRequests = new booking_lib_requestCache.RequestCache();
		#counterMarksRequests = new booking_lib_requestCache.RequestCache();
		#bookingsDatesCountRequests = new booking_lib_requestCache.RequestCache();
		async getResourceOccupation(request) {
			try {
				const {
					freeDates
				} = await booking_lib_apiClient.apiClient.post('Calendar.getResourceOccupation', request);
				return [null, freeDates];
			} catch (error) {
				return [error, null];
			}
		}
		async getBookingsDates(request) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Calendar.getBookingsDates', request);
				return [null, mapBookingsDatesDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async getBookingsDatesCount(request) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Calendar.getBookingsDatesCount', request);
				return [null, mapBookingsDatesCountDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		getFreeMarks(query, context) {
			return this.#freeMarksRequests.get(mapFreeMarksQueryToKey(query), () => this.#requestOccupation(query.dateTs, query.resources, context));
		}
		isLastFreeMarksRequest(query) {
			return this.#freeMarksRequests.isLast(mapFreeMarksQueryToKey(query));
		}
		getFreeDatesForResource({
			resourceId,
			dateTs
		}, context) {
			return this.#freeDatesForResourceRequests.get(JSON.stringify({
				resourceId,
				dateTs
			}), () => this.#requestOccupation(dateTs, [[resourceId]], context));
		}
		getFilterMarks(filter, timezone) {
			return this.#filterMarksRequests.get(JSON.stringify(filter), () => this.getBookingsDates({
				timezone,
				dateFromTs: filter.WITHIN.DATE_FROM,
				dateToTs: filter.WITHIN.DATE_TO,
				filter
			}));
		}
		isLastFilterMarksRequest(filter) {
			return this.#filterMarksRequests.isLast(JSON.stringify(filter));
		}
		clearFilterMarksCache() {
			this.#filterMarksRequests.clear();
		}
		getCounterMarks(dateTs, timezone, force = false) {
			const key = dateTs.toString();
			const start = () => this.#requestCounterMarks(dateTs, timezone);
			return force ? this.#counterMarksRequests.restart(key, start) : this.#counterMarksRequests.get(key, start);
		}
		getBookingsDateCount(filter, timezone) {
			return this.#bookingsDatesCountRequests.get(JSON.stringify(filter), () => this.getBookingsDatesCount({
				timezone,
				filter
			}));
		}
		clearBookingsDateCountCache() {
			this.#bookingsDatesCountRequests.clear();
		}
		async #requestOccupation(dateTs, resources, {
			offset,
			timezone
		}) {
			const now = new Date();
			const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
			const minTs = today.getTime() + offset;
			const dateFromTs = Math.max(minTs, dateTs) / 1000;
			const dateToTs = new Date(dateTs).setMonth(new Date(dateTs).getMonth() + 1) / 1000;
			if (dateToTs <= minTs / 1000) {
				return [null, []];
			}
			return this.getResourceOccupation({
				timezone,
				dateFromTs,
				dateToTs,
				resources
			});
		}
		async #requestCounterMarks(dateTs, timezone) {
			const dateFromTs = dateTs / 1000;
			const dateToTs = new Date(dateTs).setMonth(new Date(dateTs).getMonth() + 1) / 1000;
			const [error, dates] = await this.getBookingsDates({
				timezone,
				dateFromTs,
				dateToTs,
				filter: {
					HAS_COUNTERS_USER_ID: 1
				}
			});
			if (error !== null) {
				return [error, null];
			}
			return [null, dates.foundDatesWithCounters];
		}
	}
	const calendarService = new CalendarService();

	exports.calendarService = calendarService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX.Booking.Lib);
//# sourceMappingURL=calendar.bundle.js.map
