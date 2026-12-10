import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { DURATION_TYPE_PHRASES } from '../../constants';
import { durationTypes, patchDuration } from '../../lib/duration';
import { type TaskNodeDuration } from '../../types';

import './duration-field.css';

type ComponentThis = {
	duration: TaskNodeDuration,
	label: string,
	unitLabel: string,
	testId: string,
	units: string[],
	loc: (code: string) => string,
	$emit: (event: string, duration: TaskNodeDuration) => void,
};

/**
 * A time interval: how much and of what. The deadline of the task, the new deadline of a reassignment
 * and an offset of a reminder are the same interval (DTO-01 `Duration`), so they are typed in the same
 * control. An empty value means the interval is not set - it is not saved and nothing is invented for it.
 */
// @vue/component
export const DurationField = {
	name: 'BizprocTaskNodeDurationField',
	components: {
		BInput,
	},
	mixins: [locMixin],
	props: {
		duration: {
			/** @type TaskNodeDuration */
			type: Object,
			required: true,
		},
		label: {
			type: String,
			required: true,
		},
		unitLabel: {
			type: String,
			required: true,
		},
		testId: {
			type: String,
			required: true,
		},
	},
	emits: ['update:duration'],
	setup(): Record<string, unknown>
	{
		return { InputDesign, InputSize };
	},
	computed:
	{
		units(): string[]
		{
			return durationTypes();
		},
	},
	methods:
	{
		unitTitle(this: ComponentThis, unit: string): string
		{
			return this.loc(DURATION_TYPE_PHRASES[unit]);
		},
		/**
		 * An interval has no negative length: a `type="number"` control accepts a minus of its own, and
		 * a negative value would reach the form as "not set" and lose the interval without saying so.
		 */
		onValueInput(this: ComponentThis, value: string): void
		{
			const parsed = Number.parseInt(value, 10) || 0;

			this.$emit('update:duration', patchDuration(this.duration, { value: Math.max(parsed, 0) }));
		},
		onUnitChange(this: ComponentThis, unit: string): void
		{
			this.$emit('update:duration', patchDuration(this.duration, { type: unit }));
		},
	},
	template: `
		<div class="bizproc-task-node-duration">
			<BInput
				class="bizproc-task-node-duration__value bizproc-task-node-field"
				:modelValue="duration.value > 0 ? String(duration.value) : ''"
				type="number"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				stretched
				:label="label"
				:ariaLabel="label"
				:data-testid="testId"
				@update:modelValue="onValueInput"
			/>
			<select
				class="bizproc-task-node-control"
				:value="duration.type"
				:aria-label="unitLabel"
				:data-testid="testId + '-unit'"
				@change="onUnitChange($event.target.value)"
			>
				<option v-for="unit in units" :key="unit" :value="unit">{{ unitTitle(unit) }}</option>
			</select>
		</div>
	`,
};
