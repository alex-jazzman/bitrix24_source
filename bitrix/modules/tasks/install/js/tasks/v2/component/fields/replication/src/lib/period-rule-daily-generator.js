import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import type { PeriodRuleGenerator } from '../types';

export class PeriodRuleDailyGenerator implements PeriodRuleGenerator
{
	#replicateParams: TaskReplicateParams;

	constructor(replicateParams: TaskReplicateParams)
	{
		this.#replicateParams = replicateParams;
	}

	generateSchedule(time: string): string
	{
		return Loc.getMessagePlural(
			'TASKS_V2_REPLICATION_RULE3_SCH_DAILY',
			this.#everyDay,
			{
				'#NUMBER#': this.#everyDay,
				'#TIME#': time,
			},
		);
	}

	generateDeadlineRhythm(): string
	{
		return Loc.getMessagePlural(
			'TASKS_V2_REPLICATION_RULE3_DL_DAILY',
			this.#everyDay,
			{
				'#NUMBER#': this.#everyDay,
			},
		);
	}

	// Legacy template-only month-interval rule (MONTHLY_2 phrase). The phrase
	// redesign does not cover it; preserved pending product cleanup.
	generateLegacyMonthInterval(): string
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_MONTHLY_2', {
			'#DAY_NUMBER#': DateTimeFormat.format('ddiff', 0, this.#everyDay * 60 * 60 * 24, true),
			'#WEEKDAY_NAME#': '',
			'#NUMBER#': ` ${this.#replicateParams.dailyMonthInterval + 1}`,
		});
	}

	get #everyDay(): number
	{
		return this.#replicateParams.everyDay || 1;
	}
}
