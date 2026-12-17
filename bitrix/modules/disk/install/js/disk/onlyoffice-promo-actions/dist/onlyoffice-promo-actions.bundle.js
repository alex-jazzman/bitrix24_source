/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, ui_analytics, ui_feedback_form, ui_infoHelper, disk_onlyofficeSessionRestrictions, disk_popupLimits) {
	'use strict';

	class OnlyOfficePromoActions {
		action = null;
		isCreate = false;
		analytics = null;
		documentEditSessionLimit;
		isCloud;
		constructor(isCreate = false, analytics = null) {
			this.isCreate = isCreate;
			this.analytics = analytics;
			this.action = this.#getExtensionParam('action');
			this.documentEditSessionLimit = disk_onlyofficeSessionRestrictions.DocumentEditSessionLimit.getInstance();
			this.isCloud = this.#getExtensionParam('isCloud');
		}
		shouldShow() {
			if (this.#getExtensionParam('vibeofficeServesEditing') === true) {
				return false;
			}
			return this.#isActionDefined() && (this.#canEditBeRestrictedByTariff() || this.documentEditSessionLimit.isExceeded());
		}
		#canEditBeRestrictedByTariff() {
			return !this.#getExtensionParam('canUseEditByTariff');
		}
		show(target, needOverlay) {
			if (!this.#isActionDefined()) {
				return;
			}
			const actionType = this.action?.type;
			let limitReached = true;
			switch (actionType) {
				case 'slider':
					this.#showSlider();
					break;
				case 'sliderWithPopup':
					this.#showPopupWithSlider(target);
					break;
				case 'form':
					this.#showForm();
					break;
				case 'formWithPopup':
					this.#showPopupWithForm(target);
					break;
				case 'link':
					this.#showPopupWithLink(target);
					break;
				default:
					limitReached = false;
					console.error(`Unknown promo action type: ${actionType}`);
			}
			if (limitReached) {
				this.#notifyLimitReached();
			}
		}
		#notifyLimitReached() {
			main_core.ajax.runAction('disk.api.limitEncounter.documentEditSession', {});
		}
		#isActionDefined() {
			return this.action !== null && this.action.type !== 'boost';
		}
		#showPopupWithSlider(target) {
			if (!target) {
				console.error('OnlyofficePromoActions: target is not defined for slider with popup action');
			}
			this.#getPopupLimitsWithSlider().show(target);
			ui_analytics.sendData({
				tool: 'docs',
				category: 'docs',
				event: 'limit_popup_show',
				...this.analytics
			});
		}
		#getPopupLimitsWithSlider() {
			const popup = new disk_popupLimits.PopupLimits({
				isCloud: this.isCloud,
				popupId: String(Math.random()),
				isLimitEdit: !this.isCreate,
				submitButtonCallback: () => {
					const sliderCode = this.#showSlider();
					if (sliderCode !== '') {
						popup.hide();
						ui_analytics.sendData({
							tool: 'docs',
							category: 'docs',
							event: 'limit_popup_click',
							type: `sliderId_${sliderCode}`,
							...this.analytics
						});
					}
					return {};
				}
			});
			return popup;
		}
		#showSlider() {
			const sliderCode = this.action?.code || '';
			if (sliderCode === '') {
				return '';
			}
			ui_infoHelper.InfoHelper.show(sliderCode);
			return sliderCode;
		}
		#showForm() {
			const formOptions = this.action?.params?.formOptions;
			if (main_core.Type.isUndefined(formOptions)) {
				console.error('OnlyofficePromoActions: form options is required');
				return;
			}
			ui_feedback_form.Form.open(formOptions);
		}
		#showPopupWithForm(target) {
			if (!target) {
				console.error('OnlyofficePromoActions: target is not defined for form with popup action');
			}
			const formOptions = this.action?.params?.formOptions;
			if (main_core.Type.isUndefined(formOptions)) {
				console.error('OnlyofficePromoActions: form options is required');
				return;
			}
			const popupLimits = new disk_popupLimits.PopupLimits({
				isCloud: this.isCloud,
				popupId: String(Math.random()),
				isLimitEdit: !this.isCreate,
				submitButtonCallback: () => {
					popupLimits.hide();
					ui_feedback_form.Form.open(formOptions);
					ui_analytics.sendData({
						tool: 'docs',
						category: 'docs',
						event: 'limit_popup_click',
						type: 'feedback',
						...this.analytics
					});
					return {};
				}
			});
			popupLimits.show(target);
			ui_analytics.sendData({
				tool: 'docs',
				category: 'docs',
				event: 'limit_popup_show',
				...this.analytics
			});
		}
		#showPopupWithLink(target) {
			const url = this.action?.params?.url ?? null;
			if (!main_core.Type.isStringFilled(url)) {
				throw new Error('invalid url');
			}
			this.#getPopupLimitsWithLink(url).show(target);
			ui_analytics.sendData({
				tool: 'docs',
				category: 'docs',
				event: 'limit_popup_show',
				...this.analytics
			});
		}
		#getPopupLimitsWithLink(url) {
			const popup = new disk_popupLimits.PopupLimits({
				isCloud: this.isCloud,
				popupId: String(Math.random()),
				isLimitEdit: !this.isCreate,
				submitButtonCallback: () => {
					const isNewTab = this.action?.params?.isNewTab ?? true;
					const urlTarget = isNewTab ? '_blank' : '_self';
					popup.hide();
					window.open(url, urlTarget);
					ui_analytics.sendData({
						tool: 'docs',
						category: 'docs',
						event: 'limit_popup_click',
						type: 'helpdesk',
						...this.analytics
					});
					return {};
				}
			});
			return popup;
		}
		#getExtensionParam(paramName) {
			return main_core.Extension.getSettings('disk.onlyoffice-promo-actions').get(paramName);
		}
	}

	exports.OnlyOfficePromoActions = OnlyOfficePromoActions;

})(this.BX.Disk.OnlyOfficePromoActions = this.BX.Disk.OnlyOfficePromoActions || {}, BX, BX.UI.Analytics, BX.UI.Feedback, BX.UI, BX.Disk.OnlyOfficeSessionRestrictions, BX.Disk);
//# sourceMappingURL=onlyoffice-promo-actions.bundle.js.map
