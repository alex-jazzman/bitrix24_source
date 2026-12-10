/**
 * @module im/messenger/model/comment/validator
 */
jn.define('im/messenger/model/comment/validator', (require, exports, module) => {
	const { Type } = require('type');

	/**
	 * @param fields
	 */
	function validate(fields)
	{
		const result = {};

		if (Type.isNumber(fields.commentChatId))
		{
			result.chatId = fields.commentChatId;
		}

		if (Type.isNumber(fields.chatId))
		{
			result.chatId = fields.chatId;
		}

		if (Type.isNumber(fields.dialogId) || Type.isString(fields.dialogId))
		{
			result.dialogId = fields.dialogId;
		}

		if (Type.isNil(result.dialogId) && !Type.isNil(result.chatId))
		{
			result.dialogId = `chat${result.chatId}`;
		}

		if (Type.isNumber(fields.messageCount))
		{
			result.messageCount = fields.messageCount;
		}

		if (Type.isNumber(fields.replyCount))
		{
			result.replyCount = fields.replyCount;
		}

		if (Type.isNumber(fields.parentMessageId))
		{
			result.messageId = fields.parentMessageId;
		}

		if (Type.isNumber(fields.messageId))
		{
			result.messageId = fields.messageId;
		}

		if (Type.isArray(fields.lastUserIds))
		{
			result.lastUserIds = fields.lastUserIds;
		}

		if (Type.isNumber(fields.newUserId) && !Type.isArray(fields.lastUserIds))
		{
			result.lastUserIds = [fields.newUserId];
		}

		if (Type.isBoolean(fields.isUserSubscribed))
		{
			result.isUserSubscribed = fields.isUserSubscribed;
		}

		return result;
	}

	module.exports = { validate };
});
