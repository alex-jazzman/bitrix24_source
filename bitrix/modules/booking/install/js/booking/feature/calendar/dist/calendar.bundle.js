/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, booking_const, booking_lib_store, booking_infrastructure_service_calendar, booking_lib_bookingFilter) {
	'use strict';

	async function getNextBookingsDates(request) {
		const {
			timezone,
			filter,
			startDateTs,
			limitDateTs
		} = request;
		const generator = requestNextBookingDatesGenerator(startDateTs, limitDateTs, filter, async windowFilter => {
			const [error, dates] = await booking_infrastructure_service_calendar.calendarService.getBookingsDates({
				timezone,
				dateFromTs: windowFilter.WITHIN.DATE_FROM,
				dateToTs: windowFilter.WITHIN.DATE_TO,
				filter: windowFilter
			});
			if (error !== null) {
				throw error;
			}
			return dates;
		});
		const found = await generator.next();
		return found.done === true ? {
			foundDates: [],
			foundDatesWithCounters: []
		} : found.value;
	}
	async function* requestNextBookingDatesGenerator(startDateTs, limitDateTs, filter, request) {
		const direction = startDateTs < limitDateTs ? 1 : -1;
		const getWithin = getWithinBuilder(3, direction, limitDateTs);
		let {
			fromDate,
			toDate
		} = getWithin(new Date(startDateTs));
		const isLimit = toDateTs => {
			return direction === 1 ? toDateTs > limitDateTs : toDateTs < limitDateTs;
		};
		while (!isLimit(fromDate.getTime())) {
			const data = await request({
				...filter,
				WITHIN: {
					DATE_FROM: fromDate.getTime() / 1000,
					DATE_TO: toDate.getTime() / 1000
				}
			});
			const nextDates = getWithin(direction === 1 ? toDate : fromDate);
			fromDate = nextDates.fromDate;
			toDate = nextDates.toDate;
			if (data.foundDates.length > 0) {
				yield data;
			}
		}
	}
	function getWithinBuilder(duration, direction, limitDateTs) {
		let intervalDuration = duration;
		return function (firstDate) {
			intervalDuration++;
			const secondDate = new Date(firstDate);
			secondDate.setMonth(secondDate.getMonth() + (intervalDuration + 1) * direction);
			secondDate.setDate(0);
			if (direction === 1) {
				return {
					fromDate: firstDate,
					toDate: secondDate.getDate() > limitDateTs ? new Date(limitDateTs) : secondDate
				};
			}
			const fromDate = secondDate.getTime() < limitDateTs ? new Date(limitDateTs) : secondDate;
			const toDate = firstDate;
			if (toDate.getTime() === fromDate.getTime()) {
				toDate.setDate(toDate.getDate() + 1);
			}
			return {
				fromDate,
				toDate
			};
		};
	}

	class CalendarFeature {
		clearFilterCache() {
			booking_infrastructure_service_calendar.calendarService.clearFilterMarksCache();
			this.clearDataCountCache();
		}
		clearDataCountCache() {
			booking_infrastructure_service_calendar.calendarService.clearBookingsDateCountCache();
		}
		async loadMarks(dateTs, resources) {
			try {
				if (!main_core.Type.isArrayFilled(resources)) {
					return;
				}
				const query = {
					dateTs,
					resources
				};
				const [error, freeMarks] = await booking_infrastructure_service_calendar.calendarService.getFreeMarks(query, this.#occupationContext);
				if (error !== null) {
					throw error;
				}
				if (!booking_infrastructure_service_calendar.calendarService.isLastFreeMarksRequest(query)) {
					return;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/setFreeMarks`, freeMarks);
			} catch (error) {
				console.error('BookingFeature: loadMarks error', error);
			}
		}
		async loadFilterMarks(fields, inFuture = false) {
			try {
				const filter = inFuture ? booking_lib_bookingFilter.bookingDateCountFilter.prepareFutureFilter(fields, true) : booking_lib_bookingFilter.bookingFilter.prepareFilter(fields, true);
				const [error, marks] = await booking_infrastructure_service_calendar.calendarService.getFilterMarks(filter, this.#timezone);
				if (error !== null) {
					throw error;
				}
				const {
					foundDates,
					foundDatesWithCounters
				} = marks;
				if (!booking_infrastructure_service_calendar.calendarService.isLastFilterMarksRequest(filter)) {
					return;
				}
				await Promise.all([booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Filter}/addFilterDates`, foundDates), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Filter}/setFilteredMarks`, foundDates), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/setCounterMarks`, foundDatesWithCounters)]);
			} catch (error) {
				console.error('BookingFeature: loadFilterMarks error', error);
			}
		}
		async loadCounterMarks(dateTs, force = false) {
			try {
				const [error, counterMarks] = await booking_infrastructure_service_calendar.calendarService.getCounterMarks(dateTs, this.#timezone, force);
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/setCounterMarks`, counterMarks);
			} catch (error) {
				console.error('CalendarFeature: loadCounterMarks error', error);
			}
		}
		async loadBookingsDateCount(fields, futureOnly = false) {
			try {
				const filter = futureOnly ? booking_lib_bookingFilter.bookingDateCountFilter.prepareFutureOnlyFilter(fields, true) : booking_lib_bookingFilter.bookingDateCountFilter.prepareUndatedFilter(fields, true);
				const [error, data] = await booking_infrastructure_service_calendar.calendarService.getBookingsDateCount(filter, this.#timezone);
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Filter}/setDatesCount`, data);
			} catch (error) {
				console.error('CalendarFeature: loadBookingDatesCount error', error);
			}
		}
		async loadNextFilterMarks(fields, startDateTs, limitDateTs) {
			const $store = booking_lib_store.bookingStore.get();
			try {
				const filter = booking_lib_bookingFilter.bookingFilter.prepareFilter(fields, true);
				$store.dispatch(`${booking_const.Model.Filter}/setFetchingNextDate`, true);
				const {
					foundDates,
					foundDatesWithCounters
				} = await getNextBookingsDates({
					timezone: this.#timezone,
					filter,
					startDateTs,
					limitDateTs
				});
				await Promise.all([booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Filter}/addFilterDates`, foundDates), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Filter}/setFilteredMarks`, foundDates), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Interface}/setCounterMarks`, foundDatesWithCounters)]);
			} catch (error) {
				console.error('BookingFeature: loadNextFilterMarks error', error);
			} finally {
				$store.dispatch(`${booking_const.Model.Filter}/setFetchingNextDate`, false);
			}
		}
		async getFreeDatesForResource(resourceId, dateTs) {
			try {
				const [error, freeDates] = await booking_infrastructure_service_calendar.calendarService.getFreeDatesForResource({
					resourceId,
					dateTs
				}, this.#occupationContext);
				if (error !== null) {
					throw error;
				}
				return freeDates;
			} catch (error) {
				console.error('CalendarFeature: getFreeDatesForResource error', error);
				return [];
			}
		}
		get #occupationContext() {
			return {
				offset: this.#offset,
				timezone: this.#timezone
			};
		}
		get #offset() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/offset`];
		}
		get #timezone() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/timezone`];
		}
	}
	const calendarFeature = new CalendarFeature();

	exports.calendarFeature = calendarFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Lib);
//# sourceMappingURL=calendar.bundle.js.map
