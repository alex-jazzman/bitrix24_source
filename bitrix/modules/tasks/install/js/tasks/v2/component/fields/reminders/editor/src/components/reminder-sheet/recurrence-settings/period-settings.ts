import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Text2Xs, TextMd } from 'ui.system.typography.vue';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { defineComponent, type PropType } from 'ui.vue3';

import { UiRadio } from 'tasks.v2.component.elements.radio';
import { UiSelect } from 'tasks.v2.component.elements.select';
import {
	ReplicationMonthlyType,
	ReplicationWeekDayIndex,
	ReplicationWeekDayNum,
} from 'tasks.v2.const';
import { calendar } from 'tasks.v2.lib.calendar';
import {
	type ReminderRecurrence,
	type ReminderRecurrenceFrequency,
} from 'tasks.v2.model.reminders';

import './period-settings.css';

type ReminderWeekDay = ReminderRecurrence['weekDays'][number];
type CalendarWeekDay = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

type SelectItem<T extends string | number> = {
	id: T,
	title: string,
	disabled?: boolean | null,
};

type WeekDayItem = {
	label: string,
	value: ReminderWeekDay,
};

type PeriodSettingsSetup = {
	ChipDesign: typeof ChipDesign,
	ChipSize: typeof ChipSize,
	InputDesign: typeof InputDesign,
	InputSize: typeof InputSize,
	ReplicationMonthlyType: typeof ReplicationMonthlyType,
};

type PeriodSettingsData = {
	prevMonthDay: number,
};

