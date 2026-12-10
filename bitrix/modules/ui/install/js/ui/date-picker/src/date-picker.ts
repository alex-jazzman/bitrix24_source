import { Dom, Extension, Tag, Type, Loc, Event, Text } from 'main.core';
import { type BaseCache, MemoryCache } from 'main.core.cache';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { DateTimeFormat } from 'main.date';
import { Popup, type PopupOptions } from 'main.popup';
import { FocusZone, LiveAnnouncer, type InputModality } from 'ui.a11y';

import { type BasePicker } from './base-picker';

import {
	type DatePickerTarget,
	type DatePickerView,
	type DatePickerTimeMode,
	type SelectionOptions,
	type FocusDateOptions,
	type ExtraDateMatcher,
	type DatePickerSelectionMode,
	type DayColorOptions,
	type DateLike,
	type DatePickerOptions,
	type DatePickerPreset,
	type DatePickerType,
	type DayColor,
	type DayMark,
	type DayMarkOptions,
	type DateLikeMatcher,
	type DateMatcher,
	type DisabledDateLikeMatcher,
	type DisabledDateRule,
} from './date-picker-options';

import { DayPicker } from './day-picker';
import { DatePickerEvent } from './date-picker-event';
import { addDate } from './helpers/add-date';
import { addToRange } from './helpers/add-to-range';
import { ceilDate } from './helpers/ceil-date';
import { cloneDate } from './helpers/clone-date';

import { createDate } from './helpers/create-date';
import { createUtcDate } from './helpers/create-utc-date';
import { floorDate } from './helpers/floor-date';
import { getDate, type DateComponents } from './helpers/get-date';
import { getFocusableBoundaryElements } from './helpers/get-focusable-boundary-elements';
import { getGridStartDate } from './helpers/get-grid-start-date';
import { getPresetSubtitle } from './helpers/get-preset-subtitle';
import { isDateLike } from './helpers/is-date-like';
import { isDatesEqual } from './helpers/is-dates-equal';
import { isValidDate } from './helpers/is-valid-date';
import { resolvePresetValue } from './helpers/resolve-preset-value';
import { setTime } from './helpers/set-time';
import { toComparable } from './helpers/to-comparable';
import { isDateMatch } from './helpers/is-date-match';
import { KeyboardNavigation } from './keyboard-navigation';
import { MonthPicker } from './month-picker';
import {
	type BasePickerApi,
	type DayPickerApi,
	type MonthPickerApi,
	type TimePickerGridApi,
	type TimePickerWheelApi,
	type YearPickerApi,
} from './picker-api';
import { TimePickerWheel } from './time-picker-wheel';
import { TimePickerGrid } from './time-picker-grid';
import { YearPicker } from './year-picker';

import './css/date-picker.css';

type BoundInput = HTMLInputElement | HTMLTextAreaElement;

let singleOpenDatePicker: DatePicker | null = null;

// Marks an input as bound to a widget instance: the popup focus trap keeps such inputs out of the isolation.
const BOUND_INPUT_ATTRIBUTE = 'data-ui-date-picker-input';

// The same for the label of a bound input: an isolated label is read as hidden and costs the field its name.
const BOUND_INPUT_LABEL_ATTRIBUTE = 'data-ui-date-picker-input-label';

// A year outside this range breaks the backend date types, so only a consumer bound may reach past it.
const MIN_SUPPORTED_DATE: Date = createUtcDate(1900, 0, 1);
const MAX_SUPPORTED_DATE: Date = createUtcDate(2100, 11, 31, 23, 59, 59, 999);

// The widget bounds never change, so their comparable values are built once.
const MIN_SUPPORTED_COMPARABLE = toComparableByPrecision(MIN_SUPPORTED_DATE);
const MAX_SUPPORTED_COMPARABLE = toComparableByPrecision(MAX_SUPPORTED_DATE);

function toComparableByPrecision(date: Date): Record<string, number>
{
	return {
		year: toComparable(date, 'year'),
		month: toComparable(date, 'month'),
		day: toComparable(date, 'day'),
		datetime: toComparable(date, 'datetime'),
	};
}

/**
 * @namespace BX.UI.DatePicker
 */
export class DatePicker extends EventEmitter
{
	#id: string = null!;
	#viewDate: Date = null!;
	#startDate: Date | null = null;
	#selectedDates: Date[] = [];
	#focusDate: Date | null = null;
	#focusInputModality: InputModality | null = null;
	#periodBoundaryAnnounced: boolean = false;
	#markedInputLabels: Set<HTMLElement> = new Set();

	#type: DatePickerType = 'date';
	#currentView: DatePickerView | null = null;
	#selectionMode: DatePickerSelectionMode = 'single';
	#views: Map<string, BasePicker> = new Map();

	#firstWeekDay: number = 1;
	#showWeekDays: boolean = true;
	#showWeekNumbers: boolean = false;
	#showOutsideDays: boolean = true;
	#showToday: boolean = true;
	#numberOfMonths: number = 1;

	#maxDays: number = Infinity;
	#minDays: number = 0;
	#minDate: Date | null = null;
	#maxDate: Date | null = null;
	#minDateHint: string | null = null;
	#maxDateHint: string | null = null;
	#restrictNavigation: boolean = true;
	#fullYear: boolean = false;

	#weekends: number[] = [0, 6];
	#holidays: Array<[number, number]> = [];
	#workdays: Array<[number, number]> = [];
	#enableTime: boolean = false;
	#allowSeconds: boolean = false;
	#amPmMode: boolean = false;
	#minuteStep: number = 5;
	#defaultTime: string = '00:00:00';
	#defaultTimeSpan: number = 60;
	#timePickerStyle: 'wheel' | 'grid' = 'grid';
	#cutZeroTime: boolean = true;

	#targetNode: DatePickerTarget | null = null;
	#inputField: BoundInput | null = null;
	#rangeStartInput: BoundInput | null = null;
	#rangeEndInput: BoundInput | null = null;
	#originalInputAttributes: WeakMap<HTMLElement, { [name: string]: string | null }> = new WeakMap();
	#useInputEvents: boolean = true;
	#dateSeparator: string = ', ';

	#popup: Popup | null = null;
	#popupOptions: PopupOptions = {};
	#hideByEsc: boolean = true;
	#autoHide: boolean = true;
	#cacheable: boolean = true;
	#singleOpening: boolean = true;

	#refs: BaseCache<HTMLElement | ((event: Event) => void)> = new MemoryCache();
	#rendered: boolean = false;
	#inline: boolean = false;
	#autoFocus: boolean = true;

	#dateFormat: string = null!;
	#timeFormat: string = null!;

	#toggleSelected: boolean | null = null;
	#hideOnSelect: boolean = true;
	#locale: string | null = null;
	#hideHeader: boolean = false;

	#dayColors: DayColor[] = [];
	#dayMarks: DayMark[] = [];
	#disabledDateMatchers: DateMatcher[] = [];
	#disabledDateHints: Array<{ matchers: DateMatcher[], hint: string }> = [];

	#presets: DatePickerPreset[] = [];
	#presetsContainer: HTMLElement | null = null;
	#presetsFocusZone: FocusZone | null = null;

	#keyboardNavigation: KeyboardNavigation | null = null;
	#destroying: boolean = false;
	#emittingViewDateChange: boolean = false;

	constructor(pickerOptions?: DatePickerOptions | null)
	{
		super();
		this.setEventNamespace('BX.UI.DatePicker');

		const settings = Extension.getSettings('ui.date-picker');
		const options: DatePickerOptions = Type.isPlainObject(pickerOptions) ? pickerOptions : {};

		this.#id = Text.getRandom();
		this.#setType(options.type);
		this.#setSelectionMode(options.selectionMode);

		this.#locale = Type.isStringFilled(options.locale) ? options.locale : settings.get('locale', 'en');

		this.#enableTime = Type.isBoolean(options.enableTime) ? options.enableTime : this.#enableTime;
		if (this.isMultipleMode())
		{
			this.#enableTime = false;
		}

		this.#allowSeconds = Type.isBoolean(options.allowSeconds) ? options.allowSeconds : this.#allowSeconds;
		this.#amPmMode = Type.isBoolean(options.amPmMode) ? options.amPmMode : DateTimeFormat.isAmPmMode(false);
		this.#cutZeroTime = Type.isBoolean(options.cutZeroTime) ? options.cutZeroTime : this.#cutZeroTime;
		this.#dateFormat = Type.isStringFilled(options.dateFormat) ? options.dateFormat : this.#getDefaultDateFormat();

		this.setDefaultTime(options.defaultTime);
		this.setDefaultTimeSpan(options.defaultTimeSpan);

		this.#timeFormat = (
			Type.isStringFilled(options.timeFormat)
				? options.timeFormat
				: DateTimeFormat.getFormat(this.#allowSeconds ? 'LONG_TIME_FORMAT' : 'SHORT_TIME_FORMAT')!
		);

		this.#minuteStep = (
			Type.isNumber(options.minuteStep) && [1, 5, 10, 15, 30].includes(options.minuteStep)
				? options.minuteStep
				: this.#minuteStep
		);

		this.#timePickerStyle = options.timePickerStyle === 'wheel' ? 'wheel' : this.#timePickerStyle;

		this.#viewDate = this.getToday();

		this.#useInputEvents = Type.isBoolean(options.useInputEvents) ? options.useInputEvents : this.#useInputEvents;
		this.setAutoFocus(options.autoFocus);
		this.setInputField(options.inputField);
		this.setRangeStartInput(options.rangeStartInput);
		this.setRangeEndInput(options.rangeEndInput);
		this.setDateSeparator(options.dateSeparator);

		// A single date given instead of a list has always been ignored here.
		this.selectDates(Type.isArray(options.selectedDates) ? options.selectedDates : [], { emitEvents: false });

		this.#startDate = isDateLike(options.startDate) ? this.createDate(options.startDate) : null;
		const viewDate = this.getDefaultViewDate();
		this.setViewDate(viewDate);

		this.#inline = options.inline === true;

