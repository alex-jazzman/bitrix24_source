/**
 * @module im/messenger/lib/read-info-tail/src/reactions-tail-service
 */
jn.define('im/messenger/lib/read-info-tail/src/reactions-tail-service', (require, exports, module) => {
	const { RestMethod } = require('im/messenger/const');
	const { BaseTailService } = require('im/messenger/lib/read-info-tail/src/base-tail-service');

	/**
	 * @extends BaseTailService
	 */
	class ReactionsTailService extends BaseTailService
	{
		getRestMethodName()
		{
			return RestMethod.imV2ChatMessageReactionTail;
		}

		getMessageIdParam(messageId)
		{
			return { messageId };
		}

		extractItems(result)
		{
			return result.reactions ?? [];
		}

		mapItem(item)
		{
			return {
				id: item.id,
				userId: item.userId,
				date: new Date(item.dateCreate),
				reaction: item.reaction,
			};
		}
	}

	module.exports = { ReactionsTailService };
});
