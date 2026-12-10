/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_date, main_popup, ui_a11y, ui_system_dialog, ui_system_input, ui_buttons, ui_datePicker, ui_notification, biconnector_apacheSupersetAnalytics, biconnector_errorMessage) {
	'use strict';

	const DISABLED_BY_ADMIN_COMMAND = 'shareDisabledByAdmin';
	/**
	 * Calls back when a controller switches off the current user's link to the dashboard.
	 * Returns the unsubscribe function.
	 */
	function subscribeToAdminDisable(dashboardId, callback) {
		const handler = event => {
			const [command, params] = event.getData() ?? [];
			if (command !== DISABLED_BY_ADMIN_COMMAND || Number(params?.dashboardId) !== dashboardId) {
				return;
			}
			callback({
				isBanned: params.isBanned === true,
				disabledByAdmin: params.disabledByAdmin ?? null
			});
		};
		main_core_events.EventEmitter.subscribe('onPullEvent-biconnector', handler);
		return () => main_core_events.EventEmitter.unsubscribe('onPullEvent-biconnector', handler);
	}

	const ERROR_SHARE_FORBIDDEN = 'share_forbidden';
	const ERROR_SHARE_DISABLED_BY_ADMIN = 'share_disabled_by_admin';

	// Calendar of the expiry date: a popup of its own outside the dialog, it must stay usable under the dialog trap.
	const DATE_PICKER_CLASS = 'biconnector-share-popup__date-picker';
	const OUTSIDE_EXCEPTION_SELECTORS = [`.${DATE_PICKER_CLASS}`];

	// Where the focus goes when the element that opened the dialog is gone or hidden by the time it closes.
	const FALLBACK_FOCUS_CONTAINERS = ['#workarea-content', '#dashboard'];
	class SharePopup {
		#dialog;
		#announcer = null;
		#dashboardId;
		#isEnabled = false;
		#shareData = null;
		#wasEverActivated = false;
		#isApplyingInitialData = false;
		#toggleInput;
		#descriptionNode;
		#formNode;
		#hintNode;
		#footerNode;
		#adminStatusNode;
		#adminStatusTextNode;
		#enableButton;
		#iconWrapper;
		#iconNode;
		#dateInput;
		#dateInputNode;
		#datePicker;
		#selectedDate = null;
		#focusSelectedDayOnShow = false;
		#passwordInput;
		#passwordInputNode;
		#copyButton;
		#copyState = 'ready';
		#copyReasonIds = {};
		#savedPassword = '';
		#initialDataApplied = false;
		#onCopyLink;
		#embeddedLoader;
		#urlParams;
		#passwordDebounceTimer = null;
		#type = '';
		#analyticsElement = '';
		#dashboardTitle = '';
		#disabledByAdmin = null;
		#isBanned = false;
		#unsubscribeAdminDisable = null;
		#rootNode;
		#titleNode;
		#popupContainer = null;
		#focusTrap = null;
		#returnFocusTarget = null;
		constructor(options = {}) {
			this.#dashboardId = options.dashboardId;
			this.#dashboardTitle = options.dashboardTitle ?? '';
			this.#onCopyLink = options.onCopyLink ?? null;
			this.#embeddedLoader = options.embeddedLoader ?? null;
			this.#urlParams = options.urlParams ?? null;
			this.#shareData = options.initialShareData ?? null;
			this.#disabledByAdmin = this.#shareData?.disabledByAdmin ?? null;
			this.#isBanned = this.#shareData?.isBanned === true;
			this.#type = options.type ?? '';
			this.#analyticsElement = options.analyticsElement ?? '';
		}
		#sendAnalytics(event, extraParams = {}) {
			biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics('share', event, {
				type: this.#type,
				c_element: 'sharing_pop_up',
				...extraParams
			});
		}
		show() {
			this.#returnFocusTarget = this.#getFocusedElement();
			this.#sendAnalytics('open_sharing_pop_up', {
				c_element: this.#analyticsElement,
				status: 'success'
			});
			const content = this.#renderContent();
			if (!this.#initialDataApplied) {
				this.#initialDataApplied = true;
				this.#applyShareData();
			}
			this.#restoreState();
			const hasPlatformTrap = main_popup.Popup.shouldUseFocusTrapByDefault();
			this.#dialog = new ui_system_dialog.Dialog({
				content,
				width: 550,
				hasOverlay: true,
				hasCloseButton: false,
				closeByClickOutside: true,
				closeByEsc: true,
				hasVerticalPadding: false,
				hasHorizontalPadding: false,
				events: {
					onShow: () => this.#handleDialogShow(),
					onAfterShow: () => {
						// A modal window hides the rest of the page from a screen reader, so its live region lives inside it
						this.#announcer = new ui_a11y.LiveAnnouncer({
							container: content
						});
						if (!hasPlatformTrap) {
							this.#activateFocusTrap();
						}
					},
					onHide: () => {
						this.#savedPassword = this.#passwordInput.getValue();
						this.#dialog = null;
						this.#unsubscribeAdminDisable?.();
						this.#unsubscribeAdminDisable = null;
						this.#datePicker.hide();
						this.#focusTrap?.destroy();
						this.#focusTrap = null;
						this.#announcer?.destroy();
						this.#announcer = null;
					},
					onAfterHide: () => this.#returnFocus()
				}
			});
			this.#dialog.show();
			this.#unsubscribeAdminDisable ??= subscribeToAdminDisable(this.#dashboardId, disable => this.#applyAdminDisable(disable));
		}
		#getFocusedElement() {
			const activeElement = document.activeElement;
			if (!main_core.Type.isElementNode(activeElement) || activeElement === document.body) {
				return null;
			}
			return activeElement;
		}
		#handleDialogShow() {
			this.#popupContainer = this.#rootNode.closest('[role="dialog"]');
			main_core.Dom.attr(this.#popupContainer, 'aria-labelledby', this.#titleNode.id);
		}
		#activateFocusTrap() {
			if (!this.#popupContainer) {
				return;
			}
			this.#focusTrap = new ui_a11y.FocusTrap(this.#popupContainer, {
				initialFocus: ['[data-autofocus]', 'container'],
				isolateOutside: true,
				outsideExceptionSelectors: OUTSIDE_EXCEPTION_SELECTORS,
				restoreFocus: false
			});

			// A click on the overlay closes the dialog, so the overlay is kept out of the isolation
			const overlay = document.getElementById(`popup-window-overlay-${this.#popupContainer.id}`);
			if (overlay) {
				main_core.Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
			}
			this.#focusTrap.activate();
		}
		#returnFocus() {
			const container = this.#popupContainer;
			const target = this.#returnFocusTarget;
			this.#popupContainer = null;
			this.#returnFocusTarget = null;
			const activeElement = this.#getFocusedElement();
			const isFocusOutside = activeElement !== null && activeElement !== document.documentElement && !container?.contains(activeElement) && ui_a11y.InteractivityChecker.isVisible(activeElement);
			if (isFocusOutside) {
				return;
			}
			const focusTarget = target && ui_a11y.InteractivityChecker.isFocusable(target) ? target : this.#getFallbackFocusTarget();
			focusTarget?.focus({
				preventScroll: true
			});
		}
		#getFallbackFocusTarget() {
			for (const selector of FALLBACK_FOCUS_CONTAINERS) {
				const node = document.querySelector(selector);
				const first = node ? ui_a11y.FocusNavigator.getFirst(node, {
					tabbableOnly: true
				}) : null;
				if (first) {
					return first;
				}
			}
			return ui_a11y.FocusNavigator.getFirst(document.body, {
				tabbableOnly: true
			});
		}
		#applyShareData() {
			if (!this.#shareData) {
				return;
			}
			if (this.#isShareExpired()) {
				this.#shareData = null;
				return;
			}
			this.#isApplyingInitialData = true;
			this.#isEnabled = this.#shareData.isActive === true;
			// A stored link keeps its password and date, so switching it on again is a plain activation
			this.#wasEverActivated = main_core.Type.isStringFilled(this.#shareData.password);
			if (this.#shareData.password) {
				this.#savedPassword = this.#shareData.password;
			}
			if (this.#shareData.dateExpireTimestamp) {
				this.#selectedDate = new Date(this.#shareData.dateExpireTimestamp * 1000);
			}
			this.#isApplyingInitialData = false;
		}
		#isShareExpired() {
			if (!this.#shareData?.dateExpireTimestamp) {
				return false;
			}
			return this.#shareData.dateExpireTimestamp * 1000 < Date.now();
		}
		#restoreState() {
			this.#isApplyingInitialData = true;
			this.#toggleInput.checked = this.#isEnabled;
			this.#updateState();
			if (this.#savedPassword) {
				this.#passwordInput.setValue(this.#savedPassword);
			}
			if (this.#selectedDate) {
				// The field keeps the text of the popup, the selection event recalculates the copy button
				this.#datePicker.selectDates([this.#selectedDate], {
					updateInputs: false
				});
				this.#dateInput.setValue(this.#formatDate(this.#selectedDate));
			}

			// The restored password comes without an input event
			this.#refreshCopyState();
			this.#isApplyingInitialData = false;
		}
		hide() {
			if (this.#dialog) {
				this.#dialog.hide();
			}
		}
		#renderContent() {
			this.#descriptionNode = main_core.Tag.render`
			<div class="biconnector-share-popup__description">
				${main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_DESC')}
			</div>
		`;
			this.#formNode = main_core.Tag.render`
			<div class="biconnector-share-popup__form biconnector-share-popup__form--hidden">
				${this.#renderDateField()}
				${this.#renderPasswordField()}
			</div>
		`;
			this.#hintNode = main_core.Tag.render`
			<div class="biconnector-share-popup__hint biconnector-share-popup__hint--hidden">
				${main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_FILTER_HINT')}
			</div>
		`;
			this.#iconWrapper = main_core.Tag.render`
			<div
				class="biconnector-share-popup__icon-wrapper biconnector-share-popup__icon-wrapper--disabled"
				aria-hidden="true"
			>
				<div class="biconnector-share-popup__icon biconnector-share-popup__icon--disabled"></div>
			</div>
		`;
			this.#iconNode = this.#iconWrapper.querySelector('.biconnector-share-popup__icon');
			this.#copyButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_LINK'),
				size: ui_buttons.ButtonSize.MEDIUM,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				icon: 'o-link',
				onclick: this.#handleCopyLink.bind(this)
			});
			this.#footerNode = main_core.Tag.render`
			<div class="biconnector-share-popup__footer biconnector-share-popup__footer--hidden">
				${this.#copyButton.render()}
			</div>
		`;
			this.#renderCopyReasons();
			this.#rootNode = main_core.Tag.render`
			<div class="biconnector-share-popup" style="
				--share-popup-icon: url('${this.#getImagePath('link-icon.webp')}');
			">
				${this.#renderHeader()}
				<div class="biconnector-share-popup__card">
					<div class="biconnector-share-popup__toggle-section">
						${this.#renderToggleRow()}
						${this.#renderAdminStatus()}
					</div>
					<div class="biconnector-share-popup__body">
						<div class="biconnector-share-popup__content">
							${this.#descriptionNode}
							${this.#formNode}
						</div>
						${this.#iconWrapper}
					</div>
					${this.#hintNode}
				</div>
				${this.#footerNode}
			</div>
		`;
			return this.#rootNode;
		}
		#renderCopyReasons() {
			const icon = this.#copyButton.getContainer().querySelector('.ui-icon-set');
			if (icon) {
				main_core.Dom.attr(icon, 'aria-hidden', 'true');
			}
			const reasons = {
				unavailable: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_UNAVAILABLE_ARIA'),
				saving: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_SAVING_ARIA')
			};
			this.#copyReasonIds = {};
			Object.entries(reasons).forEach(([state, text]) => {
				const reasonNode = document.createElement('visually-hidden');
				reasonNode.id = `biconnector-share-popup-copy-${state}-${main_core.Text.getRandom()}`;
				// Read only as the description of the button, not on its own in the reading mode
				reasonNode.hidden = true;
				reasonNode.textContent = text;
				main_core.Dom.append(reasonNode, this.#footerNode);
				this.#copyReasonIds[state] = reasonNode.id;
			});
		}

		/**
		 * Unavailable and saving keep the button in the Tab order and its look; the reason is read from its description.
		 */
		#setCopyState(state) {
			this.#copyState = state;
			const states = {
				ready: null,
				unavailable: ui_buttons.ButtonState.DISABLED,
				saving: ui_buttons.ButtonState.WAITING
			};
			this.#copyButton.setState(states[state]);
			const reasonId = this.#copyReasonIds[state] ?? null;
			main_core.Dom.attr(this.#copyButton.getContainer(), {
				'aria-disabled': reasonId ? 'true' : null,
				'aria-describedby': reasonId
			});
		}

		/**
		 * The link is copied once it has a date and a valid password; a save in progress is left to finish.
		 */
		#refreshCopyState(isSaveFinished = false) {
			if (this.#copyState === 'saving' && !isSaveFinished) {
				// The popup opened again during the save draws a new button: it shows the save as well
				this.#setCopyState('saving');
				return;
			}
			const isFilled = this.#selectedDate !== null && this.#validatePassword() === null;
			this.#setCopyState(isFilled ? 'ready' : 'unavailable');
		}
		#lockCopyByDateError() {
			if (this.#copyState !== 'saving') {
				this.#setCopyState('unavailable');
			}
		}
		#renderHeader() {
			const closeBtn = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-share-popup__close"
				aria-label="${main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_CLOSE_ARIA')}"
			>
				<span class="ui-icon-set --cross-l" aria-hidden="true"></span>
			</button>
		`;
			main_core.Event.bind(closeBtn, 'click', () => this.hide());
			this.#titleNode = main_core.Tag.render`
			<div class="biconnector-share-popup__title" id="biconnector-share-popup-title-${main_core.Text.getRandom()}"></div>
		`;
			this.#titleNode.textContent = main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_TITLE').replace('#NAME#', this.#dashboardTitle);
			return main_core.Tag.render`
			<div class="biconnector-share-popup__header">
				${this.#titleNode}
				${closeBtn}
			</div>
		`;
		}
		#renderToggleRow() {
			this.#toggleInput = main_core.Tag.render`
			<input
				type="checkbox"
				role="switch"
				class="biconnector-share-popup__toggle-input"
				data-autofocus
				${this.#isEnabled ? 'checked' : ''}
			>
		`;
			const labelNode = main_core.Tag.render`
			<span
				class="biconnector-share-popup__toggle-label"
				id="biconnector-share-popup-toggle-label-${main_core.Text.getRandom()}"
			>
				${main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PUBLIC_LINK')}
			</span>
		`;
			main_core.Dom.attr(this.#toggleInput, 'aria-labelledby', labelNode.id);
			main_core.Event.bind(this.#toggleInput, 'click', this.#handleToggleClick.bind(this));
			main_core.Event.bind(this.#toggleInput, 'change', this.#handleToggleChange.bind(this));
			return main_core.Tag.render`
			<div class="biconnector-share-popup__toggle-row">
				<label class="biconnector-share-popup__toggle">
					${this.#toggleInput}
					<span class="biconnector-share-popup__toggle-slider"></span>
				</label>
				${labelNode}
			</div>
		`;
		}
		#renderAdminStatus() {
			this.#adminStatusTextNode = main_core.Tag.render`
			<div
				class="biconnector-share-popup__admin-status-text"
				id="biconnector-share-popup-admin-status-${main_core.Text.getRandom()}"
			></div>
		`;
			this.#enableButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ENABLE'),
				size: ui_buttons.ButtonSize.SMALL,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				className: 'biconnector-share-popup__admin-status-enable',
				onclick: () => this.#enableFromAdminStatus()
			});
			this.#adminStatusNode = main_core.Tag.render`
			<div class="biconnector-share-popup__admin-status --hidden">
				${this.#adminStatusTextNode}
				${this.#enableButton.render()}
			</div>
		`;
			return this.#adminStatusNode;
		}
		#getAdminStatusText() {
			if (this.#isBanned) {
				return main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_BANNED');
			}
			if (!this.#disabledByAdmin) {
				return '';
			}
			const {
				name,
				dateTimestamp
			} = this.#disabledByAdmin;
			if (!dateTimestamp) {
				return main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_BY_ADMIN_NO_DATE', {
					'#NAME#': name
				});
			}
			return main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_BY_ADMIN', {
				'#NAME#': name,
				'#DATE#': main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT'), dateTimestamp)
			});
		}
		#enableFromAdminStatus() {
			this.#toggleInput.checked = true;
			this.#handleToggleChange();
		}
		#onShareEnabled() {
			this.#disabledByAdmin = null;
		}
		#applyAdminDisable({
			isBanned,
			disabledByAdmin
		}) {
			if (this.#passwordDebounceTimer) {
				clearTimeout(this.#passwordDebounceTimer);
				this.#passwordDebounceTimer = null;
			}
			const wasEnabled = this.#isEnabled;
			this.#isEnabled = false;
			this.#isBanned = this.#isBanned || isBanned;
			this.#disabledByAdmin = disabledByAdmin ?? this.#disabledByAdmin;
			if (this.#toggleInput) {
				this.#toggleInput.checked = false;
				this.#updateState();
			}

			// The link switched off without the user is said by the status the window shows, once: a repeat over
			// a switch already off is silent
			if (wasEnabled && this.#dialog) {
				this.#announceText(this.#getAdminStatusText());
			}
			if (wasEnabled) {
				main_core_events.EventEmitter.emit('BIConnector.SharePopup:onShareDeactivated', {
					dashboardId: this.#dashboardId
				});
			}
		}

		/**
		 * A save that met a link switched off by an administrator or a ban shows it as the pull event would.
		 */
		#applyAdminRejection(response) {
			const errors = main_core.Type.isArray(response?.errors) ? response.errors : [];
			const disabledError = errors.find(error => error?.code === ERROR_SHARE_DISABLED_BY_ADMIN);
			if (disabledError) {
				this.#applyAdminDisable({
					isBanned: false,
					disabledByAdmin: disabledError.customData?.disabledByAdmin ?? null
				});
				return true;
			}
			if (errors.some(error => error?.code === ERROR_SHARE_FORBIDDEN)) {
				this.#applyAdminDisable({
					isBanned: true,
					disabledByAdmin: null
				});
				return true;
			}
			return false;
		}
		#renderDateField() {
			this.#datePicker?.destroy();
			this.#dateInput = new ui_system_input.Input({
				label: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_LABEL'),
				placeholder: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_PLACEHOLDER'),
				size: ui_system_input.InputSize.Md,
				design: ui_system_input.InputDesign.Grey,
				icon: 'o-calendar-with-slots',
				readonly: true,
				onClick: this.#handleDateFieldClick.bind(this),
				onFocus: this.#handleDateFocus.bind(this)
			});
			const rendered = this.#dateInput.render();
			this.#dateInputNode = rendered.querySelector('.ui-system-input-value');
			// Before the calendar binds the field: it keeps the name source of the field out of its isolation
			this.#describeRequiredField(rendered, 'date', main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_DESC_ARIA'));
			this.#datePicker = new ui_datePicker.DatePicker({
				selectionMode: 'single',
				enableTime: true,
				timePickerStyle: 'wheel',
				defaultTime: '23:59:00',
				inputField: this.#dateInputNode,
				targetNode: rendered.querySelector('.ui-system-input-container'),
				popupOptions: {
					className: DATE_PICKER_CLASS
				},
				events: {
					onShow: () => this.#handleCalendarShow()
				}
			});
			this.#datePicker.subscribe(ui_datePicker.DatePickerEvent.SELECT, ({
				data
			}) => {
				this.#handleDateSelect(data.date);
			});
			main_core.Event.bind(this.#dateInputNode, 'keydown', this.#handleDateKeyDown.bind(this));
			return main_core.Tag.render`
			<div class="biconnector-share-popup__field biconnector-share-popup__field--date">
				${rendered}
			</div>
		`;
		}
		#renderPasswordField() {
			this.#passwordInput = new ui_system_input.PasswordInput({
				label: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_LABEL'),
				placeholder: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_PLACEHOLDER'),
				size: ui_system_input.InputSize.Md,
				design: ui_system_input.InputDesign.Grey,
				copyable: true,
				onInput: () => {
					this.#handlePasswordInput();
				}
			});
			const rendered = this.#passwordInput.render();
			this.#passwordInputNode = rendered.querySelector('.ui-system-input-value');
			this.#describeRequiredField(rendered, 'password');
			const generateBtn = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-share-popup__generate-btn"
				title="${main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_GENERATE_PASSWORD')}"
				aria-label="${main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_GENERATE_PASSWORD')}"
			>
				<span class="ui-icon-set --key" aria-hidden="true"></span>
			</button>
		`;
			main_core.Event.bind(generateBtn, 'click', () => this.#generatePassword());
			return main_core.Tag.render`
			<div class="biconnector-share-popup__field biconnector-share-popup__field--with-action">
				${rendered}
				${generateBtn}
			</div>
		`;
		}

		/**
		 * The field is named by its label and described by its hidden description, if any, and its error node; its icons
		 * are decoration for a reader: the action buttons of the field carry names of their own.
		 */
		#describeRequiredField(rendered, name, description = '') {
			const inputNode = rendered.querySelector('.ui-system-input-value');
			const labelNode = rendered.querySelector('.ui-system-input-label:not(.--error)');
			const errorNode = rendered.querySelector('.ui-system-input-label.--error');
			const suffix = `${name}-${main_core.Text.getRandom()}`;

			// The mark is only seen: aria-required tells a reader the field is required, the name stays the label
			main_core.Dom.append(main_core.Tag.render`<span class="biconnector-share-popup__field-required-mark" aria-hidden="true">${' *'}</span>`, labelNode);
			labelNode.id = `biconnector-share-popup-${suffix}-label`;
			errorNode.id = `biconnector-share-popup-${suffix}-error`;
			const describedBy = [errorNode.id];
			if (main_core.Type.isStringFilled(description)) {
				const descriptionNode = document.createElement('visually-hidden');
				descriptionNode.id = `biconnector-share-popup-${suffix}-description`;
				// Read only as the description of the field, not on its own in the reading mode; the view stays the same
				descriptionNode.hidden = true;
				descriptionNode.textContent = description;
				main_core.Dom.append(descriptionNode, rendered);
				describedBy.unshift(descriptionNode.id);
			}
			main_core.Dom.attr(inputNode, {
				'aria-labelledby': labelNode.id,
				'aria-describedby': describedBy.join(' '),
				'aria-required': 'true'
			});
			this.#hideFieldIcons(rendered);
			// The show password button draws a new icon on each click
			rendered.querySelectorAll('.ui-system-input-action-btn').forEach(button => {
				main_core.Event.bind(button, 'click', () => this.#hideFieldIcons(rendered));
			});
		}
		#hideFieldIcons(rendered) {
			rendered.querySelectorAll('.ui-system-input-container .ui-icon-set').forEach(icon => {
				main_core.Dom.attr(icon, 'aria-hidden', 'true');
			});
		}

		/**
		 * A new or changed error text is announced once; the same text set again is not.
		 */
		#setFieldError(input, message) {
			const previous = input.getError();
			input.setError(message);
			const inputNode = input === this.#passwordInput ? this.#passwordInputNode : this.#dateInputNode;
			main_core.Dom.attr(inputNode, 'aria-invalid', main_core.Type.isStringFilled(message) ? 'true' : null);

			// The state restored on opening is shown in the field but not announced
			if (main_core.Type.isStringFilled(message) && message !== previous && !this.#isApplyingInitialData) {
				this.#announceText(message);
			}
		}
		#generatePassword() {
			const length = 12;
			const charset = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
			const values = new Uint32Array(length);
			crypto.getRandomValues(values);
			let password = '';
			for (let i = 0; i < length; i++) {
				password += charset[values[i] % charset.length];
			}
			this.#passwordInput.setValue(password);
			this.#setFieldError(this.#passwordInput, '');
			this.#refreshCopyState();
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_GENERATED')
			});
			if (this.#isEnabled && this.#wasEverActivated) {
				this.#autoSaveChanges();
			} else {
				this.#tryInitialCreate();
			}
		}
		#isToggleLocked() {
			return this.#isBanned && !this.#isEnabled;
		}

		// A banned link stays in the Tab order, so the switch is locked by aria-disabled: the click is what the label,
		// the mouse and Space all go through, and cancelling it leaves the checkbox as it was without a change event.
		#handleToggleClick(event) {
			if (this.#isToggleLocked()) {
				event.preventDefault();
			}
		}
		#handleToggleChange() {
			// Ignore change events during initial data application
			if (this.#isApplyingInitialData) {
				return;
			}
			const wasEnabled = this.#isEnabled;
			this.#isEnabled = this.#toggleInput.checked;
			this.#updateState();

			// The result of a switch is said once the server has answered: a refusal is said by its notification alone.
			// The first switching on asks the server nothing yet, it shows the fields the link is created from.
			if (!wasEnabled && this.#isEnabled && !this.#wasEverActivated) {
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_FIRST_ON_ARIA');
			}
			if (wasEnabled && !this.#isEnabled) {
				this.#deactivateShare();
			} else if (!wasEnabled && this.#isEnabled && this.#wasEverActivated) {
				// Re-enabling previously activated share - save immediately
				this.#activateShare();
			}
		}
		#announce(code) {
			if (this.#dialog) {
				this.#announceText(main_core.Loc.getMessage(code));
			}
		}
		#announceText(text) {
			if (this.#announcer) {
				this.#announcer.announce(text, 'polite');
				return;
			}
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		}
		#activateShare() {
			// Re-activating with existing data - no validation needed
			const password = this.#passwordInput.getValue();
			const dateEnd = this.#selectedDate ? this.#formatDateForServer(this.#selectedDate) : '';
			BX.ajax.runAction('biconnector.dashboard.createShare', {
				data: {
					id: this.#dashboardId,
					password,
					dateEnd,
					externalFilterValuesJson: null,
					urlParameterValues: this.#urlParams
				}
			}).then(() => {
				this.#onShareEnabled();
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_ON_ARIA');
				this.#sendAnalytics('activate_public_link', {
					status: 'success'
				});
				main_core_events.EventEmitter.emit('BIConnector.SharePopup:onShareActivated', {
					dashboardId: this.#dashboardId
				});
			}).catch(response => {
				this.#sendAnalytics('activate_public_link', {
					status: 'error'
				});

				// Before the rollback: the refusal is said by the status while the switch is still on
				if (this.#applyAdminRejection(response)) {
					return;
				}

				// Rollback toggle on error
				this.#toggleInput.checked = false;
				this.#isEnabled = false;
				this.#updateState();
				ui_notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_ACTIVATE'))
				});
			});
		}
		#deactivateShare() {
			BX.ajax.runAction('biconnector.dashboard.deactivateShare', {
				data: {
					id: this.#dashboardId
				}
			}).then(() => {
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_OFF_ARIA');
				this.#sendAnalytics('activate_public_link', {
					status: 'success'
				});
				main_core_events.EventEmitter.emit('BIConnector.SharePopup:onShareDeactivated', {
					dashboardId: this.#dashboardId
				});
			}).catch(response => {
				this.#sendAnalytics('activate_public_link', {
					status: 'error'
				});

				// Rollback toggle on error
				this.#toggleInput.checked = true;
				this.#isEnabled = true;
				this.#updateState();
				ui_notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_DEACTIVATE'))
				});
			});
		}
		#updateState() {
			const focusedBefore = this.#getFocusInDialog();
			if (!this.#isEnabled) {
				this.#datePicker.hide();
			}
			const showAdminStatus = !this.#isEnabled && (this.#disabledByAdmin !== null || this.#isBanned);
			main_core.Dom.toggleClass(this.#adminStatusNode, '--hidden', !showAdminStatus);
			this.#adminStatusTextNode.textContent = this.#getAdminStatusText();
			main_core.Dom.toggleClass(this.#enableButton.getContainer(), '--hidden', this.#isBanned);
			const isLocked = this.#isToggleLocked();
			main_core.Dom.attr(this.#toggleInput, {
				'aria-checked': this.#toggleInput.checked ? 'true' : 'false',
				'aria-disabled': isLocked ? 'true' : null,
				'aria-describedby': isLocked ? this.#adminStatusTextNode.id : null
			});
			if (this.#isEnabled) {
				this.#descriptionNode.textContent = main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ENABLED_DESC').replaceAll('[nbsp]', '\u00A0');
				main_core.Dom.removeClass(this.#formNode, 'biconnector-share-popup__form--hidden');
				main_core.Dom.removeClass(this.#hintNode, 'biconnector-share-popup__hint--hidden');
				main_core.Dom.removeClass(this.#footerNode, 'biconnector-share-popup__footer--hidden');
				main_core.Dom.removeClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--disabled');
				main_core.Dom.addClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--enabled');
				main_core.Dom.removeClass(this.#iconNode, 'biconnector-share-popup__icon--disabled');
				main_core.Dom.addClass(this.#iconNode, 'biconnector-share-popup__icon--enabled');
				this.#refreshCopyState();
			} else {
				this.#descriptionNode.textContent = main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_DESC');
				main_core.Dom.addClass(this.#formNode, 'biconnector-share-popup__form--hidden');
				main_core.Dom.addClass(this.#hintNode, 'biconnector-share-popup__hint--hidden');
				main_core.Dom.addClass(this.#footerNode, 'biconnector-share-popup__footer--hidden');
				main_core.Dom.removeClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--enabled');
				main_core.Dom.addClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--disabled');
				main_core.Dom.removeClass(this.#iconNode, 'biconnector-share-popup__icon--enabled');
				main_core.Dom.addClass(this.#iconNode, 'biconnector-share-popup__icon--disabled');
			}
			if (focusedBefore) {
				this.#keepFocusInDialog();
			}
		}

		/**
		 * The focused element when it belongs to the popup: its content or the open calendar of the expiry date.
		 */
		#getFocusInDialog() {
			const focused = this.#getFocusedElement();
			if (focused === null) {
				return null;
			}
			return this.#rootNode.contains(focused) || this.#isInOpenCalendar(focused) ? focused : null;
		}
		#isInOpenCalendar(element) {
			return this.#datePicker.isOpen() && this.#datePicker.getPopup().getPopupContainer().contains(element);
		}

		/**
		 * A state change hides or locks the focused element (the enable button, the form, the footer): the focus
		 * goes onto the switch, which is always in the Tab order.
		 */
		#keepFocusInDialog() {
			const focused = this.#getFocusedElement();
			if (focused !== null) {
				const isInCalendar = this.#isInOpenCalendar(focused);
				const isReachable = this.#rootNode.contains(focused) && ui_a11y.InteractivityChecker.isTabbable(focused);
				if (isInCalendar || isReachable || focused === this.#toggleInput) {
					return;
				}
			}
			this.#toggleInput.focus({
				preventScroll: true
			});
		}

		/**
		 * A click on the field, its box or its icon opens the calendar and leaves the focus in the field.
		 */
		#handleDateFieldClick() {
			if (!this.#datePicker.isOpen()) {
				this.#datePicker.show();
			}
			this.#dateInputNode.focus({
				preventScroll: true
			});
		}
		#handleDateKeyDown(event) {
			const isOpenKey = event.key === 'Enter' || event.key === 'ArrowDown';
			if (!isOpenKey || event.ctrlKey || event.metaKey || event.shiftKey) {
				return;
			}

			// Left to the browser, the key would go on to press the day the focus moves onto
			event.preventDefault();
			if (this.#datePicker.isOpen()) {
				this.#focusCalendarDay();
				return;
			}
			this.#focusSelectedDayOnShow = true;
			this.#datePicker.show();
			this.#focusSelectedDayOnShow = false;
		}

		/**
		 * The calendar reads its date back from the text of the field, which is written in a format of the popup,
		 * so the accepted date is selected again, without events and without a rewrite of the field.
		 */
		#handleCalendarShow() {
			if (this.#selectedDate) {
				this.#datePicker.selectDate(this.#selectedDate, {
					emitEvents: false,
					updateInputs: false
				});
			}
			if (this.#focusSelectedDayOnShow) {
				this.#focusSelectedDayOnShow = false;
				this.#focusCalendarDay();
			}
		}
		#focusCalendarDay() {
			this.#datePicker.focus();
			this.#datePicker.setFocusDate(this.#selectedDate ?? this.#datePicker.getInitialFocusDate(), {
				inputModality: 'keyboard'
			});
		}

		/**
		 * The frame of the field marks the keyboard focus only: a click or the calendar closed by the mouse leaves none.
		 */
		#handleDateFocus() {
			if (ui_a11y.FocusMonitor.Instance.getLastInputModality() !== 'keyboard') {
				this.#dateInput.setFocused(false);
			}
		}
		#handleDateSelect(date) {
			const now = new Date();
			const localNowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
			const startOfTodayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
			this.#dateInput.setValue(this.#formatDate(date));
			if (date.getTime() < startOfTodayUtc) {
				this.#setFieldError(this.#dateInput, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_PAST'));
				this.#lockCopyByDateError();
				return;
			}
			if (date.getTime() < localNowUtc) {
				this.#setFieldError(this.#dateInput, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_TIME_PAST'));
				this.#lockCopyByDateError();
				return;
			}
			this.#selectedDate = date;
			this.#setFieldError(this.#dateInput, '');
			this.#refreshCopyState();
			if (this.#isEnabled && this.#wasEverActivated && !this.#isApplyingInitialData) {
				this.#autoSaveChanges();
			} else {
				this.#tryInitialCreate();
			}
		}
		#formatDate(date) {
			const lang = main_core.Loc.getMessage('LANGUAGE_ID') || 'en';
			return date.toLocaleString(lang, {
				day: 'numeric',
				month: 'long',
				year: 'numeric',
				hour: '2-digit',
				minute: '2-digit',
				timeZone: 'UTC'
			});
		}
		#formatDateForServer(date) {
			const year = date.getUTCFullYear();
			const month = String(date.getUTCMonth() + 1).padStart(2, '0');
			const day = String(date.getUTCDate()).padStart(2, '0');
			const hours = String(date.getUTCHours()).padStart(2, '0');
			const minutes = String(date.getUTCMinutes()).padStart(2, '0');
			const seconds = String(date.getUTCSeconds()).padStart(2, '0');
			return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
		}
		#validatePassword() {
			const password = this.#passwordInput.getValue();
			if (!password) {
				return main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_REQUIRED');
			}
			if (password.length < 8) {
				return main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_TOO_SHORT');
			}
			if (password.length > 32) {
				return main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_TOO_LONG');
			}
			return null;
		}
		#handlePasswordInput() {
			// Clear existing timer
			if (this.#passwordDebounceTimer) {
				clearTimeout(this.#passwordDebounceTimer);
			}
			const error = this.#validatePassword();
			this.#setFieldError(this.#passwordInput, error ?? '');
			this.#refreshCopyState();
			if (this.#isEnabled && this.#wasEverActivated && !this.#isApplyingInitialData && !error) {
				this.#passwordDebounceTimer = setTimeout(() => {
					this.#autoSaveChanges();
				}, 800);
			} else if (!error) {
				this.#passwordDebounceTimer = setTimeout(() => {
					this.#tryInitialCreate();
				}, 800);
			}
		}
		async #tryInitialCreate() {
			if (this.#wasEverActivated || !this.#isEnabled || this.#isApplyingInitialData) {
				return;
			}
			const password = this.#passwordInput.getValue();
			if (!password || this.#validatePassword() !== null || !this.#selectedDate) {
				return;
			}
			let externalFilterValues = null;
			if (this.#embeddedLoader && main_core.Type.isFunction(this.#embeddedLoader.getExternalFilterValues)) {
				try {
					externalFilterValues = await this.#embeddedLoader.getExternalFilterValues();
				} catch (err) {
					console.warn('Failed to get external filter values:', err);
				}
			}
			BX.ajax.runAction('biconnector.dashboard.createShare', {
				data: {
					id: this.#dashboardId,
					password,
					dateEnd: this.#formatDateForServer(this.#selectedDate),
					externalFilterValuesJson: externalFilterValues ? JSON.stringify(externalFilterValues) : null,
					urlParameterValues: this.#urlParams
				}
			}).then(() => {
				this.#wasEverActivated = true;
				this.#onShareEnabled();
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_ON_ARIA');
				this.#sendAnalytics('activate_public_link', {
					status: 'success'
				});
				main_core_events.EventEmitter.emit('BIConnector.SharePopup:onShareActivated', {
					dashboardId: this.#dashboardId
				});
			}).catch(response => {
				if (this.#applyAdminRejection(response)) {
					return;
				}
				ui_notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_ACTIVATE'))
				});
			});
		}
		#autoSaveChanges() {
			const password = this.#passwordInput.getValue();
			const dateEnd = this.#selectedDate ? this.#formatDateForServer(this.#selectedDate) : '';
			if (!this.#isEnabled || !password || this.#validatePassword() !== null) {
				return;
			}
			BX.ajax.runAction('biconnector.dashboard.createShare', {
				data: {
					id: this.#dashboardId,
					password,
					dateEnd,
					externalFilterValuesJson: null,
					urlParameterValues: this.#urlParams,
					autoSave: 'Y'
				}
			}).then(() => {}).catch(response => {
				if (this.#applyAdminRejection(response)) {
					return;
				}
				ui_notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_SAVE'))
				});
			});
		}
		async #handleCopyLink() {
			// An unavailable or saving button stays clickable: neither the mouse nor Enter does anything with it
			if (this.#copyState !== 'ready') {
				return;
			}
			this.#setCopyState('saving');
			let externalFilterValues = null;
			if (this.#embeddedLoader && main_core.Type.isFunction(this.#embeddedLoader.getExternalFilterValues)) {
				try {
					externalFilterValues = await this.#embeddedLoader.getExternalFilterValues();
				} catch (err) {
					console.warn('Failed to get external filter values:', err);
				}
			}
			const password = this.#passwordInput.getValue();
			BX.ajax.runAction('biconnector.dashboard.createShare', {
				data: {
					id: this.#dashboardId,
					password,
					dateEnd: this.#selectedDate ? this.#formatDateForServer(this.#selectedDate) : '',
					externalFilterValuesJson: externalFilterValues ? JSON.stringify(externalFilterValues) : null,
					urlParameterValues: this.#urlParams,
					// Copying a link already on is not a request to switch it on again.
					autoSave: this.#wasEverActivated ? 'Y' : 'N'
				}
			}).then(response => {
				this.#refreshCopyState(true);

				// Mark as activated after first successful save
				this.#wasEverActivated = true;
				this.#onShareEnabled();
				const shareUrl = response.data.url;
				const messageValues = {
					'#REPORT_NAME#': this.#dashboardTitle,
					'#URL#': shareUrl,
					'#PASSWORD#': password
				};
				const message = main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_MESSAGE').replaceAll(/#REPORT_NAME#|#URL#|#PASSWORD#/g, placeholder => messageValues[placeholder]);
				this.#copyToClipboard(message);
				this.#sendAnalytics('copy_link', {
					status: 'success'
				});
				this.#onCopyLink?.(shareUrl);
				main_core_events.EventEmitter.emit('BIConnector.SharePopup:onShareActivated', {
					dashboardId: this.#dashboardId
				});
			}).catch(response => {
				this.#refreshCopyState(true);
				this.#sendAnalytics('copy_link', {
					status: 'error'
				});
				if (this.#applyAdminRejection(response)) {
					return;
				}
				ui_notification.Center.notify({
					content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_ACTIVATE'))
				});
			});
		}
		#copyToClipboard(text) {
			if (navigator.clipboard && window.isSecureContext) {
				navigator.clipboard.writeText(text).then(() => this.#showCopySuccess()).catch(() => this.#copyToClipboardFallback(text));
			} else {
				this.#copyToClipboardFallback(text);
			}
		}
		#copyToClipboardFallback(text) {
			const focusedBefore = this.#getFocusedElement();
			const textArea = document.createElement('textarea');
			textArea.value = text;
			textArea.style.position = 'fixed';
			textArea.style.left = '-9999px';
			document.body.appendChild(textArea);
			textArea.select();
			try {
				if (document.execCommand('copy')) {
					this.#showCopySuccess();
					return;
				}
			} catch {} finally {
				document.body.removeChild(textArea);
				// The selection of the text took the focus away: it goes back where it was, not onto the button
				if (focusedBefore?.isConnected) {
					focusedBefore.focus({
						preventScroll: true
					});
				}
			}
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR')
			});
		}
		#showCopySuccess() {
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('BICONNECTOR_SHARE_POPUP_LINK_COPIED')
			});
		}
		#getImagePath(filename) {
			return `/bitrix/js/biconnector/share-popup/src/images/${filename}`;
		}
	}

	exports.SharePopup = SharePopup;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX.Main, BX.Main, BX.UI.Accessibility, BX.UI.System, BX.UI.System.Input, BX.UI, BX.UI.DatePicker, BX.UI.Notification, BX.BIConnector, BX.BIConnector);
