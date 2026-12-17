/**
 * @module vibecode/app-opener
 */
jn.define('vibecode/app-opener', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { AppPage } = require('vibecode/app-opener/src/app-page');
	const {
		normalizePositiveInteger,
		openAppPage,
		openInApp,
	} = require('vibecode/app-opener/src/open-in-app');
	const {
		catalogSource,
		finishCatalogLaunch,
		normalizeCatalogSource,
		sendCatalogEvent,
		startCatalogLaunch,
	} = require('vibecode/app-opener/src/analytics');
	const { VibeCodeAppSource } = require('vibecode/app-opener/source');

	const RECORD_OPEN_ACTION = 'vibecodeconnector.Catalog.recordOpen';

	function createFailureOutcome()
	{
		return { isSuccess: false };
	}

	function createSuccessOutcome()
	{
		return { isSuccess: true };
	}

	class VibeCodeAppOpener
	{
		static async recordOpen(catalogItemId)
		{
			const normalizedCatalogItemId = normalizePositiveInteger(catalogItemId);
			if (normalizedCatalogItemId === null)
			{
				return createFailureOutcome();
			}

			try
			{
				const response = await (new RunActionExecutor(
					RECORD_OPEN_ACTION,
					{ catalogItemId: normalizedCatalogItemId },
				)).call(false);
				const errors = Array.isArray(response?.errors) ? response.errors : [];

				if (errors.length > 0)
				{
					throw response;
				}

				return createSuccessOutcome();
			}
			catch (error)
			{
				console.error('[vibecode/app-opener] failed to record item open', error);

				return createFailureOutcome();
			}
		}

		static async open(options = {})
		{
			const catalogItemId = normalizePositiveInteger(options?.catalogItemId);
			if (catalogItemId === null)
			{
				return createFailureOutcome();
			}

			const launch = startCatalogLaunch(catalogItemId, options?.source);
			const registrationPromise = VibeCodeAppOpener.recordOpen(catalogItemId);
			let navigationStarted = false;

			try
			{
				navigationStarted = openAppPage(catalogItemId, { title: options?.title });
			}
			catch (error)
			{
				// the registration has already reached the server: keep the promised outcome
				// instead of losing it to a navigation failure
				console.error('[vibecode/app-opener] failed to open app page', error);
			}

			return registrationPromise.then((outcome) => {
				finishCatalogLaunch(
					launch,
					outcome?.isSuccess === true && navigationStarted ? 'success' : 'error',
				);

				return outcome;
			});
		}
	}

	module.exports = {
		AppPage,
		VibeCodeAppOpener,
		VibeCodeAppSource,
		catalogSource,
		finishCatalogLaunch,
		normalizeCatalogSource,
		openAppPage,
		openInApp,
		sendCatalogEvent,
		startCatalogLaunch,
	};
});
