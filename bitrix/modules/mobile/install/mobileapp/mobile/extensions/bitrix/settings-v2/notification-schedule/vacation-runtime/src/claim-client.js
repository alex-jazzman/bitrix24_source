/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/claim-client
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/claim-client', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');

	const CLAIM_VACATION_ACTION = 'pull.api.PushSchedule.claimVacationPopup';
	const CONFIRM_VACATION_ACTION = 'pull.api.PushSchedule.confirmVacationPopup';
	const REQUEST_TIMEOUT = 15000;
	const createExecutor = (action, options) => new RunActionExecutor(action, options);
	const findFirstError = (response) => response?.errors?.[0] ?? null;
	const isCalendarDate = (value) => {
		const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
		if (!match)
		{
			return false;
		}

		const year = Number(match[1]);
		const month = Number(match[2]);
		const day = Number(match[3]);
		const date = new Date(0);
		date.setFullYear(year, month - 1, day);
		date.setHours(12, 0, 0, 0);

		return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
	};

	class VacationClaimClient
	{
		/**
		 * @param {VacationClaimClientOptions} options
		 */
		constructor(options = {})
		{
			this.executorFactory = options.executorFactory ?? createExecutor;
			this.requestTimeout = options.requestTimeout ?? REQUEST_TIMEOUT;
		}

		/** @return {Promise<PushScheduleVacationClaimResult>} */
		async claimVacationPopup()
		{
			const { response, connectionFailed } = await this.execute(CLAIM_VACATION_ACTION, {
				protocolVersion: 2,
			});
			const error = findFirstError(response);
			if (error || !this.isValidVacationClaim(response?.data))
			{
				return {
					success: false,
					errorCode: connectionFailed ? 'NETWORK_ERROR' : (error?.code ?? 'INTERNAL_ERROR'),
					claim: null,
				};
			}

			return { success: true, errorCode: null, claim: response.data };
		}

		async confirmVacationPopup(absenceId)
		{
			if (!Number.isInteger(absenceId) || absenceId <= 0)
			{
				return false;
			}

			const { response } = await this.execute(CONFIRM_VACATION_ACTION, { absenceId });

			return (!Array.isArray(response?.errors) || response.errors.length === 0)
				&& response?.data?.confirmed === true
			;
		}

		/** @return {boolean} */
		isValidVacationClaim(claim)
		{
			if (typeof claim?.allowed !== 'boolean')
			{
				return false;
			}

			if (!claim.allowed)
			{
				return [
					undefined,
					'AUTOMATIC_DISABLED',
					'AUTOMATIC_UNAVAILABLE',
					'NO_ACTIVE_VACATION',
					'ALREADY_CLAIMED',
				].includes(claim.reason)
					&& claim.absenceId === null
					&& claim.dateTo === null
				;
			}

			return (claim.reason === undefined || claim.reason === null)
				&& Number.isInteger(claim.absenceId)
				&& claim.absenceId > 0
				&& isCalendarDate(claim.dateTo)
			;
		}

		/**
		 * @return {Promise<{response: PushScheduleActionResponse<unknown>, connectionFailed: boolean}>}
		 */
		async execute(action, options)
		{
			let connectionFailed = false;
			const executor = this.executorFactory(action, options)
				.enableJson()
				.setTimeoutHandler(this.requestTimeout, () => {
					connectionFailed = true;
				})
				.setNetworkErrorHandler(() => {
					connectionFailed = true;
				})
				.setSkipDuplicateRequests()
			;

			try
			{
				return {
					response: await executor.call(),
					connectionFailed,
				};
			}
			catch (response)
			{
				return {
					response,
					connectionFailed: true,
				};
			}
		}
	}

	module.exports = { VacationClaimClient };
});
