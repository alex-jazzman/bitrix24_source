import { Loc } from 'main.core';
import { DateTimeFormat, DurationFormat } from 'main.date';

import { OffsetDayType, RegularityType, ReplicationPeriod, ReplicationRepeatTill } from 'tasks.v2.const';
import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import { PeriodRuleDailyGenerator } from './period-rule-daily-generator';
import { PeriodRuleWeeklyGenerator } from './period-rule-weekly-generator';
import { PeriodRuleMonthlyGenerator } from './period-rule-monthly-generator';
import { PeriodRuleYearlyGenerator } from './period-rule-yearly-generator';
import { formatDeadlineOffset } from './deadline-offset-label';
import { TimeStringConverter, DateStringConverter, calendar } from 'tasks.v2.lib.calendar';
import { getEffectiveDeadlineOffset } from 'tasks.v2.lib.deadline-offset';
import type { PeriodRuleGenerator } from '../types';

type RegularityTypeValue = $Values<typeof RegularityType>;

const SECONDS_IN_DAY = 24 * 60 * 60;

export class ReplicateRuleGenerator
{
	#replicateParams: TaskReplicateParams;
	#regularityType: RegularityTypeValue;
	#periodRuleGenerator: PeriodRuleGenerator;

	constructor(replicateParams: TaskReplicateParams, regularityType: RegularityTypeValue = RegularityType.Schedule)
	{
		this.#replicateParams = replicateParams;
		this.#regularityType = regularityType ?? RegularityType.Schedule;
		this.#setPeriodRuleGenerator(replicateParams.period);
	}

	#setPeriodRuleGenerator(period: $Values<typeof ReplicationPeriod>): void
	{
		switch (period)
		{
			case ReplicationPeriod.Weekly:
			{
				this.#periodRuleGenerator = new PeriodRuleWeeklyGenerator(this.#replicateParams);

				break;
			}

			case ReplicationPeriod.Monthly:
			{
				this.#periodRuleGenerator = new PeriodRuleMonthlyGenerator(this.#replicateParams);

				break;
			}

			case ReplicationPeriod.Yearly:
			{
				this.#periodRuleGenerator = new PeriodRuleYearlyGenerator(this.#replicateParams);

				break;
			}

			default:
			{
				this.#periodRuleGenerator = new PeriodRuleDailyGenerator(this.#replicateParams);
			}
		}
	}

	generate(): string
	{
		if (this.#isLegacyMonthInterval)
		{
			return this.#generateLegacyMonthInterval();
		}

		switch (this.#regularityType)
		{
			case RegularityType.Deadline:
				return this.#joinStatements([
					this.#periodRuleGenerator.generateDeadlineRhythm(),
					this.#getCreateDeadlineRule(),
					this.#getEndRule(),
				]);

			case RegularityType.AfterCompletion:
				return this.#joinStatements([
					this.#getCreateAfterRule(),
					this.#getEndRule(),
				]);