const frequencies: ReminderRecurrenceFrequency[] = ['daily', 'weekly', 'monthly'];
const week: CalendarWeekDay[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekValues: Record<CalendarWeekDay, ReminderWeekDay> = {
	Mon: 'mon',
	Tue: 'tue',
	Wed: 'wed',
	Thu: 'thu',
	Fri: 'fri',
	Sat: 'sat',
	Sun: 'sun',
};
const orderedWeekValues: ReminderWeekDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const monthlyWeekValues: Record<CalendarWeekDay, number> = {
	Mon: ReplicationWeekDayIndex.Monday,
	Tue: ReplicationWeekDayIndex.Tuesday,
	Wed: ReplicationWeekDayIndex.Wednesday,
	Thu: ReplicationWeekDayIndex.Thursday,
	Fri: ReplicationWeekDayIndex.Friday,
	Sat: ReplicationWeekDayIndex.Saturday,
	Sun: ReplicationWeekDayIndex.Sunday,
};
const weekStartIndices: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// @vue/component
export const PeriodSettings = defineComponent({
	name: 'TasksReminderPeriodSettings',
	components: {
		BInput,
		Chip,
		RichLoc,
		Text2Xs,
		TextMd,
		UiRadio,
		UiSelect,
	},
	props: {
		modelValue: {
			type: Object as PropType<ReminderRecurrence>,
			required: true,
		},
		error: {
			type: String,
			default: '',
		},
	},
	emits: ['update:modelValue'],
	setup(): PeriodSettingsSetup
	{
		return {
			ChipDesign,
			ChipSize,
			InputDesign,
			InputSize,
			ReplicationMonthlyType,
		};
	},
	data(): PeriodSettingsData
	{
		return {
			prevMonthDay: 1,
		};
	},
	computed: {
		title(): string
		{
			return this.loc('TASKS_V2_REMINDERS_RECURRENCE_REPEAT');
		},
		periodLabel(): string
		{
			return this.loc('TASKS_V2_REMINDERS_RECURRENCE_PERIOD_LABEL');
		},
		frequencyItems(): SelectItem<ReminderRecurrenceFrequency>[]
		{
			return frequencies.map((frequency: ReminderRecurrenceFrequency) => ({
				id: frequency,
				title: Loc.getMessagePlural(
					`TASKS_V2_REMINDERS_RECURRENCE_FREQUENCY_${frequency.toUpperCase()}`,
					this.modelValue.interval,
				) ?? '',
			}));
		},
		frequencyItem(): SelectItem<ReminderRecurrenceFrequency>
		{
			return this.frequencyItems.find(({ id }) => id === this.modelValue.frequency) ?? this.frequencyItems[0];
		},
		frequencyMenuOptions(): { width: number }
		{
			return {
				width: 160,
			};
		},
		weekDays(): WeekDayItem[]
		{
			return this.orderedWeek.map((day: CalendarWeekDay) => ({
				label: DateTimeFormat.format('D', getNearestWeekDayDate(day)).toLocaleLowerCase(),
				value: weekValues[day],
			}));
		},
		orderedWeek(): CalendarWeekDay[]
		{
			const weekStartIndex = weekStartIndices[calendar.weekStart] ?? 0;

			return [week.slice(weekStartIndex), week.slice(0, weekStartIndex)].flat(1);
		},
		monthlyType(): number
		{
			return this.modelValue.monthlyType ?? ReplicationMonthlyType.Absolute;
		},
		monthDay(): number
		{
			return this.modelValue.monthDay ?? this.getStartDate().getUTCDate();
		},
		monthlyWeekDayNumberLocaleAlt(): string
		{
			if (this.monthlyWeekDay === ReplicationWeekDayIndex.Sunday)
			{
				return '_ALT_1';
			}

			if (
				this.monthlyWeekDay === ReplicationWeekDayIndex.Wednesday
				|| this.monthlyWeekDay === ReplicationWeekDayIndex.Friday
				|| this.monthlyWeekDay === ReplicationWeekDayIndex.Saturday
			)
			{
				return '_ALT_0';
			}

			return '';
		},
		monthlyWeekDayNumberItems(): SelectItem<number>[]
		{
			const suffix = this.monthlyWeekDayNumberLocaleAlt;

			return [
				{
					id: ReplicationWeekDayNum.First,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_FIRST${suffix}`),
				},
				{
					id: ReplicationWeekDayNum.Second,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_SECOND${suffix}`),
				},
				{
					id: ReplicationWeekDayNum.Third,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_THIRD${suffix}`),
				},
				{
					id: ReplicationWeekDayNum.Fourth,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_FOURTH${suffix}`),
				},
				{
					id: ReplicationWeekDayNum.Last,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_LAST${suffix}`),
				},
			];
		},
		monthlyWeekDayNumberItem(): SelectItem<number>
		{
			return this.monthlyWeekDayNumberItems.find(({ id }) => id === this.monthlyWeekDayNum)
				?? this.monthlyWeekDayNumberItems[0];
		},
		monthlyWeekDayItems(): SelectItem<number>[]
		{
			return this.orderedWeek.map((day: CalendarWeekDay) => ({
				id: monthlyWeekValues[day],
				title: DateTimeFormat.format('l', getNearestWeekDayDate(day)),
			}));
		},
		monthlyWeekDayItem(): SelectItem<number>
		{
			return this.monthlyWeekDayItems.find(({ id }) => id === this.monthlyWeekDay)
				?? this.monthlyWeekDayItems[0];
		},
		monthlyWeekDayNum(): number
		{
			return this.modelValue.monthlyWeekDayNum ?? ReplicationWeekDayNum.First;
		},
		monthlyWeekDay(): number
		{
			return this.modelValue.monthlyWeekDay ?? ReplicationWeekDayIndex.Monday;
		},
		monthlyAbsoluteAriaLabel(): string
		{
			return this.loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_DAY')
				.replace('[day/]', String(this.monthDay));
		},
		monthlyRelativeAriaLabel(): string
		{
			return `${this.monthlyWeekDayNumberItem.title} ${this.monthlyWeekDayItem.title}`;
		},
	},
	mounted(): void
	{
		this.prevMonthDay = this.monthDay;
	},
	methods: {
		update(fields: Partial<ReminderRecurrence>): void
		{
			this.$emit('update:modelValue', { ...this.modelValue, ...fields });
		},
		// A value out of range stays in the draft: the form names it at the field instead of silently
		// replacing what has been typed.
		updateInterval(value: string): void
		{
			this.update({ interval: parseInt(value.replaceAll(/\D/g, ''), 10) || 0 });
		},
		updateMonthDay(value: string): void
		{
			let monthDay = parseInt(value.replaceAll(/\D/g, ''), 10) || 0;
			if (!Number.isInteger(monthDay) || monthDay < 1 || monthDay > 31)
			{
				monthDay = this.prevMonthDay;
			}
			this.prevMonthDay = monthDay;
			this.update({ monthDay });
		},
		selectMonthlyType(monthlyType: number): void
		{
			if (monthlyType === ReplicationMonthlyType.Absolute)
			{
				this.update({
					monthlyType,
					monthDay: this.monthDay,
					monthlyWeekDayNum: null,
					monthlyWeekDay: null,
				});

				return;
			}

			this.update({
				monthlyType,
				monthDay: null,
				monthlyWeekDayNum: this.monthlyWeekDayNum,
				monthlyWeekDay: this.monthlyWeekDay,
			});
		},
		selectMonthlyTypeFromRow(event: MouseEvent, monthlyType: number): void
		{
			const target = event.target instanceof Element ? event.target : null;
			if (target?.closest?.('[data-reminder-row-radio]'))
			{
				return;
			}

			const isControlClick = Boolean(target?.closest?.('[data-reminder-row-control]'));
			if (isControlClick && this.monthlyType === monthlyType)
			{
				return;
			}

			this.selectMonthlyType(monthlyType);
		},
		selectMonthlyWeekDayNumber(item: SelectItem<number>): void
		{
			this.update({ monthlyWeekDayNum: item.id });
		},
		selectMonthlyWeekDay(item: SelectItem<number>): void
		{
			this.update({ monthlyWeekDay: item.id });
		},
		toggleWeekDay(day: ReminderWeekDay): void
		{
			const weekDays = this.modelValue.weekDays.includes(day)
				? this.modelValue.weekDays.filter((value: ReminderWeekDay) => value !== day)
				: [...this.modelValue.weekDays, day].sort(
					(first: ReminderWeekDay, second: ReminderWeekDay) => (
						orderedWeekValues.indexOf(first) - orderedWeekValues.indexOf(second)
					),
				);

			this.update({ weekDays });
		},
		defaultWeekDays(): ReminderWeekDay[]
		{
			const day = week[this.getStartDate().getUTCDay()];

			return [weekValues[day]];
		},
		selectFrequency(item: SelectItem<ReminderRecurrenceFrequency>): void
		{
			const frequency = item.id;
			const isMonthly = frequency === 'monthly';
			const monthlyType = this.modelValue.monthlyType ?? ReplicationMonthlyType.Absolute;
			this.update({
				frequency,
				weekDays: frequency === 'weekly' ? this.defaultWeekDays() : [],
				monthlyType: isMonthly ? monthlyType : null,
				monthDay: isMonthly && monthlyType === ReplicationMonthlyType.Absolute
					? (this.modelValue.monthDay ?? this.getStartDate().getUTCDate())
					: null,
				monthlyWeekDayNum: isMonthly && monthlyType === ReplicationMonthlyType.Relative
					? this.monthlyWeekDayNum
					: null,
				monthlyWeekDay: isMonthly && monthlyType === ReplicationMonthlyType.Relative
					? this.monthlyWeekDay
					: null,
			});
		},
		getStartDate(): Date
		{
			return new Date(`${this.modelValue.startDate}T00:00:00Z`);
		},
	},
	template: `
		<div
			class="tasks-field-reminder-period-settings"
			data-testid="tasks-reminders-field-period"
		>
			<div class="tasks-field-reminder-repeat-select">
				<TextMd tag="div" className="tasks-field-reminder-secondary">
					{{ periodLabel }}
				</TextMd>
				<div class="tasks-field-reminder-interval">
					<BInput
						:modelValue="String(modelValue.interval)"
						:size="InputSize.Md"
						:design="InputDesign.Grey"
						:ariaLabel="periodLabel"
						data-testid="tasks-reminders-field-interval"
						@update:modelValue="updateInterval"
					/>
				</div>
				<div class="tasks-field-reminder-period-select">
					<UiSelect
						:item="frequencyItem"
						:items="frequencyItems"
						:size="InputSize.Md"
						:menuOptions="frequencyMenuOptions"
						:ariaLabel="periodLabel"
						data-testid="tasks-reminders-field-frequency"
						@update:item="selectFrequency"
					/>
				</div>
			</div>
			<div
				v-if="error"
				class="tasks-field-reminder-error"
				role="alert"
				data-testid="tasks-reminders-period-error"
			>
				{{ error }}
			</div>
			<div
				v-if="modelValue.frequency === 'weekly'"
				class="tasks-field-reminder-week"
				role="group"
				:aria-label="loc('TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAYS')"
				data-testid="tasks-reminders-field-week-days"
			>
				<Text2Xs tag="div" className="tasks-field-reminder-week-title">
					{{ loc('TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAYS') }}
				</Text2Xs>
				<div class="tasks-field-reminder-weekdays">
					<Chip
						v-for="day in weekDays"
						:key="day.value"
						class="tasks-field-reminder-weekday-chip"
						:text="day.label"
						:size="ChipSize.Md"
						:design="modelValue.weekDays.includes(day.value)
							? ChipDesign.Filled
							: ChipDesign.Outline"
						rounded
						role="checkbox"
						:aria-checked="modelValue.weekDays.includes(day.value)"
						:data-testid="'tasks-reminders-week-day-' + day.value"
						@click="toggleWeekDay(day.value)"
						@keydown.space.prevent="toggleWeekDay(day.value)"
					/>
				</div>
			</div>
			<div
				v-if="modelValue.frequency === 'monthly'"
				class="tasks-field-reminder-month"
				role="group"
				:aria-label="loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_DAY_ARIA_LABEL')"
				data-testid="tasks-reminders-field-month-day"
			>
				<div
					class="tasks-field-reminder-action-row --selectable"
					:class="{ '--active': monthlyType === ReplicationMonthlyType.Absolute }"
					data-testid="tasks-reminders-monthly-type-absolute"
					@click="selectMonthlyTypeFromRow($event, ReplicationMonthlyType.Absolute)"
				>
					<UiRadio
						:modelValue="monthlyType"
						:value="ReplicationMonthlyType.Absolute"
						inputName="tasks-field-reminder-monthly-type"
						:ariaLabel="monthlyAbsoluteAriaLabel"
						data-reminder-row-radio
						@update:modelValue="selectMonthlyType"
					/>
					<RichLoc
						class="tasks-field-reminder-row"
						:text="loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_DAY')"
						placeholder="[day/]"
					>
						<template #day>
							<BInput
								:modelValue="String(monthDay)"
								:size="InputSize.Md"
								:design="monthlyType === ReplicationMonthlyType.Absolute
									? InputDesign.Grey
									: InputDesign.Disabled"
								:disabled="monthlyType !== ReplicationMonthlyType.Absolute"
								stretched
								:ariaLabel="monthlyAbsoluteAriaLabel"
								data-testid="tasks-reminders-field-month-day-value"
								data-reminder-row-control
								class="tasks-field-reminder-row-number"
								@update:modelValue="updateMonthDay"
							/>
						</template>
					</RichLoc>
				</div>
				<div
					class="tasks-field-reminder-action-row --selectable"
					:class="{ '--active': monthlyType === ReplicationMonthlyType.Relative }"
					data-testid="tasks-reminders-monthly-type-relative"
					@click="selectMonthlyTypeFromRow($event, ReplicationMonthlyType.Relative)"
				>
					<UiRadio
						:modelValue="monthlyType"
						:value="ReplicationMonthlyType.Relative"
						inputName="tasks-field-reminder-monthly-type"
						:ariaLabel="monthlyRelativeAriaLabel"
						data-reminder-row-radio
						@update:modelValue="selectMonthlyType"
					/>
					<TextMd tag="span" className="tasks-field-reminder-month-relative-prefix">
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_RELATIVE_PREFIX') }}
					</TextMd>
					<UiSelect
						class="tasks-field-reminder-monthly-select --number"
						:item="monthlyWeekDayNumberItem"
						:items="monthlyWeekDayNumberItems"
						:size="InputSize.Md"
						:disabled="monthlyType !== ReplicationMonthlyType.Relative"
						:ariaLabel="monthlyRelativeAriaLabel"
						data-testid="tasks-reminders-field-monthly-week-num"
						data-reminder-row-control
						@update:item="selectMonthlyWeekDayNumber"
					/>
					<UiSelect
						class="tasks-field-reminder-monthly-select --weekday"
						:item="monthlyWeekDayItem"
						:items="monthlyWeekDayItems"
						:size="InputSize.Md"
						:disabled="monthlyType !== ReplicationMonthlyType.Relative"
						:ariaLabel="monthlyRelativeAriaLabel"
						data-testid="tasks-reminders-field-monthly-week-day"
						data-reminder-row-control
						@update:item="selectMonthlyWeekDay"
					/>
				</div>
			</div>
		</div>
	`,
});

function getNearestWeekDayDate(day: CalendarWeekDay): Date
{
	const date = new Date();
	date.setDate(date.getDate() + ((week.indexOf(day) - date.getDay()) % 7));

	return date;
}
