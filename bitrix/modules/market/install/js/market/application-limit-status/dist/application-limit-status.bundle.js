/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const ApplicationLimitState = Object.freeze({
		REACHED: 'reached',
		EXCEEDED: 'exceeded'
	});
	function getApplicationLimitStatus(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const {
			state,
			count,
			limit
		} = value;
		if (!Number.isInteger(count) || !Number.isInteger(limit) || count < 0 || limit < 0) {
			return null;
		}
		if (state === ApplicationLimitState.REACHED && count === limit || state === ApplicationLimitState.EXCEEDED && count > limit) {
			return value;
		}
		return null;
	}

	exports.ApplicationLimitState = ApplicationLimitState;
	exports.getApplicationLimitStatus = getApplicationLimitStatus;

})(this.BX.Market = this.BX.Market || {}, BX);
//# sourceMappingURL=application-limit-status.bundle.js.map
