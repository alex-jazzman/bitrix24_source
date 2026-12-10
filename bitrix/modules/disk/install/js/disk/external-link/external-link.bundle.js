/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_designTokens_air, main_core, main_core_events, ui_notification, ui_designTokens, ui_fonts_opensans, clipboard, ui_switcher, ui_layoutForm, main_date, ui_buttons, main_popup) {
	'use strict';

	class Backend {
		static disableExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.commonActions.disableExternalLink', {
				data: {
					objectId: objectId
				}
			});
		}
		static generateExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.commonActions.generateExternalLink', {
				data: {
					objectId: objectId
				}
			});
		}
		static getExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.commonActions.getExternalLink', {
				data: {
					objectId: objectId
				}
			});
		}
		static setDeathTime(externalLinkId, deathTimeTimestamp) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('disk.api.externalLink.setDeathTime', {
					data: {
						externalLinkId: externalLinkId,
						deathTime: deathTimeTimestamp
					}
				}).then(resolve, reject);
			});
		}
		static revokeDeathTime(externalLinkId) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('disk.api.externalLink.revokeDeathTime', {
					data: {
						externalLinkId: externalLinkId
					}
				}).then(resolve, reject);
			});
		}
		static setPassword(externalLinkId, newPassword) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('disk.api.externalLink.setPassword', {
					data: {
						externalLinkId: externalLinkId,
						newPassword: newPassword
					}
				}).then(resolve, reject);
			});
		}
		static revokePassword(externalLinkId) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('disk.api.externalLink.revokePassword', {
					data: {
						externalLinkId: externalLinkId
					}
				}).then(resolve, reject);
			});
		}
		static allowEditDocument(externalLinkId) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('disk.api.externalLink.allowEditDocument', {
					data: {
						externalLinkId: externalLinkId
					}
				}).then(resolve, reject);
			});
		}
		static disallowEditDocument(externalLinkId) {
			return new Promise((resolve, reject) => {
				main_core.ajax.runAction('disk.api.externalLink.disallowEditDocument', {
					data: {
						externalLinkId: externalLinkId
					}
				}).then(resolve, reject);
			});
		}
	}
	class BackendForTrackedObject extends Backend {
		static disableExternalLink(objectId) {
			BX.ajax.runAction('disk.api.trackedObject.disableExternalLink', {
				data: {
					objectId: objectId
				}
			});
		}
		static generateExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.trackedObject.generateExternalLink', {
				data: {
					objectId: objectId
				}
			});
		}
		static getExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.trackedObject.getExternalLink', {
				data: {
					objectId: objectId
				}
			});
		}
	}
	class BackendForUnifiedLink extends Backend {
		static disableExternalLink(objectId) {
			BX.ajax.runAction('disk.api.UnifiedLinkActions.disableExternalLink', {
				data: {
					uniqueCode: objectId
				}
			});
		}
		static generateExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.UnifiedLinkActions.generateExternalLink', {
				data: {
					uniqueCode: objectId
				}
			});
		}
		static getExternalLink(objectId) {
			return main_core.ajax.runAction('disk.api.UnifiedLinkActions.getExternalLink', {
				data: {
					uniqueCode: objectId
				}
			});
		}
	}

	const LAYOUT_VERTICAL = 'vertical';
	const LAYOUT_VERTICAL_CLASS = 'disk-control-external-link-block--vertical';

	// the fields of the link itself: a reset clears exactly these and keeps the fields describing
	// the object (objectId, isBoard, supportsSharingAccessPopup), which outlive any link created for it.
	// Keeping them is safe for every caller: the control is bound to one object for its whole life,
	// and the grid of Documents builds a new control for every row it draws.
	const EMPTY_LINK_DATA = {
		id: null,
		link: null,
		hash: null,
		hasPassword: null,
		hasDeathTime: null,
		availableEdit: null,
		canEditDocument: null,
		canEditSettings: null,
		deathTime: null,
		deathTimeTimestamp: null
	};
	const renderSeparator = () => {
		return main_core.Tag.render`<span class="disk-control-external-link-separator">, </span>`;
	};
	const setTestId = (node, testId) => {
		if (main_core.Type.isStringFilled(testId)) {
			main_core.Dom.attr(node, 'data-testid', testId);
		}
	};
	class Input {
		cache = new main_core.Cache.MemoryCache();
		data = {};
		options = {};
		// the answer of an older click must not overwrite what a newer one has shown
		toggleRequestId = 0;
		constructor(objectId, data, options) {
			this.options = main_core.Type.isPlainObject(options) ? options : {};
			this.bindEvents();
			if (main_core.Type.isPlainObject(objectId)) {
				this.objectId = parseInt(objectId.objectId, 10);
				this.setData(objectId, false);
			} else {
				this.objectId = parseInt(objectId, 10);
				this.setData(data, false);
			}
		}
		setData(data, fireEvent = true) {
			this.data = Object.assign(this.data, data && main_core.Type.isPlainObject(data) ? data : EMPTY_LINK_DATA);
			this.data.id = this.data.id === null ? this.data.id : parseInt(this.data.id, 10);
			this.adjustData();
			main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:DataSet', data);
			if (fireEvent !== false) {
				main_core_events.EventEmitter.emit(main_core_events.EventEmitter.GLOBAL_TARGET, 'Disk:ExternalLink:HasChanged', {
					objectId: this.objectId,
					data: this.data,
					target: this
				});
			}
		}
		adjustData() {
			if (this.data.id === null) {
				this.getSwitcher().check(false, false);
				this.showUnchecked();
			} else {
				this.getSwitcher().check(true, false);
				this.showChecked();
				this.getLinkContainer().innerHTML = main_core.Text.encode(this.data.link);
				this.getLinkContainer().href = main_core.Text.encode(this.data.link);
				this.getPasswordContainer().innerHTML = this.data.hasPassword ? main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_WITH_PASSWORD') : main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_WITHOUT_PASSWORD');
				this.getDeathTimeContainer().innerHTML = this.data.hasDeathTime ? main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_BEFORE').replace('#deathTime#', BX.Main.Date.format(BX.Main.Date.convertBitrixFormat(main_core.Loc.getMessage('FORMAT_DATETIME').replace(':SS', '')), new Date(this.data.deathTimeTimestamp * 1000))) : main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_FOREVER');
				if (this.data.availableEdit === true) {
					this.getRightsContainer().innerHTML = this.data.canEditDocument ? main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_RIGHTS_CAN_EDIT') : main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_RIGHTS_CAN_READ');
					main_core.Dom.style(this.getRightsContainer(), 'display', '');
					main_core.Dom.style(this.getRightsSeparator(), 'display', '');
				} else {
					main_core.Dom.style(this.getRightsContainer(), 'display', 'none');
					main_core.Dom.style(this.getRightsSeparator(), 'display', 'none');
				}
			}
			this.syncSwitcherState();
		}
		bindEvents() {
			main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'Disk:ExternalLink:HasChanged', ({
				data: {
					objectId,
					data,
					target
				}
			}) => {
				if (objectId !== this.objectId || Object.is(target, this)) {
					return;
				}
				this.setData(data, false);
			});
		}
		getBackend() {
			return Backend;
		}
		openSettingsPopup() {
			if (!this.canEditSettings()) {
				return null;
			}
			return this.constructor.showPopup(this.objectId, this.data);
		}
		canEditSettings() {
			return this.data.canEditSettings !== false;
		}
		getContainer() {
			return this.cache.remember('main', () => {
				const copyButton = main_core.Tag.render`<button type="button" class="disk-control-external-link-link-icon" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_COPY')}"></button>`;
				setTestId(copyButton, this.options.testId?.copy);
				BX.clipboard.bindCopyClick(copyButton, {
					text: () => {
						return this.data.link;
					},
					// the confirmation balloon hides itself in a moment: it must not pull the focus off the button
					popup: {
						focusTrap: false
					}
				});
				const tune = () => {
					return this.openSettingsPopup();
				};
				const settingsButton = main_core.Tag.render`<button type="button" class="disk-control-external-link-subtitle" aria-haspopup="dialog" onclick="${tune}">${this.getDeathTimeContainer()}${this.getPasswordSeparator()}${this.getPasswordContainer()}${this.getRightsSeparator()}${this.getRightsContainer()}</button>`;
				setTestId(settingsButton, this.options.testId?.settings);

				// the base class stays first: showChecked()/showUnchecked() build the active class from classList.item(0)
				const layoutClassName = this.options.layout === LAYOUT_VERTICAL ? ` ${LAYOUT_VERTICAL_CLASS}` : '';
				const container = main_core.Tag.render`
				<div class="disk-control-external-link-block${this.data.id === null ? '' : ' disk-control-external-link-block--active'}${layoutClassName}">
					<div class="disk-control-external-link">
						<div class="disk-control-external-link-btn">
							${this.getSwitcher().getNode()}
						</div>
						<div class="disk-control-external-link-main">
							<div class="disk-control-external-link-link-box">
								${this.getLinkContainer()}
								${copyButton}
							</div>
							${settingsButton}
							<div class="disk-control-external-link-text">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_IS_NOT_PUBLISHED')}</div>
							<div class="disk-control-external-link-skeleton"></div>
						</div>
					</div>
				</div>
			`;
				setTestId(container, this.options.testId?.container);
				return container;
			});
		}
		getSwitcher() {
			return this.cache.remember('switcher', () => {
				// ui.switcher renders a plain span, so the role, the checked state and the keyboard
				// activation stay on the node this control owns
				const switcherLabel = main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_TITLE');
				const switcherNode = main_core.Tag.render`<span class="ui-switcher" role="switch" tabindex="0" aria-checked="${this.data.id === null ? 'false' : 'true'}" aria-label="${switcherLabel}" onkeydown="${this.handleSwitcherKeydown.bind(this)}"></span>`;
				setTestId(switcherNode, this.options.testId?.switcher);

				// where the host already shows the same caption, the switch is named by it: a screen
				// reader must not read the phrase twice, and the caption must not be a name of nothing
				if (main_core.Type.isStringFilled(this.options.switcherLabelId)) {
					main_core.Dom.attr(switcherNode, 'aria-label', null);
					main_core.Dom.attr(switcherNode, 'aria-labelledby', this.options.switcherLabelId);
				}
				const switcher = new BX.UI.Switcher({
					node: switcherNode,
					checked: this.data.id !== null,
					inputName: 'ACTIVE',
					useAirDesign: true
				});
				switcher.handlers = {
					toggled: this.toggle.bind(this, {
						target: switcher
					})
				};
				return switcher;
			});
		}
		handleSwitcherKeydown(event) {
			if (event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			event.preventDefault();
			this.getSwitcher().getNode().click();
		}
		syncSwitcherState() {
			main_core.Dom.attr(this.getSwitcher().getNode(), 'aria-checked', this.getSwitcher().isChecked() ? 'true' : 'false');
		}
		getLinkContainer() {
			return this.cache.remember('link', () => {
				const link = main_core.Tag.render`<a href="${main_core.Text.encode(this.data.link)}" class="disk-control-external-link-link" target="_blank">${main_core.Text.encode(this.data.link)}</a>`;
				setTestId(link, this.options.testId?.link);
				return link;
			});
		}
		getRightsContainer() {
			return this.cache.remember('rights', () => {
				return document.createElement('span');
			});
		}
		getPasswordSeparator() {
			return this.cache.remember('passwordSeparator', renderSeparator);
		}
		getRightsSeparator() {
			return this.cache.remember('rightsSeparator', renderSeparator);
		}
		getDeathTimeContainer() {
			return this.cache.remember('deathTime', () => {
				return document.createElement('span');
			});
		}
		getPasswordContainer() {
			return this.cache.remember('password', () => {
				return document.createElement('span');
			});
		}
		getCanEditTextContainer() {
			return this.cache.remember('canEditText', () => {
				return main_core.Tag.render`<div class="ui-ctl-label-text">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_ALLOW_EDITING')}</div>`;
			});
		}
		toggle({
			target
		}) {
			this.syncSwitcherState();
			this.toggleRequestId += 1;
			const requestId = this.toggleRequestId;
			if (target.isChecked()) {
				this.showLoader();
				void this.getBackend().generateExternalLink(this.objectId).then(({
					data: {
						externalLink
					}
				}) => {
					if (requestId !== this.toggleRequestId) {
						return;
					}
					this.setData(externalLink);
					this.hideLoader();
				}).catch(response => {
					if (requestId !== this.toggleRequestId) {
						return;
					}
					if (this.isRefusal(response)) {
						// the server refused the link (rights, tariff, portal option): the switcher returns to off
						this.hideLoader();
						this.setData(null, false);
						this.notifyError(response);
						return;
					}

					// the answer is lost, the link may exist: the state is read from the server again
					this.rereadAfterLostAnswer(requestId);
				});
			} else {
				this.getBackend().disableExternalLink(this.objectId);
				this.hideLoader();
				this.setData(null);
			}
		}
		rereadAfterLostAnswer(requestId) {
			void this.getBackend().getExternalLink(this.objectId).then(({
				data
			}) => {
				if (requestId !== this.toggleRequestId) {
					return;
				}
				this.setData(data?.externalLink ?? null);
				this.hideLoader();
			}).catch(() => {
				if (requestId !== this.toggleRequestId) {
					return;
				}

				// the link may exist or not: the last known state is shown and the user is told it is unverified
				this.hideLoader();
				this.adjustData();
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_STATE_UNKNOWN')
				});
			});
		}
		isRefusal(response) {
			const errors = response?.errors;
			return main_core.Type.isArrayFilled(errors) && !errors.some(error => error?.code === 'NETWORK_ERROR');
		}
		notifyError(response) {
			const message = response?.errors?.[0]?.message;
			if (main_core.Type.isStringFilled(message)) {
				ui_notification.Center.notify({
					content: main_core.Text.encode(message)
				});
			}
		}
		showChecked() {
			const baseClassName = this.getContainer().classList.item(0);
			const activeClassName = [baseClassName, '--active'].join('');
			main_core.Dom.addClass(this.getContainer(), activeClassName);
		}
		showUnchecked() {
			const baseClassName = this.getContainer().classList.item(0);
			const activeClassName = [baseClassName, '--active'].join('');
			main_core.Dom.removeClass(this.getContainer(), activeClassName);
		}
		showLoader() {
			main_core.Dom.addClass(this.getContainer(), 'disk-control-external-link-skeleton--active');
		}
		hideLoader() {
			main_core.Dom.removeClass(this.getContainer(), 'disk-control-external-link-skeleton--active');
		}
		reload() {
			this.showLoader();
			return this.getBackend().getExternalLink(this.objectId).then(({
				data
			}) => {
				this.setData(data && data.externalLink ? data.externalLink : null);
				this.hideLoader();
			});
		}
	}

	const FOCUSABLE_SELECTOR = 'input, select, textarea, button, a[href], [tabindex]:not([tabindex="-1"])';
	class InputExtended extends Input {
		constructor(objectId, data, options) {
			// the switcher is named by the title of the window, and the base class reads the option
			// while it builds the switcher — long before the window exists. Hence the id of the window
			// belongs to the control and stays the same across every reopening of the window
			const popupId = `disk-external-link-${main_core.Text.getRandom().toLowerCase()}`;
			super(objectId, data, {
				...options,
				// the window is opened by showPopup(), which builds the control without options, so the
				// names of its nodes are the ones the control gives them itself
				testId: {
					container: 'disk-external-link-settings',
					switcher: 'disk-external-link-settings-switcher',
					link: 'disk-external-link-settings-link',
					copy: 'disk-external-link-settings-copy',
					...options?.testId
				},
				switcherLabelId: `popup-window-titlebar-text-${popupId}`
			});
			this.popupId = popupId;
		}
		adjustData() {
			// the base method is the one that keeps aria-checked of the switch with the data;
			// the window only adds the state of its own on top
			super.adjustData();
			if (this.data.id !== null && this.data.isBoard) {
				this.getCanEditTextContainer().innerHTML = main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_ALLOW_EDITING_BOARD');
			}
			if (this.cache.get('popup')) {
				this.cache.get('popup').getPopupContainer().setAttribute('externalLinkIsSet', this.data.id === null ? 'N' : 'Y');
			}
		}
		getContainer() {
			return this.cache.remember('main', () => {
				const copyButton = main_core.Tag.render`<button type="button" class="disk-control-external-link-link-icon" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_COPY')}"></button>`;
				setTestId(copyButton, this.options.testId?.copy);
				BX.clipboard.bindCopyClick(copyButton, {
					text: () => {
						return this.data.link;
					},
					// the confirmation balloon hides itself in a moment: it must not pull the focus off the button
					popup: {
						focusTrap: false
					}
				});
				this.showSettings = this.showSettings.bind(this);
				const container = main_core.Tag.render`
				<div class="disk-control-external-link-block${this.data.id !== null ? ' disk-control-external-link-block--active' : ''} disk-control-external-link-block--tunable">
					<div class="disk-control-external-link">
						<div class="disk-control-external-link-btn">
							${this.getSwitcher().getNode()}
						</div>
						<div class="disk-control-external-link-main">
							<div class="disk-control-external-link-link-box">
								${this.getLinkContainer()}
								${copyButton}
							</div>
							<div class="disk-control-external-link-subtitle">${this.getDeathTimeContainer()}${this.getPasswordSeparator()}${this.getPasswordContainer()}${this.getRightsSeparator()}${this.getRightsContainer()}</div>
							<div class="disk-control-external-link-text">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_IS_NOT_PUBLISHED')}</div>
							<div class="disk-control-external-link-skeleton"></div>
						</div>
						<button type="button" class="disk-public-link-config" data-testid="disk-external-link-settings-tune" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_TUNE_LABEL')}" onclick="${this.showSettings}"></button>
					</div>
					<div class="disk-control-external-link-settings" data-testid="disk-external-link-settings-panel">
						${this.getDeathTimeSettingsContainer()}
						${this.getPasswordSettingsContainer()}
						${this.getEditSettingsContainer()}
					</div>
				</div>
			`;
				setTestId(container, this.options.testId?.container);
				return container;
			});
		}
		showSettings() {
			if (!this.canEditSettings()) {
				return;
			}
			this.cache.set('settingsAreShown', 'Y');
			if (this.cache.get('popup')) {
				this.cache.get('popup').getPopupContainer().setAttribute('settingsAreShown', 'Y');
				// the window is already up, so the panel is unfolded by the gear — and the gear goes
				// out of the layout under the focus the moment the attribute above is set. The panel
				// it opened takes the focus over, or it would fall to the body.
				// The other caller unfolds the settings before the window is built, and there the
				// focus belongs to the trap of the window: the branch is left alone by that path.
				this.focusSettingsPanel();
			}
		}

		/**
		 * Puts the focus on the first control the unfolded panel offers.
		 *
		 * The entry point is looked for and not named: the halves of the panel replace each other with
		 * the state of the link, and a control named here would sooner or later be the hidden one — the
		 * focus would then stay on the gear that has just left the layout and fall to the body.
		 */
		focusSettingsPanel() {
			const panel = this.getContainer().querySelector('.disk-control-external-link-settings');
			if (!panel) {
				return;
			}
			for (const control of panel.querySelectorAll(FOCUSABLE_SELECTOR)) {
				// the state of the panel is carried by checkboxes hidden with `display: none`, and the
				// halves it hides go the same way: offsetParent tells all of them apart from the rest
				if (!control.disabled && control.offsetParent !== null) {
					control.focus();
					return;
				}
			}
		}
		hideSettings() {
			this.cache.set('settingsAreShown', 'N');
			if (this.cache.get('popup')) {
				this.cache.get('popup').getPopupContainer().setAttribute('settingsAreShown', 'N');
			}
		}
		getDeathTimeSettingsContainer() {
			return this.cache.remember('deathTimeSettings', () => {
				const deathTimeSettings = main_core.Tag.render`
			<div class="ui-form-line">
				<input type="checkbox" name="hasDeathTime">
				<div class="ui-form-row">
					<label class="ui-ctl ui-ctl-checkbox">
						<input type="checkbox" class="ui-ctl-element" name="enableDeathTime" data-testid="disk-external-link-settings-deathtime-checkbox">
						<div class="ui-ctl-label-text">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_LIMIT_CHECKBOX')}</div>
					</label>
				</div>
				<div class="ui-form-row-inline" name="deathTimeIsNotSaved">
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-textbox ui-ctl-w25 ui-ctl-inline">
							<input type="number" min="1" name="deathTimeValue" class="ui-ctl-element" value="10" size="4" data-testid="disk-external-link-settings-deathtime-value" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_VALUE_LABEL')}">
						</div>
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-inline ui-ctl-w50">
							<div class="ui-ctl-after ui-ctl-icon-angle"></div>
							<select class="ui-ctl-element" name="deathTimeMeasure" data-testid="disk-external-link-settings-deathtime-measure" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_MEASURE_LABEL')}">
								<option value="60" selected>${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_MINUTES')}</option>
								<option value="3600">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_HOURS')}</option>
								<option value="86400">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DAYS')}</option>
							</select>
						</div>
					</div>
				</div>
				<div class="ui-form-row-inline" name="deathTimeIsSaved">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_LIMIT_PREPOSITION')}</div>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-no-border">
							<div class="ui-ctl-element" name="deathTimeParsed" data-testid="disk-external-link-settings-deathtime-parsed">14.10.2014 16:33</div>
							<button type="button" name="deathTimeButtonUnset" class="ui-ctl-after ui-ctl-icon-clear" data-testid="disk-external-link-settings-deathtime-unset" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_DEATHTIME_UNSET_LABEL')}"></button>
						</div>
					</div>
				</div>
			</div>`;

				/*region bind settings form */
				const onDeathTimeHasChanged = () => {
					if (!(this.data['id'] > 0)) {
						return;
					}
					if (deathTimeSettings.querySelector('input[name=enableDeathTime]').checked === true) {
						deathTimeSettings.querySelector('input[name=deathTimeValue]').disabled = false;
						deathTimeSettings.querySelector('[name=deathTimeMeasure]').disabled = false;
					} else {
						deathTimeSettings.querySelector('input[name=deathTimeValue]').disabled = true;
						deathTimeSettings.querySelector('input[name=deathTimeValue]').value = '10';
						deathTimeSettings.querySelector('[name=deathTimeMeasure]').disabled = true;
						deathTimeSettings.querySelector('[name=deathTimeMeasure]').value = '60';
					}
				};
				deathTimeSettings.querySelector('input[name=enableDeathTime]').addEventListener('click', () => {
					onDeathTimeHasChanged();
					deathTimeSettings.querySelector('input[name=enableDeathTime]').dataset.changed = 'Y';
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {
						field: 'deathTime'
					});
				});
				deathTimeSettings.querySelector('button[name=deathTimeButtonUnset]').addEventListener('click', () => {
					deathTimeSettings.querySelector('input[name=hasDeathTime]').checked = false;
					deathTimeSettings.querySelector('input[name=enableDeathTime]').dataset.changed = 'Y';
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {
						field: 'deathTime'
					});
				});
				const adjustSettings = () => {
					if (!(this.data['id'] > 0)) {
						return;
					}
					deathTimeSettings.querySelector('input[name=enableDeathTime]').dataset.changed = 'N';
					if (this.data['hasDeathTime']) {
						deathTimeSettings.querySelector('input[name=hasDeathTime]').checked = true;
						deathTimeSettings.querySelector('div[name=deathTimeParsed]').innerHTML = BX.Main.Date.format(BX.Main.Date.convertBitrixFormat(main_core.Loc.getMessage('FORMAT_DATETIME').replace(':SS', '')), new Date(this.data.deathTimeTimestamp * 1000));
						deathTimeSettings.querySelector('input[name=enableDeathTime]').checked = true;
					} else {
						deathTimeSettings.querySelector('input[name=hasDeathTime]').checked = false;
						deathTimeSettings.querySelector('input[name=enableDeathTime]').checked = false;
					}
					onDeathTimeHasChanged();
				};
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', adjustSettings);
				adjustSettings();
				/*endregion*/

				return deathTimeSettings;
			});
		}
		getPasswordSettingsContainer() {
			return this.cache.remember('passwordSettings', () => {
				const passwordSettings = main_core.Tag.render`
			<div class="ui-form-line">
				<input type="checkbox" name="hasPassword">
				<div class="ui-form-row">
					<label class="ui-ctl ui-ctl-checkbox">
						<input type="checkbox" class="ui-ctl-element" name="enablePassword" data-testid="disk-external-link-settings-password-checkbox">
						<div class="ui-ctl-label-text">${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_CHECKBOX')}</div>
					</label>
				</div>
				<div class="ui-form-row-inline" name="passwordIsNotSaved">
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-textbox ui-ctl-after-icon">
							<input type="password" name="passwordValue" class="ui-ctl-element" placeholder="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_PLACEHOLDER')}" autocomplete="new-password" data-testid="disk-external-link-settings-password-value" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_LABEL')}">
							<button type="button" class="ui-ctl-after ui-ctl-icon-angle disk-external-link-setting-popup-password-show" name="passwordTypeSwitcher" data-testid="disk-external-link-settings-password-show" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_SHOW_LABEL')}" aria-pressed="false"></button>
						</div>
					</div>
				</div>
				<div class="ui-form-row-inline" name="passwordIsSaved">
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-disabled ui-ctl-after-icon">
							<input type="password" class="ui-ctl-element" disabled value="********" data-testid="disk-external-link-settings-password-saved" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_SAVED_LABEL')}">
							<button type="button" name="passwordButtonUnset" class="ui-ctl-after ui-ctl-icon-clear" data-testid="disk-external-link-settings-password-unset" aria-label="${main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_PASSWORD_UNSET_LABEL')}"></button>
						</div>
					</div>
				</div>
			</div>
			`;

				/*region bind settings form */
				const passwordValue = passwordSettings.querySelector('input[name=passwordValue]');
				const passwordTypeSwitcher = passwordSettings.querySelector('button[name=passwordTypeSwitcher]');

				// the field type is the only source of truth for the switcher state
				const syncPasswordTypeSwitcher = () => {
					passwordTypeSwitcher.setAttribute('aria-pressed', String(passwordValue.type === 'text'));
				};
				const onPasswordHasChanged = () => {
					if (!(this.data['id'] > 0)) {
						return;
					}
					if (passwordSettings.querySelector('input[name=enablePassword]').checked === true) {
						passwordValue.disabled = false;
					} else {
						passwordValue.disabled = true;
						passwordValue.value = '';
						passwordValue.type = 'password';
						syncPasswordTypeSwitcher();
					}

					// the switcher has nothing to show while the field it belongs to is out of use
					passwordTypeSwitcher.disabled = passwordValue.disabled;
				};
				passwordSettings.querySelector('input[name=enablePassword]').addEventListener('click', () => {
					onPasswordHasChanged();
					passwordSettings.querySelector('input[name=enablePassword]').dataset.changed = 'Y';
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {
						field: 'password'
					});
				});
				passwordSettings.querySelector('button[name=passwordButtonUnset]').addEventListener('click', () => {
					passwordSettings.querySelector('input[name=hasPassword]').checked = false;
					passwordSettings.querySelector('input[name=enablePassword]').dataset.changed = 'Y';
					passwordValue.value = '';
					passwordValue.type = 'password';
					syncPasswordTypeSwitcher();
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {
						field: 'password'
					});
				});
				passwordTypeSwitcher.addEventListener('click', () => {
					passwordValue.type = passwordValue.type === 'text' ? 'password' : 'text';
					syncPasswordTypeSwitcher();
				});
				const adjustSettings = () => {
					if (!(this.data['id'] > 0)) {
						return;
					}
					passwordSettings.querySelector('input[name=enablePassword]').dataset.changed = 'N';
					passwordSettings.querySelector('input[name=hasPassword]').checked = this.data['hasPassword'] === true;
					passwordSettings.querySelector('input[name=enablePassword]').checked = this.data['hasPassword'] === true;
					onPasswordHasChanged();
				};
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', adjustSettings);
				adjustSettings();
				/*endregion*/

				return passwordSettings;
			});
		}
		getEditSettingsContainer() {
			return this.cache.remember('editSettings', () => {
				const editSettings = main_core.Tag.render`
			<div class="ui-form-line">
				<div class="ui-form-row">
					<label class="ui-ctl ui-ctl-checkbox">
						<input type="checkbox" class="ui-ctl-element" name="canEditDocument" data-testid="disk-external-link-settings-edit-checkbox">
						${this.getCanEditTextContainer()}
					</label>
				</div>
			</div>
			`;
				/*region bind settings form */
				const canEditDocument = editSettings.querySelector('input[name=canEditDocument]');
				canEditDocument.addEventListener('click', () => {
					canEditDocument.dataset.changed = 'Y';
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Change', {
						field: 'canEditDocument'
					});
				});
				const adjustSettings = () => {
					canEditDocument.checked = this.data['canEditDocument'] === true;
					canEditDocument.dataset.changed = 'N';
					if (this.data['availableEdit'] !== true) {
						editSettings.style.display = 'none';
						canEditDocument.disable = true;
					} else {
						editSettings.style.display = '';
						delete editSettings.style.display;
						delete canEditDocument.disable;
					}
				};
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', adjustSettings);
				adjustSettings();
				/*endregion*/

				return editSettings;
			});
		}
		saveSettings() {
			if (!(this.data.id > 0) || !this.canEditSettings()) {
				return;
			}
			const settings = this.getContainer();
			/*region DeathTime */
			if (settings.querySelector('input[name=enableDeathTime]').dataset.changed === 'Y') {
				const deathTimer = parseInt(settings.querySelector('input[name=deathTimeValue]').value) * parseInt(settings.querySelector('[name=deathTimeMeasure]').value);
				const enableDeathTime = settings.querySelector('input[name=enableDeathTime]').checked === true && deathTimer > 0;
				if (enableDeathTime === true) {
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
					const deathTimeTimestamp = Math.floor(Date.now() / 1000) + deathTimer;
					this.getBackend().setDeathTime(this.data.id, deathTimeTimestamp).then(({
						data: {
							externalLink: {
								hasDeathTime,
								deathTimeTimestamp,
								deathTime
							}
						}
					}) => {
						this.setData({
							hasDeathTime: hasDeathTime,
							deathTimeTimestamp: deathTimeTimestamp,
							deathTime: deathTime
						});
					}).finally(() => {
						main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
				} else if (enableDeathTime !== this.data.hasDeathTime) {
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
					this.getBackend().revokeDeathTime(this.data['id']).then(() => {
						this.setData({
							hasDeathTime: false,
							deathTimeTimestamp: null,
							deathTime: null
						});
					}).finally(() => {
						main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
				}
			}
			/*endregion*/
			/*region Password*/
			if (settings.querySelector('input[name=enablePassword]').dataset.changed === 'Y') {
				const passwordValue = settings.querySelector('input[name=passwordValue]').value.trim();
				const enablePassword = settings.querySelector('input[name=enablePassword]').checked === true && passwordValue.length > 0;
				if (enablePassword === true) {
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
					this.getBackend().setPassword(this.data['id'], passwordValue).then(() => {
						this.setData({
							hasPassword: true
						});
					}).finally(() => {
						main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
				} else if (enablePassword !== this.data.hasPassword) {
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
					this.getBackend().revokePassword(this.data['id']).then(() => {
						this.setData({
							hasPassword: false
						});
					}).finally(() => {
						main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
				}
			}
			/*endregion*/
			/*region editing rights */
			const canEditDocumentNode = settings.querySelector('input[name=canEditDocument]');
			if (canEditDocumentNode && canEditDocumentNode.dataset.changed === 'Y' && canEditDocumentNode.checked !== this.data.canEditDocument) {
				if (canEditDocumentNode.checked) {
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
					this.getBackend().allowEditDocument(this.data['id']).then(() => {
						this.setData({
							canEditDocument: true
						});
					}).finally(() => {
						main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
				} else {
					main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Save', () => {});
					this.getBackend().disallowEditDocument(this.data['id']).then(() => {
						this.setData({
							canEditDocument: false
						});
					}).finally(() => {
						main_core_events.EventEmitter.emit(this, 'Disk:ExternalLink:Settings:Saved', () => {});
					});
				}
			}
			/*endregion*/
		}
		getPopup() {
			return this.cache.remember('popup', () => {
				const popupSave = new ui_buttons.SaveButton({
					dataset: {
						testid: 'disk-external-link-settings-save'
					},
					onclick: () => {
						this.saveSettings();
					}
				});
				// the window opens with nothing to save: the button says so to the screen reader too.
				// The option of the constructor cannot: ui.buttons resets the state of the button after
				// the base class has applied it, and the button never finds its way back to the enabled look
				popupSave.setDisabled(true);
				popupSave.saveCounter = 0;
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:Settings:Save', () => {
					this.cache.get('popup').getPopupContainer().setAttribute('externalLinkIsWaiting', 'Y');
					popupSave.saveCounter++;
					popupSave.setWaiting();
				});
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:Settings:Saved', () => {
					popupSave.saveCounter--;
					if (popupSave.saveCounter <= 0) {
						this.cache.get('popup').getPopupContainer().setAttribute('externalLinkIsWaiting', 'N');
						popupSave.setDisabled(true);
					}
				});
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:Settings:Change', () => {
					popupSave.setDisabled(false);
				});
				main_core_events.EventEmitter.subscribe(this, 'Disk:ExternalLink:DataSet', () => {
					popupSave.setDisabled(true);
				});
				const popup = new main_popup.Popup({
					id: this.popupId,
					className: 'disk-external-link-popup',
					titleBar: main_core.Loc.getMessage('DISK_EXTENSION_EXTERNAL_LINK_TITLE'),
					content: this.getContainer(),
					autoHide: true,
					closeIcon: true,
					closeByEsc: true,
					overlay: true,
					focusTrap: true,
					cacheable: false,
					minWidth: 410,
					events: {
						onClose: () => {
							this.cache.delete('popup');
						}
					},
					buttons: [popupSave, new ui_buttons.CloseButton({
						dataset: {
							testid: 'disk-external-link-settings-close'
						},
						events: {
							click: function () {
								popup.close();
							}
						}
					})]
				});
				popup.getPopupContainer().setAttribute('data-testid', 'disk-external-link-settings-window');
				popup.getPopupContainer().setAttribute('externalLinkIsSet', this.data.id > 0 ? 'Y' : 'N');
				popup.getPopupContainer().setAttribute('settingsAreShown', this.cache.get('settingsAreShown') === 'Y' ? 'Y' : 'N');
				return popup;
			});
		}
		show() {
			this.getPopup().show();
		}
	}

	class InputSimple extends Input {
		constructor(objectId, data, options) {
			super(objectId, data, options);
		}
		static getExtendedInputClass() {
			return InputExtended;
		}
		openSettingsPopup() {
			const objectId = this.getSharingAccessPopupObjectId();
			if (objectId === null) {
				return super.openSettingsPopup();
			}
			if (!this.canEditSettings()) {
				return null;
			}
			return main_core.Runtime.loadExtension('disk.sharing-access-popup').then(({
				SharingPopupDialog
			}) => {
				return new SharingPopupDialog().open({
					objectId,
					initialTab: 'public',
					onAfterHide: () => {
						void this.reload();
					}
				});
			},
			// only an unreachable extension falls back: a failure inside the popup itself has to
			// stay visible instead of turning into a silent switch to the legacy settings
			() => super.openSettingsPopup());
		}

		// null - the modern popup does not apply to this object and the extended one opens instead
		getSharingAccessPopupObjectId() {
			return null;
		}
		static showPopup(objectId, data = null) {
			const className = this.getExtendedInputClass();
			const res = new className(objectId, data);
			if (data === null) {
				res.reload();
			} else
				// This behaviour is appropriate for current task
				{
					res.showSettings();
				}
			res.show();
		}
	}

	class InputSimpleForObject extends InputSimple {
		getSharingAccessPopupObjectId() {
			// the server decides whether the modern popup applies; the client does not compute it
			return this.data?.supportsSharingAccessPopup === true ? this.objectId : null;
		}
	}

	class InputExtendedForTrackedObject extends InputExtended {
		getBackend() {
			return BackendForTrackedObject;
		}
	}

	class InputSimpleForTrackedObject extends InputSimple {
		constructor(objectId, data, options) {
			super(objectId, data, options);
		}
		getBackend() {
			return BackendForTrackedObject;
		}
		getSharingAccessPopupObjectId() {
			// the popup works with the real disk object, not with the tracked one
			const realObjectId = parseInt(this.data?.objectId, 10);
			return realObjectId > 0 ? realObjectId : null;
		}
		static getExtendedInputClass() {
			return InputExtendedForTrackedObject;
		}
	}

	class InputExtendedForUnifiedLink extends InputExtended {
		constructor(objectId, data, options) {
			super(objectId, data, options);
			this.objectId = objectId; // override for unified link, since here objectId is unique code represented as a string
		}
		getBackend() {
			return BackendForUnifiedLink;
		}
	}

	class InputSimpleForUnifiedLink extends InputSimple {
		constructor(objectId, data, options) {
			super(objectId, data, options);
		}
		getBackend() {
			return BackendForUnifiedLink;
		}
		static getExtendedInputClass() {
			return InputExtendedForUnifiedLink;
		}
	}

	exports.ExternalLink = InputSimple;
	exports.ExternalLinkForObject = InputSimpleForObject;
	exports.ExternalLinkForTrackedObject = InputSimpleForTrackedObject;
	exports.ExternalLinkForUnifiedLink = InputSimpleForUnifiedLink;

})(this.BX.Disk = this.BX.Disk || {}, window, BX, BX.Event, BX.UI.Notification, window, BX, BX, BX.UI, BX.UI, BX.Main, BX.UI, BX.Main);
//# sourceMappingURL=external-link.bundle.js.map
