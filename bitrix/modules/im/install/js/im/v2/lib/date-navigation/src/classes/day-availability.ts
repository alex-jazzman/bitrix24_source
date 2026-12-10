import { type CalendarDay } from 'im.v2.provider.service.date-navigation';

type Page = {
	from: CalendarDay,
	to: CalendarDay,
};

// Which days of one opened calendar can be picked. A page joins it when it is asked about, so until
// the answer lands the whole page is off: days are lit up, never taken away in front of the user.
export class DayAvailability
{
	#pages: Page[] = [];
	#daysWithMessages: Set<CalendarDay> = new Set();

	addPage(from: CalendarDay, to: CalendarDay): void
	{
		this.#pages.push({ from, to });
	}

	removePage(from: CalendarDay): void
	{
		this.#pages = this.#pages.filter((page: Page): boolean => page.from !== from);
	}

	addDaysWithMessages(days: CalendarDay[]): void
	{
		days.forEach((day: CalendarDay) => this.#daysWithMessages.add(day));
	}

	// A day nobody asked about is pickable, and so is a day of a page that left after a refusal.
	isDisabled(day: CalendarDay): boolean
	{
		return this.#isInsideAPage(day) && !this.#daysWithMessages.has(day);
	}

	// 'YYYY-MM-DD' days compare as strings, so a page is its two bounds and nothing else.
	#isInsideAPage(day: CalendarDay): boolean
	{
		return this.#pages.some((page: Page): boolean => day >= page.from && day <= page.to);
	}
}
