/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_designTokens, ui_designTokens_air, ui_buttons, ui_system_checkbox, ui_system_dialog) {
	'use strict';

	class TaxGridApi {
		static async setMode(mode) {
			await main_core.ajax.runAction('crm.v2.Tax.VatGrid.setMode', {
				data: {
					mode
				}
			});
		}
		static async setProductRowTaxUniform(value) {
			await main_core.ajax.runAction('crm.v2.Tax.VatGrid.setProductRowTaxUniform', {
				data: {
					value
				}
			});
		}
	}

	class Settings {
		static async saveMode(mode) {
			await TaxGridApi.setMode(mode);
		}
		static async saveUniform(value, revert) {
			try {
				await TaxGridApi.setProductRowTaxUniform(value ? 'Y' : 'N');
			} catch (error) {
				revert();
				throw error;
			}
		}
	}

	const SLIDER_SAVE_STATUS_KEY = 'crmTaxGridSaved';
	const FORM_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';
	class TaxGridScreen {
		static #instance = null;
		#options;
		#checkbox = null;
		#topEventEmitter = null;
		#destroyed = false;
		#modeChangePending = false;
		constructor(options) {
			this.#options = options;
			this.#renderSettings();
			this.#bindFormClose();
			main_core.Event.bind(window, 'unload', this.#destroy);
		}
		static create(options) {
			TaxGridScreen.#instance?.destroy();
			TaxGridScreen.#instance = new TaxGridScreen(options);
			return TaxGridScreen.#instance;
		}
		static setMode(mode) {
			const instance = TaxGridScreen.#instance;
			if (instance && (mode === 'vat' || mode === 'document')) {
				void instance.#setMode(mode);
			}
		}
		static confirmDocumentDelete(title, message, path) {
			const instance = TaxGridScreen.#instance;
			if (instance) {
				instance.#confirmDocumentDelete(title, message, path);
			}
		}
		destroy() {
			this.#destroyed = true;
			this.#topEventEmitter?.unsubscribe(FORM_CLOSE_EVENT, this.#handleFormClose);
			this.#topEventEmitter = null;
			main_core.Event.unbind(window, 'unload', this.#destroy);
			if (TaxGridScreen.#instance === this) {
				TaxGridScreen.#instance = null;
			}
		}
		#destroy = () => {
			this.destroy();
		};
		#renderSettings() {
			const settings = document.getElementById('crm-tax-grid-settings');
			if (!settings || !this.#options.isVatMode) {
				return;
			}
			this.#renderUniform(settings);
		}
		#renderUniform(settings) {
			const checkbox = new ui_system_checkbox.Checkbox({
				checked: this.#options.productRowTaxUniform,
				onChange: ({
					checked
				}) => this.#saveUniform(checked)
			});
			this.#checkbox = checkbox;
			const wrapper = main_core.Tag.render`<div class="crm-tax-grid-uniform"></div>`;
			const label = main_core.Tag.render`
			<span class="crm-tax-grid-uniform__label">
				${main_core.Text.encode(main_core.Loc.getMessage('CRM_TAX_GRID_UNIFORM_TITLE') ?? '')}
			</span>
		`;
			const hint = main_core.Tag.render`
			<p class="crm-tax-grid-uniform__hint">
				${main_core.Text.encode(main_core.Loc.getMessage('CRM_TAX_GRID_UNIFORM_HINT') ?? '')}
			</p>
		`;
			const checkboxLabel = checkbox.render();
			main_core.Dom.append(label, checkboxLabel);
			main_core.Dom.append(checkboxLabel, wrapper);
			main_core.Dom.append(hint, wrapper);
			main_core.Dom.append(wrapper, settings);
		}
		async #saveUniform(value) {
			this.#checkbox?.setDisabled(true);
			try {
				await Settings.saveUniform(value, () => this.#checkbox?.setChecked(!value));
			} catch {
				this.#notifyError();
			} finally {
				this.#checkbox?.setDisabled(false);
			}
		}
		async #setMode(mode) {
			if (this.#modeChangePending || mode === 'vat' === this.#options.isVatMode) {
				return;
			}
			this.#modeChangePending = true;
			try {
				await Settings.saveMode(mode);
				window.location.reload();
			} catch {
				this.#modeChangePending = false;
				this.#notifyError();
			}
		}
		#confirmDocumentDelete(title, message, path) {
			const dialog = new ui_system_dialog.Dialog({
				title,
				content: main_core.Tag.render`<div>${main_core.Text.encode(message)}</div>`,
				hasOverlay: true,
				hasCloseButton: true,
				closeByEsc: true,
				closeByClickOutside: true,
				centerButtons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('CRM_TAX_GRID_DELETE'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						window.location.href = path;
						return {};
					}
				}), new ui_buttons.CancelButton({
					text: main_core.Loc.getMessage('CRM_TAX_GRID_CANCEL'),
					size: ui_buttons.ButtonSize.LARGE,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						dialog.hide();
						return {};
					}
				})]
			});
			dialog.show();
		}
		#bindFormClose() {
			this.#topEventEmitter = main_core.Reflection.getClass('top.BX.Event.EventEmitter');
			this.#topEventEmitter?.subscribe(FORM_CLOSE_EVENT, this.#handleFormClose, {
				compatMode: true
			});
		}
		#handleFormClose = event => {
			const slider = event.getSlider();
			if (this.#destroyed || !slider || slider.getData().get(SLIDER_SAVE_STATUS_KEY) !== true) {
				return;
			}
			this.#reloadGrid();
		};
		#reloadGrid() {
			if (this.#options.isVatMode) {
				BX.Main.gridManager.getInstanceById(this.#options.gridId)?.reload();
				return;
			}
			const legacyGrid = window[`bxGrid_${this.#options.gridId}`];
			legacyGrid?.Reload();
		}
		#notifyError() {
			BX.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('CRM_TAX_GRID_ERROR'),
				autoHide: true,
				autoHideDelay: 3000
			});
		}
	}

	exports.TaxGridScreen = TaxGridScreen;

})(this.BX.Crm = this.BX.Crm || {}, BX, window, window, BX.UI, BX.UI.System.Checkbox, BX.UI.System);
//# sourceMappingURL=tax-grid-screen.bundle.js.map
