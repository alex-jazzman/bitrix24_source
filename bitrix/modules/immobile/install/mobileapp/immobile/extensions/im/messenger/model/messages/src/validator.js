/**
 * @module im/messenger/model/messages/validator
 */
jn.define('im/messenger/model/messages/validator', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');
	const { Uuid } = require('utils/uuid');
	const { DateHelper } = require('im/messenger/lib/helper');
	const { ObjectUtils, Normalizer } = require('im/messenger/lib/utils');

	/**
	 * @param {object} fields
	 * @param {{ allowEmptyText?: boolean }} [options] intent of the caller: an empty text is dropped by
	 *   default, so a caption removed from a video note reaches the model only when it is asked for
	 * @return {MessagesModelState}
	 */
	function validate(fields, options = {})
	{
		const result = {};

		if (Type.isNumber(fields.id))
		{
			result.id = fields.id;
			result.templateId = (Uuid.isV4(fields.templateId) || Uuid.isV4(fields.uuid)) ? (fields.templateId || fields.uuid) : '';
		}
		else if (Uuid.isV4(fields.templateId) || Uuid.isV4(fields.uuid))
		{
			result.id = fields.templateId;
			result.templateId = fields.templateId || fields.uuid;
		}
		else if (Uuid.isV4(fields.id))
		{
			result.id = fields.id;
			result.templateId = fields.id;
		}

		if (Type.isNumber(fields.previousId))
		{
			// from database
			result.previousId = fields.previousId;
		}
		else if (Type.isNumber(fields.prevId))
		{
			// from push & pull
			result.previousId = fields.prevId;
		}

		if (Type.isNumber(fields.nextId))
		{
			// from database
			result.nextId = fields.nextId;
		}

		if (!Type.isUndefined(fields.chat_id))
		{
			fields.chatId = fields.chat_id;
		}

		if (Type.isNumber(fields.chatId) || Type.isStringFilled(fields.chatId))
		{
			result.chatId = Number.parseInt(fields.chatId, 10);
		}

		if (Type.isStringFilled(fields.date))
		{
			result.date = DateHelper.cast(fields.date);
		}
		else if (Type.isDate(fields.date))
		{
			result.date = fields.date;
		}

		const isTextAccepted = options.allowEmptyText === true
			? Type.isString(fields.text)
			: Type.isStringFilled(fields.text);

		if (Type.isNumber(fields.text) || isTextAccepted)
		{
			result.text = fields.text.toString();
		}

		if (Type.isNumber(fields.loadText) || Type.isString(fields.loadText))
		{
			result.loadText = fields.loadText.toString();
		}

		if (!Type.isUndefined(fields.senderId))
		{
			fields.authorId = fields.senderId;
		}
		else if (!Type.isUndefined(fields.author_id))
		{
			fields.authorId = fields.author_id;
		}

		if (Type.isNumber(fields.authorId) || Type.isStringFilled(fields.authorId))
		{
			if (
				fields.system === true
				|| fields.system === 'Y'
				|| fields.isSystem === true
			)
			{
				result.authorId = 0;
			}
			else
			{
				result.authorId = Number.parseInt(fields.authorId, 10);
			}
		}

		if (Type.isArray(fields.attach))
		{
			result.attach = Normalizer.normalizeMessageAttach(fields.attach);
		}

		if (Type.isArray(fields.keyboard))
		{
			result.keyboard = fields.keyboard;
		}

		if (Type.isNumber(fields.richLinkId) || Type.isNull(fields.richLinkId))
		{
			result.richLinkId = fields.richLinkId;
		}

		// passed when a file is received from the local database
		if (Type.isArrayFilled(fields.files))
		{
			result.files = fields.files;
		}

		if (Type.isPlainObject(fields.stickerParams))
		{
			result.stickerParams = fields.stickerParams;
		}

		if (Type.isPlainObject(fields.params) || Type.isArray(fields.params))
		{
			const { params, fileIds, attach, richLinkId, keyboard, stickerParams } = validateParams(fields.params);
			result.params = params;

			if (Type.isUndefined(result.files))
			{
				result.files = fileIds;
			}

			if (Type.isUndefined(result.attach))
			{
				result.attach = attach;
			}

			if (Type.isUndefined(result.richLinkId))
			{
				result.richLinkId = richLinkId;
			}

			if (Type.isUndefined(result.keyboard))
			{
				result.keyboard = keyboard;
			}

			if (Type.isUndefined(result.stickerParams))
			{
				result.stickerParams = stickerParams;
			}
		}

		if (Type.isPlainObject(fields.reactionCollection))
		{
			if (!result.params)
			{
				result.params = {};
			}

			if (!result.params.REACTION)
			{
				result.params.REACTION = {};
			}

			Object.entries(fields.reactionCollection).forEach(([key, value]) => {
				result.params.REACTION[key] = value;
			});
		}

		if (Type.isBoolean(fields.sending))
		{
			result.sending = fields.sending;
		}

		if (Type.isBoolean(fields.unread))
		{
			result.unread = fields.unread;
		}

		if (Type.isBoolean(fields.viewed))
		{
			result.viewed = fields.viewed;
		}

		if (Type.isBoolean(fields.viewedByOthers))
		{
			result.viewedByOthers = fields.viewedByOthers;
		}

		if (Type.isBoolean(fields.error))
		{
			result.error = fields.error;
		}

		if (Type.isNumber(fields.errorReason) || Type.isStringFilled(fields.errorReason))
		{
			result.errorReason = fields.errorReason;
		}

		if (Type.isBoolean(fields.retry))
		{
			result.retry = fields.retry;
		}

		if (Type.isBoolean(fields.isPlaying))
		{
			result.isPlaying = fields.isPlaying;
		}

		if (Type.isNumber(fields.playingTime))
		{
			result.playingTime = fields.playingTime;
		}

		result.forward = {};
		if (Type.isObject(fields.forward) && fields.forward.id)
		{
			result.forward = fields.forward;
		}

		if (Type.isString(fields.uploadFileId))
		{
			result.uploadFileId = fields.uploadFileId;
		}

		if (Type.isBoolean(fields.push))
		{
			result.push = fields.push;
		}

		if (Type.isPlainObject(fields.vote))
		{
			result.vote = fields.vote;
		}

		if (Type.isBoolean(fields.reactionsViewed))
		{
			result.reactionsViewed = fields.reactionsViewed;
		}

		if (Type.isString(fields.lastReactionId))
		{
			result.lastReactionId = fields.lastReactionId;
		}

		if (Type.isPlainObject(fields.visualState))
		{
			result.visualState = { ...fields.visualState };
		}

		return result;
	}

	function validateParams(rawParams)
	{
		const params = {};
		let fileIds = [];
		let attach = [];
		let keyboard = [];
		let richLinkId = null;
		let stickerParams = null;

		Object.entries(rawParams).forEach(([key, value]) => {
			if (key === 'COMPONENT_ID' && Type.isStringFilled(value))
			{
				params.componentId = value;
			}
			else if (key === 'LIKE' && Type.isArray(value))
			{
				params.REACTION = { like: value.map((element) => Number.parseInt(element, 10)) };
			}
			else if (key === 'FILE_ID' && Type.isArray(value))
			{
				fileIds = value;
				params.FILE_ID = value;
			}
			else if (key === 'REPLY_ID')
			{
				params.replyId = Type.isString(value) ? parseInt(value, 10) : value;
			}
			else if (key === 'ATTACH')
			{
				attach = Normalizer.normalizeMessageAttach(value);
				params.ATTACH = attach;
			}
			else if (key === 'KEYBOARD')
			{
				if (Type.isArray(value))
				{
					keyboard = ObjectUtils.convertKeysToCamelCase(clone(value), true);
					keyboard = keyboard.map((rawButton) => {
						return {
							...rawButton,
							block: rawButton.block === 'Y',
							disabled: rawButton.disabled === 'Y',
							vote: rawButton.vote === 'Y',
							wait: rawButton.wait === 'Y',
						};
					});

					params.KEYBOARD = value;
				}
				else
				{
					params.KEYBOARD = [];
				}
			}
			else if (key === 'URL_ID')
			{
				richLinkId = value[0] ? Number(value[0]) : null;
				params.URL_ID = value;
			}
			else if (key === 'STICKER_PARAMS')
			{
				const preparedValue = ObjectUtils.convertKeysToCamelCase(clone(value));
				params.STICKER_PARAMS = preparedValue;

				stickerParams = {
					id: preparedValue.id,
					packId: preparedValue.packId,
					packType: preparedValue.packType,
				};
			}
			else
			{
				params[key] = value;
			}
		});

		return { params, fileIds, attach, richLinkId, keyboard, stickerParams };
	}

	module.exports = { validate };
});
