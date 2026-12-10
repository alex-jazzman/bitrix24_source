/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_date) {
	'use strict';

	const Interval = {
		tomorrow: 'tomorrow',
		today: 'today',
		yesterday: 'yesterday',
		week: 'week',
		year: 'year',
		olderThanYear: 'olderThanYear'
	};

	// camelCase versions of main formats
	// main/install/js/main/date/config.php
	const DateFormat = {
		shortTimeFormat: 'SHORT_TIME_FORMAT',
		longTimeFormat: 'LONG_TIME_FORMAT',
		shortDateFormat: 'SHORT_DATE_FORMAT',
		dayMonthFormat: 'DAY_MONTH_FORMAT',
		longDateFormat: 'LONG_DATE_FORMAT',
		dayOfWeekMonthFormat: 'DAY_OF_WEEK_MONTH_FORMAT',
		shortDayOfWeekMonthFormat: 'SHORT_DAY_OF_WEEK_MONTH_FORMAT',
		shortDayOfWeekShortMonthFormat: 'SHORT_DAY_OF_WEEK_SHORT_MONTH_FORMAT',
		fullDateFormat: 'FULL_DATE_FORMAT',
		dayShortMonthFormat: 'DAY_SHORT_MONTH_FORMAT',
		mediumDateFormat: 'MEDIUM_DATE_FORMAT',
		formatDatetime: 'FORMAT_DATETIME',
		formatDate: 'FORMAT_DATE'
	};
	// string codes for provided format
	// shortTimeFormat: 'H:i'
	const DateCode = {};
	Object.keys(DateFormat).forEach(format => {
		DateCode[format] = main_date.DateTimeFormat.getFormat(DateFormat[format]);
	});
	const DateTemplate = {
		notification: {
			[Interval.today]: `today, ${DateCode.shortTimeFormat}`,
			[Interval.yesterday]: `yesterday, ${DateCode.shortTimeFormat}`,
			[Interval.year]: `${DateCode.dayMonthFormat}, ${DateCode.shortTimeFormat}`,
			[Interval.olderThanYear]: `${DateCode.longDateFormat}, ${DateCode.shortTimeFormat}`
		},
		dateGroup: {
			[Interval.today]: 'today',
			[Interval.yesterday]: 'yesterday',
			[Interval.year]: DateCode.dayOfWeekMonthFormat,
			[Interval.olderThanYear]: DateCode.fullDateFormat
		},
		meeting: {
			[Interval.tomorrow]: `tomorrow, ${DateCode.shortTimeFormat}`,
			[Interval.today]: `today, ${DateCode.shortTimeFormat}`,
			[Interval.yesterday]: `yesterday, ${DateCode.shortTimeFormat}`,
			[Interval.year]: `${DateCode.dayShortMonthFormat}, ${DateCode.shortTimeFormat}`,
			[Interval.olderThanYear]: `${DateCode.mediumDateFormat}, ${DateCode.shortTimeFormat}`
		},
		recent: {
			[Interval.today]: DateCode.shortTimeFormat,
			[Interval.week]: 'D',
			[Interval.year]: DateCode.dayShortMonthFormat,
			[Interval.olderThanYear]: DateCode.mediumDateFormat
		},
		messageReadStatus: {
			[Interval.today]: `today, ${DateCode.shortTimeFormat}`,
			[Interval.yesterday]: `yesterday, ${DateCode.shortTimeFormat}`,
			[Interval.year]: `${DateCode.dayMonthFormat},  ${DateCode.shortTimeFormat}`,
			[Interval.olderThanYear]: `${DateCode.dayMonthFormat} Y, ${DateCode.shortTimeFormat}`
		},
		scheduledMessage: {
			[Interval.tomorrow]: `tomorrow, ${DateCode.shortTimeFormat}`,
			[Interval.today]: `today, ${DateCode.shortTimeFormat}`,
			[Interval.year]: `${DateCode.dayMonthFormat}, ${DateCode.shortTimeFormat}`,
			[Interval.olderThanYear]: `${DateCode.longDateFormat}, ${DateCode.shortTimeFormat}`
		},
		scheduledMessageDay: {
			[Interval.tomorrow]: 'tomorrow',
			[Interval.today]: 'today',
			[Interval.year]: DateCode.dayMonthFormat,
			[Interval.olderThanYear]: DateCode.longDateFormat
		},
		// date part only, the time is appended by DateFormatter.formatReadDate
		messageReadDate: {
			[Interval.today]: 'today',
			[Interval.yesterday]: 'yesterday',
			[Interval.year]: DateCode.dayShortMonthFormat,
			[Interval.olderThanYear]: `${DateCode.dayShortMonthFormat} Y`
		}
	};

	class DateFormatter {
		#date;
		#now;
		#matchingFunctions;
		static formatByCode(date, formatCode) {
			return new DateFormatter(date).formatByCode(formatCode);
		}
		static formatByTemplate(date, template = {}, now = new Date()) {
			return new DateFormatter(date, now).formatByTemplate(template);
		}
		static formatReadDate(date) {
			return main_core.Loc.getMessage('IM_LIB_DATE_FORMATTER_DATE_AT_TIME', {
				'#DATE#': DateFormatter.formatByTemplate(date, DateTemplate.messageReadDate),
				'#TIME#': DateFormatter.formatByCode(date, DateCode.shortTimeFormat)
			});
		}

		// Not a shown format: the day of a moment as 'Y-m-d' in the day boundaries of the browser, the way
		// the server groups history. Assembled by hand because the message list asks for the day of every
		// loaded message on every rebuild, and the platform formatter costs a closure set and a regexp.
		static formatDay(date) {
			const month = String(date.getMonth() + 1).padStart(2, '0');
			const day = String(date.getDate()).padStart(2, '0');
			return `${date.getFullYear()}-${month}-${day}`;
		}
		formatByCode(formatCode) {
			return main_date.DateTimeFormat.format(formatCode, this.#date);
		}
		formatByTemplate(template = {}) {
			const intervals = Object.keys(Interval);
			const matchingInterval = intervals.find(interval => {
				const templateHasInterval = Boolean(template[interval]);
				if (!templateHasInterval) {
					return false;
				}
				const matchingFunction = this.#matchingFunctions[interval];
				const intervalIsMatching = matchingFunction();
				if (!intervalIsMatching) {
					return false;
				}

				// it's a matching code from provided template
				return true;
			});
			if (!matchingInterval) {
				console.error('DateFormatter: no matching intervals were found for', template);
				return '';
			}
			const matchingCode = template[matchingInterval];
			return this.formatByCode(matchingCode);
		}
		constructor(date, now = new Date()) {
			this.#date = date;
			this.#now = now;
			this.#matchingFunctions = {
				[Interval.tomorrow]: () => this.#isTomorrow(),
				[Interval.today]: () => this.#isToday(),
				[Interval.yesterday]: () => this.#isYesterday(),
				[Interval.week]: () => this.#isCurrentWeek(),
				[Interval.year]: () => this.#isCurrentYear(),
				[Interval.olderThanYear]: () => !this.#isCurrentYear()
			};
		}
		#isYesterday() {
			const yesterday = this.#shiftDate(-1);
			return this.#isSame(yesterday);
		}
		#isToday() {
			return this.#isSame(this.#now);
		}
		#isTomorrow() {
			const tomorrow = this.#shiftDate(1);
			return this.#isSame(tomorrow);
		}
		#isCurrentWeek() {
			const currentWeekNumber = Number(main_date.DateTimeFormat.format('W', this.#now));
			const setWeekNumber = Number(main_date.DateTimeFormat.format('W', this.#date));
			const sameYear = this.#isCurrentYear();
			return currentWeekNumber === setWeekNumber && sameYear;
		}
		#isCurrentYear() {
			const currentYear = this.#now.getFullYear();
			const setYear = this.#date.getFullYear();
			return currentYear === setYear;
		}
		#isSame(date) {
			const dateLocale = date.toLocaleDateString();
			const setDateLocale = this.#date.toLocaleDateString();
			return dateLocale === setDateLocale;
		}
		#shiftDate(shift) {
			const date = new Date(this.#now.getTime());
			date.setDate(date.getDate() + shift);
			return date;
		}
	}

	exports.DateCode = DateCode;
	exports.DateFormat = DateFormat;
	exports.DateFormatter = DateFormatter;
	exports.DateTemplate = DateTemplate;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Main);
//# sourceMappingURL=date-formatter.bundle.js.map
