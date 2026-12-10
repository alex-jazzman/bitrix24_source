import { DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';

export type DateGroup = { id: number, title: string };

export class DateManager
{
	cachedDateGroups: { [day: string]: string } = {};

	getDateTitle(date: Date): string
	{
		const day = DateFormatter.formatDay(date);

		if (this.cachedDateGroups[day])
		{
			return this.cachedDateGroups[day];
		}

		this.cachedDateGroups[day] = DateFormatter.formatByTemplate(date, DateTemplate.dateGroup);

		return this.cachedDateGroups[day];
	}
}
