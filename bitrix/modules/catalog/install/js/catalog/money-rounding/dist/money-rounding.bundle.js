/* eslint-disable */
this.BX = this.BX || {};
(function (exports) {
	'use strict';

	function toDecimalParts(number) {
		const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(number));
		const sign = match[1];
		const significand = `${match[2]}${match[3] ?? ''}`;
		const decimalPosition = match[2].length + Number(match[4] ?? 0);
		let integer = '0';
		let fraction = '';
		if (decimalPosition <= 0) {
			fraction = `${'0'.repeat(-decimalPosition)}${significand}`;
		} else if (decimalPosition >= significand.length) {
			integer = `${significand}${'0'.repeat(decimalPosition - significand.length)}`;
			fraction = '';
		} else {
			integer = significand.slice(0, decimalPosition);
			fraction = significand.slice(decimalPosition);
		}
		return {
			sign,
			integer: integer.replace(/^0+(?=\d)/, ''),
			fraction
		};
	}
	function incrementDigits(digits) {
		const rounded = [...digits];
		let index = rounded.length - 1;
		while (index >= 0 && rounded[index] === '9') {
			rounded[index] = '0';
			index--;
		}
		if (index < 0) {
			rounded.unshift('1');
		} else {
			rounded[index] = String(Number(rounded[index]) + 1);
		}
		return rounded;
	}
	function formatRoundedValue(rawValue, decimals) {
		const normalized = String(rawValue ?? '').replaceAll(/\s/g, '').replace(',', '.');
		if (normalized === '') {
			return '';
		}
		const number = Number.parseFloat(normalized);
		if (Number.isNaN(number)) {
			return '';
		}
		if (!Number.isFinite(number)) {
			return number.toFixed(decimals);
		}
		const {
			sign,
			integer,
			fraction
		} = toDecimalParts(number);
		const expandedFraction = fraction.padEnd(decimals + 1, '0');
		const digits = [...integer, ...expandedFraction.slice(0, decimals)];
		const rounded = expandedFraction[decimals] >= '5' ? incrementDigits(digits) : digits;
		const amount = decimals > 0 ? `${rounded.slice(0, -decimals).join('')}.${rounded.slice(-decimals).join('')}` : rounded.join('');
		return sign === '-' && rounded.some(digit => digit !== '0') ? `-${amount}` : amount;
	}
	function formatMoneyForDisplay(rawValue, decimals) {
		return formatRoundedValue(rawValue, decimals);
	}

	exports.formatMoneyForDisplay = formatMoneyForDisplay;

})(this.BX.Catalog = this.BX.Catalog || {});
//# sourceMappingURL=money-rounding.bundle.js.map
