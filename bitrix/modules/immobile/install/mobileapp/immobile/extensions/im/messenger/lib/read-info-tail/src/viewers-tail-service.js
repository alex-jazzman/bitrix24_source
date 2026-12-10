/**
 * @module im/messenger/lib/read-info-tail/src/viewers-tail-service
 */
jn.define('im/messenger/lib/read-info-tail/src/viewers-tail-service', (require, exports, module) => {
	const { RestMethod } = require('im/messenger/const');
	const { BaseTailService } = require('im/messenger/lib/read-info-tail/src/base-tail-service');

	/**
	 * @extends BaseTailService
	 */
	class ViewersTailService extends BaseTailService
	{
		getRestMethodName()
		{
			return RestMethod.imV2ChatMessageTailViewers;
		}

		getMessageIdParam(messageId)
		{
			return { id: messageId };
		}

		extractItems(result)
		{
			return result.views ?? [];
		}

		mapItem(item)
		{
			return {
				id: item.id,
				userId: item.userId,
				date: new Date(item.dateView),
				reaction: null,
			};
		}
	}

	module.exports = { ViewersTailService };
});
