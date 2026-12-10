/* eslint-disable */
type DatePickerOptions = {
	targetNode?: DatePickerTarget | null;
	startDate?: DateLike;
	selectedDates?: DateLike | DateLike[];
	selectionMode?: DatePickerSelectionMode;
	type?: DatePickerType;
	inputField?: string | HTMLInputElement | HTMLTextAreaElement | null;
	rangeStartInput?: string | HTMLInputElement | HTMLTextAreaElement | null;
	rangeEndInput?: string | HTMLInputElement | HTMLTextAreaElement | null;
	useInputEvents?: boolean;
	dateSeparator?: string;
	dateFormat?: string;
	timeFormat?: string;
	enableTime?: boolean;
	allowSeconds?: boolean;
	amPmMode?: boolean;
	minuteStep?: 1 | 5 | 10 | 15 | 30;
	defaultTime?: string;
	defaultTimeSpan?: number;
	timePickerStyle?: 'wheel' | 'grid';
	cutZeroTime?: boolean;
	firstWeekDay?: number;
	numberOfMonths?: number;
	showWeekNumbers?: boolean;
	showWeekDays?: boolean;
	showOutsideDays?: boolean;
	showToday?: boolean;
	weekends?: number[];
	holidays?: [number, number][];
	workdays?: [number, number][];
	inline?: boolean;
	popupOptions?: BX.Main.PopupOptions;
	hideByEsc?: boolean;
	autoHide?: boolean;
	cacheable?: boolean;
	autoFocus?: boolean;
	singleOpening?: boolean;
	hideOnSelect?: boolean;
	toggleSelected?: boolean;
	hideHeader?: boolean;
	locale?: string;
	minDays?: number;
	maxDays?: number;
	minDate?: DateLike;
	maxDate?: DateLike;
	minDateHint?: string | null;
	maxDateHint?: string | null;
	restrictNavigation?: boolean;
	fullYear?: boolean;
	dayColors?: DayColorOptions[];
	dayMarks?: DayMarkOptions[];
	presets?: DatePickerPreset[];
	disabledDates?: DisabledDateLikeMatcher | DisabledDateLikeMatcher[];
	events?: DatePickerEvents;
};

type DatePickerTarget = HTMLElement | MouseEvent | {
	left: number;
	top: number;
};

type DateLike = Date | string | number;

type DatePickerSelectionMode = 'single' | 'multiple' | 'range' | 'none';

type DatePickerType = 'date' | 'year' | 'month' | 'time';

type DayColorOptions = {
	matcher: DateLikeMatcher | DateLikeMatcher[];
	bgColor?: string;
	textColor?: string;
};

type DateLikeMatcher = boolean | ((date: Date) => boolean) | DateLike | DateLike[] | DateLikeRange | DateLikeBefore | DateLikeAfter | DateLikeInterval | DayOfWeek | DayOfMonth;

type DateLikeRange = {
	from?: DateLike | void | null;
	to?: DateLike | void | null;
};

type DateLikeBefore = {
	before: DateLike;
};

type DateLikeAfter = {
	after: DateLike;
};

type DateLikeInterval = {
	before: DateLike;
	after: DateLike;
};

type DayOfWeek = {
	dayOfWeek: number[];
};

type DayOfMonth = {
	dayOfMonth: number[];
};

type DayMarkOptions = {
	matcher: DateLikeMatcher | DateLikeMatcher[];
	bgColor: string;
};

type DatePickerPreset = {
	label: string;
	value: DatePickerPresetValue;
	subtitle?: string | ((dates: Date[]) => string | null | undefined);
};

type DatePickerPresetValue = DateLike | DateLike[] | [DateLike, DateLike] | (() => DateLike | DateLike[] | [DateLike, DateLike]);

type DisabledDateLikeMatcher = DateLikeMatcher | DisabledDateRule;

type DisabledDateRule = {
	matcher: DateLikeMatcher | DateLikeMatcher[];
	hint?: string;
};

type DatePickerEvents = {
	[K in keyof DatePickerEventData]?: (event: DatePickerBaseEvent<DatePickerEventData[K]>) => void;
} & {
	onFirstShow?: (event: DatePickerBaseEvent<Record<string, never>>) => void;
	onShow?: (event: DatePickerBaseEvent<Record<string, never>>) => void;
	onHide?: (event: DatePickerBaseEvent<Record<string, never>>) => void;
};

