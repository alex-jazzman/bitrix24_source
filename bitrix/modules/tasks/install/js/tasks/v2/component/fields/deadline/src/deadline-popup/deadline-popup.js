import { Event, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { type BaseEvent } from 'main.core.events';
import { type PositionEvent } from 'main.popup';

import { ref } from 'ui.vue3';
import { DatePicker, DatePickerEvent, createDate } from 'ui.date-picker';

import { Analytics } from 'tasks.v2.const';
import { calendar } from 'tasks.v2.lib.calendar';
import { deadlineRules } from 'tasks.v2.lib.deadline-rules';
import { timezone } from 'tasks.v2.lib.timezone';
import { analytics } from 'tasks.v2.lib.analytics';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { clampPopupPosition, getDocumentViewport, getPopupOffsetLeft } from './popup-position';

type Preset = {
	label: string,
	value: Date,
	subtitle: string,
};

const DUPLICATE_PRESET_PRIORITY_STEP_MS = 1000;

// The picker's presets column has a hard min-width and does not wrap under the calendar, so below
// this width the popup would push the page into horizontal scrolling (WCAG 1.4.10) and gets the
// calendar alone.
const NARROW_VIEWPORT_QUERY = '(max-width: 480px)';

// The popup, its focus trap, Esc and closing by an outside click belong to DatePicker in popup mode:
// this component only configures it and translates its events into update:deadlineTs and close.
// @vue/component
export const DeadlinePopup = {
	inject: {
		analytics: {},
		cardType: {},
		analyticsSubSection: {
			default: Analytics.SubSection.TaskCard,
		},
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		deadlineTs: {
			type: [Number, null],
			required: true,
		},
		bindElement: {
			type: HTMLElement,
			required: true,
		},
		coordinates: {
			type: Object,
			default: null,
		},
	},
	emits: ['update:deadlineTs', 'close'],
	setup(): Object
	{
		const viewportMediaQuery = window.matchMedia(NARROW_VIEWPORT_QUERY);

		return {
			today: new Date(),
			viewportMediaQuery,
			isNarrowViewport: ref(viewportMediaQuery.matches),
			/** @type ?DatePicker */
			datePicker: null,
			hour: null,
			isClosing: false,
		};
	},
	computed: {
		task(): TaskModel
		{
			return taskService.getStoreTask(this.taskId);
		},
		maxDeadlineDate(): Date | null
		{
			if (deadlineRules.canChangeWithoutLimitation(this.taskId) || !this.task.maxDeadlineChangeDate)
			{
				return null;
			}

			const dateFormat = DateTimeFormat.getFormat('FORMAT_DATETIME');
			const maxDeadlineDate = createDate(this.task.maxDeadlineChangeDate, dateFormat);
			if (maxDeadlineDate === null)
			{
				return null;
			}

			// presets carry a time and are checked against the limit down to it, days are not:
			// the end of the day keeps the whole limit day available to both
			maxDeadlineDate.setUTCHours(23, 59, 59, 0);

			return maxDeadlineDate;
		},
		presets(): Preset[]
		{
			const [year, month, date] = [this.today.getFullYear(), this.today.getMonth(), this.today.getDate()];
			const [endHour, endMinute] = calendar.dayEndTime.split(':').map(Number);
			const format = DateTimeFormat.getFormat('DAY_OF_WEEK_MONTH_FORMAT');

			const allPresets = [
				{
					label: this.loc('TASKS_V2_DEADLINE_TODAY'),
					value: new Date(year, month, date, endHour, endMinute),
				},
				{
					label: this.loc('TASKS_V2_DEADLINE_TOMORROW'),
					value: new Date(year, month, date + 1, endHour, endMinute),
				},
				{
					label: this.loc('TASKS_V2_DEADLINE_IN_THE_END_OF_THE_WEEK'),
					value: new Date(year, month, date - this.today.getDay() + 5, endHour, endMinute),
				},
				{
					label: this.loc('TASKS_V2_DEADLINE_IN_A_WEEK'),
					value: new Date(year, month, date + 7, endHour, endMinute),
				},
				{
					label: this.loc('TASKS_V2_DEADLINE_IN_THE_END_OF_THE_MONTH'),
					value: new Date(year, month + 1, 0, endHour, endMinute),
				},
			];

			return allPresets.map((preset: { label: string, value: Date }): Preset => ({
				...preset,
				subtitle: DateTimeFormat.format(format, preset.value),
			}));
		},
		pickerPresets(): Preset[]
		{
			if (this.isNarrowViewport)
			{
				return [];
			}

			const usedDateTimes = new Set();

			return this.presets.map((preset: Preset): Preset => {
				let value = new Date(preset.value);
				while (usedDateTimes.has(value.getTime()))
				{
					value = new Date(value.getTime() + DUPLICATE_PRESET_PRIORITY_STEP_MS);
				}

				usedDateTimes.add(value.getTime());

				return { ...preset, value };
			});
		},
		limitHintText(): string
		{
			if (!this.maxDeadlineDate)
			{
				return '';
			}

			const format = DateTimeFormat.getFormat('DAY_MONTH_FORMAT');
			// the limit is a UTC wrapper pinned to the end of the day, so formatting it in the
			// browser timezone would name the next day
			const date = DateTimeFormat.format(format, this.maxDeadlineDate.getTime() / 1000, null, true);

			return this.loc('TASKS_V2_DEADLINE_CAN_MAX_CHANGE_DATE_HINT', { '#DATE#': date });
		},
	},
	watch: {
		maxDeadlineDate(maxDeadlineDate: Date | null, previousDate: Date | null): void
		{
			// the computed builds a new Date on every evaluation, so without this comparison any task
			// update would re-render the calendar with the very same limit
			if (this.datePicker === null || maxDeadlineDate?.getTime() === previousDate?.getTime())
			{
				return;
			}

			const wasFocused = this.datePicker.isFocused();
			this.datePicker.setMaxDate(maxDeadlineDate);
			// setMaxDate re-renders the days only, while the disabled state of the presets is
			// recalculated by setPresets alone
			this.syncPickerPresets(wasFocused);
		},
		limitHintText(limitHintText: string): void
		{
			this.datePicker?.setMaxDateHint(limitHintText || null);
		},
	},
	created(): void
	{
		const date = new Date(this.task.deadlineTs + timezone.getOffset(this.task.deadlineTs));
		this.hour = date.getHours();

		this.datePicker = this.createDatePicker();
		Event.bind(this.viewportMediaQuery, 'change', this.handleViewportChange);
	},
	mounted(): void
	{
		this.datePicker.show();
	},
	beforeUnmount(): void
	{
		this.isClosing = true;
		Event.unbind(this.viewportMediaQuery, 'change', this.handleViewportChange);
		this.datePicker.destroy();
		this.datePicker = null;
	},
	methods: {
		resolveDeadlineDate(date: Date): Date
		{
			const presetIndex = this.pickerPresets.findIndex((preset: Preset): boolean => {
				return preset.value.getTime() === date.getTime();
			});

			return presetIndex === -1 ? date : this.presets[presetIndex].value;
		},
		handleViewportChange(event: MediaQueryListEvent): void
		{
			if (this.datePicker === null)
			{
				return;
			}

			this.isNarrowViewport = event.matches;
			this.syncPickerPresets();
			this.datePicker.adjustPosition();
		},
		syncPickerPresets(wasFocused: boolean = this.datePicker.isFocused()): void
		{
			this.datePicker.setPresets(this.pickerPresets);

			if (wasFocused && !this.datePicker.isFocused())
			{
				this.datePicker.focus();
			}
		},
		handleBeforeAdjustPosition(event: PositionEvent): void
		{
			const popupContainer = event.getTarget().getPopupContainer();
			const position = clampPopupPosition(
				{ left: event.left, top: event.top },
				{ width: popupContainer.offsetWidth, height: popupContainer.offsetHeight },
				getDocumentViewport(),
			);

			// main.popup writes the position it reads back from the event
			Object.assign(event, position);
		},
		// not annotated DatePickerOptions: selectionMode stays at the picker's own default
		createDatePickerOptions(): Object
		{
			const offset = timezone.getOffset(this.task.deadlineTs);

			return {
				targetNode: this.bindElement,
				selectedDates: this.task.deadlineTs ? [this.task.deadlineTs + offset] : null,
				defaultTime: calendar.dayEndTime,
				enableTime: true,
				// the picker would otherwise hide itself before the selection handlers below decide on closing
				hideOnSelect: false,
				maxDate: this.maxDeadlineDate,
				maxDateHint: this.limitHintText || null,
				// the limit forbids selection, not browsing: months past it stay reachable
				restrictNavigation: false,
				presets: this.pickerPresets,
				popupOptions: {
					id: `tasks-field-deadline-popup-${this.taskId}`,
					ariaLabel: this.loc('TASKS_V2_DEADLINE_ARIA_LABEL'),
					offsetLeft: getPopupOffsetLeft(this.bindElement.getBoundingClientRect(), this.coordinates),
					targetContainer: document.body,
					events: {
						onBeforeAdjustPosition: this.handleBeforeAdjustPosition,
					},
				},
				events: {
					[DatePickerEvent.SELECT]: (event: BaseEvent) => {
						const { date } = event.getData();
						const deadlineDate = this.resolveDeadlineDate(date);
						const dateTs = calendar.createDateFromUtc(deadlineDate).getTime();
						this.$emit('update:deadlineTs', dateTs - timezone.getOffset(dateTs));
					},
					[DatePickerEvent.PRESET_SELECT]: () => {
						this.sendAnalytics(Analytics.Element.DeadlinePreset);
						this.requestClose();
					},
				},
			};
		},
		// the day and time subscriptions come after the constructor, so the picker's own selection
		// handlers run first and SELECT has already reported the picked date
		createDatePicker(): DatePicker
		{
			const picker = new DatePicker(this.createDatePickerOptions());

			picker.subscribe('onHide', this.requestClose);
			picker.getPicker('day').subscribe('onSelect', this.handleDaySelect);
			picker.getPicker('time').subscribe('onSelect', this.handleTimeSelect);

			return picker;
		},
		handleDaySelect(): void
		{
			this.sendAnalytics(Analytics.Element.Calendar);
			this.requestClose();
		},
		handleTimeSelect(event: BaseEvent): void
		{
			const { hour, minute } = event.getData();
			if (Number.isInteger(minute) || hour === this.hour)
			{
				this.requestClose();
			}

			this.hour = hour;
		},
		// A selection hides the popup, and hiding reports onHide back here, so the flag lets a single
		// close through. The close is deferred: a consumer unmounting on it destroys the picker, which
		// must not happen while the picker is still inside its own event handler.
		requestClose(): void
		{
			if (this.isClosing)
			{
				return;
			}

			this.isClosing = true;
			this.datePicker.hide();

			queueMicrotask(() => {
				if (this.datePicker !== null)
				{
					this.$emit('close');
				}
			});
		},
		sendAnalytics(element: string): void
		{
			analytics.sendDeadlineSet(this.analytics, {
				element,
				cardType: this.cardType,
				subSection: this.analyticsSubSection,
				taskId: Type.isNumber(this.taskId) ? this.taskId : 0,
				viewersCount: this.task.auditorsIds?.length ?? 0,
				coexecutorsCount: this.task.accomplicesIds?.length ?? 0,
			});
		},
	},
	render: () => null,
};
