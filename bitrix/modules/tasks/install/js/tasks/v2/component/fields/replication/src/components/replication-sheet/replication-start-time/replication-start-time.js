import { Dom } from 'main.core';
import { type BaseEvent } from 'main.core.events';

import { TextMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { DatePicker, DatePickerEvent } from 'ui.date-picker';
import { RichLoc } from 'ui.vue3.components.rich-loc';

import { calendar, TimeStringConverter } from 'tasks.v2.lib.calendar';
import { timezone } from 'tasks.v2.lib.timezone';

// @vue/component
export const ReplicationStartTime = {
	name: 'ReplicationStartTime',
	components: {
		TextMd,
		BIcon,
		BInput,
		RichLoc,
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
	data(): { isPickerShown: boolean }
	{
		return {
			isPickerShown: false,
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
		startTimeFormatted(): string
		{
			return TimeStringConverter.format(this.startTs);
		},
	},
	watch: {
		isPickerShown(): void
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
			const trigger = this.$refs.time?.$el;
			const input = trigger?.querySelector('input');
			if (!trigger || !input)
			{
				return;
			}

			Dom.attr(trigger, 'role', 'button');
			Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_CREATE_TIME'));
			Dom.attr(trigger, 'aria-haspopup', 'dialog');
			Dom.attr(trigger, 'aria-expanded', String(this.isPickerShown));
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
			this.showPicker();
		},
		showPicker(): void
		{
			this.datePicker ??= new DatePicker({
				selectedDates: [this.startTs + timezone.getOffset(this.startTs)],
				type: 'time',
				events: {
					[DatePickerEvent.SELECT]: (event: BaseEvent) => {
						const { date } = event.getData();
						const dateTs = calendar.createDateFromUtc(date).getTime();

						this.startTs = dateTs - timezone.getOffset(dateTs);
					},
				},
				popupOptions: {
					targetContainer: document.body,
					events: {
						onClose: () => {
							this.isPickerShown = false;
						},
					},
				},
			});

			this.datePicker.setTargetNode(this.$refs.time.$el);
			this.datePicker.show();
			this.isPickerShown = true;
		},
	},
	template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.CLOCK"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_CREATE_TIME') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<RichLoc
					class="tasks-field-replication-rich-value"
					:text="loc('TASKS_V2_REPLICATION_TIME_AT')"
					placeholder="[time/]"
				>
					<template #time>
						<BInput
							ref="time"
							class="tasks-field-replication-value-select"
							:modelValue="startTimeFormatted"
							:design="InputDesign.Naked"
							:size="InputSize.Md"
							readonly
							clickable
							dropdown
							:active="isPickerShown"
							:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_CREATE_TIME')"
							data-testid="tasks-replication-start-time-btn"
							@click="showPicker"
							@keydown="handleKeydown"
						/>
					</template>
				</RichLoc>
			</div>
		</div>
	`,
};
