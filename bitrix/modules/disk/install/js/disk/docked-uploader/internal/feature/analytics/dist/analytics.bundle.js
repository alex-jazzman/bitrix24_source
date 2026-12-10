/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_analytics) {
	'use strict';

	const ENTRY_POINT = 'disk_docked_uploader';
	const PORTAL_ENTRY_POINT = 'disk_docked_uploader_portal';
	const TOOL = 'disk';
	const CATEGORY = 'limit_popup';
	const LimitPopupEvent = Object.freeze({
		Show: 'show',
		Close: 'close'
	});
	class LimitPopupAnalyticsManager {
		buildData(event, code = null, surface = null) {
			return {
				tool: TOOL,
				category: CATEGORY,
				event,
				c_section: surface === 'portal' ? PORTAL_ENTRY_POINT : ENTRY_POINT,
				...(code !== null && code !== '' ? {
					type: code
				} : {})
			};
		}
		send(event, code = null, surface = null) {
			ui_analytics.sendData(this.buildData(event, code, surface));
		}
		show(code = null, surface = null) {
			this.send(LimitPopupEvent.Show, code, surface);
		}
		close(code = null, surface = null) {
			this.send(LimitPopupEvent.Close, code, surface);
		}
	}
	const LimitPopupAnalytics = new LimitPopupAnalyticsManager();

	exports.LimitPopupAnalytics = LimitPopupAnalytics;
	exports.LimitPopupEvent = LimitPopupEvent;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX.UI.Analytics);
//# sourceMappingURL=analytics.bundle.js.map
