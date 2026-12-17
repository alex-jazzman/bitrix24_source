import { Dom, Event, Extension, Loc, Tag, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { DateTimeFormat } from 'main.date';
import { Popup, type PositionEvent } from 'main.popup';
import { Button, ButtonColor, ButtonSize } from 'ui.buttons';
import { DatePicker, DatePickerEvent } from 'ui.date-picker';

import { formatUnavailableUntil } from 'booking.lib.resource-unavailability';
import { Timezone } from 'booking.lib.timezone';

import './unavailability-popup.css';

const minuteStep = 15;
const millisecondsInSecond = 1000;
const maxTimeoutDelay = 2 ** 31 - 1;
const titleId = 'booking-unavailability-popup-title';
const daysInWeek = 7;
const weekEndDay = 5;

// 440px of picker (calendar, option column and its padding, all from ui/date-picker) plus 32px of content padding.
const popupWidth = 472;

const noShift = (): void => {};
const nextDay = (day: Date) => day.setDate(day.getDate() + 1);

const presetDays = Object.freeze([
	{ code: 'TODAY', testId: 'today', shift: noShift },
	{ code: 'TOMORROW', testId: 'tomorrow', shift: nextDay },
	{
		code: 'WEEK_END',
		testId: 'week-end',
		shift: (day: Date) => day.setDate(day.getDate() - day.getDay() + weekEndDay),
	},
	{ code: 'IN_A_WEEK', testId: 'in-a-week', shift: (day: Date) => day.setDate(day.getDate() + daysInWeek) },
	{ code: 'MONTH_END', testId: 'month-end', shift: (day: Date) => day.setMonth(day.getMonth() + 1, 0) },
]);

enum Boundary {
	From = 'from',
	Until = 'until',
}

type QuickOption = {
	label: string,
	subtitle: string,
	value: Date,
};

export type UnavailabilityPeriod = {
	/** null means "from the current moment" */
	fromTs: number | null,
	untilTs: number,
};

export type UnavailabilityPopupOptions = {
	bindElement: HTMLElement,
	timeZone: string,
};

// "now" travels as an empty beginning: a stamp taken at the opening would go stale before the button is pressed.
export class UnavailabilityPopup
{
	#options: UnavailabilityPopupOptions;
	#popup: Popup | null = null;
	#datePicker: DatePicker | null = null;
	#resizeObserver: ResizeObserver | null = null;
	#resolve: ((period: UnavailabilityPeriod | null) => void) | null = null;
	#fromTs: number | null = null;
	#untilTs: number = 0;
	#activeBoundary: Boundary = Boundary.Until;
	#applyButton: Button | null = null;
	#content: HTMLElement | null = null;
	#calendarContainer: HTMLElement | null = null;
	#fromValue: HTMLButtonElement | null = null;
	#untilValue: HTMLButtonElement | null = null;
	#orderError: HTMLElement | null = null;
	#applyStateTimeoutId: number | null = null;

	static show(options: UnavailabilityPopupOptions): Promise<UnavailabilityPeriod | null>
	{
		return new this(options).#show();
	}

	constructor(options: UnavailabilityPopupOptions)
	{
		this.#options = options;
	}

	#show(): Promise<UnavailabilityPeriod | null>
	{
		this.#untilTs = this.#defaultUntilTs();

		this.#popup = new Popup({
			id: 'booking-unavailability-popup',
			bindElement: this.#options.bindElement,
			// The popup is placed anew as its own height changes while the button it hangs on stays
			// where it was, and an unmoved button is what `adjustPosition()` answers nothing to.
			bindOptions: { forceBindPosition: true },
			className: 'booking-unavailability-popup-wrapper',
			ariaLabelledBy: titleId,
			width: popupWidth,
			contentPadding: 0,
			closeByEsc: true,
			autoHide: true,
			cacheable: false,
			content: this.#render(),
			events: {
				onBeforeAdjustPosition: this.#keepInWindow,
				onPopupDestroy: () => this.#finish(null),
			},
		});

		this.#popup.show();
		this.#initDatePicker();

		return new Promise((resolve) => {
			this.#resolve = resolve;
		});
	}

	#render(): HTMLElement
	{
		this.#calendarContainer = Tag.render`
			<div
				class="booking-unavailability-popup__calendar"
				data-testid="booking-resource-unavailability-calendar"
			></div>
		`;

		this.#content = Tag.render`
			<div class="booking-unavailability-popup" data-testid="booking-resource-unavailability-popup">
				${this.#renderTitle()}
				${this.#renderPeriod()}
				${this.#calendarContainer}
				<div class="booking-unavailability-popup__footer">
					${this.#renderApplyButton()}
					${this.#renderCancelButton()}
				</div>
			</div>
		`;

		return this.#content!;
	}

	#renderTitle(): HTMLElement
	{
		return Tag.render`
			<div
				class="booking-unavailability-popup__title"
				id="${titleId}"
				data-testid="booking-resource-unavailability-title"
			>${Text.encode(this.#loc('TITLE'))}</div>
		`;
	}

	// The value nodes live as long as the popup: rebuilt on each pick they would take the focus with them.
	#renderPeriod(): HTMLElement
	{
		this.#fromValue = this.#renderValue('from', () => this.#activate(Boundary.From));
		this.#untilValue = this.#renderValue('until', () => this.#activate(Boundary.Until));

		this.#orderError = Tag.render`
			<div
				class="booking-unavailability-popup__period-error"
				data-testid="booking-resource-unavailability-order-error"
			>${Text.encode(this.#loc('ORDER_ERROR'))}</div>
		`;

		return Tag.render`
			<div class="booking-unavailability-popup__period">
				<div class="booking-unavailability-popup__period-row">
					<div class="booking-unavailability-popup__period-label">
						${Text.encode(this.#loc('PERIOD_FROM'))}
					</div>
					<div class="booking-unavailability-popup__period-values">${this.#fromValue}</div>
				</div>
				<div class="booking-unavailability-popup__period-row">
					<div class="booking-unavailability-popup__period-label">
						${Text.encode(this.#loc('PERIOD_UNTIL'))}
					</div>
					<div class="booking-unavailability-popup__period-values">${this.#untilValue}</div>
				</div>
				${this.#orderError}
			</div>
		`;
	}

	#renderValue(testId: string, onClick: () => void): HTMLButtonElement
	{
		const node = Tag.render<HTMLButtonElement>`
			<button
				type="button"
				class="booking-unavailability-popup__period-value"
				data-testid="booking-resource-unavailability-${testId}"
			></button>
		`;

		Event.bind(node, 'click', onClick);

		return node;
	}

	#refreshFrom(): void
	{
		this.#fromValue!.textContent = this.#format(this.#fromTs ?? this.#minFromTs());
		this.#markValue(this.#fromValue!, this.#activeBoundary === Boundary.From);
	}

	#refreshUntil(): void
	{
		this.#untilValue!.textContent = this.#format(this.#untilTs);
		this.#markValue(this.#untilValue!, this.#activeBoundary === Boundary.Until);
	}

	#markValue(node: HTMLElement, isActive: boolean): void
	{
		Dom.toggleClass(node, '--active', isActive);
		Dom.attr(node, 'aria-pressed', isActive ? 'true' : 'false');
	}

	#renderApplyButton(): HTMLElement
	{
		this.#applyButton = new Button({
			text: this.#loc('APPLY'),
			color: ButtonColor.PRIMARY,
			size: ButtonSize.MEDIUM,
			// @ts-expect-error ui.buttons types the handler as returning a value; this one answers nothing
			onclick: () => this.#finish({ fromTs: this.#fromTs, untilTs: this.#untilTs }),
		});

		const node = this.#applyButton.render();
		Dom.attr(node, 'data-testid', 'booking-resource-unavailability-apply');

		return node;
	}

	#renderCancelButton(): HTMLElement
	{
		const button = new Button({
			text: this.#loc('CANCEL'),
			color: ButtonColor.LINK,
			size: ButtonSize.MEDIUM,
			// @ts-expect-error ui.buttons types the handler as returning a value; this one answers nothing
			onclick: () => this.#finish(null),
		});

		const node = button.render();
		Dom.attr(node, 'data-testid', 'booking-resource-unavailability-cancel');

		return node;
	}

	#initDatePicker(): void
	{
		this.#datePicker = new DatePicker({
			inline: true,
			selectionMode: 'single',
			enableTime: true,
			allowSeconds: false,
			// @ts-expect-error ui.date-picker types the step of the clock as a flag
			minuteStep,
			minDate: this.#toPickerDate(this.#activeMinTs()),
			selectedDates: [this.#toPickerDate(this.#activeTs())],
			presets: this.#buildPresets(),
		});

		this.#datePicker.subscribe(DatePickerEvent.SELECT_CHANGE, this.#onDateSelected);
		this.#datePicker.setTargetNode(this.#calendarContainer);
		this.#datePicker.show();
		this.#markPresets();

		this.#refresh();
		this.#observeResize();
	}

	#onDateSelected = (): void => {
		const selected = this.#datePicker?.getSelectedDate();
		if (!selected)
		{
			return;
		}

		const selectedTs = this.#fromPickerDate(selected);

		if (this.#activeBoundary === Boundary.From)
		{
			this.#fromTs = selectedTs;
		}
		else
		{
			this.#untilTs = selectedTs;
		}

		this.#refresh();
	};

	// The lower bound goes first - the picker refuses a date its own bound draws as disabled - presets last.
	#activate(boundary: Boundary): void
	{
		this.#activeBoundary = boundary;

		this.#datePicker?.setMinDate(this.#toPickerDate(this.#activeMinTs()));
		this.#datePicker?.deselectAll({ emitEvents: false });
		this.#datePicker?.selectDate(this.#toPickerDate(this.#activeTs()), { emitEvents: false });
		this.#applyPresets();

		this.#refresh();
	}

	#applyPresets(): void
	{
		this.#datePicker?.setPresets(this.#buildPresets());
		this.#markPresets();
	}

	#buildPresets(): QuickOption[]
	{
		const dayFormat = DateTimeFormat.getFormat('DAY_OF_WEEK_MONTH_FORMAT');
		const taken = new Set();

		return presetDays.map(({ code, shift }): QuickOption => {
			let ts = this.#presetTs(this.#shownDay(shift));

			// Two options can name one moment and the picker would mark both; a second is dropped when read back.
			while (taken.has(ts))
			{
				ts += millisecondsInSecond;
			}

			taken.add(ts);

			// The subtitle names the day of the moment the option sets, not the day it was counted from.
			return {
				label: this.#loc(`PRESET_${code}`),
				subtitle: DateTimeFormat.format(dayFormat, this.#toShownTs(ts) / millisecondsInSecond),
				value: this.#toPickerDate(ts),
			};
		});
	}

	// The picker draws the options itself; the marks the end-to-end spec reads are put on them here.
	#markPresets(): void
	{
		const options = this.#calendarContainer?.querySelectorAll<HTMLElement>('.ui-date-picker-preset') ?? [];

		options.forEach((option: HTMLElement, index: number) => {
			Dom.attr(option, 'data-testid', `booking-resource-unavailability-preset-${presetDays[index].testId}`);
		});
	}

	#presetTs(day: Date): number
	{
		if (this.#activeBoundary === Boundary.Until)
		{
			return this.#workDayEndTs(day);
		}

		const startTs = this.#fromShownTs(day.getTime());
		const minTs = this.#minFromTs();

		// The beginning counts a day by the calendar and not by working hours: a period may start in its evening.
		return this.#shownDayEndTs(day) > minTs ? Math.max(startTs, minTs) : startTs;
	}

	#refresh(): void
	{
		this.#refreshFrom();
		this.#refreshUntil();
		this.#updateApplyState();
		this.#popup?.adjustPosition();
	}

	#activeTs(): number
	{
		return this.#activeBoundary === Boundary.From ? (this.#fromTs ?? this.#minFromTs()) : this.#untilTs;
	}

	#activeMinTs(): number
	{
		if (this.#activeBoundary === Boundary.From)
		{
			return this.#minFromTs();
		}

		return Math.max(this.#fromTs ?? 0, this.#minFromTs());
	}

	#isOrderValid(): boolean
	{
		return (this.#fromTs ?? 0) < this.#untilTs;
	}

	#updateApplyState(): void
	{
		const isOrderValid = this.#isOrderValid();
		const isPast = this.#untilTs <= Date.now();

		this.#applyButton?.setDisabled(isPast || !isOrderValid);
		// A past moment shows itself in the calendar; a wrong order has nothing to show, so it is named.
		this.#orderError!.hidden = isOrderValid;
		this.#scheduleApplyState(isPast);
	}

	// A popup left open outlives the period it holds, so the button goes dark on a timeout to its end.
	#scheduleApplyState(isPast: boolean): void
	{
		this.#clearApplyStateTimeout();

		if (isPast)
		{
			return;
		}

		this.#applyStateTimeoutId = setTimeout(
			() => this.#updateApplyState(),
			Math.min(this.#untilTs - Date.now(), maxTimeoutDelay),
		);
	}

	#clearApplyStateTimeout(): void
	{
		clearTimeout(this.#applyStateTimeoutId!);
		this.#applyStateTimeoutId = null;
	}

	// main.popup moves the popup above the button only when it fits there whole; where neither side
	// has the room it leaves the popup below and lets it run off the bottom of the window. The place
	// the popup is about to take is pulled back into the window here.
	#keepInWindow = (event: BaseEvent): void => {
		const place = event as PositionEvent;
		const height = this.#popup!.getPopupContainer().offsetHeight;

		// The popup hangs on the page and not on the window, so its top is counted from the top of
		// the page. One taller than the window gives up its bottom: the title and the period of the
		// popup are what the employee reads first.
		const lowestTop = window.scrollY + window.innerHeight - height;

		place.top = Math.max(Math.min(place.top, lowestTop), window.scrollY);
	};

	#observeResize(): void
	{
		this.#resizeObserver = new ResizeObserver(() => this.#popup?.adjustPosition());
		this.#resizeObserver.observe(this.#content!);
	}

	#finish(period: UnavailabilityPeriod | null): void
	{
		const resolve = this.#resolve;
		this.#resolve = null;

		this.#clearApplyStateTimeout();
		this.#resizeObserver?.disconnect();
		this.#resizeObserver = null;
		this.#cancelPendingDayBlur();
		this.#datePicker?.destroy();
		this.#datePicker = null;

		if (resolve)
		{
			resolve(period);
			this.#popup?.destroy();
		}
	}

	// `DatePicker.destroy()` cuts its own prototype, so a day-cell blur armed 100 ms earlier throws.
	#cancelPendingDayBlur(): void
	{
		// @ts-expect-error the timeout belongs to the day picker, which ui.date-picker types as its base
		this.#datePicker?.getPicker('day')?.clearMouseOutTimeout();
	}

	#minFromTs(): number
	{
		return Date.now();
	}

	#defaultUntilTs(): number
	{
		return this.#workDayEndTs(this.#shownDay(nextDay));
	}

	// Where the portal keeps no working hours the whole day is closed: stopping early would leave bookings in.
	#workDayEndTs(day: Date): number
	{
		const minute = this.#workDayEndMinute();

		if (minute === null)
		{
			return this.#shownDayEndTs(day);
		}

		const end = new Date(day.getTime());
		end.setMinutes(minute);

		return this.#fromShownTs(end.getTime());
	}

	// Minutes from midnight, as the portal counts them. Read per call so a test can replace the setting.
	#workDayEndMinute(): number | null
	{
		const minute = Extension.getSettings('booking.lib.disable-resource').get('workDayEndMinute');

		return Type.isNumber(minute) ? minute : null;
	}

	// A day is counted on the clock of the portal: on the browser clock it would sit an offset away.
	#shownDay(shift: (day: Date) => void): Date
	{
		const shown = new Date(this.#toShownTs(Date.now()));
		shift(shown);
		shown.setHours(0, 0, 0, 0);

		return shown;
	}

	// The last minute of the day, not the midnight that opens the next one: that would name another day.
	#shownDayEndTs(day: Date): number
	{
		const end = new Date(day.getTime());
		end.setHours(23, 59, 0, 0);

		return this.#fromShownTs(end.getTime());
	}

	#format(ts: number): string
	{
		return formatUnavailableUntil(
			{ unavailableFrom: null, unavailableUntil: ts / millisecondsInSecond },
			this.#options.timeZone,
		);
	}

	// The offset is taken per moment: one offset held for the whole popup breaks over a daylight saving change.
	#toShownTs(ts: number): number
	{
		return Timezone.toShownTs(ts, this.#options.timeZone);
	}

	#fromShownTs(shownTs: number): number
	{
		return Timezone.fromShownTs(shownTs, this.#options.timeZone);
	}

	#toPickerDate(ts: number): Date
	{
		return new Date(this.#toShownTs(ts));
	}

	#fromPickerDate(date: Date): number
	{
		const shown = new Date(
			date.getUTCFullYear(),
			date.getUTCMonth(),
			date.getUTCDate(),
			date.getUTCHours(),
			date.getUTCMinutes(),
			0,
		);

		return this.#fromShownTs(shown.getTime());
	}

	#loc(code: string): string
	{
		return Loc.getMessage(`BOOKING_RESOURCE_UNAVAILABILITY_POPUP_${code}`) as string;
	}
}
