import { type EventEmitter } from 'main.core.events';

import { type DatePicker } from './date-picker';
import { type DatePickerTimeMode } from './date-picker-options';
import { type DayPickerMonth } from './day-picker';
import { type MonthPickerQuarter } from './month-picker';
import { type TimePickerHour, type TimePickerMeridiem, type TimePickerMinute } from './time-picker-base';
import { type YearPickerYear } from './year-picker';

// View classes are not exported at runtime, so the public API exposes them only as these types.
export interface BasePickerApi extends EventEmitter
{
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
	getDatePicker(): DatePicker;
	isRendered(): boolean;
	renderTo(container: HTMLElement): void;
}

export interface DayPickerApi extends BasePickerApi
{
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

export interface MonthPickerApi extends BasePickerApi
{
	getHeaderTitle(): HTMLElement;
	getYearContainer(): HTMLElement;
	getMonths(): MonthPickerQuarter[];
}

export interface YearPickerApi extends BasePickerApi
{
	getTrioContainer(): HTMLElement;
	getHeaderTitle(): HTMLElement;
	getYears(): Array<YearPickerYear>[];
	getFirstYear(): number;
	getLastYear(): number;
}

export interface TimePickerBaseApi extends BasePickerApi
{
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

export interface TimePickerGridApi extends TimePickerBaseApi
{
	getHoursContainer(): HTMLElement;
	getHoursColumnId(): string;
	getMinutesContainer(): HTMLElement;
	getMinutesColumnId(): string;
	adjustMinuteFocusPosition(): void;
}

export interface TimePickerWheelApi extends TimePickerBaseApi
{
	getHoursContainer(): HTMLElement;
	getMinutesContainer(): HTMLElement;
	getMeridiemsContainer(): HTMLElement;
	getSelectorId(id: string): string;
	getTimeHighlighter(): HTMLElement;
	getItemHeight(): number;
	focusSelector(id: string, changePageFocus?: boolean): void;
}
