import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { ReplicationYearlyType } from 'tasks.v2.const';
import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import type { PeriodRuleGenerator } from '../types';
import { getOrdinalWeekDay } from './ordinal-weekday';

export class PeriodRuleYearlyGenerator implements PeriodRuleGenerator
{
	#replicateParams: TaskReplicateParams;

	constructor(replicateParams: TaskReplicateParams)
	{
		this.#replicateParams = replicateParams;
	}

	generateSchedule(time: string): string
	{
		return this.#isAbsolute
			? Loc.getMessage('TASKS_V2_REPLICATION_RULE3_SCH_YEARLY_ABS', {
				'#DATE#': this.#dayMonthLabel,
				'#TIME#': time,
			})
			: Loc.getMessage('TASKS_V2_REPLICATION_RULE3_SCH_YEARLY_REL', {
				'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
				'#MONTH#': this.#monthNominativeLabel,
				'#TIME#': time,
			});
	}

	generateDeadlineRhythm(): string
	{
		return this.#isAbsolute
			? Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_YEARLY_ABS', {
				'#DATE#': this.#dayMonthLabel,
			})
			: Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_YEARLY_REL', {
				'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
				'#MONTH#': this.#monthNominativeLabel,
			});
	}

	get #isAbsolute(): boolean
	{
		return this.#replicateParams.yearlyType === ReplicationYearlyType.Absolute;
	}

	get #dayMonthLabel(): string
	{
		const day = this.#replicateParams.yearlyDayNum || 1;
		const month = this.#replicateParams.yearlyMonth1 || 1;
		const date = new Date(2000, month - 1, day);

		return DateTimeFormat.format(DateTimeFormat.getFormat('DAY_MONTH_FORMAT'), date.getTime() / 1000);
	}

	get #monthNominativeLabel(): string
	{
		const month = this.#replicateParams.yearlyMonth2 || 1;
		const date = new Date(2000, month - 1, 1);

		return DateTimeFormat.format('f', date.getTime() / 1000);
	}

	get #weekDayOrdinal(): string
	{
		return getOrdinalWeekDay(this.#replicateParams.yearlyWeekDayNum || 0, this.#replicateParams.yearlyWeekDay || 1);
	}
}
