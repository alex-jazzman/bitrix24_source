/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	function formatVibeBalance(raw, locale = getInterfaceLocale()) {
		const match = /^([+-]?)(0|[1-9]\d*)(?:\.(\d+))?$/.exec(raw);
		const valid = match !== null && match[0] === raw;
		const negative = valid && match[1] === '-';
		const integer = valid ? match[2] : '0';
		const fraction = valid ? match[3] ?? '' : '';
		let digits = integer + fraction.padEnd(2, '0').slice(0, 2);
		if (fraction.length > 2 && fraction[2] >= '5') {
			const result = [...digits];
			let index = result.length - 1;
			while (index >= 0 && result[index] === '9') {
				result[index] = '0';
				index--;
			}
			if (index < 0) {
				result.unshift('1');
			} else {
				result[index] = String.fromCodePoint(result[index].codePointAt(0) + 1);
			}
			digits = result.join('');
		}
		const parts = new Intl.NumberFormat(locale, {
			minimumFractionDigits: 2
		}).formatToParts(1_234_567_890_123.45);
		const groups = parts.filter(part => part.type === 'integer').map(part => part.value.length);
		const primarySize = groups[groups.length - 1];
		const secondarySize = groups.length > 2 ? groups[groups.length - 2] : primarySize;
		const russian = locale.toLowerCase().split('-')[0] === 'ru';
		const group = russian ? '\u00A0' : parts.find(part => part.type === 'group')?.value ?? '';
		const decimal = russian ? ',' : parts.find(part => part.type === 'decimal')?.value ?? '.';
		let whole = digits.slice(0, -2);
		const grouped = [];
		let size = group === '' ? whole.length : primarySize;
		while (whole.length > size) {
			grouped.unshift(whole.slice(-size));
			whole = whole.slice(0, -size);
			size = secondarySize;
		}
		grouped.unshift(whole);
		const sign = negative && !/^0+$/.test(digits) ? '\u2212' : '';
		return sign + grouped.join(group) + decimal + digits.slice(-2);
	}
	function getInterfaceLocale() {
		const language = main_core.Loc.getMessage('LANGUAGE_ID');
		const locales = {
			br: 'pt-BR',
			kz: 'kk',
			la: 'es',
			sc: 'zh-CN',
			tc: 'zh-TW',
			ua: 'uk',
			vn: 'vi'
		};
		return locales[language] ?? language;
	}

	exports.formatVibeBalance = formatVibeBalance;

})(this.BX.Intranet = this.BX.Intranet || {}, BX);
//# sourceMappingURL=vibe-balance-format.bundle.js.map