type DatePickerEventData = {
	onSelect: {
		date: Date;
	};
	onDeselect: {
		date: Date;
	};
	onBeforeSelect: {
		date: Date;
	};
	onBeforeDeselect: {
		date: Date;
	};
	onPresetSelect: {
		preset: DatePickerPreset;
		dates: Date[];
	};
	onViewDateChange: {
		viewDate: Date;
		dateFrom: Date;
		dateTo: Date;
		view: DatePickerView;
	};
	onSelectChange: Record<string, never>;
	onDestroy: Record<string, never>;
	onBeforeDaySelect: {
		date: Date;
	};
};

type DatePickerView = 'day' | 'month' | 'year' | 'time';

type DatePickerBaseEvent<T> = Omit<BX.Event.BaseEvent<T, BX.UI.DatePicker.DatePicker>, 'getData' | 'getTarget'> & {
	getData(): T;
	getTarget(): BX.UI.DatePicker.DatePicker;
};

type DateComponents = {
	day: number;
	month: number;
	year: number;
	weekDay: number;
	hours: number;
	hours12: number;
	minutes: number;
	seconds: number;
	dayPeriod: 'am' | 'pm';
	fullDay: string;
	fullHours: string;
	fullHours12: string;
	fullMinutes: string;
};

type SelectionOptions = {
	emitEvents?: boolean;
	render?: boolean;
	updateInputs?: boolean;
};

type FocusDateOptions = {
	render?: boolean;
	adjustViewDate?: boolean;
	inputModality?: BX.UI.Accessibility.InputModality;
};

type DatePickerTimeMode = 'datetime' | 'range-start' | 'range-end';

interface DayPickerApi extends BasePickerApi {
	getHeader(): HTMLElement;
	getFullYearHeader(): HTMLElement;
	getHeaderMonth(monthNumber: number): HTMLElement;
	getMonthContainer(): HTMLElement;
	getHeaderYear(monthNumber: number): HTMLElement;
	getTimeContainer(): HTMLElement;
	getTimeRangeContainer(): HTMLElement;
	getTimeValueContainer(): HTMLElement;
	getTimeRangeStartContainer(): HTMLElement;
	getTimeRangeEndContainer(): HTMLElement;
	getWeekDays(): Array<[string, string]>;
	getMonths(): DayPickerMonth[];
	getFirstDay(): Date;
	getLastDay(): Date;
	clearMouseOutTimeout(): void;
	hideDisabledHint(): void;
}

interface BasePickerApi extends BX.Event.EventEmitter {
	getContainer(): HTMLElement;
	getHeaderContainer(...children: HTMLElement[]): HTMLElement;
	getContentContainer(...children: HTMLElement[]): HTMLElement;
	getPrevBtn(): HTMLButtonElement;
	getNextBtn(): HTMLButtonElement;
	getPrevBtnLabel(): string;
	getNextBtnLabel(): string;
	setPrevBtnDisabled(disabled: boolean): void;
	setNextBtnDisabled(disabled: boolean): void;
	handlePrevBtnClick(): void;
	handleNextBtnClick(): void;
	render(): void;
	onShow(): void;
	onHide(): void;
	getDatePicker(): BX.UI.DatePicker.DatePicker;
	isRendered(): boolean;
	renderTo(container: HTMLElement): void;
}

type DayPickerMonth = {
	weeks: Array<DayPickerWeek>;
	date: Date;
};

type DayPickerWeek = Array<DayPickerDay>;

type DayPickerDay = {
	day: number;
	month: number;
	year: number;
	date: Date;
	outside: boolean;
	hidden: boolean;
	current: boolean;
	selected: boolean;
	disabled: boolean;
	dayOff: boolean;
	rangeFrom: boolean | null;
	rangeTo: boolean | null;
	rangeIn: boolean | null;
	rangeInStart: boolean | null;
	rangeInEnd: boolean | null;
	rangeInSelected: boolean | null;
	rangeSelected: boolean | null;
	focused: boolean;
	tabIndex: number;
	bgColor: string | null;
	textColor: string | null;
	marks: string[];
	hint: string | null;
};

interface MonthPickerApi extends BasePickerApi {
	getHeaderTitle(): HTMLElement;
	getYearContainer(): HTMLElement;
	getMonths(): MonthPickerQuarter[];
}

