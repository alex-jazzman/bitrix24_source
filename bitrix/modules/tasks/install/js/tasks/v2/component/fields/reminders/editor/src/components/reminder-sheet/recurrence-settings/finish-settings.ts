import { Loc } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { DateTimeFormat } from 'main.date';

import { DatePicker, DatePickerEvent } from 'ui.date-picker';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { TextMd, TextXs } from 'ui.system.typography.vue';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';

import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import { UiRadio } from 'tasks.v2.component.elements.radio';
import { calendar } from 'tasks.v2.lib.calendar';
import {
	type ReminderRecurrence,
	type ReminderRecurrenceEndType,
} from 'tasks.v2.model.reminders';
import { formatProfileDate, getProfileDate } from 'tasks.v2.component.fields.reminders';

type ReminderRecurrenceEnd = ReminderRecurrence['end'];

type FinishSettingsSetup = {
	endTypes: ReminderRecurrenceEndType[],
	InputDesign: typeof InputDesign,
	InputSize: typeof InputSize,
};

type FinishSettingsData = {
	datePicker: DatePicker | null,
	defaultEndDate: string,
};

type DatePickerSelectData = {
	date: Date,
};

const endTypes: ReminderRecurrenceEndType[] = ['taskDeadline', 'count', 'date'];
const defaultEndCount = 1;

