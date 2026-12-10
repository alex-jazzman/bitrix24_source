/**
 * @module im/messenger/model/scheduled-message/src/validator
 */
jn.define('im/messenger/model/scheduled-message/src/validator', (require, exports, module) => {
	const { Type } = require('type');
	const { ScheduledMessageStatus } = require('im/messenger/const');

	const statusList = Object.values(ScheduledMessageStatus);

	/**
	 * Keeps only those DTO-01 fields that arrived in a shape the model can store. Field names repeat
	 * the contract and are never renamed: the text of an item is `message`.
	 *
	 * @param {Partial<ScheduledMessageModelState>} fields
	 * @return {Partial<ScheduledMessageModelState>}
	 */
	function validate(fields)
	{
		const result = {};

		if (!Type.isPlainObject(fields))
		{
			return result;
		}

		if (Type.isNumber(fields.id))
		{
			result.id = fields.id;
		}

		if (Type.isNumber(fields.chatId))
		{
			result.chatId = fields.chatId;
		}

		if (Type.isNumber(fields.authorId))
		{
			result.authorId = fields.authorId;
		}

		if (Type.isStringFilled(fields.uuid))
		{
			result.uuid = fields.uuid;
		}

		if (Type.isString(fields.message))
		{
			result.message = fields.message;
		}

		if (Type.isStringFilled(fields.sendAt))
		{
			result.sendAt = fields.sendAt;
		}

		if (statusList.includes(fields.status))
		{
			result.status = fields.status;
		}

		return result;
	}

	module.exports = { validate };
});
