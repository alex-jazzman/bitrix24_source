import { Dom, Loc } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { AirButtonStyle, type ButtonOptions, Button as UiButton, ButtonSize } from 'ui.buttons';
import { DatePicker, type DatePickerOptions, DatePickerEvent } from 'ui.date-picker';

import {
	type CalendarDay,
	type DayAvailabilityRestResult,
	DateNavigationService,
} from 'im.v2.provider.service.date-navigation';

import { DayAvailability } from './classes/day-availability';

const DAY_FORMAT = 'Y-m-d';
const POPUP_TEST_ID = 'im-date-navigation-calendar-popup';
const TODAY_BUTTON_TEST_ID = 'im-date-navigation-calendar-today-button';

// The first and the last day of the grid shown, tails of the neighbour months included.
type CalendarPage = {
	dateFrom: Date,
	dateTo: Date,
};

export type DateCalendarOptions = {
	bindElement: HTMLElement,
	dialogId: string,
	selectedDate?: CalendarDay | '',
	viewDate?: CalendarDay | '',
	onDaySelect: (payload: { date: CalendarDay }) => void,
	onClose: () => void,
};

/**
 * A picker whose days are lit up by the answers of the server. Every page is asked about once, and
 * nothing the answers brought outlives one opening.
 */
export class DateCalendar
{
	#bindElement: HTMLElement;
	#dialogId: string;
	#onDaySelect: (payload: { date: CalendarDay }) => void;
	#onClose: () => void;
	#picker: DatePicker;
	#dayAvailability: DayAvailability = new DayAvailability();
	#requestedPages: Set<CalendarDay> = new Set();
	#awaitedPages: Set<CalendarDay> = new Set();
	#today: CalendarDay;
	#boundsSet: boolean = false;
	#destroyed: boolean = false;

	constructor(options: DateCalendarOptions)
	{
		const { bindElement, dialogId, selectedDate = '', viewDate = '', onDaySelect, onClose } = options;

		this.#bindElement = bindElement;
		this.#dialogId = dialogId;
		this.#onDaySelect = onDaySelect;
		this.#onClose = onClose;
		this.#picker = this.#createPicker(selectedDate, viewDate);
		// taken from the picker, not from new Date(): it normalizes local parts to UTC the way it does
		// for every day it draws, and a bare new Date() would name yesterday west of Greenwich
		this.#today = this.#picker.formatDate(this.#picker.getToday());
	}

	show(): void
	{
		// asked before the drawing: otherwise every day of the page flashes available for a frame
		void this.#loadPage(this.#picker.getViewRange());
		this.#picker.show();
		Dom.attr(this.#picker.getPopup().getPopupContainer(), 'data-testid', POPUP_TEST_ID);
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		// set before destroying the picker: that closes the popup, and the hide handler comes back here
		this.#destroyed = true;
		this.#picker.destroy();
	}

	#createPicker(selectedDate: CalendarDay | '', viewDate: CalendarDay | ''): DatePicker
	{
		// ui.date-picker and ui.buttons declare their options in Flow, where every key is optional;
		// read as TypeScript a few turn required, hence Partial and the casts
		const options: Partial<DatePickerOptions> = {
			targetNode: this.#bindElement,
			dateFormat: DAY_FORMAT,
			hideOnSelect: false,
			// a selected day also decides the month the calendar opens on, and it outranks startDate
			selectedDates: selectedDate === '' ? [] : [selectedDate],
			startDate: viewDate === '' ? undefined : viewDate,
			maxDate: new Date(),
			// until an answer names messages of today, today is a day like any other
			showToday: false,
			// the picker hides its popup while the Escape keyup is still travelling, and the messenger
			// reads that keyup to close the panel unless a popup is shown; main.popup delays its hiding,
			// so Escape takes away the calendar alone
			hideByEsc: false,
			events: {
				[DatePickerEvent.VIEW_DATE_CHANGE]: this.#handleViewDateChange,
				[DatePickerEvent.BEFORE_DAY_SELECT]: this.#handleDaySelect,
				onHide: this.#handleHide,
			},
			popupOptions: {
				animation: 'fading-slide',
				buttons: [this.#createTodayButton()],
				// Escape closes the calendar through main.popup instead of the picker itself.
				closeByEsc: true,
			},
		};

		return new DatePicker(options as DatePickerOptions);
	}

	#createTodayButton(): UiButton
	{
		const options: Partial<ButtonOptions> = {
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_ACCENT,
			size: ButtonSize.SMALL,
			text: Loc.getMessage('IM_DATE_NAVIGATION_TODAY') ?? '',
			dataset: { testid: TODAY_BUTTON_TEST_ID },
			// ui.buttons asks its click handler for an object back, hence the wrapper
			onclick: () => {
				this.#showCurrentMonth();

				return {};
			},
		};

		return new UiButton(options as ButtonOptions);
	}

	// setViewDate() emits no select event, so the chat stays where the user left it, and the bounds do
	// not hold the view back: a history that ended long ago shows the current month greyed out.
	#showCurrentMonth = (): void => {
		this.#picker.setViewDate(this.#picker.getToday());
		this.#picker.setCurrentView('day');
	};

	// The month and year views carry the same grid as the day view, and picking the month already in
	// view sends nothing at all, so the views are deliberately not told apart here.
	#handleViewDateChange = (event: BaseEvent<CalendarPage>): void => {
		const { dateFrom, dateTo } = event.getData()!;

		void this.#loadPage({ dateFrom, dateTo });
	};

