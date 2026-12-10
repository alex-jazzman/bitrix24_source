/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_date) {
	'use strict';

	const GET_STATE_ACTION = 'biconnector.mcpconnection.getState';
	const REQUEST_TIMEOUT_SECONDS = 30;
	const MILLISECONDS_PER_SECOND = 1000;
	const notConnected = () => ({
		connected: false,
		expiresAt: null
	});
	const toConnectionStatus = response => {
		const data = main_core.Type.isPlainObject(response) && response.status === 'success' ? response.data : null;
		if (!main_core.Type.isPlainObject(data) || data.hasConnection !== true) {
			return notConnected();
		}
		return {
			connected: true,
			expiresAt: main_core.Type.isStringFilled(data.expiresAt) ? data.expiresAt : null
		};
	};
	const readConnectionStatus = async () => {
		try {
			return toConnectionStatus(await main_core.ajax.runAction(GET_STATE_ACTION, {
				data: {},
				timeout: REQUEST_TIMEOUT_SECONDS
			}));
		} catch (rejection) {
			return toConnectionStatus(rejection);
		}
	};
	const formatValidity = value => {
		if (!main_core.Type.isStringFilled(value)) {
			return null;
		}
		const milliseconds = Date.parse(value);
		if (Number.isNaN(milliseconds)) {
			return null;
		}
		const userDate = main_date.Timezone.UserTime.getDate(Math.floor(milliseconds / MILLISECONDS_PER_SECOND));
		return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), userDate);
	};

	exports.formatValidity = formatValidity;
	exports.readConnectionStatus = readConnectionStatus;
	exports.toConnectionStatus = toConnectionStatus;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Main);
//# sourceMappingURL=ai-agent-connection-status.bundle.js.map
