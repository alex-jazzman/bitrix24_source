import { Dom, Type } from 'main.core';
import { TextMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';

import { DeadlineAfterPopup } from 'tasks.v2.component.fields.deadline';
import { calendar } from 'tasks.v2.lib.calendar';
import { getEffectiveDeadlineOffset, withDeadlineOffset } from 'tasks.v2.lib.deadline-offset';

import { formatDeadlineOffset } from '../../../lib/deadline-offset-label';

// @vue/component
export const ReplicationDeadline = {
	name: 'ReplicationDeadline',
	components: {
		TextMd,
		BIcon,
		BInput,
		DeadlineAfterPopup,
	},
	inject: {
		replicateParams: {},
		taskId: {},
		task: {},
	},
	emits: ['update'],
	setup(): { Outline: typeof Outline, InputDesign: typeof InputDesign, InputSize: typeof InputSize }
	{
		return {
			Outline,
			InputDesign,
			InputSize,
		};
	},
	data(): Object
	{
		return {
			isDeadlinePopupShown: false,
		};
	},
	computed: {
		deadlineLabel(): string
		{
			return formatDeadlineOffset(getEffectiveDeadlineOffset(this.replicateParams), this.dayDuration);
		},
		// The stored value is deadlineOffset (seconds); the popup works in milliseconds, so seed it from
		// the effective offset to prefill it on reopen (a legacy zero without the type stays null → "no deadline").
		deadlineOffsetMs(): number | null
		{
			const deadlineOffset = getEffectiveDeadlineOffset(this.replicateParams);

			return Type.isNumber(deadlineOffset) ? deadlineOffset * 1000 : null;
		},
		dayDuration(): number
		{
			return this.task?.matchesWorkTime ? calendar.workdayDuration : (24 * 60 * 60 * 1000);
		},
		today(): Date
		{
			const today = new Date();

			return new Date(today.getFullYear(), today.getMonth(), today.getDate());
		},
	},
	watch: {
		isDeadlinePopupShown(): void
		{
			void this.$nextTick(this.syncAria);
		},
	},
	mounted(): void
	{
		this.syncAria();
	},
	methods: {
		syncAria(): void
		{
			const trigger = this.$refs.deadline?.$el;
			const input = trigger?.querySelector('input');
			if (!trigger || !input)
			{
				return;
			}

			Dom.attr(trigger, 'role', 'button');
			Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_TASK_DEADLINE'));
			Dom.attr(trigger, 'aria-haspopup', 'dialog');
			Dom.attr(trigger, 'aria-expanded', String(this.isDeadlinePopupShown));
			Dom.attr(trigger, 'tabindex', '0');
			Dom.attr(input, 'tabindex', '-1');
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (!['Enter', ' '].includes(event.key))
			{
				return;
			}

			event.preventDefault();
			this.isDeadlinePopupShown = true;
		},
		update(deadlineOffset: number | null): void
		{
			this.$emit('update', withDeadlineOffset({}, deadlineOffset));
		},
		updateDeadlineAfter(deadlineTs: number | null): void
		{
			this.update(Type.isNumber(deadlineTs) ? deadlineTs / 1000 : deadlineTs);
		},
	},
	template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.FLAG"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_TASK_DEADLINE') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<BInput
					ref="deadline"
					class="tasks-field-replication-value-select"
					:modelValue="deadlineLabel"
					:design="InputDesign.Naked"
					:size="InputSize.Md"
					readonly
					clickable
					dropdown
					:active="isDeadlinePopupShown"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_TASK_DEADLINE')"
					data-testid="tasks-replication-deadline-btn"
					@click="isDeadlinePopupShown = true"
					@keydown="handleKeydown"
				/>
				<DeadlineAfterPopup
					v-if="isDeadlinePopupShown"
					:initialDuration="deadlineOffsetMs"
					hasRepeatRule
					:taskId
					:bindElement="$refs.deadline.$el"
					@update:deadlineAfter="updateDeadlineAfter"
					@close="isDeadlinePopupShown = false"
				/>
			</div>
		</div>
	`,
};