			default:
				return this.#joinStatements([
					this.#periodRuleGenerator.generateSchedule(this.#time),
					this.#getEndRule(),
				]);
		}
	}

	/**
	 * Label of the section grid deadline column - the deadline of the task itself, not the rhythm
	 * of the period: for `Schedule`/`AfterCompletion` it is the offset from the creation
	 * (`deadlineOffset`), for `Deadline` the `createOffset` one, because there the deadline falls
	 * on the rhythm date and the task is created exactly that many days earlier. The rhythm stays
	 * in the repeat condition column.
	 * Does not throw on incomplete `cadenceParams` - same as `generate()`.
	 *
	 * @param {boolean} matchesWorkTime "skip weekends": the deadline is stored in work time, so
	 *   N days/hours are counted by the working day - as in the repeat sheet.
	 */
	generateDeadlineColumn(matchesWorkTime: boolean = false): string
	{
		switch (this.#regularityType)
		{
			case RegularityType.Deadline:
				return formatDeadlineOffset(this.#deadlineCreateOffset);

			case RegularityType.AfterCompletion:
			case RegularityType.Schedule:
			{
				const dayMs = matchesWorkTime ? calendar.workdayDuration : undefined;

				return formatDeadlineOffset(getEffectiveDeadlineOffset(this.#replicateParams), dayMs);
			}

			default:
				return '';
		}
	}

	// A task with the deadline regularity is created `createOffset` days before its deadline
	// ({@see \Bitrix\Tasks\Replication\Template\Time\Service\DeadlineCreationTimeService}), so the
	// deadline comes that same offset after the creation. An empty offset is read by the server as
	// zero - "create on the deadline day", which means the deadline on the creation day.
	get #deadlineCreateOffset(): number
	{
		return (this.#replicateParams.createOffset ?? 0) * SECONDS_IN_DAY;
	}

	#joinStatements(statements: string[]): string
	{
		return statements.filter(Boolean).join('. ');
	}

	#getCreateDeadlineRule(): string
	{
		const offset = this.#replicateParams.createOffset;

		if (!offset || offset <= 0)
		{
			return Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_CREATE_SAME', {
				'#TIME#': this.#time,
			});
		}

		return Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_CREATE', {
			'#DURATION#': this.#formatDurationDays(offset),
			'#TIME#': this.#time,
		});
	}

	#getCreateAfterRule(): string
	{
		const delay = this.#replicateParams.completionDelay;

		if (!delay || delay <= 0)
		{
			return Loc.getMessage('TASKS_V2_REPLICATION_RULE3_AF_IMMEDIATE', {
				'#TIME#': this.#time,
			});
		}

		return Loc.getMessage('TASKS_V2_REPLICATION_RULE3_AF', {
			'#DURATION#': this.#formatDurationDays(delay),
			'#TIME#': this.#time,
		});
	}

	#getEndRule(): string
	{
		const repeatTill = this.#replicateParams.repeatTill;

		if (repeatTill === ReplicationRepeatTill.Times)
		{
			const times = this.#replicateParams.times;

			return Loc.getMessagePlural(
				'TASKS_V2_REPLICATION_RULE3_END_TIMES',
				times,
				{
					'#COUNT#': times,
				},
			);
		}

		if (repeatTill === ReplicationRepeatTill.Date && this.#replicateParams.endTs)
		{
			return Loc.getMessage(
				'TASKS_V2_REPLICATION_RULE3_END_DATE',
				{
					'#DATE#': DateTimeFormat.format(DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), new Date(this.#replicateParams.endTs)),
				},
			);
		}

		return '';
	}

	#formatDurationDays(days: number): string
	{
		return new DurationFormat(days * DurationFormat.getUnitDurations().d).format({ format: 'd', style: 'long' });
	}

	get #time(): string
	{
		return TimeStringConverter.format(this.#startTs);
	}

	// The card supplies a ready browser TS (mapReplicateParamsToModel), while section grid rows carry
	// only the server startDate + time: without the same conversion format(undefined) gives NaN.
	get #startTs(): number
	{
		const { startTs, startDate, time } = this.#replicateParams;

		return startTs ?? DateStringConverter.convertServerDateToTs(
			DateStringConverter.parseServerDate(startDate),
			TimeStringConverter.parseServerTime(time),
		);
	}

	// --- Legacy template-only daily month-interval path -----------------------
	// This regularity is set only for templates (replication-settings-day.js) and
	// is not part of the phrase redesign. Reproduce today's join-based output so
	// the behaviour does not regress pending product cleanup. It only affects the
	// schedule/deadline rhythm; after-completion never uses the period rhythm.
	get #isLegacyMonthInterval(): boolean
	{
		return this.#replicateParams.period === ReplicationPeriod.Daily
			&& this.#regularityType !== RegularityType.AfterCompletion
			&& this.#replicateParams.dailyMonthInterval > 0;
	}

	#generateLegacyMonthInterval(): string
	{
		const rhythm = this.#periodRuleGenerator.generateLegacyMonthInterval?.() ?? '';

		if (this.#regularityType === RegularityType.Deadline)
		{
			const head = [
				Loc.getMessage('TASKS_V2_REPLICATION_RULE_DEADLINE', {
					'#RHYTHM#': this.#lowerFirst(rhythm),
				}),
				this.#getLegacyCreateOffsetRule(),
			].filter(Boolean).join(', ');

			return [head, this.#getLegacyStartTimeRule(), this.#getLegacyEndRule()].filter(Boolean).join(' ');
		}

		return [rhythm, this.#getLegacyStartTimeRule(), this.#getLegacyEndRule()].filter(Boolean).join(' ');
	}

	#getLegacyCreateOffsetRule(): string
	{
		const offset = this.#replicateParams.createOffset;

		if (!offset || offset <= 0)
		{
			return Loc.getMessage('TASKS_V2_REPLICATION_RULE_CREATE_SAME_DAY');
		}

		const phraseCode = this.#replicateParams.offsetDayType === OffsetDayType.Workday
			? 'TASKS_V2_REPLICATION_RULE_CREATE_BEFORE_WORKDAY'
			: 'TASKS_V2_REPLICATION_RULE_CREATE_BEFORE_CALENDAR';

		return Loc.getMessagePlural(phraseCode, offset, { '#COUNT#': offset });
	}

	#getLegacyStartTimeRule(): string
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_START_TIME', {
			'#TIME#': this.#time,
		});
	}

	#getLegacyEndRule(): string
	{
		const repeatTill = this.#replicateParams.repeatTill;

		if (repeatTill === ReplicationRepeatTill.Times)
		{
			const times = this.#replicateParams.times;

			return Loc.getMessagePlural(
				'TASKS_V2_REPLICATION_END_AFTER_REPETITIONS',
				times,
				{
					'#COUNT#': times,
				},
			);
		}

		if (repeatTill === ReplicationRepeatTill.Date && this.#replicateParams.endTs)
		{
			return Loc.getMessage(
				'TASKS_V2_REPLICATION_END_DATE',
				{
					'#DATE#': DateTimeFormat.format(DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), new Date(this.#replicateParams.endTs)),
				},
			);
		}

		return '';
	}

	#lowerFirst(value: string): string
	{
		return value ? value.charAt(0).toLowerCase() + value.slice(1) : value;
	}
}
