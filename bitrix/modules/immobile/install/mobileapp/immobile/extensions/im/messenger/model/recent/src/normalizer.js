/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/recent/normalizer
 */
jn.define('im/messenger/model/recent/normalizer', (require, exports, module) => {
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');

	const { DateHelper } = require('im/messenger/lib/helper');

	/**
	 * @param fields
	 * @return {Partial<RecentModelState>}
	 */
	function normalize(fields)
	{
		const result = {
			options: {},
		};

		if (Type.isNumber(fields.id) || Type.isStringFilled(fields.id))
		{
			result.id = String(fields.id);
		}
		else if (Type.isNumber(fields.dialogId) || Type.isStringFilled(fields.dialogId))
		{
			result.id = String(fields.dialogId);
		}

		if (Type.isBoolean(fields.pinned))
		{
			result.pinned = fields.pinned;
		}

		if (Type.isBoolean(fields.liked))
		{
			result.liked = fields.liked;
		}

		if (Type.isBoolean(fields.unread))
		{
			result.unread = fields.unread;
		}

		if (Type.isString(fields.dateMessage) || Type.isDate(fields.dateMessage))
		{
			result.dateMessage = DateHelper.cast(fields.dateMessage, null);
		}
		else if (Type.isUndefined(fields.dateMessage) && Type.isPlainObject(fields.message))
		{
			result.dateMessage = DateHelper.cast(fields.message.date);
		}

		if (Type.isString(fields.date_last_activity))
		{
			fields.dateLastActivity = fields.date_last_activity;
		}

		if (Type.isString(fields.dateLastActivity))
		{
			fields.lastActivityDate = fields.dateLastActivity;
		}

		if (Type.isString(fields.lastActivityDate) || Type.isDate(fields.lastActivityDate))
		{
			result.lastActivityDate = DateHelper.cast(fields.lastActivityDate, null);
		}
		else if (Type.isUndefined(fields.lastActivityDate) && Type.isPlainObject(fields.message))
		{
			result.lastActivityDate = DateHelper.cast(fields.message.date);
		}

		// TODO: move part to file model

		if (Type.isPlainObject(fields.message))
		{
			result.message = prepareMessage(fields);
		}

		// Only act when the key is present: when absent it stays out of the normalized fields, so the
		// `update` mutation's spread merge preserves the existing stored value instead of overwriting it.
		if ('ownMessage' in fields)
		{
			result.ownMessage = Type.isPlainObject(fields.ownMessage)
				? prepareMessage({ message: fields.ownMessage })
				: null;
		}

		if (Type.isPlainObject(fields.invited))
		{
			// the folder tail sends camelCase, the legacy list path sends snake_case
			result.invitation = {
				isActive: true,
				originator: fields.invited.originatorId ?? fields.invited.originator_id,
				canResend: fields.invited.canResend ?? fields.invited.can_resend,
			};
			result.options.defaultUserRecord = true;
		}
		else if (fields.invited === false)
		{
			// Every row of the tail carries the flag, so a cleared invitation says nothing about the row
			// being a person without a conversation: that marker comes from options.defaultUserRecord.
			result.invitation = {
				isActive: false,
				originator: 0,
				canResend: false,
			};
		}
		else if (Type.isPlainObject(fields.invitation))
		{
			result.invitation = fields.invitation;
			// result.options.defaultUserRecord = true;
		}

		if (Type.isPlainObject(fields.options))
		{
			if (!result.options)
			{
				result.options = {};
			}

			if (Type.isBoolean(fields.options.default_user_record))
			{
				fields.options.defaultUserRecord = fields.options.default_user_record;
			}

			if (Type.isBoolean(fields.options.defaultUserRecord))
			{
				result.options.defaultUserRecord = fields.options.defaultUserRecord;
			}

			if (Type.isBoolean(fields.options.birthdayPlaceholder))
			{
				result.options.birthdayPlaceholder = fields.options.birthdayPlaceholder;
			}

			if (Type.isBoolean(fields.options.draftRow))
			{
				result.options.draftRow = fields.options.draftRow;
			}

			// null is the note taken off: the options of an element are merged key by key, so a key
			// left out would keep the note it had
			if (Type.isNull(fields.options.draftReturn))
			{
				result.options.draftReturn = null;
			}
			else
			{
				const draftReturn = prepareDraftReturn(fields.options.draftReturn);
				if (draftReturn)
				{
					result.options.draftReturn = draftReturn;
				}
			}
		}

		// A row that has a message of its own is no row held by a draft any more: clearing the draft
		// must not take it off the list. The message of an outgoing one counts too, its id is the
		// temporary uuid of the queue.
		if (hasOwnMessage(result.message))
		{
			result.options.draftRow = false;
		}

		if (Type.isPlainObject(fields.uploadingState))
		{
			result.uploadingState = {
				message: prepareMessage(fields.uploadingState),
				lastActivityDate: DateHelper.cast(fields.uploadingState.lastActivityDate),
			};

			if (result.lastActivityDate && result.message && result.lastActivityDate > result.uploadingState.lastActivityDate)
			{
				result.uploadingState = null;
			}
		}
		if (Type.isNull(fields.uploadingState))
		{
			result.uploadingState = null;
		}

		return result;
	}

	/**
	 * Zero is no message of its own: it is the id the default element of the model carries, and a row
	 * read back from the local database brings it along.
	 * @param {?object} message
	 * @return {boolean}
	 */
	function hasOwnMessage(message)
	{
		const id = message?.id;

		return (Type.isNumber(id) && id > 0) || Type.isStringFilled(id);
	}

	/**
	 * The note of an element a draft put back into the sets of its sections, as it comes from the
	 * model or back from the local database. A note without a section says nothing and is dropped.
	 * A message of its own does not take it off, unlike options.draftRow: the element had its message
	 * before the draft, and the service compares it with the one the note was made with.
	 * @param {*} draftReturn
	 * @return {?RecentDraftReturn}
	 */
	function prepareDraftReturn(draftReturn)
	{
		if (!Type.isPlainObject(draftReturn))
		{
			return null;
		}

		const toSections = (sections) => (Type.isArray(sections)
			? sections.filter((section) => Type.isStringFilled(section))
			: []);
		const sections = toSections(draftReturn.sections);
		if (sections.length === 0)
		{
			return null;
		}

		const { messageId } = draftReturn;

		return {
			sections,
			storedSections: toSections(draftReturn.storedSections),
			messageId: Type.isNumber(messageId) || Type.isStringFilled(messageId) ? messageId : 0,
		};
	}

	function prepareMessage(fields)
	{
		const message = {};
		const params = {};

		if (
			Type.isNumber(fields.message.id)
			|| Type.isStringFilled(fields.message.id)
			|| Uuid.isV4(fields.message.id)
		)
		{
			message.id = fields.message.id;
		}

		if (Type.isString(fields.message.text))
		{
			message.text = fields.message.text;
		}

		if (Type.isStringFilled(fields.message.subTitleIcon))
		{
			message.subTitleIcon = fields.message.subTitleIcon;
		}
		else
		{
			message.subTitleIcon = '';
		}

		if (
			Type.isStringFilled(fields.message.attach)
			|| Type.isBoolean(fields.message.attach)
			|| Type.isArray(fields.message.attach)
		)
		{
			params.withAttach = fields.message.attach;
		}
		else if (
			Type.isStringFilled(fields.message.params?.withAttach)
			|| Type.isBoolean(fields.message.params?.withAttach)
			|| Type.isArray(fields.message.params?.withAttach)
		)
		{
			params.withAttach = fields.message.params.withAttach;
		}

		if (Type.isBoolean(fields.message.file) || Type.isPlainObject(fields.message.file))
		{
			params.withFile = Boolean(fields.message.file);
		}

		if (
			Type.isBoolean(fields.message.params?.withFile)
			|| Type.isPlainObject(fields.message.params?.withFile)
			|| Type.isArrayFilled(fields.message.params?.withFile)
		)
		{
			params.withFile = fields.message.params.withFile;
		}
		else if (Type.isArrayFilled(fields.message.params?.FILE_ID))
		{
			params.withFile = fields.message.params.FILE_ID;
		}

		if (Type.isDate(fields.message.date) || Type.isString(fields.message.date))
		{
			message.date = DateHelper.cast(fields.message.date);
		}

		if (Type.isNumber(fields.message.chatId))
		{
			message.chatId = fields.message.chatId;
		}
		else if (Type.isNumber(fields.message.chat_id))
		{
			message.chatId = fields.message.chat_id;
		}

		if (Type.isNumber(fields.message.author_id))
		{
			message.senderId = fields.message.author_id;
		}
		else if (Type.isNumber(fields.message.authorId))
		{
			message.senderId = fields.message.authorId;
		}
		else if (Type.isNumber(fields.message.senderId))
		{
			message.senderId = fields.message.senderId;
		}

		if (Type.isStringFilled(fields.message.status))
		{
			message.status = fields.message.status;
		}

		if (Type.isBoolean(fields.message.sending))
		{
			message.sending = fields.message.sending;
		}

		if (Type.isBoolean(fields.message.sticker) || Type.isPlainObject(fields.message.sticker))
		{
			message.sticker = fields.message.sticker;
		}

		if (Object.keys(params).length > 0)
		{
			message.params = params;
		}

		return message;
	}

	module.exports = { normalize };
});
