/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, ui_buttons, ui_datePicker, im_v2_provider_service_dateNavigation, main_date) {
	'use strict';

	class DayAvailability {
		#pages = [];
		#daysWithMessages = new Set();
		addPage(from, to) {
			this.#pages.push({
				from,
				to
			});
		}
		removePage(from) {
			this.#pages = this.#pages.filter(page => page.from !== from);
		}
		addDaysWithMessages(days) {
			days.forEach(day => this.#daysWithMessages.add(day));
		}
		isDisabled(day) {
			return this.#isInsideAPage(day) && !this.#daysWithMessages.has(day);
		}
		#isInsideAPage(day) {
			return this.#pages.some(page => day >= page.from && day <= page.to);
		}
	}

	const DAY_FORMAT = 'Y-m-d';
	const POPUP_TEST_ID = 'im-date-navigation-calendar-popup';
	const TODAY_BUTTON_TEST_ID = 'im-date-navigation-calendar-today-button';
	class DateCalendar {
		#bindElement;
		#dialogId;
		#onDaySelect;
		#onClose;
		#picker;
		#dayAvailability = new DayAvailability();
		#requestedPages = new Set();
		#awaitedPages = new Set();
		#today;
		#boundsSet = false;
		#destroyed = false;
		constructor(options) {
			const {
				bindElement,
				dialogId,
				selectedDate = '',
				viewDate = '',
				onDaySelect,
				onClose
			} = options;
			this.#bindElement = bindElement;
			this.#dialogId = dialogId;
			this.#onDaySelect = onDaySelect;
			this.#onClose = onClose;
			this.#picker = this.#createPicker(selectedDate, viewDate);
			this.#today = this.#picker.formatDate(this.#picker.getToday());
		}
		show() {
			void this.#loadPage(this.#picker.getViewRange());
			this.#picker.show();
			main_core.Dom.attr(this.#picker.getPopup().getPopupContainer(), 'data-testid', POPUP_TEST_ID);
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#picker.destroy();
		}
		#createPicker(selectedDate, viewDate) {
			const options = {
				targetNode: this.#bindElement,
				dateFormat: DAY_FORMAT,
				hideOnSelect: false,
				selectedDates: selectedDate === '' ? [] : [selectedDate],
				startDate: viewDate === '' ? undefined : viewDate,
				maxDate: new Date(),
				showToday: false,
				hideByEsc: false,
				events: {
					[ui_datePicker.DatePickerEvent.VIEW_DATE_CHANGE]: this.#handleViewDateChange,
					[ui_datePicker.DatePickerEvent.BEFORE_DAY_SELECT]: this.#handleDaySelect,
					onHide: this.#handleHide
				},
				popupOptions: {
					animation: 'fading-slide',
					buttons: [this.#createTodayButton()],
					closeByEsc: true
				}
			};
			return new ui_datePicker.DatePicker(options);
		}
		#createTodayButton() {
			const options = {
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN_ACCENT,
				size: ui_buttons.ButtonSize.SMALL,
				text: main_core.Loc.getMessage('IM_DATE_NAVIGATION_TODAY') ?? '',
				dataset: {
					testid: TODAY_BUTTON_TEST_ID
				},
				onclick: () => {
					this.#showCurrentMonth();
					return {};
				}
			};
			return new ui_buttons.Button(options);
		}
		#showCurrentMonth = () => {
			this.#picker.setViewDate(this.#picker.getToday());
			this.#picker.setCurrentView('day');
		};
		#handleViewDateChange = event => {
			const {
				dateFrom,
				dateTo
			} = event.getData();
			void this.#loadPage({
				dateFrom,
				dateTo
			});
		};
		async #loadPage({
			dateFrom,
			dateTo
		}) {
			const from = this.#picker.formatDate(dateFrom);
			const to = this.#picker.formatDate(dateTo);
			if (this.#requestedPages.has(from)) {
				return;
			}
			this.#requestedPages.add(from);
			this.#awaitedPages.add(from);
			this.#dayAvailability.addPage(from, to);
			this.#reapplyDisabledDays();
			this.#applyGridBusy();
			const calendar = await im_v2_provider_service_dateNavigation.DateNavigationService.getCalendar(this.#dialogId, from, to).catch(() => null);
			if (this.#destroyed) {
				return;
			}
			this.#awaitedPages.delete(from);
			this.#applyGridBusy();
			if (calendar === null) {
				this.#dayAvailability.removePage(from);
				this.#reapplyDisabledDays();
				return;
			}
			this.#dayAvailability.addDaysWithMessages(calendar.days);
			this.#applyTodayMark(calendar);
			this.#applyBounds(calendar);
			this.#reapplyDisabledDays();
		}
		#reapplyDisabledDays() {
			this.#picker.setDisabledDates(this.#isDayDisabled);
		}
		#applyGridBusy() {
			main_core.Dom.attr(this.#picker.getViewsContainer(), 'aria-busy', this.#awaitedPages.size > 0 ? true : null);
		}
		#applyTodayMark(calendar) {
			if (calendar.days.includes(this.#today)) {
				this.#picker.setShowToday(true);
			}
		}
		#applyBounds(calendar) {
			if (this.#boundsSet) {
				return;
			}
			this.#boundsSet = true;
			const {
				firstAvailableDate,
				lastAvailableDate
			} = calendar;
			if (firstAvailableDate) {
				this.#picker.setMinDate(firstAvailableDate);
			}
			if (lastAvailableDate) {
				this.#picker.setMaxDate(lastAvailableDate < this.#today ? lastAvailableDate : this.#today);
			}
		}
		#isDayDisabled = day => {
			return this.#dayAvailability.isDisabled(this.#picker.formatDate(day));
		};
		#handleDaySelect = event => {
			this.#aimFocusAtBindElement();
			this.#onDaySelect({
				date: this.#picker.formatDate(event.getData().date)
			});
		};
		#aimFocusAtBindElement() {
			this.#picker.getPopup().getFocusTrap()?.setRestoreFocus(this.#bindElement);
		}
		#handleHide = () => {
			if (this.#destroyed) {
				return;
			}
			this.destroy();
			this.#onClose();
		};
	}

	const DAY_PARSE_FORMAT = 'YYYY-MM-DD';
	const parseCalendarDay = day => {
		return main_date.DateTimeFormat.parse(day, false, DAY_PARSE_FORMAT, DAY_PARSE_FORMAT);
	};

	exports.DateCalendar = DateCalendar;
	exports.parseCalendarDay = parseCalendarDay;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.UI, BX.UI.DatePicker, BX.Messenger.v2.Service, BX.Main);
//# sourceMappingURL=date-navigation.bundle.js.map
