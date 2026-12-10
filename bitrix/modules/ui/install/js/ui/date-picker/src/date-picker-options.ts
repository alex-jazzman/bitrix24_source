import { type InputModality } from 'ui.a11y';
import { BaseEvent } from 'main.core.events';
import { type PopupOptions } from 'main.popup';

import { type DatePicker } from './date-picker';

export type DateLike = Date | string | number;
export type DatePickerType = 'date' | 'year' | 'month' | 'time';
export type DatePickerSelectionMode = 'single' | 'multiple' | 'range' | 'none';

export type DateAfter = { after: Date };
export type DateLikeAfter = { after: DateLike };

export type DateBefore = { before: Date };
export type DateLikeBefore = { before: DateLike };

export type DateInterval = { before: Date, after: Date };
export type DateLikeInterval = { before: DateLike, after: DateLike };

export type DateRange = { from?: Date | void | null, to?: Date | void | null };
export type DateLikeRange = { from?: DateLike | void | null, to?: DateLike | void | null };

export type DayOfWeek = { dayOfWeek: number[] };
export type DayOfMonth = { dayOfMonth: number[] };

export type DateMatcher =
	boolean
	| ((date: Date) => boolean)
	| Date
	| Date[]
	| DateRange
	| DateBefore
	| DateAfter
	| DateInterval
	| DayOfWeek
	| DayOfMonth
;

export type DateLikeMatcher =
	boolean
	| ((date: Date) => boolean)
	| DateLike
	| DateLike[]
	| DateLikeRange
	| DateLikeBefore
	| DateLikeAfter
	| DateLikeInterval
	| DayOfWeek
	| DayOfMonth
;

export type DisabledDateRule = {
	matcher: DateLikeMatcher | DateLikeMatcher[],
	hint?: string,
};

export type DisabledDateLikeMatcher = DateLikeMatcher | DisabledDateRule;

export type DayColor = {
	matchers: DateMatcher[],
	bgColor: string | null,
	textColor: string | null,
}

export type DayColorOptions = {
	matcher: DateLikeMatcher | DateLikeMatcher[],
	bgColor?: string,
	textColor?: string,
};

export type DayMark = {
	matchers: DateMatcher[],
	bgColor: string,
}

export type DayMarkOptions = {
	matcher: DateLikeMatcher | DateLikeMatcher[],
	bgColor: string,
};

export type DatePickerPresetValue =
	DateLike
	| DateLike[]
	| [DateLike, DateLike]
	| (() => DateLike | DateLike[] | [DateLike, DateLike])
;

export type DatePickerPreset = {
	label: string,
	value: DatePickerPresetValue,
	subtitle?: string | ((dates: Date[]) => string | null | undefined),
};

export type DatePickerOptions = {
	targetNode?: DatePickerTarget | null,
	startDate?: DateLike,
	selectedDates?: DateLike | DateLike[],
	selectionMode?: DatePickerSelectionMode,
	type?: DatePickerType,

	inputField?: string | HTMLInputElement | HTMLTextAreaElement | null,
	rangeStartInput?: string | HTMLInputElement | HTMLTextAreaElement | null,
	rangeEndInput?: string | HTMLInputElement | HTMLTextAreaElement | null,
	useInputEvents?: boolean,
	dateSeparator?: string,

	dateFormat?: string,
	timeFormat?: string,
	enableTime?: boolean,
	allowSeconds?: boolean,
	amPmMode?: boolean,
	minuteStep?: 1 | 5 | 10 | 15 | 30,
	defaultTime?: string,
	defaultTimeSpan?: number,
	timePickerStyle?: 'wheel' | 'grid',
	cutZeroTime?: boolean,

	firstWeekDay?: number,
	numberOfMonths?: number,
	showWeekNumbers?: boolean,
	showWeekDays?: boolean,
	showOutsideDays?: boolean,
	showToday?: boolean,
	weekends?: number[],
	holidays?: [number, number][],
	workdays?: [number, number][],

	inline?: boolean,
	popupOptions?: PopupOptions,
	hideByEsc?: boolean,
	autoHide?: boolean,
	cacheable?: boolean,
	autoFocus?: boolean,
	singleOpening?: boolean,

	hideOnSelect?: boolean,
	toggleSelected?: boolean,
	hideHeader?: boolean,

	locale?: string,

	minDays?: number,
	maxDays?: number,
	minDate?: DateLike,
	maxDate?: DateLike,
	minDateHint?: string | null,
	maxDateHint?: string | null,
	restrictNavigation?: boolean,
	fullYear?: boolean,

	dayColors?: DayColorOptions[],
	dayMarks?: DayMarkOptions[],

	presets?: DatePickerPreset[],
	disabledDates?: DisabledDateLikeMatcher | DisabledDateLikeMatcher[],

	events?: DatePickerEvents,
};

export type UtcDate = Date & { __utc?: boolean };
export type DateUnit = 'milli' | 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
export type DatePickerTarget = HTMLElement | MouseEvent | { left: number, top: number };
export type DatePickerView = 'day' | 'month' | 'year' | 'time';
export type DatePickerTimeMode = 'datetime' | 'range-start' | 'range-end';
export type SelectionOptions = { emitEvents?: boolean, render?: boolean, updateInputs?: boolean };
export type FocusDateOptions = { render?: boolean, adjustViewDate?: boolean, inputModality?: InputModality };
// Object matcher forms with the date fields typed by T, so date-like matchers convert into date ones
export type ExtraDateMatcher<T> = Partial<
	DayOfWeek & DayOfMonth & Record<'from' | 'to', T | void> & Record<'before' | 'after', T>
>;
export type DatePickerEventData = {
	onSelect: { date: Date },
	onDeselect: { date: Date },
	onBeforeSelect: { date: Date },
	onBeforeDeselect: { date: Date },
	onPresetSelect: { preset: DatePickerPreset, dates: Date[] },
	onViewDateChange: { viewDate: Date, dateFrom: Date, dateTo: Date, view: DatePickerView },
	onSelectChange: Record<string, never>,
	onDestroy: Record<string, never>,
	onBeforeDaySelect: { date: Date },
};
export type DatePickerEvents = {
	[K in keyof DatePickerEventData]?: (event: DatePickerBaseEvent<DatePickerEventData[K]>) => void
} & {
	onFirstShow?: (event: DatePickerBaseEvent<Record<string, never>>) => void,
	onShow?: (event: DatePickerBaseEvent<Record<string, never>>) => void,
	onHide?: (event: DatePickerBaseEvent<Record<string, never>>) => void,
};

// The picker emits its own events, so the target is always the picker itself.
export type DatePickerBaseEvent<T> = Omit<BaseEvent<T, DatePicker>, 'getData' | 'getTarget'> & {
	getData(): T,
	getTarget(): DatePicker,
};
