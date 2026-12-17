/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_analytics) {
	'use strict';

	function isAiQuotaAnalyticsEnabled() {
		return main_core.Extension.getSettings('vibecodeconnector.ai-quota-analytics').get('isCloud', false) === true;
	}
	function sendAiQuotaEvent(event) {
		if (!isAiQuotaAnalyticsEnabled()) {
			return;
		}
		const data = {
			event: event.event,
			tool: 'vibecodeconnector',
			category: 'ai_quota',
			c_section: event.c_section,
			c_sub_section: event.c_sub_section,
			p1: `source_${event.source}`
		};
		if (event.window !== undefined) {
			data.p2 = `window_${event.window}`;
		}
		if (event.event !== 'show') {
			data.c_element = event.c_element;
		}
		if (event.event === 'result') {
			data.status = event.status;
		}
		try {
			ui_analytics.sendData(data);
		} catch {
		}
	}

	exports.isAiQuotaAnalyticsEnabled = isAiQuotaAnalyticsEnabled;
	exports.sendAiQuotaEvent = sendAiQuotaEvent;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.UI.Analytics);
//# sourceMappingURL=ai-quota-analytics.bundle.js.map