type MonthPickerQuarter = Array<MonthPickerMonth>;

type MonthPickerMonth = {
	name: string;
	date: Date;
	year: number;
	month: number;
	current: boolean;
	selected: boolean;
	disabled: boolean;
	focused: boolean;
	tabIndex: number;
};

interface YearPickerApi extends BasePickerApi {
	getTrioContainer(): HTMLElement;
	getHeaderTitle(): HTMLElement;
	getYears(): Array<YearPickerYear>[];
	getFirstYear(): number;
	getLastYear(): number;
}

type YearPickerYear = {
	index: number;
	name: number;
	year: number;
	current: boolean;
	selected: boolean;
	disabled: boolean;
	focused: boolean;
	tabIndex: number;
};

interface TimePickerGridApi extends TimePickerBaseApi {
	getHoursContainer(): HTMLElement;
	getHoursColumnId(): string;
	getMinutesContainer(): HTMLElement;
	getMinutesColumnId(): string;
	adjustMinuteFocusPosition(): void;
}

interface TimePickerBaseApi extends BasePickerApi {
	getHeaderTitle(): HTMLElement;
	getTimeDate(): Date | null;
	setMode(mode: DatePickerTimeMode): void;
	getMode(): DatePickerTimeMode;
	getFocusColumn(): 'hours' | 'minutes';
	setFocusColumn(column: 'hours' | 'minutes'): void;
	getHours(): TimePickerHour[];
	getMinutes(): TimePickerMinute[];
	getMeridiems(): TimePickerMeridiem[];
	getCurrentMinuteStep(): number;
}

type TimePickerHour = {
	index: number;
	name: string | number;
	value: number;
	selected: boolean;
	focused: boolean;
	tabIndex: number;
};

type TimePickerMinute = {
	index: number;
	name: string | number;
	value: number;
	selected: boolean;
	hidden: boolean;
	focused: boolean;
	tabIndex: number;
};

type TimePickerMeridiem = {
	index: number;
	name: string;
	value: 'am' | 'pm';
	selected: boolean;
};

interface TimePickerWheelApi extends TimePickerBaseApi {
	getHoursContainer(): HTMLElement;
	getMinutesContainer(): HTMLElement;
	getMeridiemsContainer(): HTMLElement;
	getSelectorId(id: string): string;
	getTimeHighlighter(): HTMLElement;
	getItemHeight(): number;
	focusSelector(id: string, changePageFocus?: boolean): void;
}

type DayColor = {
	matchers: DateMatcher[];
	bgColor: string | null;
	textColor: string | null;
};

type DateMatcher = boolean | ((date: Date) => boolean) | Date | Date[] | DateRange | DateBefore | DateAfter | DateInterval | DayOfWeek | DayOfMonth;

type DateRange = {
	from?: Date | void | null;
	to?: Date | void | null;
};

type DateBefore = {
	before: Date;
};

type DateAfter = {
	after: Date;
};

type DateInterval = {
	before: Date;
	after: Date;
};

type DayMark = {
	matchers: DateMatcher[];
	bgColor: string;
};

type DateUnit = 'milli' | 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

type RangeDates = [] | [Date] | [Date, Date];

