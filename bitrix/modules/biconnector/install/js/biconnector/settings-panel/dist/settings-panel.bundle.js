/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, date, ui_designTokens, ui_notification, main_popup, ui_a11y, ui_datePicker, ui_buttons, ui_countdown, biconnector_focusHint, biconnector_errorMessage, ui_switcher, ui_system_input) {
	'use strict';

	const USER_OPTION_CATEGORY = 'biconnector';
	const USER_OPTION_NAME = 'settings_panel_collapsed';
	class CollapsibleCard {
		#options;
		#container = null;
		#contentWrapper = null;
		#toggleButton = null;
		#collapsed;
		constructor(options) {
			this.#options = options;
			this.#collapsed = options.collapsed ?? false;
		}
		getLayout() {
			if (this.#container) {
				return this.#container;
			}
			const chevronIcon = main_core.Tag.render`
			<div class="biconnector-settings-card__chevron-wrapper" aria-hidden="true">
				<div class="ui-icon-set --chevron-top-m biconnector-settings-card__chevron"></div>
			</div>
		`;
			this.#contentWrapper = main_core.Tag.render`
			<div class="biconnector-settings-card__content" id="${this.#getContentId()}"></div>
		`;
			this.#toggleButton = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-settings-card__toggle"
				id="${this.getTitleId()}"
				aria-controls="${this.#getContentId()}"
			>${main_core.Text.encode(this.#options.title)}</button>
		`;
			const header = main_core.Tag.render`
			<div
				class="biconnector-settings-card__header"
				data-testid="biconnector-settings-card-${this.#options.id}-header"
			>
				<div
					class="ui-icon-set ${this.#options.iconClass} biconnector-settings-card__icon"
					aria-hidden="true"
				></div>
				<h2 class="biconnector-settings-card__title">${this.#toggleButton}</h2>
				${chevronIcon}
			</div>
		`;
			this.#container = main_core.Tag.render`
			<div
				class="biconnector-settings-card"
				data-card-id="${this.#options.id}"
				data-testid="biconnector-settings-card-${this.#options.id}"
			>
				${header}
				${this.#contentWrapper}
			</div>
		`;
			main_core.Event.bind(header, 'click', this.#toggle.bind(this));
			this.#applyState();
			return this.#container;
		}
		getContentContainer() {
			if (!this.#contentWrapper) {
				this.getLayout();
			}
			return this.#contentWrapper;
		}
		getTitleId() {
			return `biconnector-settings-card-${this.#options.id}-toggle`;
		}
		isCollapsed() {
			return this.#collapsed;
		}
		#toggle() {
			this.#collapsed = !this.#collapsed;
			this.#applyState();
			this.#persistState();
		}
		#applyState() {
			if (this.#collapsed) {
				main_core.Dom.addClass(this.#container, '--collapsed');
				main_core.Dom.attr(this.#contentWrapper, 'inert', '');
			} else {
				main_core.Dom.removeClass(this.#container, '--collapsed');
				this.#contentWrapper?.removeAttribute('inert');
			}
			main_core.Dom.attr(this.#toggleButton, 'aria-expanded', this.#collapsed ? 'false' : 'true');
		}
		#getContentId() {
			return `biconnector-settings-card-${this.#options.id}-content`;
		}
		#persistState() {
			BX.userOptions?.save(USER_OPTION_CATEGORY, USER_OPTION_NAME, this.#options.id, this.#collapsed ? 'Y' : 'N');
		}
	}

	class CardHint {
		#options;
		#container = null;
		constructor(options) {
			this.#options = options;
		}
		getLayout() {
			if (this.#container) {
				return this.#container;
			}
			this.#container = main_core.Tag.render`
			<div
				class="biconnector-settings-card-hint"
				data-testid="biconnector-settings-card-hint"
			>
				<span class="biconnector-settings-card-hint__text">
					${main_core.Text.encode(this.#options.text)}
				</span>
			</div>
		`;
			if (this.#options.link) {
				const helpCode = this.#options.link.helpCode;
				const link = main_core.Tag.render`
				<a
					href="#"
					class="biconnector-settings-card-hint__link"
					data-testid="biconnector-settings-card-hint-link"
					data-help-code="${main_core.Text.encode(helpCode)}"
				>
					${main_core.Text.encode(this.#options.link.text)}
				</a>
			`;
				main_core.Event.bind(link, 'click', e => {
					e.preventDefault();
					top?.BX?.Helper?.show(`redirect=detail&code=${helpCode}`);
				});
				const textNode = this.#container.querySelector('.biconnector-settings-card-hint__text');
				if (textNode) {
					textNode.append(' ');
					main_core.Dom.append(link, textNode);
				}
			}
			return this.#container;
		}
	}

	class SettingsApi {
		static clearCache() {
			return main_core.ajax.runAction('biconnector.superset.clearCache');
		}
		static changeBiToken(componentName, signedParameters) {
			return main_core.ajax.runComponentAction(componentName, 'changeBiToken', {
				mode: 'class',
				signedParameters
			});
		}
		static getDashboardLanguage(componentName, signedParameters) {
			return main_core.ajax.runComponentAction(componentName, 'getDashboardLanguage', {
				mode: 'class',
				signedParameters
			});
		}
		static getTimeZone(componentName, signedParameters) {
			return main_core.ajax.runComponentAction(componentName, 'getTimeZone', {
				mode: 'class',
				signedParameters
			});
		}
		static savePeriodFilter(componentName, signedParameters, data) {
			return main_core.ajax.runComponentAction(componentName, 'savePeriodFilter', {
				mode: 'class',
				signedParameters,
				data: {
					data
				}
			});
		}
		static saveDatasetTyping(componentName, signedParameters, enabled) {
			return main_core.ajax.runComponentAction(componentName, 'saveDatasetTyping', {
				mode: 'class',
				signedParameters,
				data: {
					newTypingValue: enabled ? 'Y' : 'N'
				}
			});
		}
	}

	const RANGE_VALUE = 'range';
	const SAVE_DEBOUNCE_MS = 500;
	const LISTBOX_ID = 'biconnector-settings-period-listbox';
	const START_INPUT_ID = 'biconnector-settings-period-date-from-input';
	const END_INPUT_ID = 'biconnector-settings-period-date-to-input';
	const START_ERROR_ID = 'biconnector-settings-period-date-from-error';
	const END_ERROR_ID = 'biconnector-settings-period-date-to-error';
	class PeriodFilterCard {
		#card;
		#data;
		#componentName;
		#signedParameters;
		#fieldElement = null;
		#fieldValueElement = null;
		#selectElement = null;
		#menu = null;
		#rangeBlock = null;
		#startInput = null;
		#endInput = null;
		#startError = null;
		#endError = null;
		#calendarInput = null;
		#savedStart;
		#savedEnd;
		#contentContainer = null;
		#currentPeriod;
		#datePicker = null;
		#saveTimerId = null;
		#focusLeaveTarget = null;
		constructor(data, componentName, signedParameters, options = {}) {
			this.#data = data;
			this.#currentPeriod = data.currentPeriod;
			this.#savedStart = data.dateStart;
			this.#savedEnd = data.dateEnd;
			this.#componentName = componentName;
			this.#signedParameters = signedParameters;
			this.#card = new CollapsibleCard({
				id: 'period-filter',
				title: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_TITLE') ?? '',
				iconClass: '--o-calendar-with-slots',
				collapsed: options.collapsed
			});
		}
		getLayout() {
			const layout = this.#card.getLayout();
			this.#contentContainer = this.#card.getContentContainer();
			const hint = new CardHint({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_HINT_MSGVER_1') ?? '',
				link: {
					text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LINK_MORE') ?? '',
					helpCode: '20337242'
				}
			});
			main_core.Dom.append(hint.getLayout(), this.#contentContainer);
			this.#buildSelect();
			this.#buildRangeFields();
			return layout;
		}
		#buildSelect() {
			this.#fieldValueElement = main_core.Tag.render`
			<span
				class="biconnector-settings-period__select-text"
				data-testid="biconnector-settings-period-value"
			></span>
		`;
			this.#updateFieldLabel();
			const control = main_core.Tag.render`
			<div
				class="biconnector-settings-period__select"
				tabindex="0"
				role="combobox"
				aria-haspopup="listbox"
				aria-expanded="false"
				aria-labelledby="${this.#card.getTitleId()}"
			>
				${this.#fieldValueElement}
			</div>
		`;
			this.#selectElement = control;
			this.#fieldElement = main_core.Tag.render`
			<div
				class="biconnector-settings-period__select-wrapper"
				data-testid="biconnector-settings-period-field"
			>
				${control}
				<div
					class="ui-icon-set --chevron-down-s biconnector-settings-period__select-arrow"
					aria-hidden="true"
				></div>
			</div>
		`;
			main_core.Event.bind(this.#fieldElement, 'click', () => {
				this.#toggleMenu();
			});
			main_core.Event.bind(control, 'keydown', event => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					this.#toggleMenu();
				} else if (event.key === 'ArrowDown') {
					event.preventDefault();
					this.#openMenuOrFocusList();
				}
			});
			main_core.Dom.append(this.#fieldElement, this.#contentContainer);
		}
		#updateFieldLabel() {
			if (!this.#fieldValueElement) {
				return;
			}
			const current = this.#data.items.find(item => item.value === this.#currentPeriod);
			if (!current) {
				this.#fieldValueElement.textContent = '';
				return;
			}
			if (current.isHtml) {
				this.#fieldValueElement.innerHTML = current.name;
			} else {
				this.#fieldValueElement.textContent = current.name;
			}
		}
		#toggleMenu() {
			if (this.#menu && this.#menu.getPopupWindow().isShown()) {
				this.#menu.close();
				return;
			}
			this.#openMenu();
		}
		#isMenuShown() {
			return Boolean(this.#menu?.getPopupWindow().isShown());
		}
		#openMenuOrFocusList() {
			if (this.#isMenuShown()) {
				this.#menu.getNavigation().focusFirst();
				return;
			}
			this.#openMenu();
		}
		#openMenu() {
			if (this.#menu) {
				this.#menu.destroy();
				this.#menu = null;
			}
			const items = this.#data.items.map(item => {
				const itemOptions = {
					attrs: {
						'data-testid': 'biconnector-settings-period-menu-item',
						'data-period-value': item.value
					},
					className: item.value === this.#currentPeriod ? 'menu-popup-no-icon biconnector-settings-period__menu-item --selected' : 'menu-popup-no-icon biconnector-settings-period__menu-item',
					onclick: () => {
						this.#selectPeriod(item.value);
						this.#menu?.close();
						return {};
					}
				};
				if (item.isHtml) {
					itemOptions.html = item.name;
				} else {
					itemOptions.text = item.name;
				}
				return itemOptions;
			});
			const menu = main_popup.MenuManager.create({
				id: `biconnector-settings-period-menu-${this.#componentName}`,
				bindElement: this.#fieldElement,
				items,
				minWidth: this.#fieldElement ? this.#fieldElement.offsetWidth : 0,
				closeByEsc: true,
				angle: false,
				cacheable: false,
				navigationOptions: {
					initialFocusPosition: 'first'
				},
				events: {
					onPopupShow: () => {
						this.#markMenuAsListbox(menu);
					},
					onPopupClose: () => {
						this.#handleMenuClose(menu);
					}
				}
			});
			menu.subscribe('Item:onFocus', event => {
				const node = event.getData().item.getContainer();
				if (node.ownerDocument.activeElement !== node) {
					node.focus({
						preventScroll: true
					});
				}
			});
			this.#menu = menu;
			menu.show();
		}
		#markMenuAsListbox(menu) {
			const listbox = menu.getPopupWindow().getPopupContainer();
			main_core.Dom.attr(listbox, {
				role: 'listbox',
				id: LISTBOX_ID,
				'aria-labelledby': this.#card.getTitleId()
			});
			listbox.removeAttribute('aria-modal');
			menu.getMenuItems().forEach(item => {
				const node = item.getLayout().item;
				main_core.Dom.attr(node, {
					role: 'option',
					'aria-selected': node.dataset.periodValue === this.#currentPeriod ? 'true' : 'false'
				});
			});
			if (this.#selectElement) {
				main_core.Dom.attr(this.#selectElement, {
					'aria-expanded': 'true',
					'aria-controls': LISTBOX_ID
				});
			}
		}
		#handleMenuClose(menu) {
			const select = this.#selectElement;
			if (!select) {
				return;
			}
			main_core.Dom.attr(select, 'aria-expanded', 'false');
			select.removeAttribute('aria-controls');
			const active = select.ownerDocument.activeElement;
			const focusLost = !active || active === select.ownerDocument.body;
			if (focusLost || menu.getPopupWindow().getPopupContainer().contains(active)) {
				select.focus({
					preventScroll: true
				});
			}
		}
		#selectPeriod(value) {
			if (value === this.#currentPeriod) {
				return;
			}
			this.#currentPeriod = value;
			this.#updateFieldLabel();
			this.#toggleRange();
			this.#scheduleSave();
		}
		#buildRangeFields() {
			this.#startInput = main_core.Tag.render`
			<input
				type="text"
				id="${START_INPUT_ID}"
				class="biconnector-settings-period__date-input"
				data-testid="biconnector-settings-period-date-from"
				value="${main_core.Text.encode(this.#data.dateStart)}"
			>
		`;
			this.#endInput = main_core.Tag.render`
			<input
				type="text"
				id="${END_INPUT_ID}"
				class="biconnector-settings-period__date-input"
				data-testid="biconnector-settings-period-date-to"
				value="${main_core.Text.encode(this.#data.dateEnd)}"
			>
		`;
			const initialDates = [];
			if (this.#data.dateStart) {
				initialDates.push(this.#data.dateStart);
			}
			if (this.#data.dateEnd) {
				initialDates.push(this.#data.dateEnd);
			}
			this.#datePicker = new ui_datePicker.DatePicker({
				targetNode: this.#startInput,
				selectionMode: 'range',
				rangeStartInput: this.#startInput,
				rangeEndInput: this.#endInput,
				selectedDates: initialDates,
				events: {
					onShow: () => {
						this.#bindCalendarEscape();
					},
					onHide: () => {
						this.#handleCalendarHide();
					}
				}
			});
			this.#bindDateInputs();
			this.#datePicker.subscribe(ui_datePicker.DatePickerEvent.BEFORE_DAY_SELECT, event => {
				const picker = this.#datePicker;
				if (!picker) {
					return;
				}
				if (picker.getSelectedDates().length === 2) {
					event.preventDefault();
					picker.deselectAll();
					picker.selectRange(event.getData().date);
				}
			});
			this.#datePicker.subscribe(ui_datePicker.DatePickerEvent.SELECT_CHANGE, () => {
				if (this.#datePicker.getSelectedDates().length === 2) {
					this.#clearDateErrors();
					this.#rememberSavedDates();
					this.#datePicker.hide();
					this.#scheduleSave();
				}
			});
			const startError = main_core.Tag.render`<visually-hidden id="${START_ERROR_ID}"></visually-hidden>`;
			const endError = main_core.Tag.render`<visually-hidden id="${END_ERROR_ID}"></visually-hidden>`;
			this.#startError = startError;
			this.#endError = endError;
			const startField = this.#renderRangeField('BICONNECTOR_SETTINGS_PANEL_PERIOD_FROM', this.#startInput, startError);
			const endField = this.#renderRangeField('BICONNECTOR_SETTINGS_PANEL_PERIOD_TO', this.#endInput, endError);
			this.#rangeBlock = main_core.Tag.render`
			<div
				class="biconnector-settings-period__range"
				data-testid="biconnector-settings-period-range"
			>
				${startField}
				<div class="biconnector-settings-period__range-divider"></div>
				${endField}
			</div>
		`;
			this.#keepFocusLeavingDates(this.#rangeBlock);
			main_core.Dom.append(this.#rangeBlock, this.#contentContainer);
			this.#toggleRange();
		}
		#keepFocusLeavingDates(root) {
			main_core.Event.bind(root, 'focusout', event => {
				this.#rememberFocusLeaveTarget(event.relatedTarget);
			}, {
				capture: true
			});
			main_core.Event.bind(root, ui_a11y.RESTORE_FOCUS_EVENT, event => {
				if (this.#focusLeaveTarget !== null) {
					event.preventDefault();
				}
			});
		}
		#rememberFocusLeaveTarget(target) {
			const picker = this.#datePicker;
			if (!main_core.Type.isElementNode(target) || !picker?.isOpen() || picker.getPopup().getPopupContainer().contains(target)) {
				return;
			}
			this.#focusLeaveTarget = target;
			window.setTimeout(() => {
				this.#focusLeaveTarget = null;
			}, 0);
		}
		#renderRangeField(labelCode, input, errorNode) {
			return main_core.Tag.render`
			<div class="biconnector-settings-period__range-field">
				<label class="biconnector-settings-period__range-label" for="${input.id}">
					${main_core.Loc.getMessage(labelCode) ?? ''}
				</label>
				<div class="biconnector-settings-period__date-wrapper">
					<div
						class="ui-icon-set --o-calendar-empty biconnector-settings-period__date-icon"
						aria-hidden="true"
					></div>
					${input}
				</div>
				${errorNode}
			</div>
		`;
		}
		#bindDateInputs() {
			[this.#startInput, this.#endInput].forEach(input => {
				main_core.Event.bind(input, 'click', () => {
					this.#calendarInput = input;
					this.#datePicker.setTargetNode(input);
					this.#datePicker.show();
				});
				main_core.Event.bind(input, 'keydown', event => {
					this.#handleDateKeyDown(event, input);
				});
				main_core.Event.bind(input, 'change', () => {
					this.#handleDateChange(input);
				});
				main_core.Event.bind(input, 'input', () => {
					this.#clearDateError(input);
				});
			});
		}
		#handleDateKeyDown(event, input) {
			if (event.key === 'Escape' && this.#datePicker?.isOpen()) {
				event.stopPropagation();
				return;
			}
			if (event.key === 'Enter' || event.key === 'ArrowDown' && event.altKey) {
				event.preventDefault();
				this.#openCalendar(input);
			}
		}
		#openCalendar(input) {
			const picker = this.#datePicker;
			this.#calendarInput = input;
			picker.setTargetNode(input);
			picker.show();
			picker.focus();
			const selected = input === this.#startInput ? picker.getRangeStart() : picker.getRangeEnd();
			picker.setFocusDate(selected ?? picker.getInitialFocusDate(), {
				inputModality: 'keyboard'
			});
		}
		#bindCalendarEscape() {
			const container = this.#datePicker.getPopup().getPopupContainer();
			if (container.dataset.periodEscapeBound === 'Y') {
				return;
			}
			container.dataset.periodEscapeBound = 'Y';
			main_core.Event.bind(container, 'keydown', event => {
				if (event.key === 'Escape' && this.#datePicker?.isOpen()) {
					event.stopPropagation();
				}
			});
		}
		#handleCalendarHide() {
			const input = this.#calendarInput;
			if (!input || this.#focusLeaveTarget !== null) {
				return;
			}
			const doc = input.ownerDocument;
			const active = doc.activeElement;
			const otherInput = input === this.#startInput ? this.#endInput : this.#startInput;
			const focusLost = !active || active === doc.body || active === otherInput || this.#datePicker.getPopup().getPopupContainer().contains(active);
			if (focusLost) {
				input.focus({
					preventScroll: true
				});
				this.#focusLeaveTarget = null;
			}
		}
		#handleDateChange(input) {
			const picker = this.#datePicker;
			const start = picker.createDate(this.#startInput.value.trim());
			const end = picker.createDate(this.#endInput.value.trim());
			if (start !== null && end !== null && start.getTime() <= end.getTime()) {
				picker.selectRange(start, end, {
					emitEvents: false
				});
				if (picker.getRangeStart()?.getTime() === start.getTime() && picker.getRangeEnd()?.getTime() === end.getTime()) {
					picker.updateInputFields();
					this.#clearDateErrors();
					this.#rememberSavedDates();
					this.#scheduleSave();
					return;
				}
			}
			this.#rejectDate(input);
		}
		#rejectDate(input) {
			const isStart = input === this.#startInput;
			const field = isStart ? this.#startInput : this.#endInput;
			const errorNode = isStart ? this.#startError : this.#endError;
			const message = main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_DATE_INVALID_ARIA') ?? '';
			field.value = isStart ? this.#savedStart : this.#savedEnd;
			this.#restoreSavedSelection();
			errorNode.textContent = message;
			main_core.Dom.attr(field, {
				'aria-invalid': 'true',
				'aria-describedby': errorNode.id
			});
			ui_a11y.LiveAnnouncer.announce(message);
		}
		#restoreSavedSelection() {
			const picker = this.#datePicker;
			const start = this.#savedStart ? picker.createDate(this.#savedStart) : null;
			const end = this.#savedEnd ? picker.createDate(this.#savedEnd) : null;
			const options = {
				emitEvents: false,
				updateInputs: false
			};
			if (start === null) {
				picker.deselectAll(options);
				return;
			}
			picker.selectRange(start, end, options);
		}
		#clearDateErrors() {
			this.#clearDateError(this.#startInput);
			this.#clearDateError(this.#endInput);
		}
		#clearDateError(input) {
			if (!input) {
				return;
			}
			input.removeAttribute('aria-invalid');
			input.removeAttribute('aria-describedby');
			main_core.Dom.clean(input === this.#startInput ? this.#startError : this.#endError);
		}
		#rememberSavedDates() {
			this.#savedStart = this.#startInput?.value ?? '';
			this.#savedEnd = this.#endInput?.value ?? '';
		}
		#toggleRange() {
			if (!this.#rangeBlock) {
				return;
			}
			if (this.#currentPeriod === RANGE_VALUE) {
				main_core.Dom.removeClass(this.#rangeBlock, '--hidden');
			} else {
				main_core.Dom.addClass(this.#rangeBlock, '--hidden');
			}
		}
		#scheduleSave() {
			if (this.#saveTimerId !== null) {
				window.clearTimeout(this.#saveTimerId);
			}
			this.#saveTimerId = window.setTimeout(() => {
				this.#saveTimerId = null;
				void this.#save();
			}, SAVE_DEBOUNCE_MS);
		}
		async #save() {
			const data = {
				FILTER_PERIOD: this.#currentPeriod
			};
			if (this.#currentPeriod === RANGE_VALUE) {
				const startFieldName = this.#data.dateStartFieldName ?? 'DATE_FILTER_START';
				const endFieldName = this.#data.dateEndFieldName ?? 'DATE_FILTER_END';
				data[startFieldName] = this.#startInput?.value ?? '';
				data[endFieldName] = this.#endInput?.value ?? '';
			}
			try {
				await SettingsApi.savePeriodFilter(this.#componentName, this.#signedParameters, data);
				BX.UI?.SidePanel?.Wrapper?.reloadGridOnParentPage?.();
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_PERIOD_SAVED'),
					autoHideDelay: 2000
				});
			} catch {
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_SAVE_ERROR'),
					autoHideDelay: 2000
				});
			}
		}
	}

	class LanguageTimezoneCard {
		#card;
		#data;
		#componentName;
		#signedParameters;
		#languageValue = null;
		#timezoneValue = null;
		#settingsButton = null;
		constructor(data, componentName, signedParameters, options = {}) {
			this.#data = data;
			this.#componentName = componentName;
			this.#signedParameters = signedParameters;
			this.#card = new CollapsibleCard({
				id: 'language-timezone',
				title: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LANG_TZ_TITLE') ?? '',
				iconClass: '--o-earth',
				collapsed: options.collapsed
			});
		}
		getLayout() {
			const layout = this.#card.getLayout();
			const content = this.#card.getContentContainer();
			const hint = new CardHint({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LANG_TZ_HINT') ?? ''
			});
			main_core.Dom.append(hint.getLayout(), content);
			this.#languageValue = main_core.Tag.render`
			<span class="biconnector-settings-lang-tz__value">${this.#data.currentLanguage}</span>
		`;
			this.#timezoneValue = main_core.Tag.render`
			<span class="biconnector-settings-lang-tz__value">${this.#data.currentTimeZone}</span>
		`;
			const infoBlock = main_core.Tag.render`
			<div class="biconnector-settings-lang-tz__info">
				<div class="biconnector-settings-lang-tz__row">
					<span class="biconnector-settings-lang-tz__label">
						${main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LANG_TZ_LANGUAGE') ?? ''}
					</span>
					${this.#languageValue}
				</div>
				<div class="biconnector-settings-lang-tz__row">
					<span class="biconnector-settings-lang-tz__label">
						${main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LANG_TZ_TIMEZONE') ?? ''}
					</span>
					${this.#timezoneValue}
				</div>
			</div>
		`;
			main_core.Dom.append(infoBlock, content);
			this.#settingsButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LANG_TZ_BUTTON') ?? '',
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2,
				size: ui_buttons.ButtonSize.SMALL,
				icon: 'o-settings',
				onclick: () => {
					this.#openSettings();
				}
			});
			const buttonContainer = main_core.Tag.render`
			<div class="biconnector-settings-card__action-row"></div>
		`;
			this.#settingsButton.renderTo(buttonContainer);
			main_core.Dom.append(buttonContainer, content);
			return layout;
		}
		#openSettings() {
			this.#suppressIntranetReloadAfterClose();
			top.BX.SidePanel.Instance.open(this.#data.settingsUrl, {
				cacheable: false,
				width: 1034,
				events: {
					onCloseComplete: () => {
						this.#focusSettingsButton();
						void this.#refreshData();
					}
				}
			});
		}
		#focusSettingsButton() {
			const node = this.#settingsButton?.getContainer();
			if (!node) {
				return;
			}
			node.focus({
				preventScroll: true
			});
			setTimeout(() => {
				if (node.ownerDocument.activeElement !== node) {
					node.focus({
						preventScroll: true
					});
				}
			}, 0);
		}
		#suppressIntranetReloadAfterClose() {
			const hostBX = top?.BX;
			const HostEmitter = hostBX?.Event?.EventEmitter;
			if (!HostEmitter) {
				return;
			}
			HostEmitter.subscribeOnce(HostEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onLoad', baseEvent => {
				const slider = baseEvent.getTarget();
				const innerBX = slider?.getWindow?.()?.BX;
				const InnerEmitter = innerBX?.Event?.EventEmitter;
				if (!InnerEmitter) {
					return;
				}
				InnerEmitter.subscribeOnce(InnerEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onSuccessSave', innerEvent => {
					const extraSettings = innerEvent.getData();
					if (main_core.Type.isObjectLike(extraSettings)) {
						extraSettings.reloadAfterClose = false;
					}
				});
			});
		}
		async #refreshData() {
			try {
				const [langResponse, tzResponse] = await Promise.all([SettingsApi.getDashboardLanguage(this.#componentName, this.#signedParameters), SettingsApi.getTimeZone(this.#componentName, this.#signedParameters)]);
				const previous = [this.#languageValue?.textContent, this.#timezoneValue?.textContent];
				const language = langResponse.data?.currentLanguage;
				if (main_core.Type.isStringFilled(language) && this.#languageValue) {
					this.#languageValue.textContent = language;
				}
				const timeZone = tzResponse.data?.currentTimeZone;
				if (main_core.Type.isStringFilled(timeZone) && this.#timezoneValue) {
					this.#timezoneValue.textContent = timeZone;
				}
				const current = [this.#languageValue?.textContent, this.#timezoneValue?.textContent];
				if (current[0] !== previous[0] || current[1] !== previous[1]) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LANG_TZ_CHANGED_ARIA', {
						'#LANGUAGE#': current[0] ?? '',
						'#TIMEZONE#': current[1] ?? ''
					}) ?? '', 'polite');
				}
			} catch {
			}
		}
	}

	const DESCRIPTION_ID = 'biconnector-settings-clear-cache-time-left';
	class ClearCacheCard {
		#card;
		#button = null;
		#state;
		#timeout;
		#minutesLeft = 0;
		#description = null;
		#hint = null;
		constructor(data, options = {}) {
			this.#state = data.canClearCache ? 'ready' : 'waiting-cache';
			this.#timeout = data.clearCacheTimeout ?? 0;
			this.#card = new CollapsibleCard({
				id: 'clear-cache',
				title: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_TITLE') ?? '',
				iconClass: '--o-refresh',
				collapsed: options.collapsed
			});
		}
		getLayout() {
			const layout = this.#card.getLayout();
			const content = this.#card.getContentContainer();
			const hint = new CardHint({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_HINT') ?? '',
				link: {
					text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LINK_MORE') ?? '',
					helpCode: '21000502'
				}
			});
			main_core.Dom.append(hint.getLayout(), content);
			this.#button = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_BUTTON') ?? '',
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2,
				size: ui_buttons.ButtonSize.SMALL,
				icon: 'o-refresh',
				dataset: {
					testid: 'biconnector-settings-clear-cache-btn'
				},
				onclick: () => {
					void this.#clearCache();
				}
			});
			const description = main_core.Tag.render`<visually-hidden id="${DESCRIPTION_ID}"></visually-hidden>`;
			this.#description = description;
			const buttonContainer = main_core.Tag.render`
			<div class="biconnector-settings-card__action-row"></div>
		`;
			this.#button.renderTo(buttonContainer);
			main_core.Dom.append(description, buttonContainer);
			main_core.Dom.append(buttonContainer, content);
			this.#setState(this.#state);
			if (this.#state === 'waiting-cache') {
				this.#initCountdown();
			}
			this.#initButtonHint();
			return layout;
		}
		#setState(state) {
			this.#state = state;
			if (!this.#button) {
				return;
			}
			const node = this.#button.getContainer();
			this.#setButtonSpinning(state === 'running');
			if (state !== 'waiting-cache') {
				this.#minutesLeft = 0;
				if (this.#description) {
					this.#description.textContent = '';
				}
			}
			if (state === 'ready') {
				this.#button.setState(null);
				main_core.Dom.attr(node, {
					'aria-disabled': null,
					'aria-describedby': null,
					'aria-busy': null
				});
				this.#hideHint();
				return;
			}
			if (state === 'running') {
				main_core.Dom.attr(node, {
					'aria-disabled': 'true',
					'aria-busy': 'true',
					'aria-describedby': null
				});
				return;
			}
			this.#button.setState(ui_buttons.ButtonState.DISABLED);
			main_core.Dom.attr(node, {
				'aria-disabled': 'true',
				'aria-busy': null
			});
			this.#updateMinutes();
		}
		#updateMinutes() {
			const minutes = this.#timeout > 0 ? Math.ceil(this.#timeout / 60) : 0;
			if (minutes === this.#minutesLeft || !this.#button || !this.#description) {
				return;
			}
			this.#minutesLeft = minutes;
			const node = this.#button.getContainer();
			if (minutes > 0 && this.#state === 'waiting-cache') {
				this.#description.textContent = this.#getMinutesText(minutes);
				main_core.Dom.attr(node, 'aria-describedby', DESCRIPTION_ID);
			} else {
				this.#description.textContent = '';
				main_core.Dom.attr(node, 'aria-describedby', null);
			}
		}
		#getMinutesText(minutes) {
			return main_core.Loc.getMessagePlural('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_HINT_TIME_LEFT', minutes, {
				'#COUNT#': String(minutes)
			}) ?? '';
		}
		#initButtonHint() {
			if (!this.#button) {
				return;
			}
			const node = this.#button.getContainer();
			node.setAttribute('data-hint-no-icon', '');
			this.#hint = biconnector_focusHint.FocusHint.bind(node, {
				popupParameters: {
					offsetLeft: -60,
					angle: {
						offset: 160
					}
				},
				getText: () => this.#getMinutesText(Math.ceil(this.#timeout / 60)),
				canShow: () => this.#canShowHint()
			});
			main_core.Event.bind(node, 'mouseenter', () => {
				if (this.#canShowHint()) {
					this.#hint?.show(node);
				}
			});
			main_core.Event.bind(node, 'mouseleave', () => this.#hideHint());
		}
		#canShowHint() {
			return this.#state === 'waiting-cache' && this.#timeout > 0;
		}
		#hideHint() {
			this.#hint?.hide();
		}
		async #clearCache() {
			if (this.#state !== 'ready' || !this.#button) {
				return;
			}
			this.#setState('running');
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_PROGRESS_ARIA') ?? '');
			try {
				const response = await SettingsApi.clearCache();
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_SUCCESS'),
					autoHideDelay: 2000
				});
				this.#timeout = response.data.timeoutToNextClearCache;
				this.#setState('waiting-cache');
				this.#initCountdown();
				if (this.#minutesLeft > 0) {
					ui_a11y.LiveAnnouncer.announce(this.#getMinutesText(this.#minutesLeft));
				}
			} catch (response) {
				this.#setState('ready');
				BX.UI.Notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_CLEAR_CACHE_ERROR'))
				});
			}
		}
		#setButtonSpinning(spinning) {
			if (!this.#button) {
				return;
			}
			const icon = this.#button.getContainer().querySelector('.ui-icon-set');
			if (icon) {
				main_core.Dom.toggleClass(icon, 'biconnector-settings-card__icon--spinning', spinning);
			}
		}
		#initCountdown() {
			if (this.#timeout <= 0) {
				return;
			}
			new ui_countdown.Countdown({
				seconds: this.#timeout,
				onTimerEnd: () => {
					this.#timeout = 0;
					this.#setState('ready');
				},
				onTimerUpdate: data => {
					this.#timeout = data.seconds;
					this.#updateMinutes();
				}
			});
		}
	}

	const LABEL_ID = 'biconnector-settings-dataset-typing-label';
	class DatasetTypingCard {
		#card;
		#data;
		#enabled;
		#componentName;
		#signedParameters;
		#switcher = null;
		constructor(data, componentName, signedParameters, options = {}) {
			this.#data = data;
			this.#enabled = data.enabled;
			this.#componentName = componentName;
			this.#signedParameters = signedParameters;
			this.#card = new CollapsibleCard({
				id: 'dataset-typing',
				title: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_DATASET_TYPING_TITLE') ?? '',
				iconClass: '--o-database',
				collapsed: options.collapsed
			});
		}
		getLayout() {
			const layout = this.#card.getLayout();
			const content = this.#card.getContentContainer();
			const hint = new CardHint({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_DATASET_TYPING_HINT') ?? ''
			});
			main_core.Dom.append(hint.getLayout(), content);
			const switcherNode = main_core.Tag.render`
			<div
				class="biconnector-settings-card__switcher-control"
				data-testid="biconnector-settings-dataset-typing-switcher"
			></div>
		`;
			this.#switcher = new ui_switcher.Switcher({
				node: switcherNode,
				size: ui_switcher.SwitcherSize.large,
				useAirDesign: true,
				checked: this.#enabled,
				disabled: this.#data.locked,
				accessible: true,
				ariaLabelledBy: LABEL_ID,
				handlers: {
					toggled: () => {
						if (this.#data.locked) {
							return;
						}
						this.#enabled = !this.#enabled;
						void this.#save();
					}
				}
			});
			const optionRow = main_core.Tag.render`
			<div class="biconnector-settings-card__option-row">
				${switcherNode}
				<span class="biconnector-settings-card__option-label" id="${LABEL_ID}">
					${main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_DATASET_TYPING_TOGGLE') ?? ''}
				</span>
			</div>
		`;
			main_core.Dom.append(optionRow, content);
			return layout;
		}
		async #save() {
			try {
				await SettingsApi.saveDatasetTyping(this.#componentName, this.#signedParameters, this.#enabled);
			} catch (response) {
				BX.UI.Notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_SAVE_ERROR'))
				});
				this.#enabled = !this.#enabled;
				this.#switcher?.check(this.#enabled, false);
			}
		}
	}

	class EncryptionKeyCard {
		#card;
		#key;
		#componentName;
		#signedParameters;
		#keyField = null;
		#refreshButton = null;
		constructor(data, componentName, signedParameters, options = {}) {
			this.#key = data.key;
			this.#componentName = componentName;
			this.#signedParameters = signedParameters;
			this.#card = new CollapsibleCard({
				id: 'encryption-key',
				title: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_TITLE') ?? '',
				iconClass: '--o-key',
				collapsed: options.collapsed
			});
		}
		getLayout() {
			const layout = this.#card.getLayout();
			const content = this.#card.getContentContainer();
			const hint = new CardHint({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_HINT') ?? '',
				link: {
					text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_LINK_MORE') ?? '',
					helpCode: '20337242'
				}
			});
			main_core.Dom.append(hint.getLayout(), content);
			this.#keyField = new ui_system_input.PasswordInput({
				value: this.#key,
				copyable: true,
				stretched: true,
				ariaLabel: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_TITLE') ?? '',
				onCopy: event => {
					if (this.#key === '') {
						return;
					}
					const button = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
					const activeElement = document.activeElement;
					if (button?.isConnected && (activeElement === null || activeElement === document.body)) {
						button.focus({
							preventScroll: true
						});
					}
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_COPIED_ARIA') ?? '', 'polite', {
						preserveDuplicates: true
					});
				}
			});
			const fieldElement = this.#keyField.render();
			main_core.Dom.addClass(fieldElement, 'biconnector-settings-key__field');
			this.#lockInput(fieldElement);
			main_core.Dom.append(fieldElement, content);
			this.#refreshButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_REFRESH') ?? '',
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2,
				size: ui_buttons.ButtonSize.SMALL,
				icon: 'o-refresh',
				onclick: () => {
					void this.#refreshKey();
				}
			});
			const buttonsRow = main_core.Tag.render`
			<div class="biconnector-settings-card__action-row"></div>
		`;
			this.#refreshButton.renderTo(buttonsRow);
			main_core.Dom.append(buttonsRow, content);
			return layout;
		}
		#lockInput(fieldElement) {
			const input = fieldElement.querySelector('input');
			if (input) {
				input.readOnly = true;
			}
		}
		async #refreshKey() {
			this.#setRefreshSpinning(true);
			try {
				const response = await SettingsApi.changeBiToken(this.#componentName, this.#signedParameters);
				const newKey = response.data;
				if (!newKey) {
					BX.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_REFRESH_ERROR'),
						autoHideDelay: 2000
					});
					return;
				}
				this.#key = newKey;
				this.#keyField?.setValue(newKey);
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_REFRESHED'),
					autoHideDelay: 2000
				});
			} catch {
				BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('BICONNECTOR_SETTINGS_PANEL_KEY_REFRESH_ERROR'),
					autoHideDelay: 2000
				});
			} finally {
				this.#setRefreshSpinning(false);
			}
		}
		#setRefreshSpinning(spinning) {
			if (!this.#refreshButton) {
				return;
			}
			const icon = this.#refreshButton.getContainer().querySelector('.ui-icon-set');
			if (icon) {
				main_core.Dom.toggleClass(icon, 'biconnector-settings-card__icon--spinning', spinning);
			}
		}
	}

	class SettingsPanel {
		#container;
		#cards;
		constructor(options) {
			this.#container = options.container;
			this.#cards = options.cards;
		}
		render() {
			const list = main_core.Tag.render`
			<div
				class="biconnector-settings-panel__card-list"
				data-testid="biconnector-settings-panel"
			></div>
		`;
			for (const card of this.#cards) {
				main_core.Dom.append(card.getLayout(), list);
			}
			main_core.Dom.append(list, this.#container);
			this.#installChromiumScrollFreezeWorkaround();
		}
		#installChromiumScrollFreezeWorkaround() {
			const topBX = top?.BX;
			const TopEmitter = topBX?.Event?.EventEmitter;
			if (!TopEmitter) {
				return;
			}
			TopEmitter.subscribe(TopEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onCloseComplete', () => {
				const body = document.body;
				if (!body) {
					return;
				}
				main_core.Dom.style(body, 'overflow', 'hidden');
				void body.offsetHeight;
				main_core.Dom.style(body, 'overflow', null);
				window.dispatchEvent(new Event('resize'));
			});
		}
	}

	exports.CardHint = CardHint;
	exports.ClearCacheCard = ClearCacheCard;
	exports.CollapsibleCard = CollapsibleCard;
	exports.DatasetTypingCard = DatasetTypingCard;
	exports.EncryptionKeyCard = EncryptionKeyCard;
	exports.LanguageTimezoneCard = LanguageTimezoneCard;
	exports.PeriodFilterCard = PeriodFilterCard;
	exports.SettingsApi = SettingsApi;
	exports.SettingsPanel = SettingsPanel;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX, window, BX.UI.Notification, BX.Main, BX.UI.Accessibility, BX.UI.DatePicker, BX.UI, BX.UI, BX.BIConnector, BX.BIConnector, BX.UI, BX.UI.System.Input);
//# sourceMappingURL=settings-panel.bundle.js.map
