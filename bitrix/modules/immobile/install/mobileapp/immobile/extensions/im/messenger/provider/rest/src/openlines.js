/**
 * @module im/messenger/provider/rest/openlines
 */
jn.define('im/messenger/provider/rest/openlines', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { callMethod } = require('im/messenger/lib/rest');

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
	}

	module.exports = {
		OpenLinesRest,
	};
});
