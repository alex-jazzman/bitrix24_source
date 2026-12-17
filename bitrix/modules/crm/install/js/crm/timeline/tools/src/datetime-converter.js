import { Cache, Extension } from 'main.core';
import { DateTimeFormat, Timezone } from 'main.date';

declare type DateTimeFormatOptions = {
	withDayOfWeek?: Boolean,
	withFullMonth?: Boolean,
	delimiter?: string,
};

declare type DateFormatOptions = {
	withFullMonth?: Boolean,
};

function getUserTimezone(): ?string
{
	const cache = new Cache.MemoryCache();

	return cache.remember('crm.timeline.tools.userTimezone', () => {
		return Extension.getSettings('crm.timeline.tools').get('userTimezone');
	});
}

export default class DatetimeConverter
{
	#timeFormat: string;
	#dateFormat: string;
	#shortDateFormat: string;
	#longDateFormat: string;
	#mediumDateFormat: string;
	#datetime: ?Date = null; // date object which absolute time will be the same as if it was in server timezone
	#isFromServerTimestamp: boolean = false;

	/**
	 * @param timestamp Normal UTC timestamp, as it should be
	 */
	static createFromServerTimestamp(timestamp: Number): DatetimeConverter
	{
		const converter = new DatetimeConverter(Timezone.ServerTime.getDate(timestamp));
		converter.#isFromServerTimestamp = true;

		return converter;
	}

	constructor(datetime: Date)
	{
		this.#timeFormat = DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
		this.#dateFormat = DateTimeFormat.getFormat('DAY_MONTH_FORMAT');
		this.#shortDateFormat = DateTimeFormat.getFormat('DAY_SHORT_MONTH_FORMAT');
		this.#longDateFormat = DateTimeFormat.getFormat('LONG_DATE_FORMAT');
		this.#mediumDateFormat = DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT');

		this.#datetime = datetime;
	}

	getValue(): Date
	{
		return this.#datetime;
	}

	/**
	 * Inverse of createFromServerTimestamp(timestamp).toUserTime(): returns the UTC timestamp of a Date
	 * whose wall time is shown in the user timezone (e.g. a date picked in a calendar).
	 */
	static toServerTimestamp(userDate: Date): number
	{
		return (new DatetimeConverter(new Date(userDate.getTime()))).#toServerTimestamp();
	}

