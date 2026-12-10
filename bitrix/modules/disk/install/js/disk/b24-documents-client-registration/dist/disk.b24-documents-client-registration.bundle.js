/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_popup, ui_buttons, ui_dialogs_messagebox, main_date) {
	'use strict';

	const DEFAULT_LANGUAGE_ID$1 = 'en';
	class ClientRegistration {
		popupContainerId = 'content-register-modal';
		constructor(options) {
			this.options = options;
			this.bindEvents();
		}
		bindEvents() {}
		start() {
			const allowedServerPromise = main_core.ajax.runAction('disk.api.integration.b24documents.listAllowedServers').then(response => {
				return response.data.servers;
			});
			const warning = main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_WARNING', {
				'#NAME#': this.#getServiceName()
			});
			const popupContent = main_core.Tag.render`
			<div class="ui-form" id="${this.popupContainerId}" style="padding-top: 20px">
				<div class="ui-form-row" style="display: none">
					<div class="ui-alert ui-alert-danger">
						<span class="ui-alert-message"></span>
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text">${main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_SELECT_SERVER_LABEL')}</div>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown">
							<div class="ui-ctl-after ui-ctl-icon-angle"></div>
							<select class="ui-ctl-element"></select>
						</div>
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-label">
						<div class="ui-ctl-label-text">${warning}</div>
					</div>
				</div>
			</div>
		`;
			const popup = new main_popup.Popup({
				overlay: true,
				height: 350,
				width: 350,
				content: popupContent,
				closeIcon: true,
				events: {
					onAfterClose: () => popup.destroy()
				},
				buttons: [new ui_buttons.SaveButton({
					text: main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_BUTTON'),
					onclick: this.handleClickRegister.bind(this)
				})]
			});
			popup.show();
			allowedServerPromise.then(servers => {
				const select = popupContent.querySelector('select');
				servers.forEach(server => {
					const regionSuffix = server.region ? ` (${server.region})` : '';
					select.add(main_core.Tag.render`<option value="${server.proxy}">${server.proxy}${regionSuffix}</option>`);
				});
			});
		}
		#getSelectedServer() {
			const selectNode = document.querySelector(`#${this.popupContainerId} select`);
			if (!selectNode) {
				return '';
			}
			return selectNode.value;
		}
		#getLanguageId() {
			return main_core.Loc.hasMessage('LANGUAGE_ID') ? main_core.Loc.getMessage('LANGUAGE_ID') : DEFAULT_LANGUAGE_ID$1;
		}
		#getServiceName() {
			return main_core.Extension.getSettings('disk.b24-documents-client-registration').get('serviceName');
		}
		#showOnlyErrorRowInPopup(message) {
			const rows = document.querySelectorAll(`#${this.popupContainerId} .ui-form-row`);
			rows.forEach(row => {
				row.style.display = 'none';
			});
			rows[0].style.display = '';
			rows[0].querySelector('.ui-alert-message').textContent = message;
		}
		handleClickRegister(button, event) {
			button.setDisabled();
			const loader = new BX.Loader({
				target: button.getContainer(),
				size: 45
			});
			loader.show();
			main_core.ajax.runAction('disk.api.integration.b24documents.registerCloudClient', {
				data: {
					serviceUrl: this.#getSelectedServer(),
					languageId: this.#getLanguageId()
				}
			}).then(() => {
				document.location.reload();
			}).catch(response => {
				console.warn('Registration error', response);
				loader.hide();
				this.#showOnlyErrorRowInPopup(this.#buildUsefulErrorText(response.errors || []));
			});
		}
		#buildUsefulErrorText(errors) {
			for (const error of errors) {
				if (error.code === 'tariff_restriction') {
					return main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_ERROR_AFTER_REG', {
						'#NAME#': this.#getServiceName()
					});
				}
				if (error.code === 'should_show_in_ui') {
					return error.message;
				}
				if (error.code === 'domain_verification') {
					return main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_ERROR_DOMAIN_VERIFICATION', {
						'#NAME#': this.#getServiceName(),
						'#DOMAIN#': error.customData.domain
					});
				}
			}
			return main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_ERROR_COMMON');
		}
	}

	const DEFAULT_LANGUAGE_ID = 'en';
	class ClientUnRegistration {
		popupContainerId = 'content-register-modal';
		constructor(options) {
			this.options = options;
			this.bindEvents();
		}
		bindEvents() {}
		start() {
			this.messageBox = ui_dialogs_messagebox.MessageBox.create({
				title: main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_UNREGISTRATION_TITLE', {
					'#NAME#': this.#getServiceName()
				}),
				message: main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_UNREGISTRATION_MSG', {
					'#NAME#': this.#getServiceName()
				}),
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_UNREGISTRATION_UNREGISTER_BTN'),
				onOk: () => {
					console.log(this);
					this.handleClickUnregister();
				}
			});
			this.messageBox.show();
		}
		#getLanguageId() {
			return main_core.Loc.hasMessage('LANGUAGE_ID') ? main_core.Loc.getMessage('LANGUAGE_ID') : DEFAULT_LANGUAGE_ID;
		}
		#getServiceName() {
			return main_core.Extension.getSettings('disk.b24-documents-client-registration').get('serviceName');
		}
		handleClickUnregister() {
			main_core.ajax.runAction('disk.api.integration.b24documents.unregisterCloudClient', {
				data: {
					languageId: this.#getLanguageId()
				}
			}).then(() => {
				document.location.reload();
			}).catch(response => {
				console.warn('Unregistration error', response);
				this.messageBox.setMessage(this.#buildUsefulErrorText(response.errors || []));
			});
		}
		#buildUsefulErrorText(errors) {
			for (const error of errors) {
				if (error.code === 'should_show_in_ui') {
					return error.message;
				}
			}
			return main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_UNREGISTRATION_ERROR_COMMON');
		}
	}

	const ACTION_PREFIX = 'disk.api.integration.b24documents.';
	class VibeofficeConnectionApi {
		getState() {
			return this.#request('getVibeofficeState');
		}
		connect(serviceUrl, languageId) {
			return this.#request('connectVibeoffice', {
				serviceUrl,
				languageId
			});
		}
		restore(serviceUrl, languageId, compromised, confirmedDomain) {
			return this.#request('restoreVibeoffice', {
				serviceUrl,
				languageId,
				compromised: compromised ? 'Y' : 'N',
				confirmedDomain: confirmedDomain ?? ''
			});
		}
		check() {
			return this.#request('checkVibeoffice');
		}
		rotate() {
			return this.#request('rotateVibeofficeKey');
		}
		setEnabled(enabled) {
			return this.#request('setVibeofficeEnabled', {
				enabled: enabled ? 'Y' : 'N'
			});
		}
		async #request(action, data = {}) {
			try {
				const response = await main_core.ajax.runAction(`${ACTION_PREFIX}${action}`, {
					data
				});
				if (!main_core.Type.isPlainObject(response?.data)) {
					throw new TypeError('Missing action response');
				}
				return response.data;
			} catch (response) {
				throw this.#normalizeError(response);
			}
		}
		#normalizeError(response) {
			const error = Array.isArray(response?.errors) ? response.errors[0] : null;
			if (!main_core.Type.isStringFilled(error?.code)) {
				return {
					code: 'vibeoffice_request_interrupted',
					data: {}
				};
			}
			const customData = main_core.Type.isPlainObject(error.customData) ? error.customData : {};
			if (error.code === 'vibeoffice_quiet_required') {
				return {
					code: error.code,
					data: this.#quietData(customData)
				};
			}
			if (error.code === 'vibeoffice_domain_confirmation_required' || error.code === 'domain_verification') {
				return {
					code: error.code,
					data: this.#domainData(customData)
				};
			}
			return {
				code: error.code,
				data: {}
			};
		}
		#quietData(customData) {
			const data = {};
			if (main_core.Type.isBoolean(customData.enabled)) {
				data.enabled = customData.enabled;
			}
			for (const field of ['activeSessions', 'pendingDeliveries']) {
				if (Number.isSafeInteger(customData[field]) && customData[field] >= 0) {
					data[field] = customData[field];
				}
			}
			return data;
		}
		#domainData(customData) {
			const data = {};
			for (const field of ['requestDomain', 'domain']) {
				if (main_core.Type.isString(customData[field])) {
					data[field] = customData[field];
				}
			}
			return data;
		}
	}

	const PROBE_TIMEOUT_SECONDS = 10;
	const ERROR_SUFFIXES = {
		vibeoffice_protocol_unsupported: 'PROTOCOL_UNSUPPORTED',
		vibeoffice_http_not_allowed: 'HTTP_NOT_ALLOWED',
		vibeoffice_restore_required: 'RESTORE_REQUIRED',
		vibeoffice_unknown_key: 'UNKNOWN_KEY',
		vibeoffice_confirm_incomplete: 'CONFIRM_INCOMPLETE',
		vibeoffice_domain_confirmation_required: 'DOMAIN_CONFIRMATION_REQUIRED',
		vibeoffice_platform_unavailable: 'PLATFORM_UNAVAILABLE',
		vibeoffice_documentproxy_unavailable: 'DOCUMENTPROXY_UNAVAILABLE',
		vibeoffice_request_interrupted: 'REQUEST_INTERRUPTED',
		vibeoffice_service_outdated: 'SERVICE_OUTDATED',
		tariff_restriction: 'TARIFF_RESTRICTION',
		domain_verification: 'DOMAIN_VERIFICATION',
		vibeoffice_box_only: 'BOX_ONLY',
		vibeoffice_custom_server_selected: 'CUSTOM_SERVER_SELECTED',
		vibeoffice_local_override: 'LOCAL_OVERRIDE',
		vibeoffice_quiet_required: 'QUIET_REQUIRED',
		vibeoffice_operation_in_progress: 'OPERATION_IN_PROGRESS',
		vibeoffice_not_connected: 'NOT_CONNECTED',
		vibeoffice_not_activated: 'NOT_ACTIVATED',
		vibeoffice_activation_failed: 'ACTIVATION_FAILED',
		vibeoffice_invalid_enabled: 'INVALID_ENABLED',
		access_denied: 'ACCESS_DENIED'
	};
	const PROBE_SUFFIXES = {
		egress_blocked: 'EGRESS_BLOCKED',
		dns: 'DNS',
		connect: 'CONNECT',
		tls: 'TLS',
		timeout: 'TIMEOUT',
		http_status: 'HTTP_STATUS',
		probe_unknown: 'PROBE_UNKNOWN'
	};
	function describe(prefix, replacements = {}) {
		return {
			text: main_core.Loc.getMessage(prefix, replacements),
			step: main_core.Loc.getMessage(`${prefix}_STEP`, replacements)
		};
	}
	function safeCount(value) {
		if (!Number.isSafeInteger(value) || value < 0) {
			return '—';
		}
		const language = main_core.Loc.getMessage('LANGUAGE_ID');
		const locale = language === 'kz' ? 'kk-KZ' : language;
		try {
			return new Intl.NumberFormat(main_core.Type.isStringFilled(locale) ? locale : undefined).format(value);
		} catch {
			return new Intl.NumberFormat().format(value);
		}
	}
	function safeDomain(value) {
		return main_core.Type.isString(value) ? main_core.Text.encode(value) : '—';
	}
	function describeError(error) {
		const suffix = Object.prototype.hasOwnProperty.call(ERROR_SUFFIXES, error?.code) ? ERROR_SUFFIXES[error.code] : 'COMMON';
		const data = error?.data ?? {};
		const replacements = {
			'#ACTIVE_SESSIONS#': safeCount(data.activeSessions),
			'#PENDING_DELIVERIES#': safeCount(data.pendingDeliveries),
			'#DOMAIN#': safeDomain(data.domain),
			'#REQUEST_DOMAIN#': safeDomain(data.requestDomain)
		};
		const description = describe(`JS_B24_DOCUMENTS_VO_ERR_${suffix}`, replacements);
		if (suffix === 'TARIFF_RESTRICTION') {
			description.step = main_core.Loc.getMessage('JS_B24_DOCUMENTS_VO_ERR_SERVICE_OUTDATED_STEP', replacements);
		}
		return description;
	}
	function describeProbe(probe) {
		if (probe?.ok === true) {
			return describe('JS_B24_DOCUMENTS_VO_PROBE_OK');
		}
		let suffix = Object.prototype.hasOwnProperty.call(PROBE_SUFFIXES, probe?.reason) ? PROBE_SUFFIXES[probe.reason] : 'PROBE_UNKNOWN';
		if (probe?.reason === 'http_status' && probe.status === 401) {
			suffix = 'HTTP_STATUS_401';
		}
		const replacements = {
			'#STATUS#': Number.isInteger(probe?.status) && probe.status >= 100 && probe.status <= 599 ? String(probe.status) : '—'
		};
		if (suffix === 'TIMEOUT') {
			replacements['#TIMEOUT#'] = main_date.DurationFormat.createFromSeconds(PROBE_TIMEOUT_SECONDS).format({
				format: 's',
				style: 'long'
			});
		}
		return describe(`JS_B24_DOCUMENTS_VO_PROBE_${suffix}`, replacements);
	}

	class VibeofficeConnectionPanel {
		#container;
		#api;
		#state;
		#servers;
		#manualCredentialsReadable;
		#selectedServer = '';
		#busy = false;
		#confirming = false;
		#stateUncertain = false;
		#restoreRequired = false;
		#description = null;
		constructor({
			container,
			api,
			initialState,
			servers = [],
			manualCredentialsReadable = false
		}) {
			this.#container = container;
			this.#api = api ?? new VibeofficeConnectionApi();
			this.#state = initialState;
			this.#servers = servers;
			this.#manualCredentialsReadable = manualCredentialsReadable === true;
			this.#selectedServer = servers[0]?.proxy ?? '';
		}
		render() {
			main_core.Dom.clean(this.#container);
			const state = this.#state;
			if (!state.box) {
				return;
			}
			main_core.Dom.append(this.#region(), this.#container);
			if (this.#needsServer()) {
				main_core.Dom.append(this.#serverSelector(), this.#container);
			}
			const actions = main_core.Tag.render`<div class="ui-btn-container ui-btn-container-spacing"></div>`;
			if (!state.managed) {
				this.#button(actions, 'connect', () => this.#connect());
			}
			this.#button(actions, 'check', () => this.#check());
			this.#button(actions, 'restore', () => this.#confirm('restore'));
			if (state.managed) {
				this.#button(actions, 'rotate', () => this.#confirm('rotate'));
			}
			if (state.managed ? state.activated : this.#manualCredentialsReadable) {
				const action = state.enabled ? 'disable' : 'enable';
				this.#button(actions, action, () => {
					if (state.enabled) {
						this.#confirm('disable');
					} else {
						void this.#run(() => this.#api.setEnabled(true));
					}
				});
			}
			main_core.Dom.append(actions, this.#container);
		}
		#region() {
			const state = this.#state;
			const region = main_core.Tag.render`<div role="status" aria-live="polite"></div>`;
			region.setAttribute('aria-label', this.#message('PANEL_ARIA'));
			const stateSuffix = {
				none: 'NONE',
				issued: 'ISSUED',
				confirmed: 'CONNECTED'
			}[state.keyState] ?? 'NONE';
			main_core.Dom.append(this.#text(this.#message(`STATE_${stateSuffix}`)), region);
			main_core.Dom.append(this.#text(this.#message(state.enabled ? 'STATE_ENABLED' : 'STATE_DISABLED')), region);
			main_core.Dom.append(this.#text(this.#domainText()), region);
			for (const [visible, suffix] of [[state.customServerSelected, 'CUSTOM_SERVER'], [state.localOverride, 'LOCAL_OVERRIDE']]) {
				if (visible) {
					main_core.Dom.append(this.#text(this.#message(`STATE_${suffix}`)), region);
				}
			}
			if (Number.isSafeInteger(state.previousUntil) && state.previousUntil > 0) {
				const date = main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), state.previousUntil);
				main_core.Dom.append(this.#text(this.#message('STATE_PREVIOUS_UNTIL', {
					'#DATE#': date
				})), region);
			}
			const description = this.#description ?? (this.#needsServer() && !this.#selectedServer ? describeError({
				code: 'server_list_unavailable',
				data: {}
			}) : null);
			if (description) {
				main_core.Dom.append(this.#text(description.text), region);
				main_core.Dom.append(this.#text(description.step), region);
			}
			return region;
		}
		async #connect() {
			await this.#run(() => this.#api.connect(this.#serviceUrl(), this.#languageId()), true);
		}
		#message(suffix, replacements = {}) {
			return main_core.Loc.getMessage(`JS_B24_DOCUMENTS_VO_${suffix}`, replacements);
		}
		#text(text) {
			const element = main_core.Tag.render`<div></div>`;
			element.textContent = text;
			return element;
		}
		#domainText() {
			return this.#message('STATE_DOMAIN', {
				'#DOMAIN#': this.#state.requestDomain
			});
		}
		#needsServer() {
			return !this.#state.hasStoredRegistration;
		}
		#serviceUrl() {
			return this.#needsServer() ? this.#selectedServer : '';
		}
		#languageId() {
			return main_core.Loc.hasMessage('LANGUAGE_ID') ? main_core.Loc.getMessage('LANGUAGE_ID') : 'en';
		}
		#serverSelector() {
			const label = main_core.Tag.render`<label class="ui-form-row"></label>`;
			main_core.Dom.append(this.#text(main_core.Loc.getMessage('JS_B24_DOCUMENTS_CLIENT_REGISTRATION_SELECT_SERVER_LABEL')), label);
			const select = main_core.Tag.render`<select class="ui-ctl-element"></select>`;
			for (const server of this.#servers) {
				const option = main_core.Tag.render`<option></option>`;
				option.value = server.proxy;
				option.textContent = server.region ? `${server.proxy} (${server.region})` : server.proxy;
				main_core.Dom.append(option, select);
			}
			select.value = this.#selectedServer;
			select.disabled = this.#busy || this.#confirming || this.#stateUncertain;
			main_core.Event.bind(select, 'change', () => {
				this.#selectedServer = select.value;
			});
			main_core.Dom.append(select, label);
			return label;
		}
		#button(container, action, onClick) {
			const registration = action === 'connect' || action === 'restore';
			const unavailable = registration && (this.#state.localOverride || this.#state.customServerSelected || this.#needsServer() && !this.#selectedServer);
			const disabled = this.#busy || this.#confirming || unavailable || this.#stateUncertain && action !== 'check';
			const highlighted = action === 'connect' || action === 'restore' && this.#restoreRequired;
			const button = new ui_buttons.Button({
				text: this.#message(`BTN_${action.toUpperCase()}`),
				color: highlighted ? ui_buttons.ButtonColor.PRIMARY : ui_buttons.ButtonColor.LIGHT_BORDER,
				tag: ui_buttons.Button.Tag.BUTTON,
				onclick: () => {
					if (!disabled) {
						onClick();
					}
				}
			});
			button.setDisabled(disabled);
			const element = button.render();
			element.setAttribute('type', 'button');
			element.dataset.action = action;
			main_core.Dom.append(element, container);
		}
		#checkbox(content, field, text) {
			const label = main_core.Tag.render`
			<label class="ui-ctl ui-ctl-checkbox">
				<input type="checkbox" class="ui-ctl-element">
			</label>
		`;
			const input = label.querySelector('input');
			input.dataset.field = field;
			const caption = main_core.Tag.render`<span class="ui-ctl-label-text"></span>`;
			caption.textContent = text;
			main_core.Dom.append(caption, label);
			main_core.Dom.append(label, content);
			return input;
		}
		#confirm(action) {
			const content = this.#text(this.#message(`CONFIRM_${action.toUpperCase()}`));
			let compromised = null;
			let domain = null;
			const requestDomain = this.#state.requestDomain;
			const serviceUrl = this.#serviceUrl();
			if (action === 'restore') {
				main_core.Dom.append(this.#text(this.#domainText()), content);
				compromised = this.#checkbox(content, 'compromised', this.#message('RESTORE_COMPROMISED'));
				if (main_core.Type.isStringFilled(this.#state.domain) && this.#state.domain !== requestDomain) {
					domain = this.#checkbox(content, 'domain', this.#message('CONFIRM_DOMAIN', {
						'#REQUEST_DOMAIN#': requestDomain,
						'#DOMAIN#': this.#state.domain
					}));
				}
			}
			this.#confirming = true;
			this.render();
			const dialog = ui_dialogs_messagebox.MessageBox.create({
				message: content,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: this.#message(`BTN_${action.toUpperCase()}`),
				onOk: () => {
					if (domain && !domain.checked) {
						domain.focus();
						return false;
					}
					this.#confirming = false;
					const request = {
						restore: () => this.#api.restore(serviceUrl, this.#languageId(), compromised.checked, domain ? requestDomain : ''),
						rotate: () => this.#api.rotate(),
						disable: () => this.#api.setEnabled(false)
					}[action];
					void this.#run(request, action !== 'disable');
					return true;
				},
				popupOptions: {
					events: {
						onPopupClose: () => {
							this.#confirming = false;
							this.render();
						}
					}
				}
			});
			dialog.show();
		}
		async #check() {
			if (this.#stateUncertain) {
				await this.#run(async () => ({
					state: await this.#api.getState()
				}));
				return;
			}
			await this.#run(() => this.#api.check());
		}
		async #run(request, checkAfter = false) {
			if (this.#busy) {
				return;
			}
			this.#busy = true;
			this.#description = null;
			this.render();
			try {
				this.#apply(await request());
				if (checkAfter) {
					this.#apply(await this.#api.check());
				}
				this.#restoreRequired = false;
				this.#stateUncertain = false;
			} catch (error) {
				this.#description = describeError(error);
				this.#restoreRequired = ['vibeoffice_restore_required', 'vibeoffice_unknown_key'].includes(error?.code);
				if (['vibeoffice_request_interrupted', 'vibeoffice_feature_change_failed'].includes(error?.code)) {
					this.#stateUncertain = true;
					try {
						this.#state = await this.#api.getState();
						this.#stateUncertain = false;
					} catch {
						// Recovery stays blocked until a subsequent state read succeeds.
					}
				}
			} finally {
				this.#busy = false;
				this.render();
			}
		}
		#apply(result) {
			this.#state = result.state;
			if (result.probe) {
				this.#description = describeProbe(result.probe);
			}
		}
	}

	exports.ClientRegistration = ClientRegistration;
	exports.ClientUnRegistration = ClientUnRegistration;
	exports.VibeofficeConnectionPanel = VibeofficeConnectionPanel;

})(this.BX.Disk.B24Documents = this.BX.Disk.B24Documents || {}, BX, BX.Main, BX.UI, BX.UI.Dialogs, BX.Main);
//# sourceMappingURL=disk.b24-documents-client-registration.bundle.js.map
