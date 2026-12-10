import { Type, Event, Dom } from 'main.core';

import { addDate } from './helpers/add-date';
import { cloneDate } from './helpers/clone-date';
import { getDate } from './helpers/get-date';
import { getDateOffset } from './helpers/get-date-offset';
import { getFocusableBoundaryElements } from './helpers/get-focusable-boundary-elements';
import { isDatesEqual } from './helpers/is-dates-equal';
import { setTime } from './helpers/set-time';

import { type DatePicker } from './date-picker';
import { type TimePickerGrid } from './time-picker-grid';

const keyMap: Record<string, Record<'day' | 'month' | 'year' | 'hours' | 'minutes', number>> = {
	ArrowRight: {
		day: 1,
		month: 1,
		year: 1,
		hours: 1,
		minutes: 1,
	},
	ArrowLeft: {
		day: -1,
		month: -1,
		year: -1,
		hours: -1,
		minutes: -1,
	},
	ArrowUp: {
		day: -7,
		month: -3,
		year: -3,
		hours: -4,
		minutes: -2,
	},
	ArrowDown: {
		day: 7,
		month: 3,
		year: 3,
		hours: 4,
		minutes: 2,
	},
};

// How far an arrow may step over the dates disabled inside the range before the move is given up.
const MAX_FOCUS_DATE_SEARCH_STEPS = 100;

// The date found for the cursor and the last date the search was held back from by minDate or maxDate.
type AllowedDateSearch = {
	date: Date | null,
	beyondBoundDate: Date | null,
	skippedDisabledDateHint: string | null,
};

export class KeyboardNavigation
{
	#datePicker: DatePicker = null!;
	#lastFocusElement: HTMLElement | null | undefined = null;

	constructor(datePicker: DatePicker)
	{
		this.#datePicker = datePicker;
	}

