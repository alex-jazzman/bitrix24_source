import {Loc, Tag} from 'main.core';

import {Stats} from './stats';
import {Date as HeaderDate} from '../header/date';
import {initMouseHint} from '../header/hint';
import {Culture} from '../../../utility/culture';

export class CompletedStats extends Stats
{
	render(): HTMLElement
	{
		const percentage = this.statsCalculator.calculatePercentage(
			this.getStoryPoints(),
			this.getCompletedStoryPoints()
		);

		const completedDate = this.getCompletedDate(this.getEndDate());

		const label = Loc.getMessage('TASKS_SCRUM_SPRINT_STATS_COMPLETED_LABEL')
			.replace('#percent#', percentage)
			.replace('#date#', completedDate)
		;

		const period = HeaderDate.getFormattedTitleDatePeriod(this.sprint);

		this.node = Tag.render`
			<div data-hint="${period}" data-hint-no-icon data-hint-interactivity>
				${label}
			</div>
		`;

		initMouseHint(this.node);

		return this.node;
	}

	getCompletedDate(endDate: number): string
	{
		return BX.date.format(Culture.getInstance().getLongDateFormat(), endDate);
	};
}
