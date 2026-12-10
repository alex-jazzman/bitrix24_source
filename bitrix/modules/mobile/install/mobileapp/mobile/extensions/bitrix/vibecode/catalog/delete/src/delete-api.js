jn.define('vibecode/catalog/delete/src/delete-api', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');

	const DELETE_APPLICATION_ACTION = 'vibecodeconnector.Catalog.deleteApplication';
	const ACCESS_DENIED_ERROR_CODE = 'ACCESS_DENIED';
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

	const DeleteResult = Object.freeze({
		COMPLETE: 'complete',
		PARTIAL: 'partial',
		ALREADY_DELETED: 'already_deleted',
		ACCESS_DENIED: 'access_denied',
		TEMPORARY: 'temporary',
		UNKNOWN: 'unknown',
		FAILED: 'failed',
	});

	const KNOWN_RESULTS = new Set(Object.values(DeleteResult));

	const createOutcome = (result, reloadList = false) => ({
		result,
		cardRemoved: false,
		keysRevoked: null,
		reloadList,
	});

	const getErrorCodes = (response) => {
		const errors = Array.isArray(response?.errors) ? response.errors : [];

		return errors.map((error) => (typeof error?.code === 'string' ? error.code : ''));
	};

	const mapErrorResponse = (errorCodes) => {
		if (errorCodes.includes(NETWORK_ERROR_CODE))
		{
			return createOutcome(DeleteResult.UNKNOWN);
		}

		if (errorCodes.includes(ACCESS_DENIED_ERROR_CODE))
		{
			return createOutcome(DeleteResult.ACCESS_DENIED);
		}

		const hasBitrixErrorCode = errorCodes.some((code) => code !== '');

		return hasBitrixErrorCode
			? createOutcome(DeleteResult.FAILED, true)
			: createOutcome(DeleteResult.UNKNOWN);
	};

	const mapSuccessResponse = (data) => {
		const isRecognized = KNOWN_RESULTS.has(data?.result) && typeof data?.cardRemoved === 'boolean';
		if (!isRecognized)
		{
			return createOutcome(DeleteResult.UNKNOWN);
		}

		return {
			result: data.result,
			cardRemoved: data.cardRemoved,
			keysRevoked: typeof data.keysRevoked === 'boolean' ? data.keysRevoked : null,
			reloadList: false,
		};
	};

	const mapResponse = (response) => {
		const errorCodes = getErrorCodes(response);
		if (errorCodes.length > 0)
		{
			return mapErrorResponse(errorCodes);
		}

		return mapSuccessResponse(response?.data);
	};

	const deleteVibeCodeApplication = async (catalogItemId) => {
		try
		{
			const response = await (new RunActionExecutor(DELETE_APPLICATION_ACTION, { catalogItemId })).call(false);

			return mapResponse(response);
		}
		catch
		{
			return createOutcome(DeleteResult.UNKNOWN);
		}
	};

	module.exports = {
		DeleteResult,
		deleteVibeCodeApplication,
	};
});