// @vue/component
export const FinishSettings = defineComponent({
	name: 'TasksReminderFinishSettings',
	components: {
		BInput,
		HoverPill,
		RichLoc,
		TextMd,
		TextXs,
		UiRadio,
	},
	props: {
		modelValue: {
			type: Object as PropType<ReminderRecurrenceEnd>,
			required: true,
		},
		hasTaskDeadline: {
			type: Boolean,
			required: true,
		},
		error: {
			type: String,
			default: '',
		},
	},
	emits: ['update:modelValue'],
	setup(): FinishSettingsSetup
	{
		return {
			endTypes,
			InputDesign,
			InputSize,
		};
	},
	data(): FinishSettingsData
	{
		return {
			datePicker: null,
			defaultEndDate: formatProfileDate(getProfileDate(Date.now())),
		};
	},
	computed: {
		endType: {
			get(): ReminderRecurrenceEndType
			{
				return this.modelValue.type;
			},
			set(type: ReminderRecurrenceEndType): void
			{
				if (type === 'taskDeadline' && !this.hasTaskDeadline)
				{
					return;
				}

				this.update({
					type,
					date: type === 'date' ? (this.modelValue.date ?? this.defaultEndDate) : null,
					count: type === 'count' ? this.endCount : null,
				});
			},
		},
		// An inactive row shows the value it would be selected with, the same way the date row does.
		endCount(): number
		{
			return this.modelValue.count ?? defaultEndCount;
		},
		endCountText(): string
		{
			return Loc.getMessagePlural('TASKS_V2_REMINDERS_RECURRENCE_END_COUNT', this.endCount) ?? '';
		},
		endDateTitle(): string
		{
			const endDate = this.modelValue.date ?? this.defaultEndDate;

			return formatDateTitle(endDate);
		},
		endDateAriaLabel(): string
		{
			// An empty name keeps the pill a plain container: HoverPill turns into a named
			// button only for the selected row, so an inactive row has no dead button in it.
			// An unnamed pill root would otherwise become a tab stop of its own, hence the explicit -1.
			return this.endType === 'date'
				? `${this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_DATE')}: ${this.endDateTitle}`
				: '';
		},
	},
	beforeUnmount(): void
	{
		this.datePicker?.destroy();
	},
	methods: {
		update(fields: Partial<ReminderRecurrenceEnd>): void
		{
			this.$emit('update:modelValue', { ...this.modelValue, ...fields });
		},
		// A value out of range stays in the draft: the form names it at the field instead of silently
		// replacing what has been typed.
		updateCount(value: string): void
		{
			this.update({ count: parseInt(value.replaceAll(/\D/g, ''), 10) || 0 });
		},
		selectEndTypeFromRow(event: MouseEvent, type: ReminderRecurrenceEndType): void
		{
			const target = event.target instanceof Element ? event.target : null;
			if (target?.closest?.('[data-reminder-row-radio]'))
			{
				return;
			}

			const isControlClick = Boolean(target?.closest?.('[data-reminder-row-control]'));
			if (isControlClick && this.endType === type)
			{
				return;
			}

			this.endType = type;
		},
		showDatePicker({ currentTarget }: { currentTarget: HTMLElement }): void
		{
			if (this.endType !== 'date')
			{
				return;
			}

			this.datePicker ??= markRaw(this.createDatePicker());
			this.datePicker.setTargetNode(currentTarget);
			this.datePicker.show();
		},
		createDatePicker(): DatePicker
		{
			return new DatePicker({
				targetNode: document.body,
				selectionMode: 'single',
				selectedDates: [toLocalDate(this.modelValue.date ?? this.defaultEndDate)],
				events: {
					[DatePickerEvent.SELECT]: this.handleDateSelect,
				},
				popupOptions: {
					targetContainer: document.body,
				},
			});
		},
		handleDateSelect(event: BaseEvent): void
		{
			const { date } = event.getData() as DatePickerSelectData;
			const selectedDate = calendar.createDateFromUtc(date);

			this.update({ date: formatProfileDate(selectedDate) });
			this.datePicker?.hide();
		},
		getEndTypeAriaLabel(type: ReminderRecurrenceEndType): string
		{
			if (type === 'count')
			{
				return this.endCountText.replace('[count/]', String(this.endCount));
			}

			return this.loc(
				type === 'date'
					? 'TASKS_V2_REMINDERS_RECURRENCE_END_DATE'
					: 'TASKS_V2_REMINDERS_RECURRENCE_END_TASKDEADLINE',
			);
		},
	},
	template: `
		<div
			class="tasks-field-reminder-recurrence-card"
			role="group"
			:aria-label="loc('TASKS_V2_REMINDERS_RECURRENCE_END')"
			data-testid="tasks-reminders-field-end"
		>
			<div class="tasks-field-reminder-section">
				<TextMd
					tag="div"
					className="tasks-field-reminder-row tasks-field-reminder-recurrence-end-title"
				>
					<span class="tasks-field-reminder-secondary">
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_END') }}
					</span>
				</TextMd>
				<div class="tasks-field-reminder-recurrence-end-stack tasks-field-reminder-sheet__stack">
					<div
						v-for="type in endTypes"
						:key="type"
						class="tasks-field-reminder-recurrence-end-row tasks-field-reminder-action-row --selectable"
						:class="{
							'--active': endType === type,
							'--disabled': type === 'taskDeadline' && !hasTaskDeadline,
						}"
						:data-testid="'tasks-reminders-end-type-' + type"
						@click="selectEndTypeFromRow($event, type)"
					>
					<UiRadio
						tag="label"
						v-model="endType"
						:value="type"
						:disabled="type === 'taskDeadline' && !hasTaskDeadline"
						inputName="tasks-reminder-recurrence-end"
						:ariaLabel="getEndTypeAriaLabel(type)"
						data-reminder-row-radio
					/>
					<TextXs
						v-if="type === 'taskDeadline'"
						className="tasks-field-reminder-recurrence-end-row-text tasks-field-reminder-action-row__text"
					>
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_END_TASKDEADLINE') }}
					</TextXs>
					<RichLoc
						v-if="type === 'count'"
						class="tasks-field-reminder-row"
						:text="endCountText"
						placeholder="[count/]"
					>
						<template #count>
							<BInput
								:modelValue="String(endCount)"
								:size="InputSize.Sm"
								:design="endType === 'count' ? InputDesign.Grey : InputDesign.Disabled"
								:disabled="endType !== 'count'"
								:ariaLabel="getEndTypeAriaLabel('count')"
								data-testid="tasks-reminders-field-end-count"
								data-reminder-row-control
								class="tasks-field-reminder-row-number"
								@update:modelValue="updateCount"
							/>
						</template>
					</RichLoc>
					<TextXs
						v-if="type === 'date'"
						className="tasks-field-reminder-recurrence-end-row-text tasks-field-reminder-action-row__text"
					>
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_END_DATE') }}
					</TextXs>
					<HoverPill
						v-if="type === 'date'"
						:readonly="endType !== 'date'"
						textOnly
						noOffset
						:ariaLabel="endDateAriaLabel"
						:ariaHaspopup="endType === 'date' ? 'dialog' : ''"
						:tabindex="endType === 'date' ? null : -1"
						data-testid="tasks-reminders-field-end-date"
						data-reminder-row-control
						@click="showDatePicker"
					>
						<span class="tasks-field-reminder-recurrence-link">
							{{ endDateTitle }}
						</span>
					</HoverPill>
					</div>
				</div>
			</div>
			<div
				v-if="error"
				class="tasks-field-reminder-error"
				role="alert"
				data-testid="tasks-reminders-end-error"
			>
				{{ error }}
			</div>
		</div>
	`,
});

export function formatDateTitle(date: string): string
{
	return DateTimeFormat.format(DateTimeFormat.getFormat('LONG_DATE_FORMAT'), toLocalDate(date).getTime() / 1000);
}

// A calendar date is read by the browser fields of a date, both by the site formatter and by the picker.
function toLocalDate(date: string): Date
{
	const [year, month, day] = date.split('-').map(Number);

	return new Date(year, month - 1, day);
}
