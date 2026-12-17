/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports) {
	'use strict';

	/** @deprecated Document session boost details are available in My Plan. */
	class Button {
		// eslint-disable-next-line no-useless-constructor -- Preserve the public constructor signature.
		constructor(_options = {}) {
			// Legacy options no longer bind a button.
		}
		init() {
			// The document toolbar no longer mounts a boost button.
		}
		showWidget() {
			// The document session boost widget has been retired.
		}
		setOverlayToWidget() {
			// The compatibility widget has no overlay.
		}
	}

	class Checker {
		static isServiceAvailable(_code) {
			return false;
		}

		/**
		 * @returns {boolean}
		 */
		static isSessionBoostAvailable() {
			return false;
		}

		/**
		 * @deprecated
		 * @returns {false}
		 */
		static shouldShowPromoSessionBoost() {
			return false;
		}
	}

	/** @deprecated Document session boost details are available in My Plan. */
	class Widget {
		static #instance = null;

		// eslint-disable-next-line no-useless-constructor -- Preserve the public constructor signature.
		constructor(_service) {
			// The compatibility widget does not load the service.
		}
		static getInstance(service = '') {
			if (this.#instance === null) {
				this.#instance = new Widget(service);
			}
			return this.#instance;
		}
		bindTo(_node) {
			return this;
		}
		show() {
			return this;
		}
		toggle() {
			return this;
		}
		setOverlay() {
			return this;
		}
		destroy() {
			// The compatibility widget owns no resources.
		}
	}

	class Factory {
		static getSessionBoostButton(_containerId) {
			return new Button();
		}
		static getToolbarSessionBoostButton(_selector) {
			return new Button();
		}
		static getSessionBoostWidget() {
			return Widget.getInstance();
		}
	}

	exports.Button = Button;
	exports.Checker = Checker;
	exports.Factory = Factory;
	exports.Widget = Widget;

})(this.BX.Disk.PromoBoost = this.BX.Disk.PromoBoost || {});
//# sourceMappingURL=promo-boost.bundle.js.map
