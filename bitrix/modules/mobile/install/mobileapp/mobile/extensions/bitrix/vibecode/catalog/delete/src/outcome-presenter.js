jn.define('vibecode/catalog/delete/src/outcome-presenter', (require, exports, module) => {
	const { inAppUrl } = require('in-app-url');
	const { Loc } = require('loc');
	const { showErrorToast, showToast } = require('toast');
	const { DeleteResult } = require('vibecode/catalog/delete/src/delete-api');
	const { normalizeAbsoluteUrl } = require('vibecode/catalog');

	const RESULT_MESSAGES = Object.freeze({
		[DeleteResult.COMPLETE]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_COMPLETE',
		[DeleteResult.PARTIAL]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_PARTIAL',
		[DeleteResult.ALREADY_DELETED]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_ALREADY_DELETED',
		[DeleteResult.ACCESS_DENIED]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_ACCESS_DENIED',
		[DeleteResult.TEMPORARY]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_TEMPORARY',
		[DeleteResult.UNKNOWN]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_UNKNOWN',
		[DeleteResult.FAILED]: 'MOBILE_VIBECODE_CATALOG_DELETE_RESULT_FAILED',
	});

	const NON_ERROR_RESULTS = new Set([DeleteResult.COMPLETE, DeleteResult.ALREADY_DELETED]);
	const RESULTS_OFFERING_PLATFORM = new Set([DeleteResult.ACCESS_DENIED, DeleteResult.FAILED]);

	const resolveResult = (outcome) => {
		const result = outcome?.result;

		return Object.hasOwn(RESULT_MESSAGES, result) ? result : DeleteResult.UNKNOWN;
	};

	const getOpenPlatformButton = (result, item) => {
		const editUrl = normalizeAbsoluteUrl(item?.editUrl);
		if (!RESULTS_OFFERING_PLATFORM.has(result) || editUrl === '')
		{
			return {};
		}

		return {
			buttonText: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_OPEN_PLATFORM'),
			onButtonTap: () => inAppUrl.open(editUrl),
		};
	};

	const showDeleteOutcome = (outcome, item, parentWidget) => {
		const result = resolveResult(outcome);
		const params = {
			message: Loc.getMessage(RESULT_MESSAGES[result]),
			...getOpenPlatformButton(result, item),
		};

		if (NON_ERROR_RESULTS.has(result))
		{
			showToast(params, parentWidget);

			return;
		}

		showErrorToast(params, parentWidget);
	};

	module.exports = {
		showDeleteOutcome,
	};
});
