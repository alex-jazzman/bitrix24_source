/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, biconnector_cardSelectPopup, biconnector_errorMessage, ui_notification, ui_buttons, ui_system_dialog) {
	'use strict';

	const ACTION_REBIND = 'rebind';
	const ACTION_DISABLE = 'disable';
	const ERROR_CONFIRMATION_REQUIRED = 'REBIND_GENERATION_CONFIRMATION_REQUIRED';
	function resolveConfirmationHtml(response) {
		const errors = response?.errors;
		if (!main_core.Type.isArray(errors)) {
			return null;
		}
		return errors.filter(error => main_core.Type.isObjectLike(error) && error.code === ERROR_CONFIRMATION_REQUIRED).map(error => biconnector_errorMessage.getUserFacingErrorHtml(error)).find(html => html !== null) ?? null;
	}
	class RebindSupersetPopup {
		#popup;
		#settingsUrl;
		constructor({
			settingsUrl = ''
		} = {}) {
			this.#settingsUrl = settingsUrl;
			this.#popup = new biconnector_cardSelectPopup.CardSelectPopup({
				title: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_TITLE'),
				applyButtonText: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_APPLY_BTN'),
				cancelButtonText: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_CANCEL_BTN'),
				cards: [{
					id: ACTION_REBIND,
					title: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_REBIND_TITLE'),
					description: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_REBIND_DESCRIPTION')
				}, {
					id: ACTION_DISABLE,
					title: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_DISABLE_TITLE'),
					description: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_DISABLE_DESCRIPTION')
				}]
			});
		}
		show() {
			this.#popup.show(action => {
				this.#handleAction(action);
			});
		}
		hide() {
			this.#popup.hide();
		}
		#handleAction(action) {
			switch (action) {
				case ACTION_REBIND:
					this.#popup.setLoading(true);
					this.#rebindSuperset();
					break;
				case ACTION_DISABLE:
					BX.SidePanel.Instance.open(this.#settingsUrl, {
						cacheable: false,
						width: 1034
					});
					break;
			}
		}
		#rebindSuperset(requestData = {}) {
			main_core.ajax.runAction('biconnector.superset.rebindSuperset', {
				data: requestData
			}).then(() => {
				location.reload();
			}).catch(response => {
				this.#processErrorResponse(response);
			});
		}
		#processErrorResponse(response) {
			const confirmationHtml = resolveConfirmationHtml(response);
			if (confirmationHtml !== null) {
				this.#showConfirmation(confirmationHtml);
				return;
			}
			ui_notification.Center.notify({
				content: biconnector_errorMessage.resolveErrorHtml(response, main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_ERROR'))
			});
			this.#popup.setLoading(false);
		}
		#showConfirmation(messageHtml) {
			const content = main_core.Tag.render`<div></div>`;
			content.innerHTML = messageHtml;
			let isConfirmed = false;
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_CONFIRM_TITLE'),
				content,
				width: 470,
				hasOverlay: true,
				events: {
					onHide: () => {
						if (!isConfirmed) {
							this.#popup.setLoading(false);
						}
					}
				},
				centerButtons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_CONFIRM_APPLY_BTN'),
					useAirDesign: true,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED_ALERT,
					dataset: {
						testid: 'biconnector-rebind-confirm-apply'
					},
					onclick: () => {
						isConfirmed = true;
						dialog.hide();
						this.#rebindSuperset({
							confirmed: true
						});
					}
				}), new ui_buttons.CancelButton({
					text: main_core.Loc.getMessage('BICONNECTOR_REBIND_POPUP_CONFIRM_CANCEL_BTN'),
					useAirDesign: true,
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.PLAIN,
					dataset: {
						testid: 'biconnector-rebind-confirm-cancel'
					},
					onclick: () => {
						dialog.hide();
					}
				})]
			});
			dialog.show();
		}
	}

	exports.RebindSupersetPopup = RebindSupersetPopup;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.BIConnector, BX.BIConnector, BX.UI.Notification, BX.UI, BX.UI.System);
//# sourceMappingURL=rebind-superset-popup.bundle.js.map
