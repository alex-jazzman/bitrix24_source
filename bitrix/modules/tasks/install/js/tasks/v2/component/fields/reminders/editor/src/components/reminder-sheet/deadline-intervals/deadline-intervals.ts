import { Button as UiButton, AirButtonStyle, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { Duration } from 'tasks.v2.component.elements.duration';

import './deadline-intervals.css';

type DeadlineIntervalErrors = Record<number, string>;

type DeadlineIntervalsSetup = {
	AirButtonStyle: typeof AirButtonStyle,
	ButtonIcon: typeof ButtonIcon,
	ButtonSize: typeof ButtonSize,
	Outline: typeof Outline,
};

// @vue/component
export const DeadlineIntervals = defineComponent({
	name: 'TasksReminderDeadlineIntervals',
	components: {
		BIcon,
		Duration,
		UiButton,
	},
	props: {
		modelValue: {
			type: Array as PropType<number[]>,
			required: true,
		},
		error: {
			type: Object as PropType<DeadlineIntervalErrors>,
			default: () => ({}),
		},
		// the set of intervals composes several reminders at once, and only the create flow saves them all
		canManageIntervals: {
			type: Boolean,
			default: true,
		},
		occupiedIntervals: {
			type: Array as PropType<number[]>,
			default: () => [],
		},
	},
	emits: ['update:modelValue'],
	setup(): DeadlineIntervalsSetup
	{
		return {
			AirButtonStyle,
			ButtonIcon,
			ButtonSize,
			Outline,
		};
	},
	computed: {
		duplicateIndexes(): Set<number>
		{
			const indexesByValue = new Map<number, number[]>();
			this.modelValue.forEach((value: number, index: number) => {
				if (value > 0)
				{
					indexesByValue.set(value, [...(indexesByValue.get(value) ?? []), index]);
				}
			});

			return new Set(
				[...indexesByValue.values()]
					.filter((indexes: number[]) => indexes.length > 1)
					.flat(),
			);
		},
		// the interval row is required, so the last one is kept instead of being removed
		canRemove(): boolean
		{
			return this.modelValue.length > 1;
		},
	},
	methods: {
		getError(index: number): string
		{
			if (this.duplicateIndexes.has(index))
			{
				return this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_DUPLICATE');
			}

			const value = this.modelValue[index];
			if (value > 0 && this.occupiedIntervals.includes(value))
			{
				return this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_EXISTS');
			}

			return this.error[index] ?? '';
		},
		update(index: number, value: number): void
		{
			const intervals = [...this.modelValue];
			intervals[index] = value;
			this.$emit('update:modelValue', intervals);
		},
		add(): void
		{
			this.$emit('update:modelValue', [...this.modelValue, 0]);
		},
		async remove(index: number): Promise<void>
		{
			if (!this.canRemove)
			{
				return;
			}

			this.$emit('update:modelValue', this.modelValue.filter((value: number, itemIndex: number) => {
				return itemIndex !== index;
			}));

			await this.$nextTick();
			const removeButtons = this.$refs.removeButtons as HTMLButtonElement[] | HTMLButtonElement | undefined;
			const rendered = Array.isArray(removeButtons) ? removeButtons : [removeButtons].filter(Boolean);
			// a row left alone keeps a disabled button, and a disabled button cannot take the focus
			const buttons = rendered.filter((button: HTMLButtonElement | undefined) => button?.disabled === false);
			const nextButton = buttons[Math.min(index, buttons.length - 1)];
			const addButton = (this.$refs.addButton as { $el?: HTMLElement } | undefined)?.$el;

			(nextButton ?? addButton)?.focus();
		},
	},
	template: `
		<div
			class="tasks-field-reminder-deadline-intervals"
			data-testid="tasks-reminders-field-deadline-intervals"
		>
			<div
				v-for="(interval, index) in modelValue"
				:key="index"
				class="tasks-field-reminder-deadline-interval"
				:data-testid="'tasks-reminders-interval-' + index"
			>
				<Duration
					:modelValue="interval"
					:label="index === 0 ? loc('TASKS_V2_REMINDERS_REMIND_BY_DEADLINE_TITLE') : null"
					:ariaLabel="loc('TASKS_V2_REMINDERS_REMIND_BY_DEADLINE_TITLE') + ' ' + (index + 1)"
					:unitAriaLabel="loc('TASKS_V2_REMINDERS_DURATION_UNIT_ARIA_LABEL')"
					:error="getError(index)"
					@update:modelValue="update(index, $event)"
				/>
				<div
					v-if="canManageIntervals"
					class="tasks-field-reminder-deadline-interval-remove-container"
					:class="{ '--with-label': index === 0 }"
				>
					<button
						type="button"
						class="tasks-field-reminder-deadline-interval-remove"
						ref="removeButtons"
						data-testid="tasks-reminders-remove-interval-btn"
						:disabled="!canRemove"
						:aria-label="loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_REMOVE')"
						@click="remove(index)"
					>
						<BIcon :name="Outline.TRASHCAN" :hoverable="canRemove" aria-hidden="true"/>
					</button>
				</div>
			</div>
			<UiButton
				v-if="canManageIntervals"
				ref="addButton"
				:text="loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_ADD')"
				:leftIcon="ButtonIcon.ADD"
				:style="AirButtonStyle.PLAIN"
				:size="ButtonSize.SMALL"
				:dataset="{ testid: 'tasks-reminders-add-interval-btn' }"
				@click="add"
			/>
		</div>
	`,
});