	async #loadPage({ dateFrom, dateTo }: CalendarPage): Promise<void>
	{
		const from = this.#picker.formatDate(dateFrom);
		const to = this.#picker.formatDate(dateTo);
		// once per opening, a refused page included: paging back and forth must not spend requests
		if (this.#requestedPages.has(from))
		{
			return;
		}

		this.#requestedPages.add(from);
		this.#awaitedPages.add(from);
		this.#dayAvailability.addPage(from, to);
		this.#reapplyDisabledDays();
		this.#applyGridBusy();

		const calendar: DayAvailabilityRestResult | null = await DateNavigationService
			.getCalendar(this.#dialogId, from, to)
			.catch((): null => null);

		if (this.#destroyed)
		{
			return;
		}

		this.#awaitedPages.delete(from);
		this.#applyGridBusy();

		// a refused page says nothing about its days, so it leaves and they stay pickable
		if (calendar === null)
		{
			this.#dayAvailability.removePage(from);
			this.#reapplyDisabledDays();

			return;
		}

		this.#dayAvailability.addDaysWithMessages(calendar.days);
		this.#applyTodayMark(calendar);
		this.#applyBounds(calendar);
		this.#reapplyDisabledDays();
	}

	#reapplyDisabledDays(): void
	{
		this.#picker.setDisabledDates(this.#isDayDisabled);
	}

	// A page still on its way is drawn with every day of it turned off, and a screen reader walking
	// the grid would hear that as a month holding nothing.
	#applyGridBusy(): void
	{
		Dom.attr(this.#picker.getViewsContainer(), 'aria-busy', this.#awaitedPages.size > 0 ? true : null);
	}

	// Never taken back: a page holding no today says nothing about the day, and paging the history
	// must not unmark it.
	#applyTodayMark(calendar: DayAvailabilityRestResult): void
	{
		if (calendar.days.includes(this.#today))
		{
			this.#picker.setShowToday(true);
		}
	}

	// Both ends come with the very first answer and never move. The upper end is capped by today, and
	// in the month and year views the bounds are the only check there is.
	#applyBounds(calendar: DayAvailabilityRestResult): void
	{
		if (this.#boundsSet)
		{
			return;
		}

		this.#boundsSet = true;
		const { firstAvailableDate, lastAvailableDate } = calendar;
		if (firstAvailableDate)
		{
			this.#picker.setMinDate(firstAvailableDate);
		}

		if (lastAvailableDate)
		{
			this.#picker.setMaxDate(lastAvailableDate < this.#today ? lastAvailableDate : this.#today);
		}
	}

	#isDayDisabled = (day: Date): boolean => {
		return this.#dayAvailability.isDisabled(this.#picker.formatDate(day));
	};

	#handleDaySelect = (event: BaseEvent<{ date: Date }>): void => {
		this.#aimFocusAtBindElement();
		this.#onDaySelect({ date: this.#picker.formatDate(event.getData()!.date) });
	};

	// The jump scrolls the day divider the second entry came from out of the list, so the standard
	// restore would drop the focus to the body. The bind element outlives the jump. Only on a pick.
	#aimFocusAtBindElement(): void
	{
		this.#picker.getPopup().getFocusTrap()?.setRestoreFocus(this.#bindElement);
	}

	// A hide of our own making needs no report: the owner that asked for it already knows.
	#handleHide = (): void => {
		if (this.#destroyed)
		{
			return;
		}

		this.destroy();
		this.#onClose();
	};
}
