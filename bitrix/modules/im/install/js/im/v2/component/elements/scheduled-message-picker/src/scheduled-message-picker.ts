import { Event } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { DatePicker, DatePickerEvent, type DatePickerOptions } from 'ui.date-picker';
import { defineComponent, markRaw } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { MessengerAirPopup } from 'im.v2.component.elements.air-popup';
import {
	defaultSendAt,
	fromPickerDate,
	isValid,
	maxSendAt,
	minSendAt,
	presetInHour,
	presetTomorrowEvening,
	presetTomorrowMorning,
	toPickerDate,
} from 'im.v2.lib.scheduled-message';

import { correctedSendAtOfClick } from './helpers/corrected-click';
import { isUnavailableTime, markUnavailableTimes } from './helpers/mark-unavailable-times';
import { recallSendAt, rememberSendAt } from './helpers/send-at-memory';

import './scheduled-message-picker.css';

type Preset = {
	label: string;
	value: Date;
};

type PickerData = {
	selectedSendAt: number;
	isSelectionInWindow: boolean;
	datePicker: DatePicker | null;
};

// @vue/component
export const ScheduledMessagePicker = defineComponent({
	name: 'MessengerScheduledMessagePicker',
	components: { MessengerAirPopup, UiButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		initialSendAt: {
			type: Number,
			default: 0,
		},
		isSubmitting: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['select', 'close'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	data(): PickerData
	{
		return {
			selectedSendAt: 0,
			isSelectionInWindow: true,
			datePicker: null,
		};
	},
	computed: {
		isConfirmDisabled(): boolean
		{
			return this.isSubmitting || !this.isSelectionInWindow;
		},
		presets(): Preset[]
		{
			return [
				{
					label: this.loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_PRESET_IN_HOUR'),
					value: toPickerDate(presetInHour()),
				},
				{
					label: this.loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_PRESET_TOMORROW_MORNING'),
					value: toPickerDate(presetTomorrowMorning()),
				},
				{
					label: this.loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_PRESET_TOMORROW_EVENING'),
					value: toPickerDate(presetTomorrowEvening()),
				},
			];
		},
	},
	created(): void
	{
		this.selectedSendAt = this.getInitialSendAt();
	},
	mounted(): void
	{
		const datePicker = markRaw(new DatePicker(this.getPickerOptions()));
		this.datePicker = datePicker;
		datePicker.show();
		datePicker.getPicker('day')?.subscribe('onTimeClick', this.refreshWindowState);
		Event.bind(this.getCalendarNode(), 'click', this.handleCalendarClick, true);
		this.refreshWindowState();
	},
	beforeUnmount(): void
	{
		Event.unbind(this.getCalendarNode(), 'click', this.handleCalendarClick, true);
		this.datePicker?.destroy();
	},
	methods: {
		getInitialSendAt(): number
		{
			if (this.initialSendAt > 0)
			{
				return this.initialSendAt;
			}

			return recallSendAt(this.dialogId) ?? defaultSendAt();
		},
		getCalendarNode(): HTMLElement
		{
			return this.$refs.picker as HTMLElement;
		},
		getPickerOptions(): DatePickerOptions
		{
			// minuteStep is typed as a boolean in ui.date-picker, while the picker itself validates a number
			const minuteStep = 1 as unknown as DatePickerOptions['minuteStep'];

			return {
				targetNode: this.getCalendarNode(),
				inline: true,
				enableTime: true,
				minuteStep,
				selectionMode: 'single',
				selectedDates: [toPickerDate(this.selectedSendAt)],
				minDate: toPickerDate(minSendAt()),
				maxDate: toPickerDate(maxSendAt()),
				restrictNavigation: true,
				presets: this.presets,
				events: {
					[DatePickerEvent.SELECT]: this.handlePickerSelect,
				},
			};
		},
		handlePickerSelect(event: BaseEvent): void
		{
			const { date } = event.getData();
			this.selectedSendAt = fromPickerDate(date);
			this.refreshWindowState();
		},
		// the calendar knows nothing of a send window: an hour out of it is painted as such but still gets
		// selected on a click and on Enter alike. The event is caught on the way down, before the calendar
		handleCalendarClick(event: MouseEvent): void
		{
			if (isUnavailableTime(event.target))
			{
				this.keepFromCalendar(event);

				return;
			}

			this.selectCorrectedSendAt(event);
		},
		// an hour keeps the minutes of the selection and a day keeps its time, and the calendar drops without
		// a word a click that lands out of its bounds this way, although the hour or the day is within reach
		selectCorrectedSendAt(event: MouseEvent): void
		{
			const correctedSendAt = correctedSendAtOfClick(event.target, this.selectedSendAt);
			if (correctedSendAt === null)
			{
				return;
			}

			this.keepFromCalendar(event);
			this.datePicker?.selectDate(toPickerDate(correctedSendAt));
		},
		keepFromCalendar(event: MouseEvent): void
		{
			event.preventDefault();
			event.stopPropagation();
		},
		refreshWindowState(): void
		{
			this.isSelectionInWindow = isValid(this.selectedSendAt);
			markUnavailableTimes(this.datePicker, this.selectedSendAt);
		},
		handleConfirm(): void
		{
			// the window moves while the dialog stays open: the moment chosen a while ago may have left it
			this.refreshWindowState();
			if (this.isConfirmDisabled)
			{
				return;
			}

			rememberSendAt(this.dialogId, this.selectedSendAt);
			this.$emit('select', this.selectedSendAt);
		},
		handleClose(): void
		{
			this.$emit('close');
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<MessengerAirPopup
			id="im-scheduled-message-picker"
			test-id="im-scheduled-message-picker"
			:title="loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_TITLE')"
			has-overlay
			@close="handleClose"
		>
			<div class="bx-im-scheduled-message-picker">
				<div
					ref="picker"
					class="bx-im-scheduled-message-picker__calendar"
					data-testid="im-scheduled-message-picker-calendar"
				></div>
				<div class="bx-im-scheduled-message-picker__actions">
					<div data-testid="im-scheduled-message-picker-cancel">
						<UiButton
							:text="loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_CANCEL')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.PLAIN"
							@click="handleClose"
						/>
					</div>
					<div data-testid="im-scheduled-message-picker-confirm">
						<UiButton
							:text="loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_CONFIRM')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.FILLED"
							:disabled="isConfirmDisabled"
							:loading="isSubmitting"
							@click="handleConfirm"
						/>
					</div>
				</div>
			</div>
		</MessengerAirPopup>
	`,
});
