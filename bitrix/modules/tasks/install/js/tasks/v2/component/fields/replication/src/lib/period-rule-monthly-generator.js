import { Loc } from 'main.core';
import { ReplicationMonthlyType } from 'tasks.v2.const';
import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import type { PeriodRuleGenerator } from '../types';
import { getOrdinalWeekDay } from './ordinal-weekday';

export class PeriodRuleMonthlyGenerator implements PeriodRuleGenerator
{
	#replicateParams: TaskReplicateParams;

	constructor(replicateParams: TaskReplicateParams)
	{
		this.#replicateParams = replicateParams;
	}

	generateSchedule(time: string): string
	{
		return this.#isAbsolute
			? Loc.getMessagePlural(
				'TASKS_V2_REPLICATION_RULE3_SCH_MONTHLY_ABS',
				this.#monthNum1,
				{
					'#NUMBER#': this.#monthNum1,
					'#DAY#': this.#replicateParams.monthlyDayNum,
					'#TIME#': time,
				},
			)
			: Loc.getMessagePlural(
				'TASKS_V2_REPLICATION_RULE3_SCH_MONTHLY_REL',
				this.#monthNum2,
				{
					'#NUMBER#': this.#monthNum2,
					'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
					'#TIME#': time,
				},
			);
	}

	generateDeadlineRhythm(): string
	{
		return this.#isAbsolute
			? Loc.getMessagePlural(
				'TASKS_V2_REPLICATION_RULE3_DL_MONTHLY_ABS',
				this.#monthNum1,
				{
					'#NUMBER#': this.#monthNum1,
					'#DAY#': this.#replicateParams.monthlyDayNum,
				},
			)
			: Loc.getMessagePlural(
				'TASKS_V2_REPLICATION_RULE3_DL_MONTHLY_REL',
				this.#monthNum2,
				{
					'#NUMBER#': this.#monthNum2,
					'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
				},
			);
	}

	get #isAbsolute(): boolean
	{
		return this.#replicateParams.monthlyType === ReplicationMonthlyType.Absolute;
	}

	get #monthNum1(): number
	{
		return this.#replicateParams.monthlyMonthNum1 || 1;
	}

	get #monthNum2(): number
	{
		return this.#replicateParams.monthlyMonthNum2 || 1;
	}

	get #weekDayOrdinal(): string
	{
		return getOrdinalWeekDay(this.#replicateParams.monthlyWeekDayNum, this.#replicateParams.monthlyWeekDay + 1);
	}
}
