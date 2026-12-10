import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { DateCode, DateTemplate, Interval } from './const/const';

import type { DateTemplateType } from './types/date-template-type';

export { DateFormat, DateCode, DateTemplate } from './const/const';

export class DateFormatter
{
	#date: Date;
	#now: Date;
	#matchingFunctions: {[key: $Values<typeof Interval>]: Function};

	static formatByCode(date: Date, formatCode: string): string
	{
		return new DateFormatter(date).formatByCode(formatCode);
	}

	static formatByTemplate(date: Date, template: DateTemplateType = {}, now: Date = new Date()): string
	{
		return new DateFormatter(date, now).formatByTemplate(template);
	}

	static formatReadDate(date: Date): string
	{
		return Loc.getMessage('IM_LIB_DATE_FORMATTER_DATE_AT_TIME', {
			'#DATE#': DateFormatter.formatByTemplate(date, DateTemplate.messageReadDate),
			'#TIME#': DateFormatter.formatByCode(date, DateCode.shortTimeFormat),
		});
	}

	// Not a shown format: the day of a moment as 'Y-m-d' in the day boundaries of the browser, the way
	// the server groups history. Assembled by hand because the message list asks for the day of every
	// loaded message on every rebuild, and the platform formatter costs a closure set and a regexp.
	static formatDay(date: Date): string
	{
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const day = String(date.getDate()).padStart(2, '0');

		return `${date.getFullYear()}-${month}-${day}`;
	}

	formatByCode(formatCode: string): string
	{
		return DateTimeFormat.format(formatCode, this.#date);
	}

	formatByTemplate(template: DateTemplateType = {}): string
	{
		const intervals = Object.keys(Interval);

		const matchingInterval = intervals.find((interval) => {
			const templateHasInterval = Boolean(template[interval]);
			if (!templateHasInterval)
			{
				return false;
			}

			const matchingFunction = this.#matchingFunctions[interval];
			const intervalIsMatching = matchingFunction();

			if (!intervalIsMatching)
			{
				return false;
			}

			// it's a matching code from provided template
			return true;
		});

		if (!matchingInterval)
		{
			console.error('DateFormatter: no matching intervals were found for', template);

			return '';
		}

		const matchingCode = template[matchingInterval];

		return this.formatByCode(matchingCode);
	}

	constructor(date: Date, now: Date = new Date())
	{
		this.#date = date;
		this.#now = now;
		this.#matchingFunctions = {
			[Interval.tomorrow]: () => this.#isTomorrow(),
			[Interval.today]: () => this.#isToday(),
			[Interval.yesterday]: () => this.#isYesterday(),
			[Interval.week]: () => this.#isCurrentWeek(),
			[Interval.year]: () => this.#isCurrentYear(),
			[Interval.olderThanYear]: () => !this.#isCurrentYear(),
		};
	}

	#isYesterday(): boolean
	{
		const yesterday = this.#shiftDate(-1);

		return this.#isSame(yesterday);
	}

	#isToday(): boolean
	{
		return this.#isSame(this.#now);
	}

	#isTomorrow(): boolean
	{
		const tomorrow = this.#shiftDate(1);

		return this.#isSame(tomorrow);
	}

	#isCurrentWeek(): boolean
	{
		const currentWeekNumber = Number(DateTimeFormat.format('W', this.#now));
		const setWeekNumber = Number(DateTimeFormat.format('W', this.#date));
		const sameYear = this.#isCurrentYear();

		return currentWeekNumber === setWeekNumber && sameYear;
	}

	#isCurrentYear(): boolean
	{
		const currentYear = this.#now.getFullYear();
		const setYear = this.#date.getFullYear();

		return currentYear === setYear;
	}

	#isSame(date): boolean
	{
		const dateLocale = date.toLocaleDateString();
		const setDateLocale = this.#date.toLocaleDateString();

		return dateLocale === setDateLocale;
	}

	#shiftDate(shift): Date
	{
		const date = new Date(this.#now.getTime());
		date.setDate(date.getDate() + shift);

		return date;
	}
}
