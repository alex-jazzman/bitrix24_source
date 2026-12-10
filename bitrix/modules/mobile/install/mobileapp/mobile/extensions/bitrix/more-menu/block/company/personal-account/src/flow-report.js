/**
 * @module more-menu/block/company/personal-account/src/flow-report
 */
jn.define('more-menu/block/company/personal-account/src/flow-report', (require, exports, module) => {
	const { HrResultStatus } = require('my-company/analytics');

	const FlowStep = Object.freeze({
		START: 'start',
		REQUEST: 'request',
		RESULT: 'result',
	});

	const ErrorScope = Object.freeze({
		PIN: 'pin',
		DOCUMENT: 'document',
	});

	// Reasons the flow itself gives a failure of the document: `timeout` comes from the wait of PullHandler,
	// `empty` is a DONE job that brought no document.
	const DocumentFailure = Object.freeze({
		TIMEOUT: 'timeout',
		EMPTY: 'empty',
	});

	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

	const hasNetworkError = (reason) => (
		Array.isArray(reason?.errors) && reason.errors.some((error) => error?.code === NETWORK_ERROR_CODE)
	);

	/**
	 * Maps a failure the user saw to the status of the result. The reason itself never leaves this function.
	 *
	 * @param {string} scope one of ErrorScope
	 * @param {*} reason REST response, reason of PullHandler or one of DocumentFailure
	 * @return {string} one of HrResultStatus
	 */
	const classifyError = (scope, reason) => {
		if (hasNetworkError(reason))
		{
			return HrResultStatus.ERROR_API_UNAVAILABLE;
		}

		if (scope === ErrorScope.PIN)
		{
			return HrResultStatus.ERROR_CODE_SEND;
		}

		if (reason === DocumentFailure.TIMEOUT)
		{
			return HrResultStatus.ERROR_API_UNAVAILABLE;
		}

		if (reason === DocumentFailure.EMPTY)
		{
			return HrResultStatus.ERROR_DATA_NOT_READY;
		}

		return HrResultStatus.ERROR_OTHER;
	};

	/**
	 * The steps of one run of the flow as its owner hears them: the start and the request once per run, and
	 * every new show of a result. A show repeated with no action of the user in between is one show.
	 *
	 * @class FlowReport
	 */
	class FlowReport
	{
		/**
		 * @param {object} params
		 * @param {string} params.type
		 * @param {?function(string, string, string=): void} params.onStep
		 */
		constructor({ type, onStep })
		{
			this.type = type;
			this.onStep = onStep;
			this.started = false;
			this.requested = false;
			this.shownStatus = null;
		}

		start()
		{
			if (this.started)
			{
				return;
			}
			this.started = true;

			this.#report(FlowStep.START);
		}

		request()
		{
			if (this.requested)
			{
				return;
			}
			this.requested = true;

			this.#report(FlowStep.REQUEST);
		}

		/**
		 * @param {string} status one of HrResultStatus
		 */
		showResult(status)
		{
			if (this.shownStatus === status)
			{
				return;
			}
			this.shownStatus = status;

			this.#report(FlowStep.RESULT, status);
		}

		retry()
		{
			this.shownStatus = null;
		}

		#report(step, status)
		{
			if (status === undefined)
			{
				this.onStep?.(this.type, step);

				return;
			}

			this.onStep?.(this.type, step, status);
		}
	}

	module.exports = {
		FlowStep,
		ErrorScope,
		DocumentFailure,
		FlowReport,
		classifyError,
	};
});
