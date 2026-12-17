/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports) {
	'use strict';

	function getLocale() {
		const language = document.documentElement.lang;
		const locales = {
			br: 'pt-BR',
			kz: 'kk',
			la: 'es',
			sc: 'zh-CN',
			tc: 'zh-TW',
			ua: 'uk',
			vn: 'vi'
		};
		return locales[language] ?? (language || undefined);
	}
	function formatCount(value) {
		return new Intl.NumberFormat(getLocale()).format(value);
	}
	function formatPercent(value) {
		return new Intl.NumberFormat(getLocale(), {
			style: 'unit',
			unit: 'percent',
			maximumFractionDigits: 20
		}).format(value);
	}

	exports.formatCount = formatCount;
	exports.formatPercent = formatPercent;

})(this.BX.Intranet.ImplementationSection = this.BX.Intranet.ImplementationSection || {});
//# sourceMappingURL=format.bundle.js.map
