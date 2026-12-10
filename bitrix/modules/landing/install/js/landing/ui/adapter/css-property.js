/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
this.BX.Landing.UI = this.BX.Landing.UI || {};
(function (exports) {
	'use strict';

	BX.namespace('BX.Landing.UI.Adapter');
	const CSSProperty = function () {};
	function useFallback() {
		return BX.browser.IsFirefox();
	}
	CSSProperty.get = function (property) {
		if (useFallback() && property in BX.Landing.UI.Adapter.CSSProperty.map) {
			return BX.Landing.UI.Adapter.CSSProperty.map[property];
		}
		return property;
	};
	CSSProperty.map = {
		'border-color': useFallback() ? 'border-bottom-color' : 'border-color'
	};

	exports.CSSProperty = CSSProperty;

})(this.BX.Landing.UI.Adapter = this.BX.Landing.UI.Adapter || {});
//# sourceMappingURL=css-property.js.map