	init(): void
	{
		Event.bind(this.#datePicker.getRootContainer(), 'keydown', this.#handleKeyDown.bind(this));
		Event.bind(this.#datePicker.getRootContainer(), 'focusin', this.#handleFocusIn.bind(this));
		Event.bind(this.#datePicker.getRootContainer(), 'focusout', this.#handleFocusOut.bind(this));
	}

	#handleKeyDown(event: KeyboardEvent): void
	{
		if (event.defaultPrevented)
		{
			return;
		}

		const picker = this.#datePicker;

		if (
			event.key === 'Backspace'
			&& picker.getType() === 'date'
			&& ['year', 'month', 'time'].includes(picker.getCurrentView()!)
		)
		{
			event.preventDefault();
			this.resetLastFocusElement();
			picker.setCurrentView('day');

			return;
		}

		if (event.key === 'Tab' && !picker.isInline())
		{
			this.#handleFocusChange(event);

			return;
		}

		const view = picker.getCurrentView()!;
		if (view === 'time' && picker.getTimePickerStyle() === 'wheel')
		{
			return;
		}

		if (event.key === 'Space' || event.key === 'Enter' || event.key === ' ')
		{
			event.preventDefault();
			this.resetLastFocusElement();
			(event.target as HTMLElement).click();

			this.#adjustLastFocusElement();
		}
		else if (!Type.isUndefined(keyMap[event.key]))
		{
			event.preventDefault();
			this.resetLastFocusElement();
			const initialFocus = picker.getFocusDate() === null && this.#isRootContainerFocused();

			if (view === 'time')
			{
				this.#moveTimeFocus(event.key, initialFocus);
			}
			else
			{
				// Entering the grid starts from the date the picker opened on: the cursor is not in the grid yet.
				const openDate = cloneDate(picker.getInitialFocusDate());
				const currentFocusDate = initialFocus ? openDate : this.#getCursorDate(openDate, view);
				const collectSkippedHints = view === 'day' && !initialFocus
					&& !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
					&& picker.isDateAllowed(currentFocusDate, view)
				;
				const search: AllowedDateSearch = initialFocus
					? this.#findInitialFocusDate(currentFocusDate, view)
					: this.#findAllowedFocusDate(currentFocusDate, view, keyMap[event.key][view], collectSkippedHints)
				;
				const focusDate = search.date;

				// The first arrow press only enters the grid: a date equal to the cursor is still a move.
				const boundaryReached = focusDate === null
					|| (!initialFocus && isDatesEqual(focusDate, currentFocusDate, view))
				;

				if (boundaryReached)
				{
					// The bound the search stopped at tells the text, whatever arrow led there; entering the grid
					// has no direction, and a stop on the dates disabled inside the range has no bound.
					picker.announcePeriodBoundary(initialFocus ? null : search.beyondBoundDate, event.repeat);
				}
				else
				{
					picker.setFocusDate(focusDate, { inputModality: 'keyboard' });
					if (collectSkippedHints)
					{
						picker.announceSkippedDisabledDateHint(search.skippedDisabledDateHint, event.repeat);
					}
				}

				this.#adjustLastFocusElement();
			}
		}
	}

	#moveTimeFocus(key: string, initialFocus: boolean): void
	{
		const picker = this.#datePicker;
		const timePicker = picker.getPicker('time') as TimePickerGrid;
		let currentFocusDate = cloneDate(picker.getInitialFocusDate(timePicker.getMode()));
		const { hours, minutes } = getDate(currentFocusDate);

		if (initialFocus)
		{
			picker.setFocusDate(currentFocusDate, { inputModality: 'keyboard' });
			this.#adjustLastFocusElement();
		}
		else if (timePicker.getFocusColumn() === 'hours')
		{
			currentFocusDate = setTime(currentFocusDate, this.#wrapHours(hours + keyMap[key].hours), null, null);
			picker.setFocusDate(currentFocusDate, { inputModality: 'keyboard' });
			this.#adjustLastFocusElement();
		}
		else if (timePicker.getFocusColumn() === 'minutes')
		{
			const increment = timePicker.getCurrentMinuteStep() * keyMap[key].minutes;
			currentFocusDate = setTime(currentFocusDate, null, this.#wrapMinutes(minutes + increment), null);
			picker.setFocusDate(currentFocusDate, { inputModality: 'keyboard' });
			timePicker.adjustMinuteFocusPosition();
			this.#adjustLastFocusElement();
		}
	}

	#wrapHours(hours: number): number
	{
		if (hours < 0)
		{
			return hours + 24;
		}

		return hours > 23 ? hours - 24 : hours;
	}

	#wrapMinutes(minutes: number): number
	{
		if (minutes < 0)
		{
			return minutes + 60;
		}

		return minutes > 59 ? minutes - 60 : minutes;
	}

	// A changed boundary leaves the stored cursor outside the range, and the grid holds it at the bound.
	// The move counts in units of the grid, so the parts of the date it does not show are kept.
	#getCursorDate(openDate: Date, view: 'day' | 'month' | 'year'): Date
	{
		const boundDate = this.#datePicker.clampDate(openDate, view);

		return addDate(openDate, view, getDateOffset(openDate, boundDate, view));
	}

	#findAllowedFocusDate(
		currentFocusDate: Date,
		view: 'day' | 'month' | 'year',
		increment: number,
		collectSkippedHints?: boolean,
	): AllowedDateSearch
	{
		return this.#resolveAllowedDate(addDate(currentFocusDate, view, increment), view, increment, collectSkippedHints);
	}

	// The first arrow press only moves the cursor into the grid: it starts from the date the picker opened on.
	// Nothing available ahead of that date still leaves the range behind it, so the search turns back.
	#findInitialFocusDate(focusDate: Date, view: 'day' | 'month' | 'year'): AllowedDateSearch
	{
		const ahead = this.#resolveAllowedDate(focusDate, view, 1);

		return ahead.date === null ? this.#resolveAllowedDate(focusDate, view, -1) : ahead;
	}

	// A cursor on a date the range does not offer leaves the grid without a cell to focus. A target beyond
	// the bound goes to the bound itself, and the steps are left to the dates disabled inside the range.
	#resolveAllowedDate(
		targetDate: Date,
		view: 'day' | 'month' | 'year',
		increment: number,
		collectSkippedHints: boolean = false,
	): AllowedDateSearch
	{
		const picker = this.#datePicker;
		let skippedDisabledDateHint: string | null = null;
		let focusDate = picker.clampDate(targetDate, view);
		const beyondBoundDate = focusDate.getTime() === targetDate.getTime() ? null : targetDate;
		const searchIncrement = beyondBoundDate === null
			? increment
			: Math.sign(focusDate.getTime() - targetDate.getTime())
		;

		for (let step = 0; step < MAX_FOCUS_DATE_SEARCH_STEPS; step++)
		{
			if (picker.isDateAllowed(focusDate, view))
			{
				return { date: focusDate, beyondBoundDate, skippedDisabledDateHint };
			}

			if (collectSkippedHints && skippedDisabledDateHint === null)
			{
				const hint = picker.getDisabledDateHint(focusDate);
				if (hint !== null && hint.trim().length > 0)
				{
					skippedDisabledDateHint = hint;
				}
			}

			const steppedDate = addDate(focusDate, view, searchIncrement);
			const nextDate = picker.clampDate(steppedDate, view);
			if (nextDate.getTime() === focusDate.getTime())
			{
				// A search turned back from the bound may run into the opposite one: the date beyond it replaces
				// beyondBoundDate as the bound actually reached. Unreachable while the cursor date itself is allowed.
				return { date: null, beyondBoundDate: steppedDate, skippedDisabledDateHint: null };
			}

			focusDate = nextDate;
		}

		return { date: null, beyondBoundDate: null, skippedDisabledDateHint: null };
	}

	#isRootContainerFocused(): boolean
	{
		const rootContainer = this.#datePicker.getRootContainer();

		return rootContainer.ownerDocument.activeElement === rootContainer;
	}

	#handleFocusChange(event: KeyboardEvent): void
	{
		let prev: HTMLElement | null | undefined = null;
		let next: HTMLElement | null | undefined = null;
		const rootContainer = this.#datePicker.getRootContainer();
		if (this.#isRootContainerFocused())
		{
			[prev = null, next = null] = getFocusableBoundaryElements(
				rootContainer,
				(element: HTMLElement) => element.dataset.tabPriority === 'true',
			);
		}

		if (prev === null && next === null)
		{
			[prev, next] = getFocusableBoundaryElements(rootContainer);
		}

		if (event.shiftKey)
		{
			prev?.focus({ preventScroll: true, focusVisible: true });
			this.setLastFocusElement(prev);
		}
		else
		{
			next?.focus({ preventScroll: true, focusVisible: true });
			this.setLastFocusElement(next);
		}

		event.preventDefault();
	}

	setLastFocusElement(element: HTMLElement | null | undefined): void
	{
		this.resetLastFocusElement();

		this.#lastFocusElement = element;
		Dom.addClass(this.#lastFocusElement, '--focus-visible');
	}

	resetLastFocusElement(): void
	{
		Dom.removeClass(this.#lastFocusElement, '--focus-visible');
		this.#lastFocusElement = null;
	}

	#adjustLastFocusElement(): void
	{
		const rootContainer = this.#datePicker.getRootContainer();
		const activeElement = rootContainer.ownerDocument.activeElement;
		if (rootContainer.contains(activeElement))
		{
			this.setLastFocusElement(activeElement as HTMLElement);
		}
	}

	#handleFocusIn(event: FocusEvent): void
	{
		this.resetLastFocusElement();
		// this.#lastFocusElement = event.target;
	}

	#handleFocusOut(event: FocusEvent): void
	{
		this.resetLastFocusElement();
		// this.#lastFocusElement = event.target;
	}
}
