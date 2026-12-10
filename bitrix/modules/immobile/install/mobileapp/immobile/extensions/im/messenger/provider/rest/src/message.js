/**
 * @module im/messenger/provider/rest/message
 */
jn.define('im/messenger/provider/rest/message', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { runAction, callMethod } = require('im/messenger/lib/rest');

	/**
	 * @class MessageRest
	 */
	class MessageRest
	{
		send(options = {})
		{
			const messageAddParams = {
				dialogId: options.dialogId,
				fields: {},
			};

			if (Type.isStringFilled(options.text))
			{
				messageAddParams.fields.message = options.text;
			}

			if (options.replyId && Type.isNumber(options.replyId))
			{
				messageAddParams.fields.replyId = options.replyId;
			}

			if (Type.isString(options.templateId))
			{
				messageAddParams.fields.templateId = options.templateId;
			}

			if (Type.isObject(options.copilot))
			{
				messageAddParams.fields.copilot = options.copilot;
			}

			if (Type.isObject(options.forwardIds))
			{
				messageAddParams.fields.forwardIds = options.forwardIds;
			}

			if (Type.isPlainObject(options.stickerParams))
			{
				messageAddParams.fields.stickerParams = {
					id: options.stickerParams.id ?? options.stickerParams.stickerId,
					packId: options.stickerParams.packId,
					packType: options.stickerParams.packType,
				};
			}

			if (Type.isPlainObject(options.contact))
			{
				messageAddParams.fields.contact = options.contact;
			}

			return runAction(
				RestMethod.imV2ChatMessageSend,
				{
					data: messageAddParams,
				},
				Type.isPlainObject(options.contact) ? { maskDataKeysInLog: ['fields'] } : {},
			);
		}

		/**
		 * Marks the chat unread starting from the message inclusive (API-05). Unlike
		 * im.v2.Chat.Message.mark it creates real unread messages instead of the recent flag and
		 * works in a chat that has no recent row, which is the case of every discussion
		 * (CONTRACT-UNREAD-01).
		 *
		 * @param {{ messageId: number }} options
		 * @return {Promise}
		 */
		unread(options = {})
		{
			if (!Type.isNumber(options.messageId))
			{
				throw new TypeError('MessageRest: options.messageId is invalid.');
			}

			return runAction(RestMethod.imV2ChatMessageUnread, {
				data: { id: options.messageId },
			});
		}

		like(options = {})
		{
			if (!options.messageId)
			{
				throw new Error('DialogRest: options.messageId is required.');
			}

			if (!Type.isNumber(options.messageId))
			{
				throw new TypeError('DialogRest: options.messageId is invalid.');
			}

			const messageLikeParams = {
				MESSAGE_ID: options.messageId,
				ACTION: ['auto', 'plus', 'minus'].includes(options.action) ? options.action : 'auto',
			};

			return callMethod(RestMethod.imMessageLike, messageLikeParams);
		}

		/**
		 * A tap on an element of a message block (API-01): an element of the footer or a submit
		 * button of a form block. The server resolves the element by `blockId` and `buttonId`,
		 * so the behaviour behind it stays on the server side.
		 *
		 * @param {{
		 *     messageId: string|number,
		 *     blockId: string,
		 *     buttonId: string,
		 *     values?: Record<string, string | Array<string>>,
		 *     actionUuid?: string,
		 * }} options
		 * @return {Promise<{status: string}>}
		 */
		runBlockAction(options = {})
		{
			const requestData = {
				messageId: options.messageId,
				blockId: options.blockId,
				buttonId: options.buttonId,
				values: options.values ?? {},
				actionUuid: options.actionUuid,
			};

			// the user input must not reach the device log (only field ids)
			return runAction(
				RestMethod.imV2ChatMessageBlockActionRun,
				{ data: requestData },
				{ maskDataKeysInLog: ['values'] },
			);
		}
	}

	module.exports = {
		MessageRest,
	};
});
