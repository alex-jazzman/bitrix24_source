import {Loc, Tag, Type} from 'main.core';

import {Stats} from './stats';
import {Date as HeaderDate} from '../header/date';
import {initMouseHint} from '../header/hint';

export class ActiveStats extends Stats
{
	render(): HTMLElement
	{
		const remainingDays = this.getRemainingDays(this.getEndDate());
		const percentage = this.statsCalculator.calculatePercentage(
			this.getStoryPoints(),
			this.getCompletedStoryPoints()
		);

		let label = '';
		if (Type.isInteger(remainingDays) && remainingDays <= 1)
		{
			label = Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_ACTIVE_LAST_LABEL')
				.replace('#percent#', percentage)
			;
		}
		else
		{
			label = Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_ACTIVE_LABEL')
				.replace('#days#', remainingDays)
				.replace('#percent#', percentage)
			;
		}

		const period = HeaderDate.getFormattedTitleDatePeriod(this.sprint);

		this.node = Tag.render`
			<div data-hint="${period}" data-hint-no-icon data-hint-interactivity>
				${label}
			</div>
		`;

		initMouseHint(this.node);

		return this.node;
	}

	getRemainingDays(endDate: number): string|number
	{
		const dateWithWeekendOffset = new Date();
		dateWithWeekendOffset.setSeconds(dateWithWeekendOffset.getSeconds() + this.weekendDaysTime);
		dateWithWeekendOffset.setHours(0, 0, 0, 0);

		const dateEnd = new Date(endDate * 1000);

		const msPerMinute = 60 * 1000;
		const msPerHour = msPerMinute * 60;
		const msPerDay = msPerHour * 24;

		const daysRemaining = Math.round((dateEnd - dateWithWeekendOffset) / msPerDay);

		if (daysRemaining <= 1)
		{
			return daysRemaining;
		}
		else
		{
			return BX.date.format('ddiff', dateWithWeekendOffset, dateEnd);
		}
	};
}