		let firstWeekDay = settings.get('firstWeekDay', this.#firstWeekDay);
		firstWeekDay = Type.isNumber(options.firstWeekDay) ? options.firstWeekDay : firstWeekDay;
		this.#firstWeekDay = Math.min(Math.max(0, firstWeekDay), 6);

		this.#numberOfMonths = Type.isNumber(options.numberOfMonths) ? options.numberOfMonths : this.#numberOfMonths;
		this.#fullYear = options.fullYear === true;
		if (this.#fullYear)
		{
			this.#enableTime = false;
			this.#numberOfMonths = 12;
			this.setViewDate(createUtcDate(viewDate.getUTCFullYear(), 0, 1));
		}

		this.#showWeekDays = Type.isBoolean(options.showWeekDays) ? options.showWeekDays : this.#showWeekDays;
		this.#showWeekNumbers = Type.isBoolean(options.showWeekNumbers) ? options.showWeekNumbers : this.#showWeekNumbers;
		this.#showToday = Type.isBoolean(options.showToday) ? options.showToday : this.#showToday;

		const defaultWeekends = settings.get('weekends', []);
		this.#weekends = (
			Type.isArray(options.weekends)
				? options.weekends
				: (Type.isArrayFilled(defaultWeekends) ? defaultWeekends as number[] : this.#weekends)
		);

		const defaultHolidays = settings.get('holidays', []);
		this.#holidays = Type.isArray(options.holidays) ? options.holidays : defaultHolidays;

		const defaultWorkdays = settings.get('workdays', []);
		this.#workdays = Type.isArray(options.workdays) ? options.workdays : defaultWorkdays;

		this.#showOutsideDays = this.#numberOfMonths > 1 ? false : this.#showOutsideDays;
		this.#showOutsideDays = Type.isBoolean(options.showOutsideDays) ? options.showOutsideDays : this.#showOutsideDays;

		this.#popupOptions = Type.isPlainObject(options.popupOptions) ? options.popupOptions : this.#popupOptions;

		this.setMinDays(options.minDays);
		this.setMaxDays(options.maxDays);
		this.setMinDate(options.minDate);
		this.setMaxDate(options.maxDate);
		this.setMinDateHint(options.minDateHint);
		this.setMaxDateHint(options.maxDateHint);
		this.setRestrictNavigation(options.restrictNavigation);
		this.setHideOnSelect(options.hideOnSelect);
		this.setTargetNode(options.targetNode);
		this.setToggleSelected(options.toggleSelected);
		this.setAutoHide(options.autoHide);
		this.setHideByEsc(options.hideByEsc);
		this.setCacheable(options.cacheable);
		this.setSingleOpening(options.singleOpening);
		this.setDayColors(options.dayColors);
		this.setDayMarks(options.dayMarks);
		this.setDisabledDates(options.disabledDates);
		this.setHideHeader(options.hideHeader);
		this.setPresets(options.presets);

		this.subscribeFromOptions(options.events ?? {});
		this.#keyboardNavigation = new KeyboardNavigation(this);
	}

	getId(): string
	{
		return this.#id;
	}

	setViewDate(date: DateLike)
	{
		let newDate = this.createDate(date);
		// An invalid date never equals itself, so the view date change notification would loop forever.
		if (newDate === null || !isValidDate(newDate))
		{
			return;
		}

		newDate = setTime(newDate, 0, 0, 0);

		const prevViewDate = this.#viewDate;
		this.#viewDate = newDate;
		this.#resetPeriodBoundaryAnnounce();

		if (this.isDateOutOfView(this.getFocusDate()))
		{
			const keepFocusInGrid = this.#isDayCellFocused();
			this.setFocusDate(null, { adjustViewDate: false, render: false });

			// Day cells are reused between periods, so a focused cell would keep the focus while showing another date.
			if (keepFocusInGrid)
			{
				this.setFocusDate(this.getInitialFocusDate(), {
					adjustViewDate: false,
					render: false,
					inputModality: 'keyboard',
				});
			}
		}

		if (this.isRendered())
		{
			this.getPicker()!.render();
		}

		this.#emitViewDateChange(prevViewDate);
	}

	#isDayCellFocused(): boolean
	{
		if (this.getCurrentView() !== 'day')
		{
			return false;
		}

		const rootContainer = this.getRootContainer();
		const activeElement = rootContainer.ownerDocument.activeElement;

		return (
			Type.isElementNode(activeElement)
			&& rootContainer.contains(activeElement)
			&& activeElement.getAttribute('role') === 'gridcell'
			&& activeElement.hasAttribute('data-day')
		);
	}

	#emitViewDateChange(prevViewDate: Date | null): void
	{
		if (!this.isRendered() || isDatesEqual(prevViewDate, this.#viewDate, 'month'))
		{
			return;
		}

		// A handler is free to change the view date again; the outer call publishes the final state.
		if (this.#emittingViewDateChange)
		{
			return;
		}

		this.#emittingViewDateChange = true;
		try
		{
			let publishedViewDate = null;
			while (publishedViewDate === null || !isDatesEqual(publishedViewDate, this.#viewDate, 'month'))
			{
				publishedViewDate = cloneDate(this.#viewDate);
				const { dateFrom, dateTo } = this.getViewRange();

				this.emit(DatePickerEvent.VIEW_DATE_CHANGE, {
					viewDate: publishedViewDate,
					dateFrom,
					dateTo,
					view: this.getCurrentView(),
				});
			}
		}
		finally
		{
			this.#emittingViewDateChange = false;
		}
	}

	getViewDate(): Date
	{
		return this.#viewDate;
	}

	getDefaultViewDate(): Date
	{
		return this.getSelectedDate() || this.#startDate || this.getToday();
	}

	adjustViewDate(date: Date): void
	{
		if (this.isSingleMode())
		{
			if (this.getNumberOfMonths() === 1)
			{
				if (!isDatesEqual(date, this.getViewDate(), 'month'))
				{
					this.setViewDate(createUtcDate(date.getUTCFullYear(), date.getUTCMonth()));
				}
			}
			else
			{
				const { year, month } = this.getViewDateParts();
				const firstMonth = createUtcDate(year, month);
				const lastMonth = ceilDate(createUtcDate(year, month + this.getNumberOfMonths() - 1), 'month');
				if (date < firstMonth || date >= lastMonth)
				{
					this.setViewDate(createUtcDate(date.getUTCFullYear(), date.getUTCMonth()));
				}
			}
		}
		else
		{
			const dayPicker: DayPickerApi = this.getPicker('day');
			const months = dayPicker.getMonths();
			const firstDay = months[0].weeks[0][0].date;
			const lastDay = months.at(-1)!.weeks.at(-1)!.at(-1)!.date;
			if (date < firstDay || date > lastDay)
			{
				this.setViewDate(createUtcDate(date.getUTCFullYear(), date.getUTCMonth()));
			}
		}
	}

	getViewDateParts(): DateComponents
	{
		return getDate(this.#viewDate);
	}

	getViewRange(): { dateFrom: Date, dateTo: Date }
	{
		const { year, month } = this.getViewDateParts();
		const firstWeekDay = this.getFirstWeekDay();
		const firstMonth = createUtcDate(year, month);
		const lastMonth = createUtcDate(year, month + this.getNumberOfMonths() - 1);

		return {
			dateFrom: getGridStartDate(firstMonth, firstWeekDay),
			dateTo: addDate(getGridStartDate(lastMonth, firstWeekDay), 'day', 41),
		};
	}

	selectDate(date: DateLike, options: SelectionOptions = {}): boolean
	{
		if (this.isRangeMode())
		{
			throw new Error('DatePicker: to select a range use selectRange method.');
		}

		if (!isDateLike(date))
		{
			return false;
		}

		const selectedDate = this.createDate(date);
		if (selectedDate === null || this.isDateSelected(selectedDate, 'datetime'))
		{
			return false;
		}

		if (!this.isDateAllowed(selectedDate))
		{
			return false;
		}

		const updateTime = this.isDateSelected(selectedDate, 'day');
		if (!updateTime && this.isMultipleMode() && this.#selectedDates.length >= this.getMaxDays())
		{
			return false;
		}

		const { emitEvents, render, updateInputs } = {
			emitEvents: true,
			render: true,
			updateInputs: true,
			...options,
		};

		if (emitEvents && !this.#canSelectDate(selectedDate))
		{
			return false;
		}

		if (this.isMultipleMode())
		{
			if (updateTime)
			{
				const index = this.#selectedDates.findIndex((currentDate: Date) => {
					return isDatesEqual(currentDate, selectedDate, 'day');
				});

				// replace existing date
				if (index !== -1)
				{
					this.#selectedDates.splice(index, 1, selectedDate);
				}
			}
			else
			{
				const index = this.#selectedDates.findIndex((currentDate: Date) => {
					return currentDate > selectedDate;
				});

				if (index === -1)
				{
					this.#selectedDates.push(selectedDate);
				}
				else if (index === 0)
				{
					this.#selectedDates.unshift(selectedDate);
				}
				else
				{
					this.#selectedDates.splice(index, 0, selectedDate);
				}
			}
		}
		else
		{
			const currentDate = this.#selectedDates[0] || null;
			if (emitEvents && currentDate !== null)
			{
				if (!this.#canDeselectDate(currentDate))
				{
					return false;
				}

				this.deselectDate(currentDate, { emitEvents: false, render: false });
				this.emit(DatePickerEvent.DESELECT, { date: currentDate });
			}

			this.#selectedDates = [selectedDate];
		}

		this.adjustViewDate(selectedDate);
		if (this.isRendered() && render)
		{
			this.getPicker()!.render();
		}

		this.#refreshPresetsActive();

		if (updateInputs)
		{
			this.updateInputFields();
		}

		if (emitEvents)
		{
			this.emit(DatePickerEvent.SELECT, { date: selectedDate });
			this.emit(DatePickerEvent.SELECT_CHANGE);
		}

		return true;
	}

	selectDates(dates: DateLike[], options: SelectionOptions = {}): void
	{
		if (!Type.isArrayFilled<DateLike>(dates))
		{
			return;
		}

		if (this.isRangeMode())
		{
			const [start, end] = dates;
			this.selectRange(start, end, options);
		}
		else
		{
			dates.forEach((date: DateLike): void => {
				this.selectDate(date, options);
			});
		}
	}

	selectRange(start: DateLike, end: DateLike | null = null, options: SelectionOptions = {}): boolean
	{
		if (!this.isRangeMode())
		{
			throw new Error('DatePicker: to select a date use selectDate method.');
		}

		if (!isDateLike(start) || (end !== null && !isDateLike(end)))
		{
			return false;
		}

		let newStart = this.createDate(start);
		let newEnd = end === null ? null : this.createDate(end);
		if (newStart === null)
		{
			return false;
		}

		if (newEnd !== null && newStart > newEnd)
		{
			[newStart, newEnd] = [newEnd, newStart];
		}

		if (!this.isDateAllowed(newStart))
		{
			return false;
		}

		if (newEnd !== null && !this.isDateAllowed(newEnd))
		{
			return false;
		}

		const currentStart = this.#selectedDates[0] || null;
		const currentEnd = this.#selectedDates[1] || null;

		if (
			isDatesEqual(newStart, currentStart, 'datetime')
			&& (
				(newEnd === null && currentEnd === null) || isDatesEqual(newEnd, currentEnd, 'datetime')
			)
		)
		{
			return false;
		}

		const { emitEvents, updateInputs } = { emitEvents: true, updateInputs: true, ...options };
		const deselectStart = emitEvents && this.#isBoundLeavingRange(currentStart, newStart, newEnd);
		const deselectEnd = emitEvents && this.#isBoundLeavingRange(currentEnd, newStart, newEnd);

		const selectStart = !this.isDateSelected(newStart, 'datetime');
		const selectEnd = (
			newEnd !== null
			&& (
				!this.isDateSelected(newEnd, 'datetime')
				|| (currentEnd === null && isDatesEqual(newEnd, newStart, 'datetime'))
			)
		);

		if (
			(deselectStart && !this.#canDeselectDate(currentStart))
			|| (deselectEnd && !this.#canDeselectDate(currentEnd))
			|| (selectStart && !this.#canSelectDate(newStart))
			|| (selectEnd && !this.#canSelectDate(newEnd!))
		)
		{
			return false;
		}

		if (deselectStart)
		{
			this.deselectDate(currentStart, { emitEvents: false, render: false });
			this.emit(DatePickerEvent.DESELECT, { date: currentStart });
		}

		if (deselectEnd)
		{
			this.deselectDate(currentEnd, { emitEvents: false, render: false });
			this.emit(DatePickerEvent.DESELECT, { date: currentEnd });
		}

		this.#selectedDates = newEnd === null ? [newStart] : [newStart, newEnd];

		this.adjustViewDate(newStart);
		if (this.isRendered())
		{
			this.getPicker()!.render();
		}

		this.#refreshPresetsActive();

		if (updateInputs)
		{
			this.updateInputFields();
		}

		if (emitEvents)
		{
			if (selectStart)
			{
				this.emit(DatePickerEvent.SELECT, { date: newStart });
			}

			if (selectEnd)
			{
				this.emit(DatePickerEvent.SELECT, { date: newEnd });
			}

			this.emit(DatePickerEvent.SELECT_CHANGE);
		}

		return true;
	}

	deselectDate(date: DateLike, options: SelectionOptions = {}): boolean
	{
		if (!isDateLike(date))
		{
			return false;
		}

		const dateToDeselect = this.createDate(date);
		if (dateToDeselect === null)
		{
			return false;
		}

		const { emitEvents, render, updateInputs } = {
			emitEvents: true,
			render: true,
			updateInputs: true,
			...options,
		};

		if (emitEvents && !this.#canDeselectDate(dateToDeselect))
		{
			return false;
		}

		if (this.isMultipleMode() && this.#selectedDates.length <= this.getMinDays())
		{
			return false;
		}

		const index = this.#selectedDates.findIndex((selectedDate) => {
			return isDatesEqual(dateToDeselect, selectedDate);
		});

		if (index === -1)
		{
			return false;
		}

		this.#selectedDates.splice(index, 1);

		if (emitEvents)
		{
			this.emit(DatePickerEvent.DESELECT, { date: dateToDeselect });
			this.emit(DatePickerEvent.SELECT_CHANGE);
		}

		if (this.isRendered() && render)
		{
			this.getPicker()!.render();
		}

		this.#refreshPresetsActive();

		if (updateInputs)
		{
			this.updateInputFields();
		}

		return true;
	}

	deselectAll(options: SelectionOptions = {}): boolean
	{
		const dates = [...this.#selectedDates];
		dates.forEach((date: Date) => {
			this.deselectDate(date, options);
		});

		return this.#selectedDates.length === 0;
	}

	// A bound the new range keeps on either side stays selected: only the one it drops gets deselected.
	#isBoundLeavingRange(bound: Date | null, newStart: Date | null, newEnd: Date | null): boolean
	{
		return (
			bound !== null
			&& !isDatesEqual(newStart, bound, 'datetime')
			&& !isDatesEqual(newEnd, bound, 'datetime')
		);
	}

	#canSelectDate(date: Date): boolean
	{
		const event = new BaseEvent({ data: { date } });
		this.emit(DatePickerEvent.BEFORE_SELECT, event);

		return !event.isDefaultPrevented();
	}

	#canDeselectDate(date: Date): boolean
	{
		const event = new BaseEvent({ data: { date } });
		this.emit(DatePickerEvent.BEFORE_DESELECT, event);

		return !event.isDefaultPrevented();
	}

	getSelectedDates(): Date[]
	{
		return this.#selectedDates;
	}

	getSelectedDate(): Date | null
	{
		return this.#selectedDates[0] || null;
	}

	getRangeStart(): Date | null
	{
		return this.#selectedDates[0] || null;
	}

	getRangeEnd(): Date | null
	{
		return this.#selectedDates[1] || null;
	}

	isDateSelected(date: Date | null, precision: 'day' | 'datetime' | 'month' | 'year' = 'day'): boolean
	{
		return this.#selectedDates.some((selectedDate: Date): boolean => {
			return isDatesEqual(date, selectedDate, precision);
		});
	}

	setFocusDate(date: DateLike | null, options: FocusDateOptions = {}): void
	{
		if (!isDateLike(date) && date !== null)
		{
			return;
		}

		this.#focusDate = date === null ? null : this.createDate(date);
		this.#resetPeriodBoundaryAnnounce();

		const { render, adjustViewDate, inputModality } = {
			render: true,
			adjustViewDate: true,
			inputModality: 'pointer' as InputModality,
			...options,
		};

		this.setFocusInputModality(this.#focusDate === null ? null : inputModality);

		if (adjustViewDate && this.isDateOutOfView(this.#focusDate))
		{
			this.setViewDate(createUtcDate(this.#focusDate!.getUTCFullYear(), this.#focusDate!.getUTCMonth()));
		}

		if (this.isRendered() && render)
		{
			this.getPicker()!.render();
		}
	}

	getFocusDate(): Date | null
	{
		return this.#focusDate;
	}

	getInitialFocusDate(mode: DatePickerTimeMode = 'datetime'): Date
	{
		const focusDate = this.getFocusDate();
		if (focusDate !== null)
		{
			return focusDate;
		}

		if (mode === 'range-start')
		{
			const { year, month, day } = this.getViewDateParts();

			return this.getRangeStart() || createUtcDate(year, month, day);
		}

		if (mode === 'range-end')
		{
			const { year, month, day } = this.getViewDateParts();

			return this.getRangeEnd() || createUtcDate(year, month, day);
		}

		const selectedDates = this.getSelectedDates();
		if (Type.isArrayFilled(selectedDates))
		{
			const date = selectedDates.find((selectedDate: Date) => {
				return !this.isDateOutOfView(selectedDate);
			});

			if (Type.isDate(date))
			{
				return date;
			}
		}

		return this.getViewDate();
	}

	getFocusInputModality(): InputModality | null
	{
		return this.#focusInputModality;
	}

	setFocusInputModality(modality: InputModality | null): void
	{
		this.#focusInputModality = modality;
	}

	isDateOutOfView(date: Date | null): boolean
	{
		if (date === null)
		{
			return false;
		}

		let isOutOfView = false;
		const { year: currentViewYear } = this.getViewDateParts();
		const { year: focusYear } = getDate(date);
		if (this.getCurrentView() === 'day')
		{
			const dayPicker: DayPickerApi = this.getPicker('day');
			const firstDay = dayPicker.getFirstDay();
			const lastDay = dayPicker.getLastDay();

			const focusDate = createUtcDate(
				date.getUTCFullYear(),
				date.getUTCMonth(),
				date.getUTCDate(),
			);

			isOutOfView = focusDate < firstDay || focusDate >= lastDay;
		}
		else if (this.getCurrentView() === 'month')
		{
			isOutOfView = currentViewYear !== focusYear;
		}
		else if (this.getCurrentView() === 'year')
		{
			const yearPicker: YearPickerApi = this.getPicker('year');
			const firstYear = yearPicker.getFirstYear();
			const lastYear = yearPicker.getLastYear();

			isOutOfView = focusYear < firstYear || focusYear > lastYear;
		}

		return isOutOfView;
	}

	// A held arrow gives about thirty keydowns a second, and the live region would queue the phrase on every
	// one of them, so the default phrase is announced once and the announcement is unlocked by a real change.
	// The text of a bound tells why the date is unavailable, so every separate press is queued and the announcer
	// keeps the repeats. An autorepeat at a bound with a text keeps quiet: the queue is shared by the page,
	// and a held arrow would fill it for seconds after the release.
	// The candidate is a day beyond the bound the arrow stopped at; without one the default phrase is announced.
	announcePeriodBoundary(candidateDate?: Date | null, isRepeat?: boolean): void
	{
		const boundaryHint = Type.isDate(candidateDate) && this.getCurrentView() === 'day'
			? this.#getBoundaryHint(candidateDate)
			: null
		;

		if (boundaryHint !== null)
		{
			if (isRepeat !== true)
			{
				LiveAnnouncer.announce(boundaryHint, 'polite', { preserveDuplicates: true });
			}

			return;
		}

		if (this.#periodBoundaryAnnounced)
		{
			return;
		}

		this.#periodBoundaryAnnounced = true;
		LiveAnnouncer.announce(Loc.getMessage('UI_DATE_PICKER_PERIOD_BOUNDARY_REACHED')!, 'polite');
	}

	announceSkippedDisabledDateHint(hint: string | null, isRepeat?: boolean): void
	{
		if (this.getCurrentView() === 'day' && hint !== null && hint.trim().length > 0 && isRepeat !== true)
		{
			LiveAnnouncer.announce(hint, 'polite', { preserveDuplicates: true });
		}
	}

	// Only a day view that exists has a hint to hide: asking getPicker('day') would create one.
	#hideDisabledHint(): void
	{
		const dayPicker = this.#views.get('day');
		if (dayPicker instanceof DayPicker)
		{
			dayPicker.hideDisabledHint();
		}
	}

	#resetPeriodBoundaryAnnounce(): void
	{
		this.#periodBoundaryAnnounced = false;
	}

	setCurrentView(view: DatePickerView): void
	{
		if (this.#currentView === view)
		{
			return;
		}

		this.#resetPeriodBoundaryAnnounce();

		const picker = this.getPicker(view);
		if (picker === null)
		{
			return;
		}

		Dom.style(this.getPicker()?.getContainer(), 'display', 'none');
		Dom.attr(this.getPicker()?.getContainer(), 'inert', true);
		this.getPicker()?.onHide();

		this.#currentView = view;
		this.setFocusDate(null, { render: false });

		if (!picker.isRendered())
		{
			picker.renderTo(this.getViewsContainer());
		}

		Dom.style(picker.getContainer(), 'display', null);
		Dom.attr(picker.getContainer(), 'inert', null);

		picker.onShow();
		picker.render();

		this.focus();
	}

	getCurrentView(): DatePickerView | null
	{
		return this.#currentView;
	}

	getPicker(pickerId: 'day'): DayPickerApi;
	getPicker(pickerId: 'month'): MonthPickerApi;
	getPicker(pickerId: 'year'): YearPickerApi;
	getPicker(pickerId: 'time'): TimePickerGridApi | TimePickerWheelApi;
	getPicker(pickerId?: string | null): BasePickerApi | null;
	getPicker(pickerId?: string | null): BasePickerApi | null
	{
		const currentPickerId = Type.isStringFilled(pickerId) ? pickerId : this.#currentView;
		if (currentPickerId === null)
		{
			return null;
		}

		let view = this.#views.get(currentPickerId) || null;
		if (view === null)
		{
			view = this.#createPicker(currentPickerId);
			if (view !== null)
			{
				this.#views.set(currentPickerId, view);
			}
		}

		return view;
	}

	#setType(type?: DatePickerType)
	{
		if (type && ['date', 'year', 'month', 'time'].includes(type))
		{
			this.#type = type;
		}
	}

	getType(): DatePickerType
	{
		return this.#type;
	}

	getFirstWeekDay(): number
	{
		return this.#firstWeekDay;
	}

	getNumberOfMonths(): number
	{
		return this.#numberOfMonths;
	}

	shouldShowWeekDays(): boolean
	{
		return this.#showWeekDays;
	}

	shouldShowWeekNumbers(): boolean
	{
		return this.#showWeekNumbers;
	}

	shouldShowOutsideDays(): boolean
	{
		return this.#showOutsideDays;
	}

	shouldShowToday(): boolean
	{
		return this.#showToday;
	}

	setShowToday(flag?: boolean): void
	{
		if (!Type.isBoolean(flag))
		{
			return;
		}

		this.#showToday = flag;

		if (this.isRendered())
		{
			this.getPicker()?.render();
		}
	}

	getWeekends(): number[]
	{
		return this.#weekends;
	}

	isWeekend(date: Date): boolean
	{
		return this.#weekends.includes(date.getUTCDay());
	}

	isHoliday(date: Date): boolean
	{
		return this.#holidays.some(([day, month]) => {
			return date.getUTCDate() === day && date.getUTCMonth() === month;
		});
	}

	isWorkday(date: Date): boolean
	{
		return this.#workdays.some(([day, month]) => {
			return date.getUTCDate() === day && date.getUTCMonth() === month;
		});
	}

	isDayOff(date: Date): boolean
	{
		return !this.isWorkday(date) && (this.isWeekend(date) || this.isHoliday(date));
	}

	isTimeEnabled(): boolean
	{
		return this.#enableTime;
	}

	setDefaultTime(time?: string): void
	{
		const value = Type.isString(time) ? time.trim() : '';
		if (/^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value))
		{
			this.#defaultTime = value;
		}
	}

	getDefaultTime(): string
	{
		return this.#defaultTime;
	}

	setDefaultTimeSpan(minutes?: number): void
	{
		if (Type.isNumber(minutes) && minutes >= 0)
		{
			this.#defaultTimeSpan = minutes;
		}
	}

	getDefaultTimeSpan(): number
	{
		return this.#defaultTimeSpan;
	}

	getDefaultTimeParts(): { hours: number, minutes: number, seconds: number }
	{
		const parts = this.getDefaultTime().split(':');

		return {
			hours: Number(parts[0] || 0),
			minutes: Number(parts[1] || 0),
			seconds: Number(parts[2] || 0),
		};
	}

	getTimePickerStyle(): 'wheel' | 'grid'
	{
		return this.#timePickerStyle;
	}

	shouldCutZeroTime(): boolean
	{
		return this.#cutZeroTime;
	}

	shouldAllowSeconds(): boolean
	{
		return this.#allowSeconds;
	}

	setToggleSelected(flag?: boolean | null): void
	{
		if (Type.isBoolean(flag) || Type.isNull(flag))
		{
			this.#toggleSelected = flag;
		}
	}

	shouldToggleSelected(): boolean
	{
		if (this.#toggleSelected !== null)
		{
			return this.#toggleSelected;
		}

		return this.isMultipleMode();
	}

	setMaxDays(days?: number): void
	{
		if (Type.isNumber(days) && days > 0)
		{
			this.#maxDays = days;
		}
	}

	getMaxDays(): number
	{
		return this.#maxDays;
	}

	setMinDays(days?: number)
	{
		if (Type.isNumber(days) && days > 0)
		{
			this.#minDays = days;
		}
	}

	getMinDays(): number
	{
		return this.#minDays;
	}

	setMinDate(date?: DateLike | null): void
	{
		if (date === null || Type.isUndefined(date))
		{
			this.#minDate = null;
		}
		else if (isDateLike(date))
		{
			// An unparsable value is ignored like an empty one instead of silently dropping the bound.
			this.#minDate = this.createDate(date) ?? this.#minDate;
		}

		this.#resetPeriodBoundaryAnnounce();

		if (this.isRendered())
		{
			this.getPicker()?.render();
			this.#refreshPresetsActive();
		}
	}

	getMinDate(): Date | null
	{
		return this.#minDate;
	}

	setMaxDate(date?: DateLike | null): void
	{
		if (date === null || Type.isUndefined(date))
		{
			this.#maxDate = null;
		}
		else if (isDateLike(date))
		{
			this.#maxDate = this.createDate(date) ?? this.#maxDate;
		}

		this.#resetPeriodBoundaryAnnounce();

		if (this.isRendered())
		{
			this.getPicker()?.render();
			this.#refreshPresetsActive();
		}
	}

	getMaxDate(): Date | null
	{
		return this.#maxDate;
	}

	setMinDateHint(hint?: string | null): void
	{
		const normalized = this.#normalizeHint(hint);
		if (normalized !== this.#minDateHint)
		{
			this.#minDateHint = normalized;
			this.#hideDisabledHint();
		}

		this.#resetPeriodBoundaryAnnounce();

		if (this.isRendered())
		{
			this.getPicker()?.render();
		}
	}

	setMaxDateHint(hint?: string | null): void
	{
		const normalized = this.#normalizeHint(hint);
		if (normalized !== this.#maxDateHint)
		{
			this.#maxDateHint = normalized;
			this.#hideDisabledHint();
		}

		this.#resetPeriodBoundaryAnnounce();

		if (this.isRendered())
		{
			this.getPicker()?.render();
		}
	}

	#normalizeHint(hint: unknown): string | null
	{
		return Type.isString(hint) && hint.trim() !== '' ? hint : null;
	}

	#getEffectiveMinDate(): Date
	{
		return cloneDate(this.#minDate ?? MIN_SUPPORTED_DATE);
	}

	#getEffectiveMaxDate(): Date
	{
		return cloneDate(this.#maxDate ?? MAX_SUPPORTED_DATE);
	}

	#getEffectiveMinComparable(precision: 'datetime' | 'day' | 'month' | 'year'): number
	{
		if (this.#minDate !== null)
		{
			return this.#toComparable(this.#minDate, precision);
		}

		return MIN_SUPPORTED_COMPARABLE[precision];
	}

	#getEffectiveMaxComparable(precision: 'datetime' | 'day' | 'month' | 'year'): number
	{
		if (this.#maxDate !== null)
		{
			return this.#toComparable(this.#maxDate, precision);
		}

		return MAX_SUPPORTED_COMPARABLE[precision];
	}

	setRestrictNavigation(flag?: boolean): void
	{
		if (Type.isBoolean(flag))
		{
			this.#restrictNavigation = flag;
			if (this.isRendered())
			{
				this.getPicker()?.render();
			}
		}
	}

	isNavigationRestricted(): boolean
	{
		return this.#restrictNavigation;
	}

	#toComparable(date: Date, precision: 'datetime' | 'day' | 'month' | 'year'): number
	{
		return toComparable(date, precision);
	}

	clampDate(date: Date, precision: 'datetime' | 'day' | 'month' | 'year' = 'datetime'): Date
	{
		const ref = this.#toComparable(date, precision);

		if (ref < this.#getEffectiveMinComparable(precision))
		{
			return this.#getEffectiveMinDate();
		}

		if (ref > this.#getEffectiveMaxComparable(precision))
		{
			return this.#getEffectiveMaxDate();
		}

		return cloneDate(date);
	}

	isDateAllowed(date: Date, precision: 'datetime' | 'day' | 'month' | 'year' = 'datetime'): boolean
	{
		const ref = this.#toComparable(date, precision);
		if (ref < this.#getEffectiveMinComparable(precision))
		{
			return false;
		}

		if (ref > this.#getEffectiveMaxComparable(precision))
		{
			return false;
		}

		return !(
			(precision === 'day' || precision === 'datetime')
			&& this.isDateDisabled(date)
		);
	}

	// Only the range bound stops the paging: the dates disabled inside the range still have a period to show.
	canNavigate(view: 'day' | 'month' | 'year', direction: 'prev' | 'next'): boolean
	{
		if (!this.#restrictNavigation)
		{
			return true;
		}

		const edgeDate = this.#getNavigationEdgeDate(view, direction);
		if (edgeDate === null)
		{
			return true;
		}

		const edgeRef = this.#toComparable(edgeDate, view);
		const boundRef = direction === 'prev'
			? this.#getEffectiveMinComparable(view)
			: this.#getEffectiveMaxComparable(view)
		;

		return direction === 'prev' ? edgeRef >= boundRef : edgeRef <= boundRef;
	}

	// The cell of the target page closest to the current one.
	#getNavigationEdgeDate(view: 'day' | 'month' | 'year', direction: 'prev' | 'next'): Date | null
	{
		if (view === 'day')
		{
			const { year, month } = this.getViewDateParts();
			const numberOfMonths = this.getNumberOfMonths();
			const firstDay = createUtcDate(year, month, 1);
			const lastDay = addDate(createUtcDate(year, month + numberOfMonths, 1), 'day', -1);

			return direction === 'prev'
				? addDate(firstDay, 'day', -1)
				: addDate(lastDay, 'day', 1)
			;
		}

		if (view === 'month')
		{
			const viewYear = this.getViewDate().getUTCFullYear();

			return direction === 'prev'
				? createUtcDate(viewYear - 1, 11, 1)
				: createUtcDate(viewYear + 1, 0, 1)
			;
		}

		if (view === 'year')
		{
			const yearPicker = this.getPicker('year');
			if (yearPicker === null)
			{
				return null;
			}

			return direction === 'prev'
				? createUtcDate(yearPicker.getFirstYear() - 1, 0, 1)
				: createUtcDate(yearPicker.getLastYear() + 1, 0, 1)
			;
		}

		return null;
	}

	isFullYear(): boolean
	{
		return this.#fullYear;
	}

	isAmPmMode(): boolean
	{
		return this.#amPmMode;
	}

	getMinuteStep(): number
	{
		return this.#minuteStep;
	}

	getMinuteStepByDate(date: Date | null): number
	{
		let step = this.getMinuteStep();
		if (!Type.isDate(date))
		{
			return step;
		}

		const selectedMinute = date.getUTCMinutes();
		if (selectedMinute > 0 && (selectedMinute % step) !== 0)
		{
			// Reduce a step to show a selected minute
			const availableSteps = [30, 15, 10, 5, 1];
			const index = availableSteps.indexOf(selectedMinute);
			const steps = index === -1 ? [1] : availableSteps.slice(index);
			for (const newStep of steps)
			{
				if (selectedMinute % newStep === 0)
				{
					step = newStep;
					break;
				}
			}
		}

		return step;
	}

	getToday(): Date
	{
		return this.createDate(new Date())!;
	}

	show(): void
	{
		this.updateFromInputFields();

		if (this.isInline())
		{
			if (!this.isRendered())
			{
				this.#render();
			}

			// Dom.removeClass(this.getContainer(), '--hidden');
		}
		else
		{
			this.getPopup().show();
		}
	}

	hide(): void
	{
		if (!this.isRendered() || this.isInline())
		{
			return;
		}

		// if (this.isInline())
		// {
		// Dom.addClass(this.getContainer(), '--hidden');
		// }

		this.getPopup().close();
	}

	isOpen(): boolean
	{
		return this.#popup !== null && this.#popup.isShown();
	}

	adjustPosition(): void
	{
		if (this.isRendered() && this.isOpen())
		{
			this.getPopup().adjustPosition();
		}
	}

	toggle(): void
	{
		if (this.isOpen())
		{
			this.hide();
		}
		else
		{
			this.show();
		}
	}

	focus(): void
	{
		if (this.isRendered())
		{
			const rootContainer = this.getRootContainer();
			const [, next = null] = getFocusableBoundaryElements(
				rootContainer,
				(element: HTMLElement) => element.dataset.tabPriority === 'true',
			);

			if (next === null)
			{
				this.getRootContainer().focus({ preventScroll: true });
			}
			else
			{
				next.focus({ preventScroll: true, focusVisible: true });
				this.#keyboardNavigation!.setLastFocusElement(next);
			}
		}
	}

	setSingleOpening(flag?: boolean): void
	{
		if (Type.isBoolean(flag))
		{
			this.#singleOpening = flag;
		}
	}

	isSingleOpening(): boolean
	{
		return this.#singleOpening;
	}

	setDayColors(options?: DayColorOptions[]): void
	{
		if (!Type.isArray(options))
		{
			return;
		}

		const dayColors = [];
		for (const option of options)
		{
			if (!Type.isStringFilled(option.bgColor) && !Type.isStringFilled(option.textColor))
			{
				continue;
			}

			const matchers = this.#createDateMatchers(option.matcher);
			if (Type.isArrayFilled(matchers))
			{
				dayColors.push({
					bgColor: Type.isStringFilled(option.bgColor) ? option.bgColor : null,
					textColor: Type.isStringFilled(option.textColor) ? option.textColor : null,
					matchers,
				});
			}
		}

		this.#dayColors = dayColors;

		if (this.isRendered())
		{
			this.getPicker()!.render();
		}
	}

	getDayColor(day: Date): DayColor | null
	{
		return this.#dayColors.find((dayColor: DayColor): boolean => isDateMatch(day, dayColor.matchers)) || null;
	}

	setDayMarks(options?: DayMarkOptions[]): void
	{
		if (!Type.isArray(options))
		{
			return;
		}

		const dayMarks = [];
		for (const option of options)
		{
			if (!Type.isStringFilled(option.bgColor))
			{
				continue;
			}

			const matchers = this.#createDateMatchers(option.matcher);
			if (Type.isArrayFilled(matchers))
			{
				dayMarks.push({
					bgColor: option.bgColor,
					matchers,
				});
			}
		}

		this.#dayMarks = dayMarks;

		if (this.isRendered())
		{
			this.getPicker()!.render();
		}
	}

	getDayMarks(day: Date): DayMark[]
	{
		return this.#dayMarks.filter((dayMark: DayMark): boolean => isDateMatch(day, dayMark.matchers));
	}

	setDisabledDates(matcher?: DisabledDateLikeMatcher | DisabledDateLikeMatcher[]): void
	{
		this.#disabledDateMatchers = [];
		this.#disabledDateHints = [];

		if (!Type.isUndefined(matcher) && matcher !== null)
		{
			const values = Type.isArray(matcher) ? matcher : [matcher];
			values.forEach((value: DisabledDateLikeMatcher): void => {
				if (this.#isDisabledDateRule(value))
				{
					// Nested rules inside a matcher are not supported, so the matcher is parsed as is.
					const matchers = this.#createDateMatchers(value.matcher);
					if (matchers.length === 0)
					{
						return;
					}

					this.#disabledDateMatchers.push(...matchers);
					const hint = this.#normalizeHint(value.hint);
					if (hint !== null)
					{
						this.#disabledDateHints.push({ matchers, hint });
					}
				}
				else
				{
					// Wrapped so that a nested array stays a single Date[] matcher.
					this.#disabledDateMatchers.push(...this.#createDateMatchers([value]));
				}
			});
		}

		this.#resetPeriodBoundaryAnnounce();

		if (this.isRendered())
		{
			this.getPicker()?.render();
			this.#refreshPresetsActive();
		}
	}

	getDisabledDates(): DateMatcher[]
	{
		return this.#disabledDateMatchers;
	}

	isDateDisabled(date: Date): boolean
	{
		if (this.#disabledDateMatchers.length === 0)
		{
			return false;
		}

		return isDateMatch(date, this.#disabledDateMatchers);
	}

	// The bound texts go first: a date beyond the range is unavailable for that reason before any rule.
	getDisabledDateHint(date: Date): string | null
	{
		if (this.#minDateHint === null && this.#maxDateHint === null && this.#disabledDateHints.length === 0)
		{
			return null;
		}

		const boundaryHint = this.#getBoundaryHint(date);
		if (boundaryHint !== null)
		{
			return boundaryHint;
		}

		const rule = this.#disabledDateHints.find(({ matchers }): boolean => isDateMatch(date, matchers));

		return rule ? rule.hint : null;
	}

	#getBoundaryHint(date: Date): string | null
	{
		if (this.#minDateHint === null && this.#maxDateHint === null)
		{
			return null;
		}

		const ref = this.#toComparable(date, 'day');
		if (this.#minDateHint !== null && ref < this.#getEffectiveMinComparable('day'))
		{
			return this.#minDateHint;
		}

		if (this.#maxDateHint !== null && ref > this.#getEffectiveMaxComparable('day'))
		{
			return this.#maxDateHint;
		}

		return null;
	}

	#isDisabledDateRule(value: DisabledDateLikeMatcher): value is DisabledDateRule
	{
		return Type.isPlainObject(value) && Object.prototype.hasOwnProperty.call(value, 'matcher');
	}

	setPresets(presets?: DatePickerPreset[]): void
	{
		if (!Type.isArray(presets))
		{
			return;
		}

		this.#presets = presets.filter((preset) => {
			return (
				Type.isPlainObject(preset)
				&& Type.isStringFilled(preset.label)
				&& !Type.isUndefined(preset.value)
			);
		});

		if (!this.isRendered())
		{
			return;
		}

		const body = this.#refs.get<HTMLElement>('body');

		if (this.#shouldRenderPresets())
		{
			const fresh = this.#createPresetsContainer();
			if (this.#presetsContainer !== null)
			{
				Dom.replace(this.#presetsContainer, fresh);
			}
			else if (body)
			{
				Dom.append(fresh, body);
			}
			this.#presetsContainer = fresh;
			this.#presetsFocusZone?.activate();
		}
		else if (this.#presetsContainer !== null)
		{
			this.#destroyPresetsFocusZone();
			Dom.remove(this.#presetsContainer);
			this.#presetsContainer = null;
		}
	}

	getPresets(): DatePickerPreset[]
	{
		return this.#presets;
	}

	#shouldRenderPresets(): boolean
	{
		return (
			this.#presets.length > 0
			&& this.#selectionMode !== 'none'
			&& this.getType() === 'date'
		);
	}

	#createPresetsContainer(): HTMLElement
	{
		// The rail runs an action per button instead of marking an item selected, so it is a group, not a listbox.
		const container = Tag.render`
			<div
				class="ui-date-picker-presets"
				data-testid="ui-date-picker-presets"
				role="group"
				aria-label="${Loc.getMessage('UI_DATE_PICKER_PRESETS_LABEL')}"
			></div>
		`;
		this.#presets.forEach((preset: DatePickerPreset, index: number): void => {
			const button = this.#renderPreset(preset, index);
			if (button !== null)
			{
				Dom.append(button, container);
			}
		});

		this.#destroyPresetsFocusZone();
		this.#presetsFocusZone = new FocusZone(container, {
			focusOutBehavior: 'wrap',
		});

		return container;
	}

	#destroyPresetsFocusZone(): void
	{
		if (this.#presetsFocusZone !== null)
		{
			this.#presetsFocusZone.deactivate();
			this.#presetsFocusZone = null;
		}
	}

	#renderPreset(preset: DatePickerPreset, index: number): HTMLElement | null
	{
		const dates = this.#resolvePresetValue(preset);
		const disabled = !this.#isPresetAllowed(preset, dates);
		const isActive = !disabled && this.#isPresetActive(preset, dates);
		const subtitle = this.#getPresetSubtitle(preset, dates);

		const classes = ['ui-date-picker-preset'];
		if (isActive)
		{
			classes.push('--active');
		}

		if (disabled)
		{
			classes.push('--disabled');
		}

		const subtitleNode = (
			subtitle === null
				? ''
				: Tag.render`<span class="ui-date-picker-preset-subtitle">${subtitle}</span>`
		);

		// A preset stays reachable by keyboard just like an unavailable grid cell, so it is declared
		// unavailable instead of being switched off natively.
		return Tag.render`
			<button
				type="button"
				class="${classes.join(' ')}"
				data-testid="ui-date-picker-preset"
				data-index="${index}"
				aria-pressed="${isActive ? 'true' : 'false'}"
				aria-disabled="${disabled ? 'true' : 'false'}"
				onclick="${this.#handlePresetClick.bind(this, preset)}"
				onmouseenter="${this.#handlePresetMouseEnter.bind(this, preset)}"
				onmouseleave="${this.#handlePresetMouseLeave.bind(this)}"
			>
				<span class="ui-date-picker-preset-label">${preset.label}</span>
				${subtitleNode}
			</button>
		`;
	}

	#isPresetAllowed(preset: DatePickerPreset, resolvedDates: Date[] | null = null): boolean
	{
		const dates = resolvedDates === null ? this.#resolvePresetValue(preset) : resolvedDates;
		if (dates === null)
		{
			return true;
		}

		return dates.every((date: Date): boolean => this.isDateAllowed(date));
	}

	#resolvePresetValue(preset: DatePickerPreset): Date[] | null
	{
		return resolvePresetValue(preset, this.#selectionMode, this.getDateFormat());
	}

	#isPresetActive(preset: DatePickerPreset, resolvedDates: Date[] | null = null): boolean
	{
		const dates = resolvedDates === null ? this.#resolvePresetValue(preset) : resolvedDates;
		if (dates === null)
		{
			return false;
		}

		const precision = this.isTimeEnabled() || this.getType() === 'time' ? 'datetime' : 'day';

		if (this.isSingleMode())
		{
			const selected = this.getSelectedDate();

			return selected !== null && isDatesEqual(dates[0], selected, precision);
		}

		if (this.isRangeMode())
		{
			const rangeStart = this.getRangeStart();
			const rangeEnd = this.getRangeEnd();

			return rangeStart !== null
				&& rangeEnd !== null
				&& isDatesEqual(dates[0], rangeStart, precision)
				&& isDatesEqual(dates[1], rangeEnd, precision)
			;
		}

		if (this.isMultipleMode())
		{
			const selected = this.getSelectedDates();
			if (selected.length !== dates.length)
			{
				return false;
			}

			return dates.every((presetDate: Date): boolean => {
				return selected.some((selectedDate: Date): boolean => {
					return isDatesEqual(presetDate, selectedDate, precision);
				});
			});
		}

		return false;
	}

	#getPresetSubtitle(preset: DatePickerPreset, dates: Date[] | null): string | null
	{
		return getPresetSubtitle(preset, dates, (resolved) => this.#buildAutoSubtitle(resolved));
	}

	#buildAutoSubtitle(dates: Date[]): string | null
	{
		const withTime = this.isTimeEnabled();
		const timeFormat = this.getTimeFormat();

		const formatBy = (date: Date, format: string): string => {
			return DateTimeFormat.format(format, date, null, true);
		};
		const formatTime = (date: Date): string => formatBy(date, timeFormat);
		const formatDate = (date: Date, formatName: string): string => {
			const datePart = formatBy(date, DateTimeFormat.getFormat(formatName)!);

			return withTime ? `${datePart} ${formatTime(date)}` : datePart;
		};

		if (this.isRangeMode())
		{
			const [start, end] = dates;
			const sameYear = start.getUTCFullYear() === end.getUTCFullYear();

			if (withTime && isDatesEqual(start, end, 'day'))
			{
				return `${formatDate(start, 'SHORT_DAY_OF_WEEK_SHORT_MONTH_FORMAT')} – ${formatTime(end)}`;
			}

			let formatName = null;
			if (withTime)
			{
				formatName = sameYear ? 'SHORT_DAY_OF_WEEK_SHORT_MONTH_FORMAT' : 'MEDIUM_DATE_FORMAT';
			}
			else
			{
				formatName = sameYear ? 'DAY_MONTH_FORMAT' : 'MEDIUM_DATE_FORMAT';
			}

			return `${formatDate(start, formatName)} – ${formatDate(end, formatName)}`;
		}

		if (this.isMultipleMode())
		{
			if (dates.length === 1)
			{
				return formatDate(dates[0], 'DAY_OF_WEEK_MONTH_FORMAT');
			}

			if (dates.length === 2)
			{
				return `${formatDate(dates[0], 'DAY_MONTH_FORMAT')}, ${formatDate(dates[1], 'DAY_MONTH_FORMAT')}`;
			}

			return null;
		}

		return formatDate(dates[0], 'DAY_OF_WEEK_MONTH_FORMAT');
	}

	#handlePresetClick(preset: DatePickerPreset): void
	{
		const dates = this.#resolvePresetValue(preset);
		if (dates === null || !this.#isPresetAllowed(preset, dates))
		{
			return;
		}

		if (this.isSingleMode())
		{
			this.selectDate(dates[0]);
		}
		else if (this.isRangeMode())
		{
			this.selectRange(dates[0], dates[1]);
		}
		else if (this.isMultipleMode())
		{
			this.deselectAll({ emitEvents: false });
			this.selectDates(dates);
		}

		this.emit(DatePickerEvent.PRESET_SELECT, { preset, dates });

		if (this.shouldHideOnSelect())
		{
			this.hide();
		}
	}

	#handlePresetMouseEnter(preset: DatePickerPreset): void
	{
		if (!this.isSingleMode())
		{
			return;
		}

		const dates = this.#resolvePresetValue(preset);
		if (dates === null || !this.#isPresetAllowed(preset, dates))
		{
			return;
		}

		const dayPicker: DayPickerApi = this.getPicker('day');
		dayPicker?.clearMouseOutTimeout();

		this.setFocusDate(dates[0]);
	}

	#handlePresetMouseLeave(): void
	{
		this.setFocusDate(null);
	}

	#refreshPresetsActive(): void
	{
		if (this.#presetsContainer === null)
		{
			return;
		}

		const buttons = this.#presetsContainer.querySelectorAll('.ui-date-picker-preset');
		this.#presets.forEach((preset: DatePickerPreset, index: number): void => {
			const button = buttons[index];
			if (!button)
			{
				return;
			}

			const dates = this.#resolvePresetValue(preset);
			const disabled = !this.#isPresetAllowed(preset, dates);
			const isActive = !disabled && this.#isPresetActive(preset, dates);

			button.setAttribute('aria-disabled', disabled ? 'true' : 'false');
			if (disabled)
			{
				Dom.addClass(button, '--disabled');
			}
			else
			{
				Dom.removeClass(button, '--disabled');
			}

			if (isActive)
			{
				Dom.addClass(button, '--active');
			}
			else
			{
				Dom.removeClass(button, '--active');
			}

			button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
		});
	}

	#createDateMatchers(matcher: DateLikeMatcher | DateLikeMatcher[] | undefined): DateMatcher[]
	{
		if (Type.isUndefined(matcher))
		{
			return [];
		}

		const result: DateMatcher[] = [];
		const matchers = Type.isArray(matcher) ? [...matcher] : [matcher];
		matchers.forEach((matcherValue: DateLikeMatcher): void => {
			if (Type.isArray(matcherValue))
			{
				const dates: Date[] = [];
				matcherValue.forEach((dateLike: DateLike): void => {
					if (!isDateLike(dateLike))
					{
						return;
					}

					const date = this.createDate(dateLike);
					if (date !== null)
					{
						dates.push(date);
					}
				});

				result.push(dates);
			}
			else if (isDateLike(matcherValue))
			{
				const date = this.createDate(matcherValue as DateLike);
				if (date !== null)
				{
					result.push(date);
				}
			}
			else if (Type.isBoolean(matcherValue) || Type.isFunction(matcherValue))
			{
				result.push(matcherValue);
			}
			else if (Type.isPlainObject(matcherValue))
			{
				const converted = this.#convertExtraMatcher(matcherValue);
				if (converted !== null)
				{
					result.push(converted as DateMatcher);
				}
			}
		});

		return result;
	}

	#convertExtraMatcher(
		matcher: ExtraDateMatcher<DateLike | null | undefined>,
	): ExtraDateMatcher<Date | null | undefined> | null
	{
		if (Type.isArray(matcher.dayOfWeek))
		{
			return { dayOfWeek: matcher.dayOfWeek };
		}

		if (Type.isArray(matcher.dayOfMonth))
		{
			return { dayOfMonth: matcher.dayOfMonth };
		}

		const converted: ExtraDateMatcher<Date> = {};
		for (const key of ['from', 'to', 'before', 'after'] as const)
		{
			if (!(key in matcher) || Type.isUndefined(matcher[key]) || Type.isNull(matcher[key]))
			{
				continue;
			}

			const date = this.createDate(matcher[key] as DateLike);
			if (date === null)
			{
				return null;
			}

			converted[key] = date;
		}

		return Object.keys(converted).length > 0 ? converted : null;
	}

	getPopup(): Popup
	{
		if (this.#popup !== null)
		{
			return this.#popup;
		}

		const popupOptions: PopupOptions & { title?: string } = { ...this.#popupOptions };
		const userEvents = popupOptions.events;
		delete popupOptions.events;

		const defaultAriaLabel = this.getTitle();
		const ariaLabel = (
			Type.isStringFilled(popupOptions.ariaLabel) || Type.isStringFilled(popupOptions.title)
				? popupOptions.ariaLabel
				: defaultAriaLabel
		);

		delete popupOptions.ariaLabel;

		const focusTrap = this.#getFocusTrapOptions(popupOptions.focusTrap);
		delete popupOptions.focusTrap;

		this.#popup = new Popup({
			contentPadding: 0,
			padding: 0,
			offsetTop: 5,
			bindElement: this.getTargetNode(),
			bindOptions: {
				forceBindPosition: true,
			},
			autoHide: this.isAutoHide(),
			closeByEsc: this.shouldHideByEsc(),
			cacheable: this.isCacheable(),
			content: this.getContainer(),
			ariaLabel,
			autoHideHandler: this.#handleAutoHide.bind(this),
			events: {
				onFirstShow: this.#handlePopupFirstShow.bind(this),
				onShow: this.#handlePopupShow.bind(this),
				onClose: this.#handlePopupClose.bind(this),
				onDestroy: this.#handlePopupDestroy.bind(this),
			},
			...popupOptions,
			focusTrap,
		});

		this.#popup.subscribeFromOptions(userEvents ?? {});

		return this.#popup;
	}

	// The outside content is isolated on purpose; aria-modal is left out just as deliberately, because the
	// calendar popup is not a modal dialog. A consumer overrides single keys of the trap, and the rest stay.
	#getFocusTrapOptions(options: PopupOptions['focusTrap']): PopupOptions['focusTrap']
	{
		if (options === false)
		{
			return false;
		}

		return {
			initialFocus: false,
			isolateOutside: true,
			outsideExceptionSelectors: [
				`[${BOUND_INPUT_ATTRIBUTE}="${this.getContainerId()}"]`,
				`[${BOUND_INPUT_LABEL_ATTRIBUTE}="${this.getContainerId()}"]`,
			],
			...(Type.isPlainObject(options) ? options : {}),
		};
	}

	#setSelectionMode(mode?: DatePickerSelectionMode): void
	{
		if (this.getType() !== 'date')
		{
			this.#selectionMode = 'single';
		}
		else if (mode && ['single', 'multiple', 'range', 'none'].includes(mode))
		{
			this.#selectionMode = mode;
		}
	}

	setHideOnSelect(flag?: boolean): void
	{
		if (Type.isBoolean(flag))
		{
			this.#hideOnSelect = flag;
		}
	}

	shouldHideOnSelect(): boolean
	{
		if (this.isInline())
		{
			return false;
		}

		return this.#hideOnSelect;
	}

	setDateSeparator(separator?: string): void
	{
		if (Type.isStringFilled(separator))
		{
			this.#dateSeparator = separator;
		}
	}

	getDateSeparator(): string
	{
		return this.#dateSeparator;
	}

	setInputField(field: DatePickerOptions['inputField']): void
	{
		const input = this.#getInputField(field);
		if (input !== null)
		{
			const replaced = this.#inputField;
			this.#inputField = input;
			this.#releaseReplacedInput(replaced);
			this.#bindInputEvents(input);
			this.#applyInputAttributes(input);
		}
	}

	setRangeStartInput(field: DatePickerOptions['rangeStartInput']): void
	{
		const input = this.#getInputField(field);
		if (input !== null)
		{
			const replaced = this.#rangeStartInput;
			this.#rangeStartInput = input;
			this.#releaseReplacedInput(replaced);
			this.#bindInputEvents(input);
			this.#applyInputAttributes(input);
		}
	}

	setRangeEndInput(field: DatePickerOptions['rangeEndInput']): void
	{
		const input = this.#getInputField(field);
		if (input !== null)
		{
			const replaced = this.#rangeEndInput;
			this.#rangeEndInput = input;
			this.#releaseReplacedInput(replaced);
			this.#bindInputEvents(input);
			this.#applyInputAttributes(input);
		}
	}

	#applyInputAttributes(input: HTMLElement): void
	{
		if (this.isInline())
		{
			return;
		}

		if (!this.#originalInputAttributes.has(input))
		{
			this.#originalInputAttributes.set(input, {
				role: input.getAttribute('role'),
				'aria-haspopup': input.getAttribute('aria-haspopup'),
				'aria-expanded': input.getAttribute('aria-expanded'),
				'aria-controls': input.getAttribute('aria-controls'),
			});
		}

		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-haspopup', 'dialog');
		input.setAttribute(BOUND_INPUT_ATTRIBUTE, this.getContainerId());
		this.#applyInputExpanded(input, this.isOpen());

		this.#refreshInputLabels();
	}

	// The labels of a field change without the widget: a consumer may re-render a label after the binding.
	// The marks are restaked from the remembered set, so a node that stopped being a label keeps none.
	#refreshInputLabels(): void
	{
		if (this.isInline())
		{
			return;
		}

		const labels: Set<HTMLElement> = new Set();
		[this.#inputField, this.#rangeStartInput, this.#rangeEndInput].forEach((input: BoundInput | null): void => {
			if (input !== null)
			{
				this.#getInputLabels(input).forEach((label: HTMLElement): void => {
					labels.add(label);
				});
			}
		});

		this.#markedInputLabels.forEach((label: HTMLElement): void => {
			if (!labels.has(label))
			{
				label.removeAttribute(BOUND_INPUT_LABEL_ATTRIBUTE);
			}
		});

		labels.forEach((label: HTMLElement): void => {
			label.setAttribute(BOUND_INPUT_LABEL_ATTRIBUTE, this.getContainerId());
		});

		this.#markedInputLabels = labels;
	}

	// The isolation of the open popup reaches the siblings of an excluded node, so the name source of a bound
	// field has to be excluded as well: a label under inert is announced as hidden. An ancestor of the field
	// is never isolated, and excluding it would take its own content out of the isolation too.
	#getInputLabels(input: BoundInput): HTMLElement[]
	{
		const labels: Set<HTMLElement> = new Set(input.labels ?? []);

		const labelledBy = input.getAttribute('aria-labelledby') ?? '';
		for (const id of labelledBy.split(/\s+/))
		{
			const element = Type.isStringFilled(id) ? document.getElementById(id) : null;
			if (element !== null)
			{
				labels.add(element);
			}
		}

		return [...labels].filter((label: HTMLElement): boolean => !label.contains(input));
	}

	#getInputField(field: string | BoundInput | null | undefined): BoundInput | null
	{
		const element = Type.isStringFilled(field) ? this.#queryInputField(field) : field;
		if (Type.isElementNode(element) && (element.nodeName === 'INPUT' || element.nodeName === 'TEXTAREA'))
		{
			return element;
		}

		if (!Type.isNil(field) && field !== '')
		{
			console.error('Date Picker: a form element was not found.', field);
		}

		return null;
	}

	#queryInputField(selector: string): BoundInput | null
	{
		try
		{
			return document.querySelector<BoundInput>(selector);
		}
		catch
		{
			// An invalid selector matches nothing, like a selector without a match
			return null;
		}
	}

	#bindInputEvents(input: HTMLElement): void
	{
		if (!this.shouldUseInputEvents())
		{
			return;
		}

		Event.bind(input, 'click', this.#refs.remember('click-handler', () => {
			return this.#handleInputClick.bind(this);
		}));

		Event.bind(input, 'focusout', this.#refs.remember('focusout-handler', () => {
			return this.#handleInputFocusOut.bind(this);
		}));

		Event.bind(input, 'keydown', this.#refs.remember('keydown-handler', () => {
			return this.#handleInputKeyDown.bind(this);
		}));

		Event.bind(input, 'input', this.#refs.remember('change-handler', () => {
			return this.#handleInputChange.bind(this);
		}));
	}

	// The combobox role gives the open state a carrier the field is allowed to have, and the popup content
	// is referenced only while it lives in the document.
	#applyInputExpanded(input: HTMLElement, open: boolean): void
	{
		input.setAttribute('aria-expanded', open ? 'true' : 'false');
		if (open)
		{
			input.setAttribute('aria-controls', this.getContainerId());
		}
		else
		{
			input.removeAttribute('aria-controls');
		}
	}

	#syncInputsExpanded(open: boolean): void
	{
		[this.#inputField, this.#rangeStartInput, this.#rangeEndInput].forEach((input: BoundInput | null): void => {
			if (input !== null && input.hasAttribute(BOUND_INPUT_ATTRIBUTE))
			{
				this.#applyInputExpanded(input, open);
			}
		});
	}

	// A replaced field may stay bound in another slot, and the attributes of a still bound field have to stay.
	#releaseReplacedInput(input: BoundInput | null): void
	{
		const boundFields = [this.#inputField, this.#rangeStartInput, this.#rangeEndInput];
		if (input === null || boundFields.includes(input))
		{
			return;
		}

		this.#releaseInput(input);
	}

	#releaseInput(input: BoundInput | null): void
	{
		if (input === null)
		{
			return;
		}

		this.#unbindInputEvents(input);

		this.#dropInputSlots(input);

		input.removeAttribute(BOUND_INPUT_ATTRIBUTE);
		const originalAttributes = this.#originalInputAttributes.get(input);
		if (originalAttributes)
		{
			Object.entries(originalAttributes).forEach(([name, value]): void => {
				if (value === null)
				{
					input.removeAttribute(name);
				}
				else
				{
					input.setAttribute(name, value);
				}
			});
			this.#originalInputAttributes.delete(input);
		}

		this.#refreshInputLabels();
	}

	// A released field is bound no more, and the marks of the labels are restaked over the fields that are.
	#dropInputSlots(input: HTMLElement): void
	{
		this.#inputField = this.#inputField === input ? null : this.#inputField;
		this.#rangeStartInput = this.#rangeStartInput === input ? null : this.#rangeStartInput;
		this.#rangeEndInput = this.#rangeEndInput === input ? null : this.#rangeEndInput;
	}

	// Without the input events no handler is created, and an unbind without a handler would wipe
	// the main.core registry records of the other listeners of the field.
	#unbindInputEvents(input: HTMLElement): void
	{
		if (!this.shouldUseInputEvents())
		{
			return;
		}

		Event.unbind(input, 'click', this.#refs.get<(event: MouseEvent) => void>('click-handler')!);
		Event.unbind(input, 'focusout', this.#refs.get<(event: FocusEvent) => void>('focusout-handler')!);
		Event.unbind(input, 'keydown', this.#refs.get<(event: KeyboardEvent) => void>('keydown-handler')!);
		Event.unbind(input, 'input', this.#refs.get<(event: Event) => void>('change-handler')!);
	}

	#handleInputClick(event: MouseEvent): void
	{
		if (this.isRangeMode())
		{
			this.setTargetNode(event.target as HTMLElement);
			if (!this.isOpen())
			{
				this.show();
			}
		}
		else
		{
			this.show();
		}
	}

	#handleInputFocusOut(event: FocusEvent): void
	{
		this.#restoreInputFields();

		if (!this.getRootContainer().contains(event.relatedTarget as Node | null))
		{
			this.hide();
		}
	}

	#handleInputKeyDown(event: KeyboardEvent): void
	{
		if (event.key === 'Tab' && !event.shiftKey && this.isOpen())
		{
			event.preventDefault();
			this.focus();
		}
	}

	#handleInputChange(event: Event): void
	{
		if (this.isOpen())
		{
			this.updateFromInputFields();
		}
	}

	#handleAutoHide(event: MouseEvent): boolean
	{
		const target = event.target as Node | null;
		const el = this.getPopup().getPopupContainer();
		if (target === el || el.contains(target))
		{
			return false;
		}

		if (this.isRangeMode())
		{
			const anotherInput = (
				(this.getRangeStartInput() === target || this.getRangeEndInput() === target)
				&& this.getTargetNode() !== target
			);

			return !anotherInput;
		}

		return true;
	}

	shouldUseInputEvents(): boolean
	{
		return this.#useInputEvents;
	}

	getInputField(): HTMLInputElement | HTMLTextAreaElement | null
	{
		return this.#inputField;
	}

	getRangeStartInput(): HTMLInputElement | HTMLTextAreaElement | null
	{
		return this.#rangeStartInput;
	}

	getRangeEndInput(): HTMLInputElement | HTMLTextAreaElement | null
	{
		return this.#rangeEndInput;
	}

	updateInputFields(): void
	{
		if (this.isSingleMode())
		{
			if (this.getType() === 'time')
			{
				this.#setInputDate(this.getInputField(), this.getSelectedDate(), this.getTimeFormat());
			}
			else
			{
				this.#setInputDate(this.getInputField(), this.getSelectedDate());
			}
		}
		else if (this.isMultipleMode())
		{
			this.#setInputDate(
				this.getInputField(),
				this.getSelectedDates()
					.map((date: Date) => this.formatDate(date))
					.join(this.getDateSeparator())
				,
			);
		}
		else if (this.isRangeMode())
		{
			this.#setInputDate(this.getRangeStartInput(), this.getRangeStart());
			this.#setInputDate(this.getRangeEndInput(), this.getRangeEnd());
		}
	}

	// The widget never leaves a date it refuses to select in the bound field.
	#restoreInputFields(): void
	{
		if (!this.shouldUseInputEvents() || !this.#hasRejectedInputDate())
		{
			return;
		}

		// A multiple selection refuses the rejected dates alone, the accepted ones of the field are kept.
		if (this.isMultipleMode() && this.#hasAcceptedInputDate())
		{
			this.updateFromInputFields();
		}

		this.updateInputFields();
	}

	#focusInputField(): void
	{
		if (this.getInputField() !== null)
		{
			this.getInputField()!.focus({ preventScroll: true });
		}
		else if (this.getRangeStartInput() !== null)
		{
			this.getRangeStartInput()!.focus({ preventScroll: true });
		}
	}

	updateFromInputFields(): void
	{
		if (this.isSingleMode() && this.getInputField() !== null)
		{
			const inputDate = this.#getDateFromInput(this.getInputField());
			if (inputDate === null)
			{
				this.deselectAll({ updateInputs: false, emitEvents: false });
			}
			else
			{
				this.selectDate(inputDate, { updateInputs: false, emitEvents: false });
			}
		}
		else if (this.isMultipleMode() && this.getInputField() !== null)
		{
			const inputDates: Date[] = this.#getDatesFromInput(this.getInputField());

			this.deselectAll({ updateInputs: false, emitEvents: false });
			this.selectDates(inputDates, { updateInputs: false, emitEvents: false });
		}
		else if (this.isRangeMode() && this.getRangeStartInput() !== null)
		{
			const rangeStart = this.#getDateFromInput(this.getRangeStartInput());
			const rangeEnd = this.#getDateFromInput(this.getRangeEndInput());

			if (rangeStart === null)
			{
				this.deselectAll({ updateInputs: false, emitEvents: false });
			}
			else
			{
				this.selectRange(rangeStart, rangeEnd, { updateInputs: false, emitEvents: false });
			}
		}
	}

	#getDateFromInput(input: HTMLInputElement | HTMLTextAreaElement | null): Date | null
	{
		if (input === null)
		{
			return null;
		}

		const value = input.value.trim();
		if (!Type.isStringFilled(value))
		{
			return null;
		}

		if (this.getType() === 'time')
		{
			return createDate(value, this.getTimeFormat());
		}

		return this.createDate(value);
	}

	#getDatesFromInput(input: HTMLInputElement | HTMLTextAreaElement | null): Date[]
	{
		if (input === null)
		{
			return [];
		}

		const value = input.value.trim();
		if (!Type.isStringFilled(value))
		{
			return [];
		}

		return value
			.split(this.getDateSeparator().trim())
			.map((part: string) => this.createDate(part.trim()))
			.filter((date: Date | null) => date !== null)
		;
	}

	#hasRejectedInputDate(): boolean
	{
		if (this.isRangeMode())
		{
			return (
				this.#isInputDateRejected(this.getRangeStartInput())
				|| this.#isInputDateRejected(this.getRangeEndInput())
			);
		}

		if (this.isMultipleMode())
		{
			return this.#getDatesFromInput(this.getInputField()).some((date: Date): boolean => {
				return !this.isDateAllowed(date);
			});
		}

		return this.#isInputDateRejected(this.getInputField());
	}

	#hasAcceptedInputDate(): boolean
	{
		return this.#getDatesFromInput(this.getInputField()).some((date: Date): boolean => {
			return this.isDateAllowed(date);
		});
	}

	#isInputDateRejected(input: HTMLInputElement | HTMLTextAreaElement | null): boolean
	{
		const date = this.#getDateFromInput(input);

		return date !== null && !this.isDateAllowed(date);
	}

	#setInputDate(input: BoundInput | null, date: Date | string | null, format: string | null = null): void
	{
		if (input !== null)
		{
			let value = '';
			if (date === null)
			{
				value = '';
			}
			else if (Type.isString(date))
			{
				value = date;
			}
			else
			{
				value = this.formatDate(date, format);
			}

			// eslint-disable-next-line no-param-reassign
			input.value = value;
		}
	}

	getLocale(): string
	{
		return this.#locale!;
	}

	isRendered(): boolean
	{
		return this.#rendered;
	}

	getContainer(): HTMLElement
	{
		return this.#refs.remember('container', () => {
			const classes = ['ui-date-picker'];
			if (this.isInline())
			{
				classes.push('--inline');
			}

			if (this.shouldHideHeader())
			{
				classes.push('--hide-header');
			}

			classes.push(`--${this.getType()}-picker`);

			const container = Tag.render`
				<div
					id="${this.getContainerId()}"
					data-testid="ui-date-picker"
					tabindex="-1"
					onkeyup="${this.#handleContainerKeyUp.bind(this)}"
					class="${classes.join(' ')}"
				>
					${this.getBodyContainer()}
				</div>
			`;

			if (this.isInline())
			{
				container.setAttribute('role', 'group');
				container.setAttribute('aria-label', this.getTitle());
			}

			return container;
		});
	}

	getRootContainer(): HTMLElement
	{
		return this.isInline() ? this.getContainer() : this.getPopup().getPopupContainer();
	}

	getTitle(): string
	{
		if (this.getType() === 'time')
		{
			return Loc.getMessage('UI_DATE_PICKER_TIME_VIEW_LABEL')!;
		}

		if (this.getType() === 'month')
		{
			return Loc.getMessage('UI_DATE_PICKER_MONTH_VIEW_LABEL')!;
		}

		if (this.getType() === 'year')
		{
			return Loc.getMessage('UI_DATE_PICKER_YEAR_VIEW_LABEL')!;
		}

		return Loc.getMessage('UI_DATE_PICKER_DIALOG_LABEL')!;
	}

	getContainerId(): string
	{
		return `ui-date-picker-${this.#id}`;
	}

	getBodyContainer(): HTMLElement
	{
		return this.#refs.remember('body', () => {
			const body = Tag.render`<div class="ui-date-picker-body" role="none">${this.getViewsContainer()}</div>`;

			if (this.#shouldRenderPresets())
			{
				this.#presetsContainer = this.#createPresetsContainer();
				Dom.append(this.#presetsContainer, body);
			}

			return body;
		});
	}

	getViewsContainer(): HTMLElement
	{
		return this.#refs.remember('views', () => {
			return Tag.render`<div role="none" class="ui-date-picker-views" id="${this.getContainerId()}-views"></div>`;
		});
	}

	getViewsContainerId(): string
	{
		return this.getViewsContainer().id;
	}

	isMultipleMode(): boolean
	{
		return this.#selectionMode === 'multiple';
	}

	isSingleMode(): boolean
	{
		return this.#selectionMode === 'single';
	}

	isRangeMode(): boolean
	{
		return this.#selectionMode === 'range';
	}

	isInline(): boolean
	{
		return this.#inline;
	}

	isFocused(): boolean
	{
		const rootContainer = this.getRootContainer();
		const activeElement = rootContainer.ownerDocument.activeElement;

		return rootContainer.contains(activeElement) || rootContainer === activeElement;
	}

	setAutoFocus(flag?: boolean): void
	{
		if (Type.isBoolean(flag))
		{
			this.#autoFocus = flag;
		}
	}

	isAutoFocus(): boolean
	{
		return this.#autoFocus;
	}

	setTargetNode(node?: DatePickerTarget | null): void
	{
		if (!Type.isDomNode(node) && !Type.isNull(node) && !Type.isObject(node))
		{
			return;
		}

		this.#targetNode = node;

		if (this.isRendered())
		{
			this.getPopup().setBindElement(this.#targetNode);
			this.getPopup().adjustPosition();
		}
	}

	getTargetNode(): DatePickerTarget | null
	{
		return this.#targetNode;
	}

	setAutoHide(enable?: boolean): void
	{
		if (Type.isBoolean(enable))
		{
			this.#autoHide = enable;
			if (this.isRendered())
			{
				this.getPopup().setAutoHide(enable);
			}
		}
	}

	isAutoHide(): boolean
	{
		return this.#autoHide;
	}

	setHideByEsc(enable?: boolean): void
	{
		if (Type.isBoolean(enable))
		{
			this.#hideByEsc = enable;
			if (this.isRendered())
			{
				this.getPopup().setClosingByEsc(enable);
			}
		}
	}

	shouldHideByEsc(): boolean
	{
		return this.#hideByEsc;
	}

	isCacheable(): boolean
	{
		return this.#cacheable;
	}

	setCacheable(cacheable?: boolean): void
	{
		if (Type.isBoolean(cacheable))
		{
			this.#cacheable = cacheable;
			if (this.isRendered())
			{
				this.getPopup().setCacheable(cacheable);
			}
		}
	}

	setHideHeader(enable?: boolean): void
	{
		if (Type.isBoolean(enable))
		{
			this.#hideHeader = enable;
			if (this.isRendered())
			{
				if (enable)
				{
					Dom.addClass(this.getContainer(), '--hide-header');
				}
				else
				{
					Dom.removeClass(this.getContainer(), '--hide-header');
				}
			}
		}
	}

	shouldHideHeader(): boolean
	{
		return this.#hideHeader;
	}

	createDate(date: DateLike | null | undefined): Date | null
	{
		const result = createDate(date, this.getDateFormat());

		// An invalid date equals nothing, not even itself, so it is refused like an unparsable value.
		return result !== null && isValidDate(result) ? result : null;
	}

	formatDate(date: Date, format: string | null = null): string
	{
		const midnight = date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0;
		const dateFormat = format === null ? this.getDateFormat() : format;
		let result = DateTimeFormat.format(dateFormat, date, null, true);

		if (this.isTimeEnabled() && midnight && this.shouldCutZeroTime())
		{
			result = result
				.replaceAll(/\s*12:00:00 am\s*/gi, '')
				.replaceAll(/\s*12:00 am\s*/gi, '')
				.replaceAll(/\s*00:00:00\s*/g, '')
				.replaceAll(/\s*00:00\s*/g, '')
			;
		}

		return result;
	}

	formatTime(date: Date, format: string | null = null): string
	{
		return DateTimeFormat.format(
			format === null ? this.getTimeFormat() : format,
			date,
			null,
			true,
		);
	}

	getDateFormat(): string
	{
		return this.#dateFormat;
	}

	#getDefaultDateFormat(): string
	{
		if (this.getType() === 'year')
		{
			return 'Y';
		}

		if (this.getType() === 'month')
		{
			return 'f - Y';
		}

		if (this.isTimeEnabled())
		{
			if (this.shouldAllowSeconds())
			{
				return DateTimeFormat.getFormat('FORMAT_DATETIME')!;
			}

			return DateTimeFormat.getFormat('FORMAT_DATETIME')!.replace(/:s/i, '');
		}

		return DateTimeFormat.getFormat('FORMAT_DATE')!;
	}

	getTimeFormat(): string
	{
		return this.#timeFormat;
	}

	#render(): void
	{
		if (this.isRendered())
		{
			return;
		}

		if (this.isInline() && this.getTargetNode() !== null)
		{
			Dom.append(this.getContainer(), this.getTargetNode() as HTMLElement);
		}

		const views: DatePickerView[] = ['day', 'month', 'year', 'time'];
		const index = views.indexOf(this.getType() as DatePickerView);
		const view = index === -1 ? 'day' : views[index];

		this.setCurrentView(view);
		this.#rendered = true;

		if (this.#keyboardNavigation !== null)
		{
			this.#keyboardNavigation.init();
		}

		this.#presetsFocusZone?.activate();
	}

	#createPicker(pickerId: string): BasePicker | null
	{
		if (pickerId === 'day')
		{
			const dayPicker = new DayPicker(this);
			dayPicker.subscribe('onSelect', this.#handleDaySelect.bind(this));
			dayPicker.subscribe('onFocus', this.#handleDayFocus.bind(this));
			dayPicker.subscribe('onBlur', this.#handleDayBlur.bind(this));

			dayPicker.subscribe('onPrevBtnClick', () => {
				const unit = this.isFullYear() ? 'year' : 'month';
				const viewDate = addDate(floorDate(this.getViewDate(), unit), unit, -1);
				this.setViewDate(viewDate);
			});

			dayPicker.subscribe('onNextBtnClick', () => {
				const unit = this.isFullYear() ? 'year' : 'month';
				const viewDate = ceilDate(this.getViewDate(), unit);
				this.setViewDate(viewDate);
			});

			dayPicker.subscribe('onMonthClick', () => this.setCurrentView('month'));
			dayPicker.subscribe('onYearClick', () => this.setCurrentView('year'));
			dayPicker.subscribe('onTimeClick', this.#handleTimeClick.bind(this, 'datetime'));
			dayPicker.subscribe('onRangeStartClick', this.#handleTimeClick.bind(this, 'range-start'));
			dayPicker.subscribe('onRangeEndClick', this.#handleTimeClick.bind(this, 'range-end'));

			return dayPicker;
		}

		if (pickerId === 'month')
		{
			const monthPicker = new MonthPicker(this);
			monthPicker.subscribe('onSelect', this.#handleMonthSelect.bind(this));
			monthPicker.subscribe('onFocus', this.#handleMonthFocus.bind(this));
			monthPicker.subscribe('onBlur', this.#handleMonthBlur.bind(this));

			monthPicker.subscribe('onPrevBtnClick', () => {
				const { year, month } = getDate(this.getViewDate());
				const viewDate = createUtcDate(year - 1, month, 1);
				this.setViewDate(viewDate);
			});
			monthPicker.subscribe('onNextBtnClick', () => {
				const { year, month } = getDate(this.getViewDate());
				const viewDate = createUtcDate(year + 1, month, 1);
				this.setViewDate(viewDate);
			});

			monthPicker.subscribe('onTitleClick', () => this.setCurrentView('year'));

			return monthPicker;
		}

		if (pickerId === 'year')
		{
			const yearPicker = new YearPicker(this);
			yearPicker.subscribe('onSelect', this.#handleYearSelect.bind(this));
			yearPicker.subscribe('onFocus', this.#handleYearFocus.bind(this));
			yearPicker.subscribe('onBlur', this.#handleYearBlur.bind(this));
			yearPicker.subscribe('onPrevBtnClick', () => {
				const { year } = getDate(this.getViewDate());
				const viewDate = createUtcDate(year - 12, 0, 1);
				this.setViewDate(viewDate);
			});
			yearPicker.subscribe('onNextBtnClick', () => {
				const { year } = getDate(this.getViewDate());
				const viewDate = createUtcDate(year + 12, 0, 1);
				this.setViewDate(viewDate);
			});

			return yearPicker;
		}

		if (pickerId === 'time')
		{
			const timePicker = this.getTimePickerStyle() === 'wheel' ? new TimePickerWheel(this) : new TimePickerGrid(this);
			if (this.isRangeMode())
			{
				timePicker.subscribe('onSelect', this.#handleTimeRangeSelect.bind(this));
			}
			else
			{
				timePicker.subscribe('onSelect', this.#handleTimeSelect.bind(this));
			}

			timePicker.subscribe('onFocus', this.#handleTimeFocus.bind(this));
			timePicker.subscribe('onBlur', this.#handleTimeBlur.bind(this));
			timePicker.subscribe('onPrevBtnClick', () => this.setCurrentView('day'));
			timePicker.subscribe('onTitleClick', () => this.setCurrentView('day'));

			return timePicker;
		}

		return null;
	}

	#handleContainerKeyUp(event: KeyboardEvent): void
	{
		if (this.isInline())
		{
			return;
		}

		if (event.key === 'Escape' && this.shouldHideByEsc())
		{
			this.hide();
		}
	}

	#handleTimeClick(mode: DatePickerTimeMode)
	{
		const timePicker = this.getPicker('time');
		const selectTime = (
			(mode === 'range-start' && this.getRangeStart() !== null)
			|| (mode === 'range-end' && this.getRangeEnd() !== null)
			|| (this.getSelectedDate() !== null)
		);

		if (selectTime)
		{
			timePicker.setMode(mode);
			this.setCurrentView('time');
		}
	}

	#handleDaySelect(event: BaseEvent<{ year: number, month: number, day: number }, DayPicker>): void
	{
		const { year, month, day } = event.getData()!;
		let selectedDate = createUtcDate(year, month, day);

		const dayEvent = new BaseEvent({ data: { date: selectedDate } });
		this.emit(DatePickerEvent.BEFORE_DAY_SELECT, dayEvent);
		if (dayEvent.isDefaultPrevented())
		{
			return;
		}

		if (this.isRangeMode())
		{
			const currentRange = this.#selectedDates;
			if (currentRange.length === 0)
			{
				const { hours, minutes, seconds } = this.getDefaultTimeParts();
				selectedDate = setTime(selectedDate, hours, minutes, seconds);
			}
			else if (currentRange.length === 1)
			{
				let { hours, minutes, seconds } = this.getDefaultTimeParts();
				if (this.isDateSelected(selectedDate, 'day'))
				{
					({ hours, minutes, seconds } = getDate(this.getRangeStart()!));
					minutes += this.getDefaultTimeSpan();
				}

				selectedDate = setTime(selectedDate, hours, minutes, seconds);
			}

			const range = addToRange(selectedDate, currentRange);
			const [start, end] = range;
			if (range.length === 0)
			{
				this.deselectAll();
			}
			else
			{
				this.selectRange(start!, end);
			}
		}
		else if (this.isDateSelected(selectedDate))
		{
			if (this.shouldToggleSelected())
			{
				this.deselectDate(selectedDate);
			}
			else if (this.shouldHideOnSelect() && this.isSingleMode())
			{
				this.hide();
			}
		}
		else
		{
			let { hours, minutes, seconds } = this.getDefaultTimeParts();
			if (this.isSingleMode() && this.getSelectedDate() !== null)
			{
				// save previous time
				({ hours, minutes, seconds } = getDate(this.getSelectedDate()!));
			}

			this.selectDate(createUtcDate(year, month, day, hours, minutes, seconds));

			if (this.shouldHideOnSelect() && this.isSingleMode() && !this.isTimeEnabled())
			{
				this.hide();
			}
		}
	}

	#handleDayFocus(event: BaseEvent<{ year: number, month: number, day: number }, DayPicker>): void
	{
		const { year, month, day } = event.getData()!;

		const focusDate = createUtcDate(year, month, day);
		if (!isDatesEqual(focusDate, this.getFocusDate()))
		{
			this.setFocusDate(focusDate);
		}
	}

	#handleDayBlur(event: BaseEvent<Record<string, never>, DayPicker>): void
	{
		this.setFocusDate(null);
	}

	#handleMonthFocus(event: BaseEvent<{ year: number, month: number }, MonthPicker>): void
	{
		const { year, month } = event.getData()!;

		const focusDate = createUtcDate(year, month);
		if (!isDatesEqual(focusDate, this.getFocusDate(), 'month'))
		{
			this.setFocusDate(focusDate);
		}
	}

	#handleMonthBlur(event: BaseEvent<Record<string, never>, MonthPicker>): void
	{
		this.setFocusDate(null);
	}

	#handleYearFocus(event: BaseEvent<{ year: number }, YearPicker>): void
	{
		const { year } = event.getData()!;

		const focusDate = createUtcDate(year);
		if (!isDatesEqual(focusDate, this.getFocusDate(), 'year'))
		{
			this.setFocusDate(focusDate);
		}
	}

	#handleYearBlur(event: BaseEvent<Record<string, never>, YearPicker>): void
	{
		this.setFocusDate(null);
	}

	#handleTimeFocus(event: BaseEvent<{ hour?: number, minute?: number }, TimePickerGrid | TimePickerWheel>): void
	{
		const { hour, minute } = event.getData()!;
		let focusDate = cloneDate(this.getInitialFocusDate());
		if (Type.isNumber(hour))
		{
			focusDate = setTime(focusDate, hour, null, null);
			this.setFocusDate(focusDate);
		}
		else if (Type.isNumber(minute))
		{
			focusDate = setTime(focusDate, null, minute, null);
			this.setFocusDate(focusDate);
		}
	}

	#handleTimeBlur(event: BaseEvent<Record<string, never>, TimePickerGrid | TimePickerWheel>): void
	{
		this.setFocusDate(null);
	}

	#handleMonthSelect(event: BaseEvent<{ month: number }, MonthPicker>): void
	{
		const { year } = getDate(this.getViewDate());
		const month: number = event.getData()!.month;
		const date = createUtcDate(year, month);

		if (this.getType() === 'month')
		{
			this.selectDate(date);
			if (this.shouldHideOnSelect())
			{
				this.hide();
			}
		}
		else
		{
			this.setViewDate(date);
			this.setCurrentView('day');
		}
	}

	#handleYearSelect(event: BaseEvent<{ year: number }, YearPicker>): void
	{
		const { month } = getDate(this.getViewDate());
		const year: number = event.getData()!.year;
		const date = createUtcDate(year, month);

		if (this.getType() === 'year')
		{
			this.selectDate(createUtcDate(year));
			if (this.shouldHideOnSelect())
			{
				this.hide();
			}
		}
		else
		{
			this.setViewDate(date);
			this.setCurrentView('day');
		}
	}

	#handleTimeSelect(event: BaseEvent<{ hour?: number, minute?: number }, TimePickerGrid | TimePickerWheel>): void
	{
		let selectedDate = null;
		if (this.getType() === 'time')
		{
			selectedDate = (
				this.getSelectedDate() === null
					? ceilDate(this.getToday(), 'day')
					: cloneDate(this.getSelectedDate()!)
			);
		}
		else if (this.getSelectedDate() === null)
		{
			return;
		}
		else
		{
			selectedDate = cloneDate(this.getSelectedDate()!);
		}

		const hideOrSwitchToDayView = () => {
			if (this.shouldHideOnSelect())
			{
				this.hide();
			}
			else if (this.getType() === 'date')
			{
				this.setCurrentView('day');
			}
		};

		const { hour, minute } = event.getData()!;
		if (Type.isNumber(hour))
		{
			const currentHour = this.getSelectedDate() === null ? -1 : selectedDate.getUTCHours();
			if (currentHour === hour)
			{
				hideOrSwitchToDayView();
			}
			else
			{
				selectedDate.setUTCHours(hour);
				this.selectDate(selectedDate);
			}
		}
		else if (Type.isNumber(minute))
		{
			const currentMinute = this.getSelectedDate() === null ? -1 : selectedDate.getUTCMinutes();
			if (currentMinute !== minute)
			{
				selectedDate.setUTCMinutes(minute);
				this.selectDate(selectedDate);
			}

			if (this.getTimePickerStyle() === 'grid')
			{
				hideOrSwitchToDayView();
			}
		}
	}

	#handleTimeRangeSelect(event: BaseEvent<{ hour?: number, minute?: number }, TimePickerGrid | TimePickerWheel>): void
	{
		const timePicker = event.getTarget()!;
		const rangeEndChange = timePicker.getMode() === 'range-end';

		let rangeStart = this.getRangeStart() === null ? null : cloneDate(this.getRangeStart()!);
		let rangeEnd = this.getRangeEnd() === null ? null : cloneDate(this.getRangeEnd()!);

		if (rangeStart === null || (rangeEnd === null && rangeEndChange))
		{
			return;
		}

		const switchToDayView = (): void => {
			if (this.getType() === 'date' && this.getTimePickerStyle() === 'grid')
			{
				this.setCurrentView('day');
			}
		};

		const { hour, minute } = event.getData()!;
		if (Type.isNumber(hour))
		{
			if (rangeEndChange)
			{
				const currentHour = rangeEnd!.getUTCHours();
				if (currentHour === hour)
				{
					switchToDayView();

					return;
				}

				rangeEnd!.setUTCHours(hour);
			}
			else
			{
				const currentHour = rangeStart.getUTCHours();
				if (currentHour === hour)
				{
					switchToDayView();

					return;
				}

				rangeStart.setUTCHours(hour);
			}
		}
		else if (Type.isNumber(minute))
		{
			if (rangeEndChange)
			{
				const currentMinute = rangeEnd!.getUTCMinutes();
				if (currentMinute === minute)
				{
					switchToDayView();

					return;
				}

				rangeEnd!.setUTCMinutes(minute);
			}
			else
			{
				const currentMinute = rangeStart.getUTCMinutes();
				if (currentMinute === minute)
				{
					switchToDayView();

					return;
				}

				rangeStart.setUTCMinutes(minute);
			}
		}

		if (rangeEnd !== null && rangeStart > rangeEnd)
		{
			if (rangeEndChange)
			{
				rangeStart = addDate(rangeEnd, 'minute', -this.getDefaultTimeSpan());
			}
			else
			{
				rangeEnd = addDate(rangeStart, 'minute', this.getDefaultTimeSpan());
			}
		}

		this.selectRange(rangeStart, rangeEnd);

		if (Type.isNumber(minute))
		{
			switchToDayView();
		}
	}

	#handlePopupShow(): void
	{
		if (!this.isFocused() && this.isAutoFocus())
		{
			this.focus();
		}

		if (this.isSingleOpening())
		{
			if (singleOpenDatePicker !== null)
			{
				singleOpenDatePicker.hide();
			}

			// eslint-disable-next-line unicorn/no-this-assignment
			singleOpenDatePicker = this;
		}

		this.#refreshInputLabels();
		this.#syncInputsExpanded(true);
		this.emit('onShow');
	}

	#handlePopupFirstShow(): void
	{
		this.#render();

		this.emit('onFirstShow');
	}

	#handlePopupClose(): void
	{
		this.#hideDisabledHint();
		this.#restoreInputFields();

		if (this.getType() === 'date')
		{
			this.setCurrentView('day');
		}

		this.setFocusDate(null);
		this.setViewDate(this.getDefaultViewDate());

		// Only the registered picker may release the slot: another one closing or being destroyed must not.
		if (singleOpenDatePicker === this)
		{
			singleOpenDatePicker = null;
		}

		if (this.isFocused())
		{
			this.#focusInputField();
		}

		this.#syncInputsExpanded(false);
		this.emit('onHide');
	}

	#handlePopupDestroy(): void
	{
		this.destroy();
	}

	destroy(): void
	{
		if (this.#destroying)
		{
			return;
		}

		this.#destroying = true;
		this.emit(DatePickerEvent.DESTROY);

		this.#destroyPresetsFocusZone();

		if (this.isRendered())
		{
			Dom.remove(this.getContainer());
		}

		this.#releaseInput(this.getInputField());
		this.#releaseInput(this.getRangeStartInput());
		this.#releaseInput(this.getRangeEndInput());

		if (this.#popup !== null)
		{
			this.#popup.destroy();
		}

		this.#refs = new MemoryCache();
		this.#views = new Map();
		this.#selectedDates = [];

		if (singleOpenDatePicker === this)
		{
			singleOpenDatePicker = null;
		}

		Object.setPrototypeOf(this, null);
	}
}
