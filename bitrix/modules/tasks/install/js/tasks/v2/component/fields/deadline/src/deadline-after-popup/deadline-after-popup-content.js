import { Type } from 'main.core';
import { DurationFormat } from 'main.date';

import { TextSm } from 'ui.system.typography.vue';
import { Chip, ChipDesign } from 'ui.system.chip.vue';

import { QuestionMark } from 'tasks.v2.component.elements.question-mark';
import { Duration } from 'tasks.v2.component.elements.duration';
import { calendar } from 'tasks.v2.lib.calendar';
import { taskService } from 'tasks.v2.provider.service.task-service';
import type { TaskModel } from 'tasks.v2.model.tasks';

import './deadline-after-popup.css';

const unitDurations = DurationFormat.getUnitDurations();

export const Presets = Object.freeze({
	NO_DEADLINE: { id: 'none', duration: null, phrase: 'TASKS_V2_DEADLINE_AFTER_PRESET_NONE' },
	CREATION_DAY: { id: '0', duration: 0, phrase: 'TASKS_V2_DEADLINE_AFTER_PRESET_CREATION_DAY' },
	DAY_1: { id: '1d', multiplier: 1 },
	DAYS_3: { id: '3d', multiplier: 3 },
	WEEK: { id: '7d', multiplier: 7, phrase: 'TASKS_V2_DEADLINE_A_WEEK' },
	WEEKS_2: { id: '14d', multiplier: 14, phrase: 'TASKS_V2_DEADLINE_TWO_WEEKS' },
});

/**
 * A repeat rule counts the deadline from the moment each task is created, so a regular
 * template chooses between "no deadline" and "on the creation day". A plain template has
 * no such moment and keeps the fixed durations.
 */
export function getPresets(hasRepeatRule: boolean): Object[]
{
	return hasRepeatRule
		? [Presets.NO_DEADLINE, Presets.CREATION_DAY]
		: [Presets.DAY_1, Presets.DAYS_3, Presets.WEEK, Presets.WEEKS_2];
}

/** Duration presets are counted in days of the template's own calendar, the rest are absolute. */
export function getPresetDuration(preset: Object, dayDuration: number): ?number
{
	return Type.isNumber(preset.multiplier) ? dayDuration * preset.multiplier : preset.duration;
}

// @vue/component
export const DeadlineAfterPopupContent = {
	components: {
		TextSm,
		Chip,
		QuestionMark,
		Duration,
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		// Explicit seed for the custom duration. When undefined the value is read from the store task's
		// deadlineAfter (deadline field usage); consumers that keep the value elsewhere (replication sheet)
		// pass it directly so the popup shows the current value on reopen.
		initialDuration: {
			type: [Number, null],
			default: undefined,
		},
		// The repeat sheet edits a rule that is not saved yet, so the caller states the mode
		// instead of letting it be guessed from the stored template.
		hasRepeatRule: {
			type: Boolean,
			default: false,
		},
		freeze: {
			type: Function,
			required: true,
		},
		unfreeze: {
			type: Function,
			required: true,
		},
	},
	emits: ['update', 'close'],
	setup(): Object
	{
		return {
			ChipDesign,
		};
	},
	data(): Object
	{
		return {
			deadlineAfter: 0,
		};
	},
	computed: {
		duration: {
			get(): number
			{
				return this.deadlineAfter;
			},
			set(deadlineAfter: number): number
			{
				this.$emit('update', { id: null, duration: deadlineAfter });
			},
		},
		task(): TaskModel
		{
			return taskService.getStoreTask(this.taskId);
		},
		dayDuration(): number
		{
			return this.task?.matchesWorkTime ? calendar.workdayDuration : unitDurations.d;
		},
		presets(): Object[]
		{
			return getPresets(this.hasRepeatRule).map((preset) => ({
				...preset,
				duration: getPresetDuration(preset, this.dayDuration),
				title: preset.phrase
					? this.loc(preset.phrase)
					: new DurationFormat(unitDurations.d * preset.multiplier).format(),
			}));
		},
	},
	created(): void
	{
		this.deadlineAfter = this.initialDuration === undefined ? this.task?.deadlineAfter : this.initialDuration;
	},
	methods: {
		applyPreset(preset: { id: string, duration: number }): void
		{
			this.$emit('update', preset);
			this.$emit('close');
		},
	},
	template: `
		<div class="tasks-field-deadline-after-header">
			<TextSm>{{ loc('TASKS_V2_DEADLINE_AFTER_TEXT') }}</TextSm>
			<QuestionMark :hintText="loc('TASKS_V2_DEADLINE_AFTER_HINT')"/>
		</div>
		<div class="tasks-field-deadline-after-chips">
			<template v-for="preset in presets" :key="preset.id">
				<Chip
					:text="preset.title"
					:design="ChipDesign.Outline"
					:compact="false"
					@click="applyPreset(preset)"
				/>
			</template>
		</div>
		<Duration
			v-model="duration"
			:label="loc('TASKS_V2_DEADLINE_AFTER_CUSTOM')"
			:unitAriaLabel="loc('TASKS_V2_DEADLINE_AFTER_DURATION_UNIT_ARIA_LABEL')"
			:matchesWorkTime="task?.matchesWorkTime"
			@menuShown="freeze"
			@menuHidden="unfreeze"
		/>
	`,
};
