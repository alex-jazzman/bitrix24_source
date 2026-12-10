/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const AiSearchEventType = Object.freeze({
		SearchResultClicked: 'search_result_clicked',
		AppDetailOpened: 'app_detail_opened',
		AppInstallStarted: 'app_install_started'
	});
	function sendAiSearchEvent(eventType, appCode, searchContext, position = 0) {
		if (!searchContext) {
			return null;
		}
		const data = {
			eventType,
			appCode,
			searchContext
		};
		if (position > 0) {
			data.position = position;
		}
		try {
			return main_core.ajax.runAction('market.AiSearch.sendEvent', {
				data
			}).then(() => {}, () => {});
		} catch {
			return null;
		}
	}

	exports.AiSearchEventType = AiSearchEventType;
	exports.sendAiSearchEvent = sendAiSearchEvent;

})(this.BX.Market = this.BX.Market || {}, BX);
