/* eslint-disable */
(function (exports, main_core, ui_accessrights_v2, ui_dialogs_messagebox) {
	'use strict';

	const MANUAL_START_CONFIRMATION_REQUIRED = 'BIZPROC_MANUAL_START_CONFIRMATION_REQUIRED';
	class ConfigPermissions {
		#options;
		#app = null;
		#isManualStartRightsConfirmed = false;
		constructor(options) {
			const configPermissions = this;
			const additionalSaveParams = {
				...options.additionalSaveParams
			};
			Object.defineProperty(additionalSaveParams, 'manualStartRightsConfirmed', {
				enumerable: true,
				get() {
					return configPermissions.#isManualStartRightsConfirmed || undefined;
				}
			});
			this.#options = {
				...options,
				additionalSaveParams,
				isSaveErrorHandled: response => {
					return response.errors?.some(({
						code
					}) => code === MANUAL_START_CONFIRMATION_REQUIRED) ?? false;
				}
			};
		}
		draw() {
			this.#app = new ui_accessrights_v2.App(this.#options);
			this.#app.draw();
			return this;
		}
		sendActionRequest() {
			const app = this.#app;
			if (app === null) {
				return Promise.reject(new Error('ConfigPermissions is not drawn'));
			}
			return app.sendActionRequest().catch(response => {
				const confirmation = response.errors?.find(({
					code
				}) => code === MANUAL_START_CONFIRMATION_REQUIRED);
				if (!confirmation) {
					return Promise.reject(response);
				}
				return this.#confirmManualStartRights().then(isConfirmed => {
					if (!isConfirmed) {
						return undefined;
					}
					this.#isManualStartRightsConfirmed = true;
					return app.sendActionRequest();
				});
			});
		}
		fireEventReset() {
			this.#app?.fireEventReset();
		}
		#confirmManualStartRights() {
			return new Promise(resolve => {
				ui_dialogs_messagebox.MessageBox.confirm(main_core.Loc.getMessage('BIZPROC_ACCESS_MANUAL_START_CONFIRMATION_PROMPT'), main_core.Loc.getMessage('BIZPROC_ACCESS_MANUAL_START_CONFIRMATION_TITLE'), () => {
					resolve(true);
					return true;
				}, main_core.Loc.getMessage('BIZPROC_ACCESS_MANUAL_START_CONFIRMATION_SAVE'), () => {
					resolve(false);
					return true;
				});
			});
		}
	}
	main_core.Reflection.namespace('BX.Bizproc').ConfigPermissions = ConfigPermissions;

	exports.ConfigPermissions = ConfigPermissions;

})(this.window = this.window || {}, BX, BX.UI.AccessRights.V2, BX.UI.Dialogs);
//# sourceMappingURL=script.js.map
