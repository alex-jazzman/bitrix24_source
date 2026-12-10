import { Dom, Tag, Loc, Text, Runtime } from 'main.core';
import { MemoryCache, type BaseCache } from 'main.core.cache';
import { DateTimeFormat } from 'main.date';
import { InteractivityChecker } from 'ui.a11y';
import { type Tooltip, type TooltipOptions, type TooltipTrigger } from 'ui.system.tooltip';

import { BasePicker } from './base-picker';
import { type DatePicker } from './date-picker';
import { DatePickerEvent } from './date-picker-event';
import { type DayPickerApi } from './picker-api';
import { type DayMark } from './date-picker-options';
import { addDate } from './helpers/add-date';
import { ceilDate } from './helpers/ceil-date';
import { cloneDate } from './helpers/clone-date';
import { createUtcDate } from './helpers/create-utc-date';
import { floorDate } from './helpers/floor-date';
import { getGridStartDate } from './helpers/get-grid-start-date';
import { isDatesEqual } from './helpers/is-dates-equal';
import { setTabAnchor } from './helpers/set-tab-anchor';

import './css/day-picker.css';

export type DayPickerMonth = {
	weeks: Array<DayPickerWeek>,
	date: Date,
};

export type DayPickerWeek = Array<DayPickerDay>;
export type DayPickerDay = {
	day: number,
	month: number,
	year: number,
	date: Date,
	outside: boolean,
	hidden: boolean,
	current: boolean,
	selected: boolean,
	disabled: boolean,
	dayOff: boolean,
	rangeFrom: boolean | null,
	rangeTo: boolean | null,
	rangeIn: boolean | null,
	rangeInStart: boolean | null,
	rangeInEnd: boolean | null,
	rangeInSelected: boolean | null,
	rangeSelected: boolean | null,
	focused: boolean,
	tabIndex: number,
	bgColor: string | null,
	textColor: string | null,
	marks: string[],
	hint: string | null,
};

type TooltipExtension = {
	Tooltip: new(options: TooltipOptions) => Tooltip,
};

type DisabledHintRequest = {
	cell: HTMLElement,
	date: Date,
	hint: string,
};

export const DISABLED_HINT_SHOW_DELAY = 300;

// The tooltip is not a dependency of the extension: only a picker with hinted cells loads it, on the first hover.
// Concurrent loads share one promise; a settled load is dropped, the extension cache answers a repeated one.
let tooltipLoading: Promise<TooltipExtension> | null = null;

const loadTooltipExtension = async (): Promise<TooltipExtension> => {
	tooltipLoading ??= Runtime.loadExtension('ui.system.tooltip') as unknown as Promise<TooltipExtension>;
	const loading = tooltipLoading;

	try
	{
		return await loading;
	}
	finally
	{
		if (tooltipLoading === loading)
		{
			tooltipLoading = null;
		}
	}
};

export class DayPicker extends BasePicker implements DayPickerApi
{
	#refs: BaseCache<HTMLElement> = new MemoryCache();
	#weekdays: [string, string][] | null = null;
	#mouseOutTimeout: ReturnType<typeof setTimeout> | null = null;
	#cellHints: Map<HTMLElement, { date: Date, hint: string, hintId: string }> = new Map();
	#hintRequest: DisabledHintRequest | null = null;
	#hintTimeout: ReturnType<typeof setTimeout> | null = null;
	#hintTooltip: Tooltip | null = null;
	#hintShownCell: HTMLElement | null = null;
	#hintShownRequest: DisabledHintRequest | null = null;
	#hintDismissed: DisabledHintRequest | null = null;
	#tooltipExtension: TooltipExtension | null = null;
	#destroyed: boolean = false;
	// The week row name depends only on its first and last visible dates.
	#weekLabelKeys: WeakMap<HTMLElement, string> = new WeakMap();

