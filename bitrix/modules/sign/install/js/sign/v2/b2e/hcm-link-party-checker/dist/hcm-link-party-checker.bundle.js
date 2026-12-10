/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_core_events, main_loader, sign_v2_b2e_hcmLinkMapping, sign_v2_b2e_hcmLinkEmployeeSelector) {
	'use strict';

	class HcmLinkPartyChecker extends main_core_events.EventEmitter {
		#container = null;
		#loaderContainer = null;
		#documentGroupUids = [];
		#enabled = false;
		#hcmLinkMapping;
		#hcmLinkEmployeeSelector;
		#loader;
		#api;
		constructor(options) {
			super();
			this.#api = options.api;
			this.#hcmLinkMapping = new sign_v2_b2e_hcmLinkMapping.HcmLinkMapping({
				api: this.#api
			});
			this.#hcmLinkEmployeeSelector = new sign_v2_b2e_hcmLinkEmployeeSelector.HcmLinkEmployeeSelector({
				api: this.#api
			});
			this.#container = this.#getContainer();
			this.#subscribeToEvents();
			this.setEventNamespace('BX.Sign.V2.B2e.HcmLinkPartyChecker');
		}
		render() {
			if (!this.#enabled) {
				return null;
			}
			return this.#getContainer();
		}
		setDocumentGroupUids(uids) {
			this.#documentGroupUids = uids;
			const lastUid = this.#documentGroupUids.at(-1);
			if (!main_core.Type.isStringFilled(lastUid)) {
				return;
			}
			this.#hcmLinkMapping.setDocumentUid(lastUid);
			this.#hcmLinkEmployeeSelector.setDocumentGroupUids(this.#documentGroupUids);
		}
		setEnabled(value) {
			this.#enabled = value;
			this.#hcmLinkMapping.setEnabled(this.#enabled);
			this.#hcmLinkEmployeeSelector.setEnabled(this.#enabled);
			this.#getLoader().destroy();
			main_core.Dom.hide(this.#getContainer());
			if (this.#enabled) {
				main_core.Dom.show(this.#getContainer());
			}
		}
		async check() {
			if (!this.#enabled) {
				this.emit('updateValidation', true);
				return;
			}
			this.emit('updateValidation', false);
			const checkers = [this.#hcmLinkMapping, this.#hcmLinkEmployeeSelector];
			for (const checker of checkers) {
				checker.hide();
			}
			this.#showLoader();
			for (const checker of checkers) {
				const result = await checker.check();
				if (result) {
					continue;
				}
				this.#getLoader().destroy();
				checker.show();
				this.emit('updateValidation', false);
				return;
			}
			this.#getLoader().destroy();
			this.emit('updateValidation', true);
		}
		#subscribeToEvents() {
			this.#hcmLinkMapping.subscribe('update', () => void this.check());
			this.#hcmLinkEmployeeSelector.subscribe('update', () => void this.check());
			// The removal of a member belongs to the wizard and not to the checker, so it is passed on.
			this.#hcmLinkMapping.subscribe('memberRemovedFromSigning', event => {
				this.emit('memberRemovedFromSigning', event.getData());
			});
		}
		#showLoader() {
			void this.#getLoader().show(this.#getLoaderContainer());
		}
		#getLoaderContainer() {
			if (!this.#loaderContainer) {
				this.#loaderContainer = main_core.Tag.render`
				<div 
					class="sign-b2e-hcmlink-party-check__loader"
				></div>
			`;
			}
			return this.#loaderContainer;
		}
		#getLoader() {
			if (!this.#loader) {
				this.#loader = new main_loader.Loader({
					size: 30,
					mode: 'inline'
				});
			}
			return this.#loader;
		}
		#getContainer() {
			if (!this.#container) {
				this.#container = main_core.Tag.render`
				<div class="sign-b2e-hcmlink-party-check">
					${this.#hcmLinkMapping.render()}
					${this.#hcmLinkEmployeeSelector.render()}
					${this.#getLoaderContainer()}
				</div>
			`;
			}
			return this.#container;
		}
	}

	exports.HcmLinkPartyChecker = HcmLinkPartyChecker;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Event, BX, BX.Sign.V2.B2e, BX.Sign.V2.B2e);
//# sourceMappingURL=hcm-link-party-checker.bundle.js.map
