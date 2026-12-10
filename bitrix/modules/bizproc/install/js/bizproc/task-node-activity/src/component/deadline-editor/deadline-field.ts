import { Text3Xs } from 'ui.system.typography.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { DEADLINE_MODE_PHRASES } from '../../constants';
import {
	isDateDeadline,
	isFilledDeadline,
	setDeadlineDate,
	setDeadlineDuration,
	setDeadlineMode,
} from '../../lib/deadline';
import { type TaskNodeDeadline, type TaskNodeDuration } from '../../types';
import { DurationField } from '../duration-field/duration-field';
import { DateField } from './date-field';

import './deadline-editor.css';

type ComponentThis = {
	deadline: TaskNodeDeadline,
	required: boolean,
	testId: string,
	modes: string[],
	isDate: boolean,
	isMissing: boolean,
	loc: (code: string) => string,
	$emit: (event: string, deadline: TaskNodeDeadline) => void,
};

/**
 * A deadline as it is typed in: an interval from the moment the task is created, or a moment of its own.
 * Only the half the chosen way names is saved (DTO-01), but both are kept while the settings are open -
 * changing the way and changing it back must not lose what was typed.
 */
// @vue/component
export const DeadlineField = {
	name: 'BizprocTaskNodeDeadlineField',
	components: {
		DateField,
		DurationField,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		deadline: {
			/** @type TaskNodeDeadline */
			type: Object,
			required: true,
		},
		/** A deadline the node cannot be saved without says so before the save does. */
		required: {
			type: Boolean,
			default: false,
		},
		testId: {
			type: String,
			required: true,
		},
	},
	emits: ['update:deadline'],
	computed:
	{
		modes(): string[]
		{
			return Object.keys(DEADLINE_MODE_PHRASES);
		},
		isDate(this: ComponentThis): boolean
		{
			return isDateDeadline(this.deadline);
		},
		isMissing(this: ComponentThis): boolean
		{
			return this.required && !isFilledDeadline(this.deadline);
		},
	},
	methods:
	{
		modeTitle(this: ComponentThis, mode: string): string
		{
			return this.loc(DEADLINE_MODE_PHRASES[mode]);
		},
		isSelectedMode(this: ComponentThis, mode: string): boolean
		{
			return this.deadline.mode === mode;
		},
		onModeSelect(this: ComponentThis, mode: string): void
		{
			this.$emit('update:deadline', setDeadlineMode(this.deadline, mode));
		},
		onDurationUpdate(this: ComponentThis, duration: TaskNodeDuration): void
		{
			this.$emit('update:deadline', setDeadlineDuration(this.deadline, duration));
		},
		onDateUpdate(this: ComponentThis, date: string): void
		{
			this.$emit('update:deadline', setDeadlineDate(this.deadline, date));
		},
	},
	template: `
		<div class="bizproc-task-node-deadline__field">
			<div
				class="bizproc-task-node-deadline__modes"
				role="radiogroup"
				:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_MODE_LABEL')"
			>
				<button
					v-for="mode in modes"
					:key="mode"
					type="button"
					role="radio"
					class="bizproc-task-node-deadline__mode"
					:class="{ '--selected': isSelectedMode(mode) }"
					:aria-checked="isSelectedMode(mode)"
					:data-testid="testId + '-mode-' + mode"
					@click="onModeSelect(mode)"
				>
					{{ modeTitle(mode) }}
				</button>
			</div>

			<DurationField
				v-if="!isDate"
				:duration="deadline.duration"
				:label="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DURATION')"
				:unitLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DURATION_TYPE')"
				:testId="testId + '-duration'"
				@update:duration="onDurationUpdate"
			/>
			<div v-else class="bizproc-task-node-deadline__row">
				<BxText3Xs class="bizproc-task-node-deadline__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DATE') }}
				</BxText3Xs>
				<DateField
					:date="deadline.date"
					:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DATE')"
					:placeholder="loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_DATE_PLACEHOLDER')"
					:testId="testId + '-date'"
					@update:date="onDateUpdate"
				/>
			</div>

			<BxText3Xs
				v-if="isMissing"
				class="bizproc-task-node-deadline__hint --required"
				:data-testid="testId + '-missing'"
			>
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_REQUIRED') }}
			</BxText3Xs>
		</div>
	`,
};
