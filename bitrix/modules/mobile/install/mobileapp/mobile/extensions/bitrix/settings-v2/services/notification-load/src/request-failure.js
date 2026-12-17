/**
 * @module settings-v2/services/notification-load/src/request-failure
 */
jn.define('settings-v2/services/notification-load/src/request-failure', (require, exports, module) => {
	// transport failures of BX.rest.callBatch, unlike the answers of the server
	const NETWORK_ERROR_CODES = new Set(['ERROR_NETWORK', 'NO_INTERNET_CONNECTION', 'REQUEST_CANCELED']);
	// BX.rest.callBatch reports any HTTP 5xx and a body that is not JSON as ERROR_UNEXPECTED_ANSWER
	const SERVER_FAILURE_CODES = new Set(['ERROR_UNEXPECTED_ANSWER', 'BLANK_ANSWER_WITH_ERROR_CODE']);

	const getErrorCode = (response) => response?.answer?.error?.error;

	function isNetworkError(response)
	{
		return NETWORK_ERROR_CODES.has(getErrorCode(response));
	}

	function isServerFailure(response)
	{
		return SERVER_FAILURE_CODES.has(getErrorCode(response));
	}

	module.exports = {
		isNetworkError,
		isServerFailure,
	};
});
