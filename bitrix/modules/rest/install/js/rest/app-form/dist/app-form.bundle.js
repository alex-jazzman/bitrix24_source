/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	class Provider {
		fetch() {
			return new Promise();
		}
	}

	class ConfigProvider extends Provider {
		#clientId;
		#type;
		constructor(clientId, eventType) {
			super();
			this.#clientId = clientId;
			this.#type = eventType;
		}
		fetch() {
			return main_core.ajax.runAction('rest.controller.appform.getConfig', {
				data: {
					clientId: this.#clientId,
					type: this.#type
				}
			});
		}
	}

	const EventType = {
		INSTALL: 'OnAppSettingsInstall',
		CHANGE: 'OnAppSettingsChange',
		DISPLAY: 'OnAppSettingsDisplay'
	};

	const LOADER_SLIDER_URL = 'rest:app-form.loader';
	class AppForm {
		#url = '/marketplace/app/settings/';
		#width = 575;
		#options;
		constructor(options) {
			this.#options = options;
		}
		show() {
			top.BX.SidePanel.Instance.open(this.#url, {
				width: this.#width,
				requestMethod: 'post',
				requestParams: this.#options,
				allowChangeHistory: false
			});
		}
		static sliderLoader() {
			top.BX.SidePanel.Instance.open(LOADER_SLIDER_URL, {
				width: 575,
				// The slider shows its own loader until the content promise settles; buildByAppWithLoader closes the
				// slider once the config request is over, so the promise never settles
				contentCallback: () => new Promise(() => {}),
				requestMethod: 'post',
				allowChangeHistory: false
			});
		}
		static buildByApp(clientId, eventType) {
			const provider = new ConfigProvider(clientId, eventType);
			return provider.fetch().then(response => {
				return new AppForm(response.data);
			});
		}
		static buildByAppWithLoader(clientId, eventType) {
			const provider = new ConfigProvider(clientId, eventType);
			AppForm.sliderLoader();
			const closeLoader = () => {
				const slider = top.BX.SidePanel.Instance.getSlider(LOADER_SLIDER_URL);
				slider?.close(true, () => slider.destroy());
			};

			// ajax.runAction answers with the legacy BX.Promise, which has no finally
			return Promise.resolve(provider.fetch()).finally(closeLoader).then(response => {
				return new AppForm(response.data);
			});
		}
	}

	exports.AppForm = AppForm;
	exports.EventType = EventType;

})(this.BX.Rest = this.BX.Rest || {}, BX);
//# sourceMappingURL=app-form.bundle.js.map
