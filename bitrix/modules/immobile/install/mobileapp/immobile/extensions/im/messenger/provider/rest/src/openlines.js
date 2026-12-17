/**
 * @module im/messenger/provider/rest/openlines
 */
jn.define('im/messenger/provider/rest/openlines', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { callMethod } = require('im/messenger/lib/rest');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('provider--rest--openlines', 'OpenLinesRest');

	const ACCESS_DENIED_ERROR = 'CONFIG_WRONG_USER_PERMISSION';

	/**
	 * @class OpenLinesRest
	 */
	class OpenLinesRest
	{
		getByUserCode(userCode)
		{
			if (!userCode || !Type.isStringFilled(userCode))
			{
				throw new Error('OpenLinesRest: userCode must be a filled string.');
			}

			return callMethod(RestMethod.imopenlinesDialogGet, { USER_CODE: userCode });
		}

		getBySessionId(sessionId)
		{
			if (!sessionId || !Type.isNumber(sessionId))
			{
				throw new Error('OpenLinesRest: sessionId must be a number.');
			}

			return callMethod(RestMethod.imopenlinesDialogGet, { SESSION_ID: sessionId });
		}

		/**
		 * @desc The server answers only within the right to view the lines: a refusal gives no queues.
		 * @return {Promise<Array<OpenlineActiveLine>>}
		 */
		async getActiveLines()
		{
			return (await this.loadActiveLines()).lines;
		}

		/**
		 * @desc A refusal by rights is told apart from a failure: only a failure is worth a retry and a toast.
		 * @return {Promise<OpenlineActiveLinesResult>}
		 */
		async loadActiveLines()
		{
			try
			{
				const response = await BX.rest.callMethod(RestMethod.imopenlinesConfigListGet, {
					PARAMS: {
						select: ['ID', 'LINE_NAME'],
						filter: { ACTIVE: 'Y' },
						order: { LINE_NAME: 'ASC' },
					},
				});

				if (response.error())
				{
					logger.error('loadActiveLines error', response.error());

					return this.#createRefusal(response);
				}

				const rows = response.data();

				return {
					status: 'loaded',
					lines: Type.isArray(rows) ? this.#parseLines(rows) : [],
				};
			}
			catch (error)
			{
				logger.error('loadActiveLines error', error);

				return this.#createRefusal(error);
			}
		}

		/**
		 * @param {Array<{ ID?: string | number, LINE_NAME?: string }>} rows
		 * @return {Array<OpenlineActiveLine>}
		 */
		#parseLines(rows)
		{
			return rows
				.filter((row) => Number(row?.ID) > 0)
				.map((row) => ({ id: Number(row.ID), name: String(row.LINE_NAME ?? '') }))
			;
		}

		/**
		 * @desc BX.rest.callMethod answers with an ajax result: the code is in the answer or in its error.
		 * @param {unknown} response
		 * @return {OpenlineActiveLinesResult}
		 */
		#createRefusal(response)
		{
			const answerError = response?.answer?.error;
			const exceptionError = Type.isFunction(response?.error) ? response.error()?.ex?.error : null;
			const isDenied = answerError === ACCESS_DENIED_ERROR || exceptionError === ACCESS_DENIED_ERROR;

			return { status: isDenied ? 'denied' : 'failed', lines: [] };
		}
	}

	module.exports = {
		OpenLinesRest,
	};
});
