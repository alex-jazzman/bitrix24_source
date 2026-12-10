/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizprocdesigner = this.BX.Bizprocdesigner || {};
(function (exports) {
	'use strict';

	function normalizeSearchText(text) {
		return text.toLowerCase().replaceAll('ё', 'е');
	}

	exports.normalizeSearchText = normalizeSearchText;

})(this.BX.Bizprocdesigner.Lib = this.BX.Bizprocdesigner.Lib || {});
//# sourceMappingURL=search.bundle.js.map
