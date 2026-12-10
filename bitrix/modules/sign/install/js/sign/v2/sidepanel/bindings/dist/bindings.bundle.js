/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_sidepanel) {
	'use strict';

	class SidePanelBindings {
		#sidePanel;
		constructor(sidePanel) {
			this.#sidePanel = sidePanel;
		}
		register() {
			const rules = [{
				condition: ['^/sign/b2e/hand-out/(\\d+)/(?:[?#].*)?$'],
				options: {
					cacheable: false,
					width: 1200
				}
			}];
			this.#sidePanel.bindAnchors({
				rules
			});
		}
	}

	new SidePanelBindings(main_sidepanel.SidePanel.Instance).register();

	exports.SidePanelBindings = SidePanelBindings;

})(this.BX.Sign.V2.SidePanel = this.BX.Sign.V2.SidePanel || {}, BX.SidePanel);
//# sourceMappingURL=bindings.bundle.js.map
