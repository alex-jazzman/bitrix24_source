import { Dom } from 'main.core';
import { TextMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';

import { calendar, DateStringConverter } from 'tasks.v2.lib.calendar';
import { timezone } from 'tasks.v2.lib.timezone';

import { ReplicationDatepicker } from '../replication-datepicker/replication-datepicker';
import './replication-start.css';

// @vue/component
export const ReplicationStart = {
	name: 'ReplicationStart',
	components: {
		TextMd,
		BIcon,
		BInput,
		ReplicationDatepicker,
	},
	inject: {
		replicateParams: {},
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
	data(): { isDatepickerOpened: false }
	{
		return {
			isDatepickerOpened: false,
		};
	},
	computed: {
		startTs: {
			get(): number
			{
				return this.replicateParams.startTs;
			},
			set(startTs: number): void
			{
				this.$emit('update', { startTs });
			},
		},
		startLabel(): string
		{
			return DateStringConverter.format(this.startTs);
		},
	},
	watch: {
		isDatepickerOpened(): void
		{
			void this.$nextTick(this.syncAria);
		},
	},
	beforeMount(): void
	{
		if (!this.replicateParams.startTs)
		{
			const workdayStart = calendar.workdayStart;
			const serverTs = new Date().setHours(workdayStart.H, workdayStart.M, 0, 0);

			this.startTs = serverTs - timezone.getOffset(serverTs);
		}
	},
	mounted(): void
	{
		this.syncAria();
	},
	methods: {
		syncAria(): void
		{
			const trigger = this.$refs.startOpener?.$el;
			const input = trigger?.querySelector('input');
			if (!trigger || !input)
			{
				return;
			}

			Dom.attr(trigger, 'role', 'button');
			Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_START'));
			Dom.attr(trigger, 'aria-haspopup', 'dialog');
			Dom.attr(trigger, 'aria-expanded', String(this.isDatepickerOpened));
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
			this.isDatepickerOpened = true;
		},
	},
	template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.CALENDAR"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_START') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<BInput
					ref="startOpener"
					class="tasks-field-replication-value-select"
					:modelValue="startLabel"
					:design="InputDesign.Naked"
					:size="InputSize.Md"
					readonly
					clickable
					dropdown
					:active="isDatepickerOpened"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_START')"
					data-testid="tasks-replication-start-date-btn"
					@click="isDatepickerOpened = true"
					@keydown="handleKeydown"
				/>
				<ReplicationDatepicker
					v-if="isDatepickerOpened"
					class="tasks-field-replication-value-picker"
					v-model:dateTs="startTs"
					:bindElement="$refs.startOpener.$el"
					@close="isDatepickerOpened = false"
				/>
			</div>
		</div>
	`,
};