	toUserTime(): DatetimeConverter
	{
		const timezone = getUserTimezone();
		if (timezone)
		{
			const delta = this.#getUserTimezoneDelta(this.#datetime, timezone);

			if (delta)
			{
				this.#datetime.setSeconds(this.#datetime.getSeconds() + delta);
			}
		}

		this.#datetime = Timezone.ServerTime.toUserDate(this.#datetime);

		if (timezone && this.#isFromServerTimestamp)
		{
			this.#datetime = this.#compensateBrowserTimezoneShift(this.#datetime);
		}

		return this;
	}

	#toServerTimestamp(): number
	{
		const timezone = getUserTimezone();
		if (!timezone)
		{
			return Timezone.UserTime.toUTCTimestamp(this.#datetime);
		}

		const userDate = new Date(this.#datetime.getTime() + this.#getBrowserTimezoneShift(this.#datetime) * 1000);
		const timestamp = Timezone.UserTime.toUTCTimestamp(userDate);

		// toUserTime() takes the delta on the original timestamp, which is not known yet: estimate it first
		const estimatedDelta = this.#getUserTimezoneDelta(Timezone.ServerTime.getDate(timestamp), timezone);
		const delta = this.#getUserTimezoneDelta(Timezone.ServerTime.getDate(timestamp - estimatedDelta), timezone);

		return timestamp - delta;
	}

	#getUserTimezoneDelta(datetime: Date, timezone: string): number
	{
		return this.#getTimezoneOffset(datetime, timezone) - this.#getTimezoneOffset(new Date(), timezone);
	}

	// ServerTime.getDate() shifts a timestamp with the current browser offset, but the browser renders the date
	// with the offset in effect on that date, so a date on the other side of a DST transition would be shown
	// an hour off. A Date parsed from a server-formatted string already carries the right wall time.
	// The shift is taken on the resulting date, since the compensation itself may cross a DST transition.
	#compensateBrowserTimezoneShift(datetime: Date): Date
	{
		const shift = this.#getBrowserTimezoneShift(datetime);
		if (!shift)
		{
			return datetime;
		}

		const finalShift = this.#getBrowserTimezoneShift(new Date(datetime.getTime() - shift * 1000));

		return new Date(datetime.getTime() - finalShift * 1000);
	}

	#getBrowserTimezoneShift(datetime: Date): number
	{
		return -datetime.getTimezoneOffset() * 60 - Timezone.Offset.BROWSER_TO_UTC;
	}

	toDatetimeString(options: DateTimeFormatOptions = {}): string
	{
		// eslint-disable-next-line no-param-reassign
		options = options || {};

		const now = new Date();
		const withDayOfWeek = Boolean(options.withDayOfWeek);
		const withFullMonth = Boolean(options.withFullMonth ?? true);
		const delimiter = options.delimiter || ' ';

		const showYear = this.#isShowYear();

		return DateTimeFormat.format(
			[
				['today', `today${delimiter}${this.#timeFormat}`],
				['tommorow', `tommorow${delimiter}${this.#timeFormat}`],
				['yesterday', `yesterday${delimiter}${this.#timeFormat}`],
				[
					'',
					(withDayOfWeek ? `D${delimiter}` : '')
					+ this.#getDateFormat(withFullMonth, showYear)
					+ delimiter
					+ this.#timeFormat,
				],
			],
			this.#datetime,
			now,
		).replaceAll('\\', '');
	}

	#getDateFormat(withFullMonth: boolean = false, withYear: boolean = false): string
	{
		if (withYear)
		{
			return withFullMonth ? this.#longDateFormat : this.#mediumDateFormat;
		}

		return withFullMonth ? this.#dateFormat : this.#shortDateFormat;
	}

	toTimeString(now: Date, utc: boolean): string
	{
		return DateTimeFormat.format(this.#timeFormat, this.#datetime, now, utc).replaceAll('\\', '');
	}

	toDateString(options: DateFormatOptions = {}): string
	{
		const withFullMonth = Boolean(options.withFullMonth ?? true);
		const showYear = this.#isShowYear();

		return (
			DateTimeFormat.format(
				[
					['today', 'today'],
					['tommorow', 'tommorow'],
					['yesterday', 'yesterday'],
					['', this.#getDateFormat(withFullMonth, showYear)],
				],
				this.#datetime,
			).replaceAll('\\', '')
		);
	}

	#isShowYear(): boolean
	{
		return this.#datetime.getFullYear() !== (Timezone.UserTime.getDate()).getFullYear();
	}

	// Wall time parts are compared as UTC: parsing them in the browser timezone would add an hour
	// when the two wall times lie on different sides of a browser DST transition.
	#getTimezoneOffset(datetime: Date, timezone: string): number
	{
		const parts = {};
		new Intl.DateTimeFormat('en-US', {
			timeZone: timezone,
			hourCycle: 'h23',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			second: 'numeric',
		}).formatToParts(datetime).forEach(({ type, value }) => {
			parts[type] = Number(value);
		});

		const wallTime = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);

		return (wallTime - Math.floor(datetime.getTime() / 1000) * 1000) / 1000;
	}

	toFormatString(format: string, now: Date, utc: boolean): string
	{
		return DateTimeFormat.format(format, this.#datetime, now, utc).replaceAll('\\', '');
	}

	static getSiteDateFormat(): string
	{
		return DateTimeFormat.getFormat('FORMAT_DATE');
	}

	static getSiteShortTimeFormat(): string
	{
		return DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
	}

	static getSiteDateTimeFormat(useShortTime: boolean = false): string
	{
		return useShortTime
			? `${DatetimeConverter.getSiteDateFormat()} ${DatetimeConverter.getSiteShortTimeFormat()}`
			: DateTimeFormat.getFormat('FORMAT_DATETIME')
		;
	}
}
