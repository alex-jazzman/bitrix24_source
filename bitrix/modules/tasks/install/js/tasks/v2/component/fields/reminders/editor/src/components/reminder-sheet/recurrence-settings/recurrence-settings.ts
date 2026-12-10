import { defineComponent, type PropType } from 'ui.vue3';

import { ReplicationMonthlyType } from 'tasks.v2.const';
import { type ReminderRecurrence } from 'tasks.v2.model.reminders';
import {
	formatProfileDate,
	formatProfileTime,
	getProfileDate,
	getProfileTimeZone,
} from 'tasks.v2.component.fields.reminders';

import { FinishSettings } from './finish-settings';
import { PeriodSettings } from './period-settings';
import './recurrence-settings.css';

type RecurrenceErrorSection = 'period' | 'end';
type RecurrenceErrors = Partial<Record<RecurrenceErrorSection, string>>;

// @vue/component
export const RecurrenceSettings = defineComponent({
	name: 'TasksReminderRecurrenceSettings',
	components: {
		FinishSettings,
		PeriodSettings,
	},
	props: {
		modelValue: {
			type: Object as PropType<ReminderRecurrence>,
			required: true,
		},
		taskDeadlineTs: {
			type: Number,
			default: 0,
		},
		errors: {
			type: Object as PropType<RecurrenceErrors>,
			default: () => ({}),
		},
	},
	emits: ['update:modelValue', 'clearError'],
	methods: {
		update(fields: Partial<ReminderRecurrence>, errorSection: RecurrenceErrorSection): void
		{
			this.$emit('update:modelValue', { ...this.modelValue, ...fields });
			this.$emit('clearError', errorSection);
		},
	},
	template: `
		<div
			class="tasks-field-reminder-recurrence-settings"
			data-testid="tasks-reminders-field-recurrence"
		>
			<PeriodSettings
				:modelValue
				:error="errors.period"
				@update:modelValue="update($event, 'period')"
			/>
			<FinishSettings
				:modelValue="modelValue.end"
				:hasTaskDeadline="taskDeadlineTs > 0"
				:error="errors.end"
				@update:modelValue="update({ end: $event }, 'end')"
			/>
		</div>
	`,
});

export function createDefaultRecurrence(
	taskDeadlineTs: number = 0,
	profileTimeZone: string = getProfileTimeZone(),
): ReminderRecurrence
{
	const now = Date.now();
	const minuteDuration = 60 * 1000;
	const nextMinuteTs = Math.floor(now / minuteDuration) * minuteDuration + minuteDuration;
	const date = getProfileDate(nextMinuteTs, profileTimeZone);

	return {
		startDate: formatProfileDate(date),
		time: formatProfileTime(date),
		frequency: 'daily',
		interval: 1,
		weekDays: [],
		monthlyType: ReplicationMonthlyType.Absolute,
		monthDay: null,
		monthlyWeekDayNum: null,
		monthlyWeekDay: null,
		end: taskDeadlineTs > 0 ? { type: 'taskDeadline' } : { type: 'count', count: 1 },
	};
}
