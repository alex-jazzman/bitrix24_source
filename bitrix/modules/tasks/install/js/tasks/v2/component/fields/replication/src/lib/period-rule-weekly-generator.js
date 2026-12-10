import { Loc } from 'main.core';

import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import type { PeriodRuleGenerator } from '../types';

export class PeriodRuleWeeklyGenerator implements PeriodRuleGenerator
{
	#replicateParams: TaskReplicateParams;

	constructor(replicateParams: TaskReplicateParams)
	{
		this.#replicateParams = replicateParams;
	}

	generateSchedule(time: string): string
	{
		return Loc.getMessagePlural(
			'TASKS_V2_REPLICATION_RULE3_SCH_WEEKLY',
			this.#everyWeek,
			{
				'#NUMBER#': this.#everyWeek,
				'#WEEKDAYS#': this.#weekDaysLabel,
				'#TIME#': time,
			},
		);
	}

	generateDeadlineRhythm(): string
	{
		return Loc.getMessagePlural(
			'TASKS_V2_REPLICATION_RULE3_DL_WEEKLY',
			this.#everyWeek,
			{
				'#NUMBER#': this.#everyWeek,
				'#WEEKDAYS#': this.#weekDaysLabel,
			},
		);
	}

	get #everyWeek(): number
	{
		return this.#replicateParams.everyWeek || 1;
	}

	get #weekDaysLabel(): string
	{
		return this.#weekDays.length === 7
			? Loc.getMessage('TASKS_V2_REPLICATION_WEEKLY_EVERYDAY')
			: this.#weekDays.map((wd) => Loc.getMessage(`TASKS_V2_REPLICATION_WD_${wd}`)).join(', ');
	}

	get #weekDays(): number[]
	{
		const weekDays = this.#replicateParams.weekDays;

		return [...(weekDays?.length > 0 ? weekDays : [1])].sort();
	}
}
