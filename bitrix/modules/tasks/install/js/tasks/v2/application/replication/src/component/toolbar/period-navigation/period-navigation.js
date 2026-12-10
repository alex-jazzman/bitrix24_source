import { Button as UiButton, AirButtonStyle, ButtonSize, ButtonIcon } from 'ui.vue3.components.button';
import 'ui.icon-set.outline';
import { TextSm } from 'ui.system.typography.vue';

import { formatWindowLabel } from '../../../lib/period-label';

/**
 * Thin time-navigation strip for the replication schedule (P2): "Today", <, >
 * and the window label. Built from DS buttons - there is no ready-made date
 * navigator in the design system.
 *
 * Stateless: reflects props and emits intent only. The anchor point lives in
 * app.js, which shifts it and reloads the grid (ALG-F2). Before the first
 * getData() the window is null (DTO-W1 not yet delivered): the strip renders in
 * a neutral disabled state without touching null fields. The same disabled state
 * stands while the graph is off - the window it shifts belongs to the graph, so
 * the strip keeps its place in the control bar instead of disappearing from it.
 */
// @vue/component
export const PeriodNavigation = {
	name: 'ReplicationPeriodNavigation',
	components: {
		UiButton,
		TextSm,
	},
	props: {
		/** @type {?{ from: number, to: number, isCurrent: boolean }} DTO-W1 */
		window: {
			type: Object,
			default: null,
		},
		period: {
			type: String,
			required: true,
		},
		tzOffset: {
			type: Number,
			default: 0,
		},
		isLoading: {
			type: Boolean,
			default: false,
		},
		isDisabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['prev', 'next', 'today'],
	setup(): Object
	{
		return {
			ButtonIcon,
			AirButtonStyle,
			ButtonSize,
		};
	},
	computed: {
		label(): string
		{
			if (this.window === null)
			{
				return '';
			}

			return formatWindowLabel(this.period, this.window.from, this.window.to, this.tzOffset);
		},
		// guard against races (ALG-F2): no shifting while the grid reloads or before the first window
		navDisabled(): boolean
		{
			return this.isDisabled || this.isLoading || this.window === null;
		},
	},
	methods: {
		handlePrev(): void
		{
			this.$emit('prev');
		},
		handleNext(): void
		{
			this.$emit('next');
		},
		handleToday(): void
		{
			// on the current window "Today" stays clickable but does nothing (per product)
			if (this.window?.isCurrent === true)
			{
				return;
			}

			this.$emit('today');
		},
	},
	template: `
		<div class="tasks-replication-period-nav" :class="{ '--disabled': isDisabled }">
			<UiButton
				:text="loc('TASKS_V2_REPLICATION_TODAY')"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.EXTRA_SMALL"
				:disabled="navDisabled"
				:dataset="{ testid: 'tasks-replication-today-btn' }"
				@click="handleToday"
			/>
			<UiButton
				collapsed
				:aria-label="loc('TASKS_V2_REPLICATION_NAV_PREVIOUS')"
				:collapsedIcon="ButtonIcon.CHEVRON_LEFT_S"
				:text="loc('TASKS_V2_REPLICATION_PERIOD_PREV')"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.EXTRA_SMALL"
				:disabled="navDisabled"
				:dataset="{ testid: 'tasks-replication-prev-period-btn' }"
				@click="handlePrev"
			/>
			<TextSm
				class="tasks-replication-period-nav__label"
				data-testid="tasks-replication-period-label"
			>{{ label }}</TextSm>
			<UiButton
				collapsed
				:aria-label="loc('TASKS_V2_REPLICATION_NAV_NEXT')"
				:collapsedIcon="ButtonIcon.CHEVRON_RIGHT_S"
				:text="loc('TASKS_V2_REPLICATION_PERIOD_NEXT')"
				:style="AirButtonStyle.OUTLINE_NO_ACCENT"
				:size="ButtonSize.EXTRA_SMALL"
				:disabled="navDisabled"
				:dataset="{ testid: 'tasks-replication-next-period-btn' }"
				@click="handleNext"
			/>
		</div>
	`,
};