declare namespace BX.UI.DatePicker {
	/**
	 * @namespace BX.UI.DatePicker
	 */
	class DatePicker extends BX.Event.EventEmitter {
		constructor(pickerOptions?: DatePickerOptions | null);
		getId(): string;
		setViewDate(date: DateLike): void;
		getViewDate(): Date;
		getDefaultViewDate(): Date;
		adjustViewDate(date: Date): void;
		getViewDateParts(): DateComponents;
		getViewRange(): {
			dateFrom: Date;
			dateTo: Date;
		};
		selectDate(date: DateLike, options?: SelectionOptions): boolean;
		selectDates(dates: DateLike[], options?: SelectionOptions): void;
		selectRange(start: DateLike, end?: DateLike | null, options?: SelectionOptions): boolean;
		deselectDate(date: DateLike, options?: SelectionOptions): boolean;
		deselectAll(options?: SelectionOptions): boolean;
		getSelectedDates(): Date[];
		getSelectedDate(): Date | null;
		getRangeStart(): Date | null;
		getRangeEnd(): Date | null;
		isDateSelected(date: Date | null, precision?: 'day' | 'datetime' | 'month' | 'year'): boolean;
		setFocusDate(date: DateLike | null, options?: FocusDateOptions): void;
		getFocusDate(): Date | null;
		getInitialFocusDate(mode?: DatePickerTimeMode): Date;
		getFocusInputModality(): BX.UI.Accessibility.InputModality | null;
		setFocusInputModality(modality: BX.UI.Accessibility.InputModality | null): void;
		isDateOutOfView(date: Date | null): boolean;
		announcePeriodBoundary(candidateDate?: Date | null, isRepeat?: boolean): void;
		announceSkippedDisabledDateHint(hint: string | null, isRepeat?: boolean): void;
		setCurrentView(view: DatePickerView): void;
		getCurrentView(): DatePickerView | null;
		getPicker(pickerId: 'day'): DayPickerApi;
		getPicker(pickerId: 'month'): MonthPickerApi;
		getPicker(pickerId: 'year'): YearPickerApi;
		getPicker(pickerId: 'time'): TimePickerGridApi | TimePickerWheelApi;
		getPicker(pickerId?: string | null): BasePickerApi | null;
		getType(): DatePickerType;
		getFirstWeekDay(): number;
		getNumberOfMonths(): number;
		shouldShowWeekDays(): boolean;
		shouldShowWeekNumbers(): boolean;
		shouldShowOutsideDays(): boolean;
		shouldShowToday(): boolean;
		setShowToday(flag?: boolean): void;
		getWeekends(): number[];
		isWeekend(date: Date): boolean;
		isHoliday(date: Date): boolean;
		isWorkday(date: Date): boolean;
		isDayOff(date: Date): boolean;
		isTimeEnabled(): boolean;
		setDefaultTime(time?: string): void;
		getDefaultTime(): string;
		setDefaultTimeSpan(minutes?: number): void;
		getDefaultTimeSpan(): number;
		getDefaultTimeParts(): {
			hours: number;
			minutes: number;
			seconds: number;
		};
		getTimePickerStyle(): 'wheel' | 'grid';
		shouldCutZeroTime(): boolean;
		shouldAllowSeconds(): boolean;
		setToggleSelected(flag?: boolean | null): void;
		shouldToggleSelected(): boolean;
		setMaxDays(days?: number): void;
		getMaxDays(): number;
		setMinDays(days?: number): void;
		getMinDays(): number;
		setMinDate(date?: DateLike | null): void;
		getMinDate(): Date | null;
		setMaxDate(date?: DateLike | null): void;
		getMaxDate(): Date | null;
		setMinDateHint(hint?: string | null): void;
		setMaxDateHint(hint?: string | null): void;
		setRestrictNavigation(flag?: boolean): void;
		isNavigationRestricted(): boolean;
		clampDate(date: Date, precision?: 'datetime' | 'day' | 'month' | 'year'): Date;
		isDateAllowed(date: Date, precision?: 'datetime' | 'day' | 'month' | 'year'): boolean;
		canNavigate(view: 'day' | 'month' | 'year', direction: 'prev' | 'next'): boolean;
		isFullYear(): boolean;
		isAmPmMode(): boolean;
		getMinuteStep(): number;
		getMinuteStepByDate(date: Date | null): number;
		getToday(): Date;
		show(): void;
		hide(): void;
		isOpen(): boolean;
		adjustPosition(): void;
		toggle(): void;
		focus(): void;
		setSingleOpening(flag?: boolean): void;
		isSingleOpening(): boolean;
		setDayColors(options?: DayColorOptions[]): void;
		getDayColor(day: Date): DayColor | null;
		setDayMarks(options?: DayMarkOptions[]): void;
		getDayMarks(day: Date): DayMark[];
		setDisabledDates(matcher?: DisabledDateLikeMatcher | DisabledDateLikeMatcher[]): void;
		getDisabledDates(): DateMatcher[];
		isDateDisabled(date: Date): boolean;
		getDisabledDateHint(date: Date): string | null;
		setPresets(presets?: DatePickerPreset[]): void;
		getPresets(): DatePickerPreset[];
		getPopup(): BX.Main.Popup;
		setHideOnSelect(flag?: boolean): void;
		shouldHideOnSelect(): boolean;
		setDateSeparator(separator?: string): void;
		getDateSeparator(): string;
		setInputField(field: DatePickerOptions['inputField']): void;
		setRangeStartInput(field: DatePickerOptions['rangeStartInput']): void;
		setRangeEndInput(field: DatePickerOptions['rangeEndInput']): void;
		shouldUseInputEvents(): boolean;
		getInputField(): HTMLInputElement | HTMLTextAreaElement | null;
		getRangeStartInput(): HTMLInputElement | HTMLTextAreaElement | null;
		getRangeEndInput(): HTMLInputElement | HTMLTextAreaElement | null;
		updateInputFields(): void;
		updateFromInputFields(): void;
		getLocale(): string;
		isRendered(): boolean;
		getContainer(): HTMLElement;
		getRootContainer(): HTMLElement;
		getTitle(): string;
		getContainerId(): string;
		getBodyContainer(): HTMLElement;
		getViewsContainer(): HTMLElement;
		getViewsContainerId(): string;
		isMultipleMode(): boolean;
		isSingleMode(): boolean;
		isRangeMode(): boolean;
		isInline(): boolean;
		isFocused(): boolean;
		setAutoFocus(flag?: boolean): void;
		isAutoFocus(): boolean;
		setTargetNode(node?: DatePickerTarget | null): void;
		getTargetNode(): DatePickerTarget | null;
		setAutoHide(enable?: boolean): void;
		isAutoHide(): boolean;
		setHideByEsc(enable?: boolean): void;
		shouldHideByEsc(): boolean;
		isCacheable(): boolean;
		setCacheable(cacheable?: boolean): void;
		setHideHeader(enable?: boolean): void;
		shouldHideHeader(): boolean;
		createDate(date: DateLike | null | undefined): Date | null;
		formatDate(date: Date, format?: string | null): string;
		formatTime(date: Date, format?: string | null): string;
		getDateFormat(): string;
		getTimeFormat(): string;
		destroy(): void;
	}

