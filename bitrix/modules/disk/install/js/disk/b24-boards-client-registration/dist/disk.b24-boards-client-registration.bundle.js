/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_popup, ui_buttons, ui_dialogs_messagebox) {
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
			const allowedServerPromise = main_core.ajax.runAction('disk.api.integration.b24boards.listAllowedServers').then(response => {
				return response.data.servers;
			});
			const warning = main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_REGISTRATION_WARNING', {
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
						<div class="ui-ctl-label-text">${main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_REGISTRATION_SELECT_SERVER_LABEL')}</div>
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
				height: 280,
				width: 350,
				content: popupContent,
				closeIcon: true,
				events: {
					onAfterClose: () => popup.destroy()
				},
				buttons: [new ui_buttons.SaveButton({
					text: main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_REGISTRATION_BUTTON'),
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
			return main_core.Extension.getSettings('disk.b24-boards-client-registration').get('serviceName');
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
			main_core.ajax.runAction('disk.api.integration.b24boards.registerCloudClient', {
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
					return main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_REGISTRATION_ERROR_AFTER_REG', {
						'#NAME#': this.#getServiceName()
					});
				}
				if (error.code === 'should_show_in_ui') {
					return error.message;
				}
				if (error.code === 'domain_verification') {
					return main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_REGISTRATION_ERROR_DOMAIN_VERIFICATION', {
						'#NAME#': this.#getServiceName(),
						'#DOMAIN#': error.customData.domain
					});
				}
			}
			return main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_REGISTRATION_ERROR_COMMON');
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
				title: main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_UNREGISTRATION_TITLE', {
					'#NAME#': this.#getServiceName()
				}),
				message: main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_UNREGISTRATION_MSG', {
					'#NAME#': this.#getServiceName()
				}),
				buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_UNREGISTRATION_UNREGISTER_BTN'),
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
			return main_core.Extension.getSettings('disk.b24-boards-client-registration').get('serviceName');
		}
		handleClickUnregister() {
			main_core.ajax.runAction('disk.api.integration.b24boards.unregisterCloudClient', {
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
			return main_core.Loc.getMessage('JS_B24_BOARDS_CLIENT_UNREGISTRATION_ERROR_COMMON');
		}
	}

	exports.ClientRegistration = ClientRegistration;
	exports.ClientUnRegistration = ClientUnRegistration;

})(this.BX.Disk.B24Boards = this.BX.Disk.B24Boards || {}, BX, BX.Main, BX.UI, BX.UI.Dialogs);
//# sourceMappingURL=disk.b24-boards-client-registration.bundle.js.map
