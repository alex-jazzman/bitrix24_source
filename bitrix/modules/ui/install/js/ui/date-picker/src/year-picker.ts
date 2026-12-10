import { Dom, Loc, Tag, Event, Text } from 'main.core';
import { MemoryCache, type BaseCache } from 'main.core.cache';
import { InteractivityChecker } from 'ui.a11y';

import { BasePicker } from './base-picker';
import { type YearPickerApi } from './picker-api';

import { createUtcDate } from './helpers/create-utc-date';
import { getDate } from './helpers/get-date';
import { setTabAnchor } from './helpers/set-tab-anchor';

import './css/year-picker.css';

export type YearPickerYear = {
	index: number,
	name: number,
	year: number,
	current: boolean,
	selected: boolean,
	disabled: boolean,
	focused: boolean,
	tabIndex: number,
};

export class YearPicker extends BasePicker implements YearPickerApi
{
	#refs: BaseCache<HTMLElement> = new MemoryCache();

	getContainer(): HTMLElement
	{
		return this.#refs.remember('container', () => {
			return Tag.render`
				<div
					class="ui-year-picker"
					data-testid="ui-date-picker-year-view"
					role="none"
				>
					${this.getHeaderContainer(
						this.getPrevBtn(),
						this.getHeaderTitle(),
						this.getNextBtn(),
					)}
					${this.getContentContainer(this.getTrioContainer())}
				</div>
			`;
		});
	}

	getTrioContainer(): HTMLElement
	{
		return this.#refs.remember('trio-container', () => {
			return Tag.render`
				<div 
					class="ui-year-picker-content"
					role="grid"
					aria-label="${Loc.getMessage('UI_DATE_PICKER_YEAR_VIEW_LABEL')}"
					aria-multiselectable="${this.getDatePicker().isSingleMode() ? 'false' : 'true'}"
				></div>
			`;
		});
	}

	getHeaderTitle(): HTMLElement
	{
		return this.#refs.remember('header-title', () => {
			return Tag.render`
				<div class="ui-year-picker-header-title" aria-live="polite"></div>
			`;
		});
	}

	getYears(): Array<YearPickerYear>[]
	{
		const { year: currentYear } = getDate(this.getDatePicker().getToday());
		const focusDate = this.getDatePicker().getFocusDate();
		const anchorYear = this.getDatePicker().getInitialFocusDate().getUTCFullYear();

		const years = [];
		const cells: YearPickerYear[] = [];
		let index = 0;
		let year = this.#getStartYear();
		for (let i = 0; i < 4; i++)
		{
			const quarter: YearPickerYear[] = [];
			for (let j = 0; j < 3; j++)
			{
				const cell: YearPickerYear = {
					index,
					year,
					name: year,
					current: this.getDatePicker().shouldShowToday() && currentYear === year,
					selected: this.getDatePicker().isDateSelected(createUtcDate(year), 'year'),
					disabled: !this.getDatePicker().isDateAllowed(createUtcDate(year), 'year'),
					focused: focusDate !== null && focusDate.getUTCFullYear() === year,
					tabIndex: -1,
				};

				quarter.push(cell);
				cells.push(cell);
				year++;
				index++;
			}

			years.push(quarter);
		}

		setTabAnchor(cells, (cell: YearPickerYear): boolean => cell.year === anchorYear);

		return years;
	}

	#getStartYear(): number
	{
		const { year: viewYear } = this.getDatePicker().getViewDateParts();
		const { year: currentYear } = getDate(this.getDatePicker().getToday());

		let year = currentYear - 4;
		year -= 12 * Math.ceil((year - viewYear) / 12);

		return year;
	}

	getFirstYear(): number
	{
		return this.#getStartYear();
	}

	getLastYear(): number
	{
		return this.#getStartYear() + 11;
	}

	renderTo(container: HTMLElement)
	{
		super.renderTo(container);

		Event.bind(this.getContentContainer(), 'click', this.#handleYearClick.bind(this));
	}

	render(): void
	{
		let focusButton: HTMLButtonElement | null = null;
		const isFocused = this.getDatePicker().isFocused();
		const years = this.getYears();
		years.forEach((quarter: YearPickerYear[], index) => {
			const quarterContainer: HTMLElement = this.#renderQuarter(index);
			quarter.forEach((year: YearPickerYear) => {
				const button = this.#renderYear(year, quarterContainer);
				if (year.focused)
				{
					focusButton = button;
				}
			});
		});

		if (focusButton !== null && isFocused && this.getDatePicker().getFocusInputModality() === 'keyboard')
		{
			(focusButton as HTMLButtonElement).focus({ preventScroll: true });
		}

		const firstYear = years[0][0].name;
		const lastYear = years.at(-1)!.at(-1)!.name;
		this.getHeaderTitle().textContent = `${firstYear} — ${lastYear}`;

		this.setPrevBtnDisabled(!this.getDatePicker().canNavigate('year', 'prev'));
		this.setNextBtnDisabled(!this.getDatePicker().canNavigate('year', 'next'));
	}

	#renderQuarter(index: number): HTMLElement
	{
		return this.#refs.remember(`quarter-${index}`, () => {
			const container: HTMLElement = Tag.render`<div class="ui-year-picker-trio" role="row"></div>`;
			Dom.append(container, this.getTrioContainer());

			return container;
		});
	}

	#renderYear(year: YearPickerYear, quarterContainer: HTMLElement): HTMLButtonElement
	{
		const button: HTMLElement = this.#refs.remember(`year-${year.index}`, () => {
			const yearButton: HTMLElement = Tag.render`
				<button
					type="button"
					class="ui-year-picker-year"
					data-testid="ui-date-picker-year-cell"
					role="gridcell"
					data-year="${year.year}"
					data-tab-priority="true"
					onmouseenter="${this.#handleMouseEnter.bind(this)}"
					onmouseleave="${this.#handleMouseLeave.bind(this)}"
				>${Text.encode(String(year.name))}</button>
			`;

			Dom.append(yearButton, quarterContainer);

			return yearButton;
		});

		const currentYear: number = Number(button.dataset.year);
		if (currentYear !== year.year)
		{
			button.dataset.year = String(year.year);
			button.textContent = String(year.name);
		}

		const ariaSelected = year.selected ? 'true' : 'false';
		if (button.getAttribute('aria-selected') !== ariaSelected)
		{
			button.setAttribute('aria-selected', ariaSelected);
		}

		if (year.current)
		{
			Dom.addClass(button, '--current');
			if (button.getAttribute('aria-current') !== 'date')
			{
				button.setAttribute('aria-current', 'date');
			}
		}
		else
		{
			Dom.removeClass(button, '--current');
			if (button.hasAttribute('aria-current'))
			{
				button.removeAttribute('aria-current');
			}
		}

		if (year.selected)
		{
			Dom.addClass(button, '--selected');
		}
		else
		{
			Dom.removeClass(button, '--selected');
		}

		if (year.focused)
		{
			Dom.addClass(button, '--focused');
		}
		else
		{
			Dom.removeClass(button, '--focused');
		}

		if (year.disabled)
		{
			Dom.addClass(button, '--disabled');
		}
		else
		{
			Dom.removeClass(button, '--disabled');
		}

		const ariaDisabled = year.disabled ? 'true' : 'false';
		if (button.getAttribute('aria-disabled') !== ariaDisabled)
		{
			button.setAttribute('aria-disabled', ariaDisabled);
		}

		button.tabIndex = year.tabIndex;

		return button as HTMLButtonElement;
	}

	#handleMouseEnter(event: MouseEvent): void
	{
		const dataset = (event.target as HTMLElement).dataset;
		const year = Text.toInteger(dataset.year);
		this.emit('onFocus', { year });
	}

	#handleMouseLeave(event: MouseEvent): void
	{
		this.emit('onBlur');
	}

	#handleYearClick(event: MouseEvent): void
	{
		const target = event.target as HTMLElement;
		// Keyboard activation reaches the handler past the pointer-events guard, so the cell is refused here.
		if (!Dom.hasClass(target, 'ui-year-picker-year') || InteractivityChecker.isDisabled(target))
		{
			return;
		}

		const year = Text.toInteger(target.dataset.year);
		this.emit('onSelect', { year });
	}

	getPrevBtnLabel(): string
	{
		return Loc.getMessage('UI_DATE_PICKER_PREV_DECADE')!;
	}

	getNextBtnLabel(): string
	{
		return Loc.getMessage('UI_DATE_PICKER_NEXT_DECADE')!;
	}
}
