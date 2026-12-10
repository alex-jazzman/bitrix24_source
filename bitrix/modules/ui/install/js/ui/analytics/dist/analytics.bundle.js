/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core) {
	'use strict';

	function isValidAnalyticsData(analytics) {
		if (!main_core.Type.isPlainObject(analytics)) {
			console.error('BX.UI.Analytics: {analytics} must be an object.');
			return false;
		}
		const requiredFields = ['event', 'tool', 'category'];
		for (const field of requiredFields) {
			if (!main_core.Type.isStringFilled(analytics[field])) {
				console.error(`BX.UI.Analytics: The "${field}" property in the "analytics" object must be a non-empty string.`);
				return false;
			}
		}
		const additionalFields = ['p1', 'p2', 'p3', 'p4', 'p5'];
		for (const field of additionalFields) {
			if (main_core.Type.isNil(analytics[field])) {
				continue;
			}
			const value = String(analytics[field]);
			if (value.split('_').length > 2) {
				console.error(`BX.UI.Analytics: The "${field}" property (${value}) in the "analytics" object` + ' must be a string containing a single underscore.');
				return false;
			}
		}
		return true;
	}
	const KEY_WITH_BRACKETS = /[[\]]/;
	function isSafeKey(key) {
		return key !== '' && !KEY_WITH_BRACKETS.test(key);
	}
	const SURROGATE = /([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uD800-\uDFFF]/g;
	function encode(text) {
		return encodeURIComponent(text.replaceAll(SURROGATE, (match, pair) => pair ?? '\uFFFD'));
	}
	function pickSendableFields(analytics) {
		const fields = [];
		for (const [key, value] of Object.entries(analytics)) {
			if (main_core.Type.isNil(value) || value === '') {
				continue;
			}
			if (!isSafeKey(key)) {
				console.error(`BX.UI.Analytics: The property name "${key}" in the "analytics" object is not allowed, skipped.`);
				continue;
			}
			fields.push([key, String(value)]);
		}
		return fields;
	}
	function buildUrlByFields(fields) {
		const url = new URL('/_analytics/', window.location.origin);
		url.search = fields.map(([key, value]) => `st[${encode(key)}]=${encode(value)}`).join('&');
		return url.toString();
	}
	function sendAnalyticsData(analytics) {
		if (!isValidAnalyticsData(analytics)) {
			return;
		}
		const fields = pickSendableFields(analytics);
		const settings = main_core.Extension.getSettings('ui.analytics');
		const collectData = settings.get('collectData', false);
		if (!collectData) {
			return;
		}
		void main_core.ajax({
			method: 'GET',
			url: buildUrlByFields(fields)
		});
	}

	function sendData(data) {
		sendAnalyticsData(data);
	}

	exports.sendData = sendData;

})(this.BX.UI.Analytics = this.BX.UI.Analytics || {}, BX);
//# sourceMappingURL=analytics.bundle.js.map
