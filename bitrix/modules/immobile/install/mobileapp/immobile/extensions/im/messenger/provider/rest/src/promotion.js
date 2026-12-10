/**
 * @module im/messenger/provider/rest/promotion
 */
jn.define('im/messenger/provider/rest/promotion', (require, exports, module) => {
	const { RestMethod } = require('im/messenger/const');
	const { callMethod } = require('im/messenger/lib/rest');

	/**
	 * @class PromotionRest
	 */
	class PromotionRest
	{
		read(id)
		{
			return callMethod(RestMethod.imPromotionRead, { id });
		}
	}

	module.exports = {
		PromotionRest,
	};
});
