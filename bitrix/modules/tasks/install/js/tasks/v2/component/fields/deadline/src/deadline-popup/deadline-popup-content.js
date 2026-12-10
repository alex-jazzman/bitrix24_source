import { Dom, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import type { BaseEvent } from 'main.core.events';

import { ref } from 'ui.vue3';
import { DatePicker, DatePickerEvent, createDate } from 'ui.date-picker';

import { Analytics } from 'tasks.v2.const';
import { calendar } from 'tasks.v2.lib.calendar';
import { deadlineRules } from 'tasks.v2.lib.deadline-rules';
import { timezone } from 'tasks.v2.lib.timezone';
import { analytics } from 'tasks.v2.lib.analytics';
import { taskService } from 'tasks.v2.provider.service.task-service';
import type { TaskModel } from 'tasks.v2.model.tasks';

import './deadline-popup-content.css';

type Preset = {
	label: string,
	value: Date,
	subtitle: string,
};

const DUPLICATE_PRESET_PRIORITY_STEP_MS = 1000;

// The picker's presets column has a hard min-width and does not wrap under the calendar, so below
// this width the popup would push the page into horizontal scrolling (WCAG 1.4.10) and gets the
// calendar alone. deadline-popup-content.css repeats the breakpoint to shrink --picker-width.
const NARROW_VIEWPORT_QUERY = '(max-width: 480px)';

// @vue/component
export const DeadlinePopupContent = {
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
	},
	emits: ['update', 'close'],
	setup(): Object
	{
		const viewportMediaQuery = window.matchMedia(NARROW_VIEWPORT_QUERY);

		return {
			today: new Date(),
			viewportMediaQuery,
			isNarrowViewport: ref(viewportMediaQuery.matches),
			/** @type DatePicker */
			datePicker: null,
			/** @type ?HTMLElement */
			describedDialog: null,
			dateTs: null,
			hour: null,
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
		limitReasonId(): string
		{
			return `tasks-deadline-limit-reason-${this.taskId}`;
		},
	},
	watch: {
		maxDeadlineDate(maxDeadlineDate: Date | null, previousDate: Date | null): void
		{
			// the computed builds a new Date on every evaluation, so without this comparison any task
			// update would re-render the calendar with the very same limit
			if (maxDeadlineDate?.getTime() === previousDate?.getTime())
			{
				return;
			}

			const wasFocused = this.datePicker.isFocused();
			this.datePicker.setMaxDate(maxDeadlineDate);
			// setMaxDate re-renders the days only, while the disabled state of the presets is
			// recalculated by setPresets alone
			this.syncPickerPresets(wasFocused);
		},
		limitHintText: {
			// post-flush: the dialog may only point at the reason once Vue has put it in the tree
			flush: 'post',
			handler(): void
			{
				this.syncLimitDescription();
			},
		},
	},
	created(): void
	{
		this.datePicker = this.createDatePicker();
		this.viewportMediaQuery.addEventListener('change', this.handleViewportChange);

		const date = new Date(this.task.deadlineTs + timezone.getOffset(this.task.deadlineTs));
		this.dateTs = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
		this.hour = date.getHours();
	},
	mounted(): void
	{
		this.datePicker.setTargetNode(this.$refs.picker);
		this.datePicker.show();
		this.syncLimitDescription();
	},
	beforeUnmount(): void
	{
		// the dialog can outlive this content: main.popup keeps its container, so the link has to be
		// taken back while $el is still in the tree
		this.syncLimitDescription(false);
		this.viewportMediaQuery.removeEventListener('change', this.handleViewportChange);
		this.datePicker.destroy();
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
			this.isNarrowViewport = event.matches;
			this.syncPickerPresets();
		},
		syncPickerPresets(wasFocused: boolean = this.datePicker.isFocused()): void
		{
			this.datePicker.setPresets(this.pickerPresets);

			if (wasFocused && !this.datePicker.isFocused())
			{
				this.datePicker.focus();
			}
		},
		// not annotated DatePickerOptions: that type requires targetNode, which an inline picker only
		// gets in mounted(), and selectionMode, which stays at the picker's own default
		createDatePickerOptions(): Object
		{
			const offset = timezone.getOffset(this.task.deadlineTs);

			return {
				selectedDates: this.task.deadlineTs ? [this.task.deadlineTs + offset] : null,
				defaultTime: calendar.dayEndTime,
				inline: true,
				enableTime: true,
				maxDate: this.maxDeadlineDate,
				// the limit forbids selection, not browsing: months past it stay reachable
				restrictNavigation: false,
				presets: this.pickerPresets,
				events: {
					[DatePickerEvent.SELECT]: (event: BaseEvent) => {
						const { date } = event.getData();
						const deadlineDate = this.resolveDeadlineDate(date);
						const dateTs = calendar.createDateFromUtc(deadlineDate).getTime();
						this.$emit('update', dateTs - timezone.getOffset(dateTs));
					},
					[DatePickerEvent.PRESET_SELECT]: () => {
						this.sendAnalytics(Analytics.Element.DeadlinePreset);
						this.close();
					},
				},
			};
		},
		createDatePicker(): DatePicker
		{
			const picker = new DatePicker(this.createDatePickerOptions());

			picker.getPicker('day').subscribe('onSelect', (event: BaseEvent) => {
				const { year, month, day } = event.getData();
				const dateTs = new Date(year, month, day).getTime();

				this.close();
				this.sendAnalytics(Analytics.Element.Calendar);

				this.dateTs = dateTs;
			});

			picker.getPicker('time').subscribe('onSelect', (event: BaseEvent) => {
				const { hour, minute } = event.getData();
				if (Number.isInteger(minute) || hour === this.hour)
				{
					this.close();
				}

				this.hour = hour;
			});

			return picker;
		},
		// main.popup reads ariaDescribedBy once, while building the dialog — that happens before this
		// content mounts, so the link to the reason is written on the live dialog instead
		syncLimitDescription(isDescribed: boolean = Boolean(this.limitHintText)): void
		{
			// the dialog is remembered while the content is still in the tree: by the time the link is
			// taken back the root can already be detached, and $el would no longer reach the dialog
			//
			// no dialog at all means the content was mounted outside main.popup: the reason itself
			// stays visible, only the programmatic link to it is lost
			const dialog = this.$el?.closest('[role="dialog"]') ?? this.describedDialog;
			if (!dialog)
			{
				return;
			}

			this.describedDialog = isDescribed ? dialog : null;

			// the dialog may be described by something else, so only our own id is added and removed
			const describedBy = (dialog.getAttribute('aria-describedby') ?? '')
				.split(/\s+/)
				.filter((id: string) => id !== '' && id !== this.limitReasonId);

			if (isDescribed)
			{
				describedBy.push(this.limitReasonId);
			}

			Dom.attr(dialog, 'aria-describedby', describedBy.length > 0 ? describedBy.join(' ') : null);
		},
		close(): void
		{
			this.$emit('close');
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
	template: `
		<div class="tasks-field-deadline-popup" data-testid="tasks-deadline-popup">
			<div class="tasks-field-deadline-picker-container">
				<div
					class="tasks-field-deadline-picker"
					ref="picker"
					data-testid="tasks-deadline-date-picker"
				/>
			</div>
			<div
				v-if="limitHintText"
				:id="limitReasonId"
				class="tasks-field-deadline-limit-reason"
				role="note"
				data-testid="tasks-deadline-limit-reason"
			>
				{{ limitHintText }}
			</div>
			<div v-if="false" class="tasks-field-deadline-settings">
			</div>
		</div>
	`,
};