	const DatePickerEvent: {
		readonly SELECT_CHANGE: 'onSelectChange';
		readonly BEFORE_SELECT: 'onBeforeSelect';
		readonly SELECT: 'onSelect';
		readonly BEFORE_DESELECT: 'onBeforeDeselect';
		readonly BEFORE_DAY_SELECT: 'onBeforeDaySelect';
		readonly DESELECT: 'onDeselect';
		readonly PRESET_SELECT: 'onPresetSelect';
		readonly VIEW_DATE_CHANGE: 'onViewDateChange';
		readonly DESTROY: 'onDestroy';
	};

	function addDate(date: Date, unit: DateUnit | null | undefined, increment: number): Date;

	function addToRange(date: Date, range?: Date[]): RangeDates;

	function ceilDate(date: Date, unit: DateUnit, increment?: number, firstWeekDay?: number): Date;

	function cloneDate(date: Date): Date;

	function convertToDbFormat(format: string): string;

	function copyTime(from: Date, to: Date): void;

	function createDate(value: DateLike | null | undefined, formatDate?: string | null): Date | null;

	function createUtcDate(year: number, monthIndex?: number, day?: number, hours?: number, minutes?: number, seconds?: number, ms?: number): Date;

	function floorDate(date: Date, unit: DateUnit, firstWeekDay?: number): Date;

	function getDate(date: Date): DateComponents;

	function getDaysInMonth(date: Date): number;

	function getFocusableBoundaryElements(element: HTMLElement, matcher?: ((element: HTMLElement) => boolean) | null): (HTMLElement | undefined)[];

	function getNextDate(date: Date, unit: DateUnit, increment?: number, firstWeekDay?: number): Date;

	function isDateAfter(date: Date, dateToCompare: Date): boolean;

	function isDateBefore(date: Date, dateToCompare: Date): boolean;

	function isDateLike(date: unknown): boolean;

	function isDateMatch(day: Date, matchers: DateMatcher[]): boolean;

	function isDatesEqual(dateA: Date | null | undefined, dateB: Date | null | undefined, precision?: 'day' | 'datetime' | 'month' | 'year'): boolean;

	function isValidDate(date: Date): boolean;

	function parseDate(dateValue: string, format: string): Date | null;

	function setTime(date: Date, hours?: number | null, minutes?: number | null, seconds?: number | null): Date;
}
