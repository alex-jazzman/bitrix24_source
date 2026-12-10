/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, ui_feedback_form) {
	'use strict';

	class PartnerFormType {
		static ORDER = 'order';
		static FEEDBACK = 'feedback';
		static REFUSAL_CHECKOUT = 'refusal_checkout';
		static REFUSAL = 'refusal';
	}

	class PartnerForm {
		static show(params) {
			ui_feedback_form.Form.open(this.#getSliderParams(params, PartnerFormType.ORDER));
		}
		static showFeedback(params) {
			ui_feedback_form.Form.open(this.#getSliderParams(params, PartnerFormType.FEEDBACK));
		}
		static showRefusal(params) {
			ui_feedback_form.Form.open(this.#getSliderParams(params, PartnerFormType.REFUSAL));
		}
		static showRefusalFromCheckout(params) {
			ui_feedback_form.Form.open(this.#getSliderParams(params, PartnerFormType.REFUSAL_CHECKOUT));
		}
		static renderInline(params) {
			const requestParams = this.initParams(params);
			const {
				node,
				...requestData
			} = requestParams;
			return main_core.ajax.runAction('ui.feedback.loadData', {
				json: requestData
			}).then(response => {
				const data = response.data && response.data.params ? response.data.params : {};
				const formParams = {
					...requestParams,
					id: data.id,
					form: data.form,
					portal: data.portal,
					presets: data.presets
				};
				if (!main_core.Type.isStringFilled(formParams.title)) {
					formParams.title = data.title;
				}
				return new ui_feedback_form.Form(formParams);
			});
		}
		static #getSliderParams(params, type) {
			const formParams = this.initParams(params, type);
			// initParams() hides the title by default for inline forms; the slider keeps it unless the caller hides it
			formParams.showTitle = formParams.showTitle || params.showTitle !== false;
			return formParams;
		}
		static initParams(params, type = PartnerFormType.ORDER) {
			const formParams = {
				id: params.id,
				forms: this.getFormsByType(type),
				portalUri: main_core.Extension.getSettings('ui.feedback.partnerform').get('partnerUri'),
				presets: {
					...main_core.Extension.getSettings('ui.feedback.partnerform').get('partnerFeedbackPresets'),
					...(main_core.Type.isNil(params.presets) ? {
						source: params.source
					} : params.presets)
				},
				showTitle: params.showTitle === true,
				preserveBusiness: params.preserveBusiness === true
			};
			if (main_core.Type.isStringFilled(params.title)) {
				formParams.title = params.title;
				formParams.showTitle = true;
			}
			if (main_core.Type.isStringFilled(params.button)) {
				formParams.button = params.button;
			}
			if (!main_core.Type.isNil(params.node)) {
				formParams.node = params.node;
			}
			return formParams;
		}
		static getFormsByType(type) {
			switch (type) {
				case PartnerFormType.FEEDBACK:
					return main_core.Extension.getSettings('ui.feedback.partnerform').get('partnerFeedbackForms');
				case PartnerFormType.REFUSAL:
					return main_core.Extension.getSettings('ui.feedback.partnerform').get('partnerRefusalForms');
				case PartnerFormType.REFUSAL_CHECKOUT:
					return main_core.Extension.getSettings('ui.feedback.partnerform').get('partnerRefusalCheckoutForms');
				case PartnerFormType.ORDER:
				default:
					return main_core.Extension.getSettings('ui.feedback.partnerform').get('partnerForms');
			}
		}
	}

	exports.PartnerForm = PartnerForm;

})(this.BX.UI.Feedback = this.BX.UI.Feedback || {}, BX, BX.UI.Feedback);
//# sourceMappingURL=partner-form.bundle.js.map