	constructor(datePicker: DatePicker)
	{
		super(datePicker);

		// A blur armed right before the destruction would reach the picker after its prototype is cut.
		datePicker.subscribe(DatePickerEvent.DESTROY, this.clearMouseOutTimeout.bind(this));
		datePicker.subscribe(DatePickerEvent.DESTROY, this.#destroyDisabledHint.bind(this));
	}

	getContainer(): HTMLElement
	{
		return this.#refs.remember('container', () => {
			return Tag.render`
				<div
					class="ui-day-picker${this.getDatePicker().isFullYear() ? ' --full-year' : ''}"
					data-testid="ui-date-picker-day-view"
					role="none"
				>
					${this.getHeader()}
					${this.getContentContainer(this.getMonthContainer())}
					${
						this.getDatePicker().isTimeEnabled()
						? (this.getDatePicker().isRangeMode() ? this.getTimeRangeContainer() : this.getTimeContainer())
						: null
					}
				</div>
			`;
		});
	}

	getHeader(): HTMLElement
	{
		const numberOfMonths = this.getDatePicker().getNumberOfMonths();

		if (this.getDatePicker().isFullYear())
		{
			return this.getHeaderContainer(
				this.getPrevBtn(),
				Tag.render`
					<div class="ui-date-picker-header-title" aria-live="polite">
						${this.getFullYearHeader()}
					</div>
				`,
				this.getNextBtn(),
			);
		}

		return this.getHeaderContainer(
			this.getPrevBtn(),
			...Array.from({ length: numberOfMonths }).map((_, monthNumber: number) => {
				return Tag.render`
					<div class="ui-date-picker-header-title" aria-live="polite">
						${this.getHeaderMonth(monthNumber)}
						${this.getHeaderYear(monthNumber)}
					</div>
				`;
			}),
			this.getNextBtn(),
		);
	}

	getFullYearHeader(): HTMLElement
	{
		return this.#refs.remember('header-full-year', () => {
			return Tag.render`
				<span class="ui-date-picker-header-full-year"></span>
			`;
		});
	}

	getHeaderMonth(monthNumber: number): HTMLElement
	{
		return this.#refs.remember(`header-month-${monthNumber}`, () => {
			return Tag.render`
				<button
					type="button"
					class="ui-date-picker-header-month"
					data-testid="ui-date-picker-month-view-btn"
					aria-label="${Loc.getMessage('UI_DATE_PICKER_MONTH_VIEW_LABEL')}"
					onclick="${this.#handleMonthClick.bind(this)}"
				></button>
			`;
		});
	}

	getMonthContainer(): HTMLElement
	{
		return this.#refs.remember('month-container', () => {
			return Tag.render`
				<div 
					class="ui-day-picker-content"
					role="none"
					onclick="${this.#handleDayClick.bind(this)}"
					onmousedown="${this.#handleDayMouseDown.bind(this)}"
					onmouseover="${this.#handleDayMouseOver.bind(this)}"
					onmouseout="${this.#handleDayMouseOut.bind(this)}"
				></div>
			`;
		});
	}

	getHeaderYear(monthNumber: number): HTMLElement
	{
		return this.#refs.remember(`header-year-${monthNumber}`, () => {
			return Tag.render`
				<button 
					type="button" 
					class="ui-date-picker-header-year"
					data-testid="ui-date-picker-year-view-btn"
					aria-label="${Loc.getMessage('UI_DATE_PICKER_YEAR_VIEW_LABEL')}"
					onclick="${this.#handleYearClick.bind(this)}"
				></button>
			`;
		});
	}

	getTimeContainer(): HTMLElement
	{
		return this.#refs.remember('date-time-container', () => {
			return Tag.render`
				<div class="ui-date-picker-time-container">
					<button 
						type="button" 
						class="ui-date-picker-time-box"
						aria-label="${Loc.getMessage('UI_DATE_PICKER_TIME_LABEL')}"
						aria-describedby="${this.getDatePicker().getId()}-date-time-value"
						title="${Loc.getMessage('UI_DATE_PICKER_TIME_LABEL')}" 
						onclick="${this.#handleTimeClick.bind(this)}"
					>
						<span class="ui-date-picker-time-clock" aria-hidden="true"></span>
						${this.getTimeValueContainer()}
					</button>
				</div>
			`;
		});
	}

	getTimeRangeContainer(): HTMLElement
	{
		return this.#refs.remember('range-time-container', () => {
			return Tag.render`
				<div 
					class="ui-date-picker-time-container --range" 
					role="group" 
					aria-label="${Loc.getMessage('UI_DATE_PICKER_RANGE_TIME')}"
				>
					<div class="ui-date-picker-time-range-slot">
						<button 
							type="button" 
							class="ui-date-picker-time-box --range-start"
							aria-label="${Loc.getMessage('UI_DATE_PICKER_RANGE_TIME_START')}"
							aria-describedby="${this.getDatePicker().getId()}-time-start-value"
							title="${Loc.getMessage('UI_DATE_PICKER_RANGE_TIME_START')}"
							onclick="${this.#handleTimeRangeStartClick.bind(this)}"
						>
							<span class="ui-date-picker-time-clock" aria-hidden="true"></span>
							${this.getTimeRangeStartContainer()}
						</button>
					</div>
					<div class="ui-date-picker-time-range-slot">
						<button 
							type="button"
							class="ui-date-picker-time-box --range-end"
							aria-label="${Loc.getMessage('UI_DATE_PICKER_RANGE_TIME_END')}"
							aria-describedby="${this.getDatePicker().getId()}-time-end-value"
							title="${Loc.getMessage('UI_DATE_PICKER_RANGE_TIME_END')}"
							onclick="${this.#handleTimeRangeEndClick.bind(this)}"
						>
							<span class="ui-date-picker-time-clock" aria-hidden="true"></span>
							${this.getTimeRangeEndContainer()}
						</button>
					</div>
				</div>
			`;
		});
	}

	getTimeValueContainer(): HTMLElement
	{
		return this.#refs.remember('time-value', () => {
			return Tag.render`<div class="ui-date-picker-time-value" id="${this.getDatePicker().getId()}-date-time-value"></div>`;
		});
	}

	getTimeRangeStartContainer(): HTMLElement
	{
		return this.#refs.remember('time-range-start', () => {
			return Tag.render`<div class="ui-date-picker-time-value" id="${this.getDatePicker().getId()}-time-start-value"></div>`;
		});
	}

	getTimeRangeEndContainer(): HTMLElement
	{
		return this.#refs.remember('time-range-end', () => {
			return Tag.render`<div class="ui-date-picker-time-value" id="${this.getDatePicker().getId()}-time-end-value"></div>`;
		});
	}

	getWeekDays(): Array<[string, string]>
	{
		if (this.#weekdays !== null)
		{
			return this.#weekdays;
		}

		const firstWeekDay: number = this.getDatePicker().getFirstWeekDay();
		const weekDays: Array<[string, string]> = [
			[Loc.getMessage('DOW_0')!, Loc.getMessage('DAY_OF_WEEK_0')!],
			[Loc.getMessage('DOW_1')!, Loc.getMessage('DAY_OF_WEEK_1')!],
			[Loc.getMessage('DOW_2')!, Loc.getMessage('DAY_OF_WEEK_2')!],
			[Loc.getMessage('DOW_3')!, Loc.getMessage('DAY_OF_WEEK_3')!],
			[Loc.getMessage('DOW_4')!, Loc.getMessage('DAY_OF_WEEK_4')!],
			[Loc.getMessage('DOW_5')!, Loc.getMessage('DAY_OF_WEEK_5')!],
			[Loc.getMessage('DOW_6')!, Loc.getMessage('DAY_OF_WEEK_6')!],
		];

		this.#weekdays = [
			...[...weekDays].slice(firstWeekDay),
			...[...weekDays].splice(0, firstWeekDay),
		];

		return this.#weekdays;
	}

	#renderMonthContainer(monthNumber: number): HTMLElement
	{
		const cacheId = `month-${monthNumber}`;
		if (!this.#refs.has(cacheId))
		{
			const monthContainer = Tag.render`
				<div 
					class="ui-day-picker-month" 
					role="grid"
					aria-multiselectable="${this.getDatePicker().isSingleMode() ? 'false' : 'true'}"
				></div>
			`;

			this.#refs.set(cacheId, monthContainer);

			Dom.append(monthContainer, this.getMonthContainer());
		}

		return this.#refs.get<HTMLElement>(cacheId)!;
	}

	#renderMonthHeader(monthNumber: number, monthContainer: HTMLElement): HTMLElement
	{
		return this.#refs.remember(`month-header-${monthNumber}`, () => {
			const monthName = DateTimeFormat.format('f', createUtcDate(2000, monthNumber), null, true);
			const container = Tag.render`<div class="ui-day-picker-month-header">${Text.encode(monthName)}</div>`;
			Dom.append(container, monthContainer);

			return container;
		});
	}

	#renderWeekDays(monthNumber: number, monthContainer: HTMLElement): HTMLElement
	{
		return this.#refs.remember(`week-day-${monthNumber}`, () => {
			const weekDayContainer = Tag.render`<div class="ui-day-picker-week --week-days" role="row"></div>`;
			Dom.append(weekDayContainer, monthContainer);

			if (this.getDatePicker().shouldShowWeekNumbers())
			{
				const dayContainer = Tag.render`<div class="ui-day-picker-week-day" aria-hidden="true"></div>`;
				Dom.append(dayContainer, weekDayContainer);
			}

			this.getWeekDays().forEach((weekDay: [string, string]) => {
				const [shortName, longName] = weekDay;
				const dayContainer = Tag.render`
					<div 
						class="ui-day-picker-week-day"
						aria-label="${longName}" 
						role="columnheader"
					>${Text.encode(shortName)}</div>
				`;
				Dom.append(dayContainer, weekDayContainer);
			});

			return weekDayContainer;
		});
	}

	#renderWeek(monthNumber: number, weekNumber: number, monthContainer: HTMLElement): HTMLElement
	{
		return this.#refs.remember(`week-${monthNumber}-${weekNumber}`, () => {
			const weekContainer = Tag.render`<div class="ui-day-picker-week" role="row"></div>`;
			Dom.append(weekContainer, monthContainer);

			return weekContainer;
		});
	}

	#renderWeekLabel(week: DayPickerWeek, weekContainer: HTMLElement): void
	{
		const visibleDays = week.filter((day: DayPickerDay): boolean => !day.hidden);
		const labelKey = visibleDays.length === 0
			? ''
			: `${visibleDays[0].date.getTime()}-${visibleDays[visibleDays.length - 1].date.getTime()}`
		;

		if (this.#weekLabelKeys.get(weekContainer) === labelKey)
		{
			return;
		}

		this.#weekLabelKeys.set(weekContainer, labelKey);
		if (visibleDays.length === 0)
		{
			weekContainer.removeAttribute('aria-label');

			return;
		}

		const first = visibleDays[0].date;
		const last = visibleDays[visibleDays.length - 1].date;
		const sameYear = first.getUTCFullYear() === last.getUTCFullYear();
		const format = DateTimeFormat.getFormat(sameYear ? 'DAY_MONTH_FORMAT' : 'MEDIUM_DATE_FORMAT')!;
		const formatDate = (date: Date): string => DateTimeFormat.format(format, date, null, true);
		const label = `${formatDate(first)} – ${formatDate(last)}`;
		if (weekContainer.getAttribute('aria-label') !== label)
		{
			weekContainer.setAttribute('aria-label', label);
		}
	}

	#renderWeekNumber(monthNumber: number, weekNumber: number, week: DayPickerWeek, weekContainer: HTMLElement): void
	{
		const container = this.#refs.remember(`week-number-${monthNumber}-${weekNumber}`, () => {
			const weekNumberContainer = Tag.render`<div class="ui-day-picker-week-number" aria-hidden="true">${
					DateTimeFormat.format('W', week[0].date, null, true)
				}</div>`
			;

			Dom.append(weekNumberContainer, weekContainer);

			return weekNumberContainer;
		});

		container.textContent = DateTimeFormat.format('W', week[0].date, null, true);
	}

	#renderDay(id: string, day: DayPickerDay, weekContainer: HTMLElement, hintId: string | null): HTMLElement
	{
		const button: HTMLElement = this.#refs.remember(id, () => {
			const dayContainer = Tag.render`
				<button
					type="button"
					id="${this.getDatePicker().getContainerId()}-${id}"
					class="ui-day-picker-day"
					data-testid="ui-date-picker-day-cell"
					data-day="${day.day}"
					data-month="${day.month}"
					data-year="${day.year}"
					data-tab-priority="true"
					role="gridcell"
				>
					<span class="ui-day-picker-day-inner" aria-hidden="true">${day.day}</span>
					<span class="ui-day-picker-day-marks" aria-hidden="true"></span>
				</button>
			`;

			Dom.append(dayContainer, weekContainer);

			return dayContainer;
		});

		const dayLabel = DateTimeFormat.format(DateTimeFormat.getFormat('FULL_DATE_FORMAT'), day.date, null, true);
		if (button.getAttribute('aria-label') !== dayLabel)
		{
			button.setAttribute('aria-label', dayLabel);
		}

		const ariaSelected = day.selected || day.rangeIn ? 'true' : 'false';
		if (button.getAttribute('aria-selected') !== ariaSelected)
		{
			button.setAttribute('aria-selected', ariaSelected);
		}

		if (day.current)
		{
			if (button.getAttribute('aria-current') !== 'date')
			{
				button.setAttribute('aria-current', 'date');
			}
		}
		else if (button.hasAttribute('aria-current'))
		{
			button.removeAttribute('aria-current');
		}

		const currentDay: number = Number(button.dataset.day);
		const currentMonth: number = Number(button.dataset.month);
		const currentYear: number = Number(button.dataset.year);
		if (currentDay !== day.day || currentMonth !== day.month || currentYear !== day.year)
		{
			button.dataset.day = String(day.day);
			button.dataset.month = String(day.month);
			button.dataset.year = String(day.year);
			button.firstElementChild!.textContent = String(day.day);
		}

		const statuses = {
			'--outside': day.outside,
			'--current': !day.outside && day.current,
			'--day-off': !day.outside && day.dayOff,
			'--disabled': day.disabled,
			'--has-hint': day.hint !== null,
			'--selected': day.selected,
			'--hidden': day.hidden,
			'--range-from': day.rangeFrom,
			'--range-to': day.rangeTo,
			'--range-in': day.rangeIn,
			'--range-in-start': day.rangeInStart,
			'--range-in-end': day.rangeInEnd,
			'--range-in-selected': day.rangeInSelected,
			'--range-selected': day.rangeSelected,
			'--focused': day.focused,
			// Owned by KeyboardNavigation, kept so that rebuilding className does not drop the focus ring.
			'--focus-visible': Dom.hasClass(button, '--focus-visible'),
		};

		let classNames = 'ui-day-picker-day';
		for (const [className, enabled] of Object.entries(statuses))
		{
			if (enabled)
			{
				classNames = `${classNames} ${className}`;
			}
		}

		if (button.className !== classNames)
		{
			button.className = classNames;
		}

		const ariaDisabled = day.disabled ? 'true' : 'false';
		if (button.getAttribute('aria-disabled') !== ariaDisabled)
		{
			button.setAttribute('aria-disabled', ariaDisabled);
		}

		this.#renderDayDescription(button, hintId);
		this.#renderDayColors(button, day);
		this.#renderDayMarks(button, day);

		button.tabIndex = day.tabIndex;

		return button;
	}

	// Own tokens are replaced, foreign ones (the tooltip adds its id while shown) stay. While the tooltip is shown
	// it describes the cell alone: the same text would otherwise be read twice.
	#renderDayDescription(button: HTMLElement, hintId: string | null): void
	{
		const ownId = button === this.#hintShownCell ? null : hintId;
		const current = button.getAttribute('aria-describedby');
		if (current === null && ownId === null)
		{
			return;
		}

		const prefix = this.#getDayHintIdPrefix();
		const tokens = (current ?? '').split(/\s+/).filter((token: string): boolean => {
			return token !== '' && !token.startsWith(prefix);
		});

		if (ownId !== null)
		{
			tokens.push(ownId);
		}

		const value = tokens.join(' ');
		if (value === '')
		{
			button.removeAttribute('aria-describedby');
		}
		else if (value !== current)
		{
			button.setAttribute('aria-describedby', value);
		}
	}

	#getDayHintIdPrefix(): string
	{
		return `${this.getDatePicker().getContainerId()}-day-hint-`;
	}

	// Descriptions live outside the grid and are hidden: they are read only as the description of a cell.
	#renderDayHints(hints: Map<string, string>): void
	{
		if (hints.size === 0)
		{
			if (this.#refs.has('day-hints'))
			{
				Dom.remove(this.#refs.get<HTMLElement>('day-hints')!);
				this.#refs.delete('day-hints');
			}

			return;
		}

		const hintsContainer: HTMLElement = this.#refs.remember('day-hints', () => {
			const element = Tag.render`
				<div id="${this.getDatePicker().getContainerId()}-day-hints" hidden></div>
			`;

			Dom.append(element, this.getContainer());

			return element;
		});

		const current = [...hintsContainer.children];
		const unchanged = current.length === hints.size && [...hints].every(([hint, hintId], index): boolean => {
			return current[index].id === hintId && current[index].textContent === hint;
		});

		if (unchanged)
		{
			return;
		}

		Dom.clean(hintsContainer);
		for (const [hint, hintId] of hints)
		{
			const element = Tag.render`<span id="${hintId}" hidden></span>`;
			element.textContent = hint;
			Dom.append(element, hintsContainer);
		}
	}

	#renderDayColors(button: HTMLElement, day: DayPickerDay): void
	{
		const currentBgColor: string | null = button.dataset.bgColor || null;
		const currentTextColor: string | null = button.dataset.textColor || null;
		if (currentBgColor !== day.bgColor)
		{
			Dom.style(button.firstElementChild as HTMLElement, '--ui-day-picker-day-bg-color', day.bgColor);
			Dom.attr(button, 'data-bg-color', day.bgColor);
		}

		if (currentTextColor !== day.textColor)
		{
			Dom.style(button.firstElementChild as HTMLElement, '--ui-day-picker-day-text-color', day.textColor);
			Dom.attr(button, 'data-text-color', day.textColor);
		}
	}

	#renderDayMarks(button: HTMLElement, day: DayPickerDay): void
	{
		const currentMarks: string = button.dataset.marks || '';
		if (currentMarks === day.marks.toString())
		{
			return;
		}

		Dom.clean(button.lastElementChild as HTMLElement);
		for (const mark of day.marks)
		{
			Dom.append(
				Tag.render`
					<span class="ui-day-picker-day-mark" style="background-color: ${mark}"></span>
				`,
				button.lastElementChild as HTMLElement,
			);
		}

		Dom.attr(button, 'data-marks', day.marks.toString());
	}

	#renderTime(): void
	{
		if (this.getDatePicker().isRangeMode())
		{
			const rangeStart = this.getDatePicker().getRangeStart();
			const startBtn: HTMLButtonElement = this.getTimeRangeStartContainer().parentNode as HTMLButtonElement;
			if (rangeStart === null)
			{
				Dom.removeClass(this.getTimeRangeContainer(), '--range-start-set');
				startBtn.disabled = true;
			}
			else
			{
				Dom.addClass(this.getTimeRangeContainer(), '--range-start-set');
				startBtn.disabled = false;
				this.getTimeRangeStartContainer().textContent = this.getDatePicker().formatTime(rangeStart);
			}

			const rangeEnd = this.getDatePicker().getRangeEnd();
			const endBtn: HTMLButtonElement = this.getTimeRangeEndContainer().parentNode as HTMLButtonElement;
			if (rangeEnd === null)
			{
				Dom.removeClass(this.getTimeRangeContainer(), '--range-end-set');
				endBtn.disabled = true;
			}
			else
			{
				Dom.addClass(this.getTimeRangeContainer(), '--range-end-set');
				endBtn.disabled = false;
				this.getTimeRangeEndContainer().textContent = this.getDatePicker().formatTime(rangeEnd);
			}
		}
		else
		{
			const selectedDate = this.getDatePicker().getSelectedDate();
			const button: HTMLButtonElement = this.getTimeContainer().firstElementChild as HTMLButtonElement;
			if (selectedDate === null)
			{
				Dom.removeClass(this.getTimeContainer(), '--time-set');
				button.disabled = true;
			}
			else
			{
				Dom.addClass(this.getTimeContainer(), '--time-set');
				button.disabled = false;
				this.getTimeValueContainer().textContent = this.getDatePicker().formatTime(selectedDate);
			}
		}
	}

	render(): void
	{
		let focusButton: HTMLElement | null = null;
		const isFocused = this.getDatePicker().isFocused();
		const hints: Map<string, string> = new Map();
		const hintIdPrefix = this.#getDayHintIdPrefix();
		this.#cellHints.clear();
		this.getMonths().forEach((month: DayPickerMonth, monthNumber: number) => {
			const headers: Array<[HTMLElement, string]> = this.getDatePicker().isFullYear()
				? [[this.getFullYearHeader(), DateTimeFormat.format('Y', month.date, null, true)]]
				: [
					[this.getHeaderMonth(monthNumber), DateTimeFormat.format('f', month.date, null, true)],
					[this.getHeaderYear(monthNumber), DateTimeFormat.format('Y', month.date, null, true)],
				]
			;

			// The header titles are live regions: rewriting the same text announces the month again on every render.
			for (const [header, text] of headers)
			{
				if (header.textContent !== text)
				{
					header.textContent = text;
				}
			}

			const monthContainer = this.#renderMonthContainer(monthNumber);
			monthContainer.ariaLabel = DateTimeFormat.format('f Y', month.date, null, true);

			if (this.getDatePicker().isFullYear())
			{
				this.#renderMonthHeader(monthNumber, monthContainer);
			}

			if (this.getDatePicker().shouldShowWeekDays())
			{
				this.#renderWeekDays(monthNumber, monthContainer);
			}

			month.weeks.forEach((week: DayPickerWeek, weekNumber) => {
				const weekContainer = this.#renderWeek(monthNumber, weekNumber, monthContainer);
				this.#renderWeekLabel(week, weekContainer);
				if (this.getDatePicker().shouldShowWeekNumbers())
				{
					this.#renderWeekNumber(monthNumber, weekNumber, week, weekContainer);
				}

				week.forEach((day: DayPickerDay, dayIndex) => {
					const id = `day-${monthNumber}-${weekNumber}-${dayIndex}`;
					if (day.hint !== null && !hints.has(day.hint))
					{
						hints.set(day.hint, `${hintIdPrefix}${hints.size}`);
					}

					const hintId = day.hint === null ? null : hints.get(day.hint)!;
					const button = this.#renderDay(id, day, weekContainer, hintId);
					if (day.hint !== null)
					{
						this.#cellHints.set(button, { date: day.date, hint: day.hint, hintId: hintId! });
					}

					if (day.focused)
					{
						focusButton = button;
					}
				});
			});
		});

		this.#renderDayHints(hints);
		this.#validateDisabledHintRequest();

		if (focusButton !== null && isFocused && this.getDatePicker().getFocusInputModality() === 'keyboard')
		{
			(focusButton as HTMLButtonElement).focus({ preventScroll: true });
		}

		if (this.getDatePicker().isTimeEnabled())
		{
			this.#renderTime();
		}

		this.setPrevBtnDisabled(!this.getDatePicker().canNavigate('day', 'prev'));
		this.setNextBtnDisabled(!this.getDatePicker().canNavigate('day', 'next'));
	}

	getMonths(): DayPickerMonth[]
	{
		const months = [];
		const tabCells: DayPickerDay[] = [];
		const picker = this.getDatePicker();
		let date = picker.getViewDate();
		const numberOfMonths = picker.getNumberOfMonths();
		const today = picker.getToday();
		const focusDate = picker.getFocusDate();
		const anchorDate = picker.getInitialFocusDate();
		const showOutsideDays = picker.shouldShowOutsideDays();

		const { year, month } = picker.getViewDateParts();
		const firstAvailableDay = createUtcDate(year, month);
		const lastAvailableDay = ceilDate(createUtcDate(year, month + numberOfMonths - 1), 'month');

		const [from, to] = this.#getRangeDates();
		const rangeSelected = (
			picker.isRangeMode() && picker.getRangeStart() !== null && picker.getRangeEnd() !== null
		);

		for (let index = 0; index < numberOfMonths; index++)
		{
			const weeks = [];
			const firstMonthDay = floorDate(date, 'month');
			const currentMonthIndex = date.getUTCMonth();
			date = this.#getStartMonthDate(date);

			for (let weekIndex = 0; weekIndex < 6; weekIndex++)
			{
				const week = [];
				let prevDay: DayPickerDay | null = null;
				for (let weekDay = 0; weekDay < 7; weekDay++)
				{
					const outside = date.getUTCMonth() !== currentMonthIndex;
					const available = (
						!outside
						|| this.#isOutsideDayAvailable(date, firstAvailableDay, lastAvailableDay)
					);

					const disabled = available && !picker.isDateAllowed(date, 'day');
					const selected = available && picker.isDateSelected(date, 'day');
					const rangeFrom = available && from && to && isDatesEqual(date, from);
					const rangeTo = available && from && to && isDatesEqual(date, to);
					const rangeIn = (
						available && from && to
						&& (rangeFrom || rangeTo || (date.getTime() >= from.getTime() && date.getTime() <= to.getTime()))
					);

					const rangeInStart = rangeIn && (weekDay === 0 || !prevDay!.rangeIn);
					const rangeInEnd = rangeIn && weekDay === 6;
					if (!rangeIn && prevDay && prevDay.rangeIn)
					{
						prevDay.rangeInEnd = true;
					}

					const rangeInSelected = selected && rangeIn && !rangeFrom && !rangeTo;
					const focused = available && isDatesEqual(date, focusDate, 'day');
					const dayColor = this.getDatePicker().getDayColor(date);
					const marks = this.getDatePicker().getDayMarks(date).map(
						(dayMark: DayMark): string => {
							return dayMark.bgColor;
						},
					);

					const hidden = outside && !showOutsideDays;
					const day: DayPickerDay = {
						date: cloneDate(date),
						day: date.getUTCDate(),
						month: date.getUTCMonth(),
						year: date.getUTCFullYear(),
						outside,
						current: picker.shouldShowToday() && isDatesEqual(date, today, 'day'),
						selected,
						disabled,
						hidden,
						dayOff: picker.isDayOff(date),
						rangeSelected: selected && rangeSelected,
						focused,
						tabIndex: -1,
						rangeFrom,
						rangeTo,
						rangeIn,
						rangeInStart,
						rangeInEnd,
						rangeInSelected,
						bgColor: dayColor === null ? null : dayColor.bgColor,
						textColor: dayColor === null ? null : dayColor.textColor,
						marks,
						hint: disabled && !hidden ? picker.getDisabledDateHint(date) : null,
					};

					week.push(day);
					prevDay = day;

					// A hidden cell and a cell repeating a neighbour month are out of the tab order.
					if (available)
					{
						tabCells.push(day);
					}

					date = addDate(date, 'day', 1);
				}

				weeks.push(week);
			}

			months.push({ weeks, date: firstMonthDay });
		}

		setTabAnchor(tabCells, (cell: DayPickerDay): boolean => isDatesEqual(cell.date, anchorDate, 'day'));

		return months;
	}

	// A day of a neighbour month is shown twice on a multi-month grid: the page it belongs to keeps it.
	#isOutsideDayAvailable(date: Date, firstAvailableDay: Date, lastAvailableDay: Date): boolean
	{
		const picker = this.getDatePicker();
		if (!picker.shouldShowOutsideDays())
		{
			return false;
		}

		if (picker.getNumberOfMonths() === 1)
		{
			return true;
		}

		return date.getTime() < firstAvailableDay.getTime() || date.getTime() >= lastAvailableDay.getTime();
	}

	#getStartMonthDate(date: Date): Date
	{
		return getGridStartDate(date, this.getDatePicker().getFirstWeekDay());
	}

	getFirstDay(): Date
	{
		const viewDate = this.getDatePicker().getViewDate();
		const currentMonthIndex = viewDate.getUTCMonth();
		const showOutsideDays = this.getDatePicker().shouldShowOutsideDays();

		const firstViewDay = this.#getStartMonthDate(this.getDatePicker().getViewDate());
		const outside = firstViewDay.getUTCMonth() !== currentMonthIndex;
		if (outside && !showOutsideDays)
		{
			return floorDate(viewDate, 'month');
		}

		return firstViewDay;
	}

	getLastDay(): Date
	{
		const numberOfMonths = this.getDatePicker().getNumberOfMonths();
		const showOutsideDays = this.getDatePicker().shouldShowOutsideDays();

		const { year, month } = this.getDatePicker().getViewDateParts();
		let lastAvailableDay = ceilDate(createUtcDate(year, month + numberOfMonths - 1), 'month');

		if (showOutsideDays)
		{
			const firstAvailableDay = createUtcDate(year, month + numberOfMonths - 1);
			const firstViewDay = this.#getStartMonthDate(firstAvailableDay);

			lastAvailableDay = addDate(firstViewDay, 'day', 6 * 7);
		}

		return lastAvailableDay;
	}

	#getRangeDates(): [Date | null, Date | null]
	{
		let from: Date | null = null;
		let to: Date | null = null;
		const focusDate = this.getDatePicker().getFocusDate();
		if (this.getDatePicker().isRangeMode())
		{
			const range = this.getDatePicker().getSelectedDates();
			from = range[0] || null;
			to = range[1] || null;

			if (focusDate !== null && range.length === 1)
			{
				if (focusDate.getTime() > from!.getTime())
				{
					to = focusDate;
				}
				else
				{
					to = from;
					from = focusDate;
				}
			}
		}

		return [from, to];
	}

	#handleDayClick(event: MouseEvent): void
	{
		const dayElement = (event.target as HTMLElement).closest<HTMLElement>('.ui-day-picker-day');
		// Keyboard activation reaches the handler past the pointer-events guard, so the cell is refused here.
		if (dayElement === null || InteractivityChecker.isDisabled(dayElement))
		{
			return;
		}

		const dataset = dayElement.dataset;
		const year = Text.toInteger(dataset.year);
		const month = Text.toInteger(dataset.month);
		const day = Text.toInteger(dataset.day);

		this.emit('onSelect', { year, month, day });
	}

	// A hinted cell takes the pointer only for its hint, so the press must not move the focus to it.
	#handleDayMouseDown(event: MouseEvent): void
	{
		const dayElement = (event.target as HTMLElement).closest<HTMLElement>('.ui-day-picker-day');
		if (dayElement !== null && Dom.hasClass(dayElement, '--has-hint'))
		{
			event.preventDefault();
		}
	}

	#handleDayMouseOver(event: MouseEvent): void
	{
		const dayElement = (event.target as HTMLElement).closest<HTMLElement>('.ui-day-picker-day');
		// An unavailable cell with a hint is hovered like a gap of the row: it does not take the focus date.
		if (dayElement === null || Dom.hasClass(dayElement, '--has-hint'))
		{
			if (dayElement === null)
			{
				this.hideDisabledHint();
			}
			else
			{
				this.#requestDisabledHint(dayElement);
			}

			const weekElement = (event.target as HTMLElement).closest<HTMLElement>('.ui-day-picker-week');
			if (
				weekElement !== null
				&& this.#mouseOutTimeout !== null
				&& this.getDatePicker().getSelectedDates().length === 1
			)
			{
				clearTimeout(this.#mouseOutTimeout);
			}

			return;
		}

		this.hideDisabledHint();

		if (this.#mouseOutTimeout !== null)
		{
			clearTimeout(this.#mouseOutTimeout);
		}

		const dataset = dayElement.dataset;

		const year = Text.toInteger(dataset.year);
		const month = Text.toInteger(dataset.month);
		const day = Text.toInteger(dataset.day);
		this.emit('onFocus', { year, month, day });
	}

	clearMouseOutTimeout(): void
	{
		if (this.#mouseOutTimeout !== null)
		{
			clearTimeout(this.#mouseOutTimeout);
			this.#mouseOutTimeout = null;
		}
	}

	#handleDayMouseOut(event: MouseEvent): void
	{
		const request = this.#hintRequest;
		const related = event.relatedTarget;
		if (request !== null && !(related instanceof Node && request.cell.contains(related)))
		{
			this.hideDisabledHint();
		}

		const dismissed = this.#hintDismissed;
		if (dismissed !== null && !(related instanceof Node && dismissed.cell.contains(related)))
		{
			this.#hintDismissed = null;
		}

		if (this.#mouseOutTimeout !== null)
		{
			clearTimeout(this.#mouseOutTimeout);
		}

		this.#mouseOutTimeout = setTimeout(() => {
			this.emit('onBlur');
			this.#mouseOutTimeout = null;
		}, 100);
	}

	onHide(): void
	{
		super.onHide();
		this.hideDisabledHint();
	}

	hideDisabledHint(): void
	{
		this.#hintRequest = null;
		this.#hintDismissed = null;

		if (this.#hintTimeout !== null)
		{
			clearTimeout(this.#hintTimeout);
			this.#hintTimeout = null;
		}

		this.#hintTooltip?.hide();
	}

	#destroyDisabledHint(): void
	{
		this.hideDisabledHint();
		this.#destroyed = true;
		this.#hintTooltip?.destroy();
		this.#hintTooltip = null;
	}

	// The delay runs from the hover alongside the load; the hint shows once both are over and the pointer stays.
	#requestDisabledHint(cell: HTMLElement): void
	{
		const entry = this.#cellHints.get(cell);
		if (
			entry !== undefined
			&& (
				this.#isSameHintRequest(this.#hintRequest, cell, entry)
				|| this.#isSameHintRequest(this.#hintDismissed, cell, entry)
			)
		)
		{
			return;
		}

		this.hideDisabledHint();
		if (entry === undefined || this.#destroyed)
		{
			return;
		}

		const request: DisabledHintRequest = { cell, date: entry.date, hint: entry.hint };
		this.#hintRequest = request;

		let delayed = false;
		const showIfReady = (): void => {
			if (delayed && this.#tooltipExtension !== null && this.#hintRequest === request)
			{
				this.#showDisabledHint(this.#tooltipExtension, request);
			}
		};

		this.#hintTimeout = setTimeout(() => {
			this.#hintTimeout = null;
			delayed = true;
			showIfReady();
		}, DISABLED_HINT_SHOW_DELAY);

		if (this.#tooltipExtension === null)
		{
			// Only a failed load is answered here: it leaves the cell with its description, the next hover tries
			// again. A failure of the tooltip itself is not swallowed.
			void loadTooltipExtension().then(
				(extension: TooltipExtension): void => {
					if (!this.#destroyed)
					{
						this.#tooltipExtension = extension;
						showIfReady();
					}
				},
				(): void => {},
			);
		}
	}

	#isSameHintRequest(
		request: DisabledHintRequest | null,
		cell: HTMLElement,
		entry: { date: Date, hint: string },
	): boolean
	{
		return (
			request !== null
			&& request.cell === cell
			&& request.hint === entry.hint
			&& request.date.getTime() === entry.date.getTime()
		);
	}

	#showDisabledHint(extension: TooltipExtension, request: DisabledHintRequest): void
	{
		this.#hintShownRequest = request;
		if (this.#hintTooltip === null)
		{
			this.#hintTooltip = new extension.Tooltip({
				target: request.cell,
				content: request.hint,
				html: false,
				trigger: 'manual' as TooltipTrigger,
				events: {
					onShow: this.#handleDisabledHintShow.bind(this),
					onHide: this.#handleDisabledHintHide.bind(this),
				},
			});
		}
		else
		{
			this.#hintTooltip.setOptions({ target: request.cell, content: request.hint, html: false });
		}

		this.#hintTooltip.show();
	}

	// The tooltip may hide by itself (the escape key), so the own description follows its events, not the calls.
	#handleDisabledHintShow(): void
	{
		const cell = this.#hintShownRequest?.cell ?? null;
		this.#hintShownCell = cell;
		if (cell !== null)
		{
			this.#renderDayDescription(cell, null);
		}
	}

	// A tooltip hidden by itself (the escape key) leaves its cell dismissed: hovers inside the cell keep the hint
	// closed until the pointer leaves the cell. A request started after the shown one is not touched by a late hiding.
	#handleDisabledHintHide(): void
	{
		if (this.#hintRequest !== null && this.#hintRequest === this.#hintShownRequest)
		{
			this.#hintDismissed = this.#hintRequest;
			this.#hintRequest = null;
		}

		this.#hintShownRequest = null;
		const cell = this.#hintShownCell;
		this.#hintShownCell = null;
		if (cell !== null)
		{
			this.#renderDayDescription(cell, this.#cellHints.get(cell)?.hintId ?? null);
		}
	}

	// A rerender for the focus or the hover keeps the request; another date or text under the target drops it.
	#validateDisabledHintRequest(): void
	{
		const dismissed = this.#hintDismissed;
		if (dismissed !== null)
		{
			const dismissedEntry = this.#cellHints.get(dismissed.cell);
			if (dismissedEntry === undefined || !this.#isSameHintRequest(dismissed, dismissed.cell, dismissedEntry))
			{
				this.#hintDismissed = null;
			}
		}

		const request = this.#hintRequest;
		if (request === null)
		{
			return;
		}

		const entry = this.#cellHints.get(request.cell);
		if (entry === undefined || !this.#isSameHintRequest(request, request.cell, entry))
		{
			this.hideDisabledHint();
		}
	}

	#handleMonthClick(): void
	{
		this.emit('onMonthClick');
	}

	#handleYearClick(): void
	{
		this.emit('onYearClick');
	}

	#handleTimeClick(): void
	{
		const selectedDate = this.getDatePicker().getSelectedDate();
		if (selectedDate !== null)
		{
			this.emit('onTimeClick');
		}
	}

	#handleTimeRangeStartClick(): void
	{
		const rangeStart = this.getDatePicker().getRangeStart();
		if (rangeStart !== null)
		{
			this.emit('onRangeStartClick');
		}
	}

	#handleTimeRangeEndClick(): void
	{
		const rangeEnd = this.getDatePicker().getRangeEnd();
		if (rangeEnd !== null)
		{
			this.emit('onRangeEndClick');
		}
	}

	getPrevBtnLabel(): string
	{
		const code = this.getDatePicker().isFullYear() ? 'UI_DATE_PICKER_PREV_YEAR' : 'UI_DATE_PICKER_PREV_MONTH';

		return Loc.getMessage(code)!;
	}

	getNextBtnLabel(): string
	{
		const code = this.getDatePicker().isFullYear() ? 'UI_DATE_PICKER_NEXT_YEAR' : 'UI_DATE_PICKER_NEXT_MONTH';

		return Loc.getMessage(code)!;
	}
}
