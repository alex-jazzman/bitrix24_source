/**
 * @module im/messenger/provider/services/scheduled-message/src/service
 */
jn.define('im/messenger/provider/services/scheduled-message/src/service', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { runAction } = require('im/messenger/lib/rest');
	const { UuidManager } = require('im/messenger/lib/uuid-manager');

	const logger = getLoggerWithContext('provider--services--scheduled-message', 'ScheduledMessageService');

	/**
	 * Transport of the scheduled messages contract: one method per operation, the answer of the
	 * server laid out into the model. Mutations are not optimistic: the model changes after the
	 * answer and never before it.
	 */
	class ScheduledMessageService
	{
		get core()
		{
			return serviceLocator.get('core');
		}

		get store()
		{
			return this.core.getStore();
		}

		/**
		 * `params.uuid` is the idempotency key of the record itself: the server holds a unique index
		 * over 'uuid + author' and answers a repeated create with the record it already has. It is
		 * born once per planning attempt, outside the service, and comes back unchanged with every
		 * retry of that attempt.
		 *
		 * @param {ScheduledMessageCreateParams} params
		 * @return {Promise<ScheduledMessageModelState>}
		 */
		async create(params = {})
		{
			const chatId = this.#assertId(params.chatId, 'create: chatId');
			const uuid = this.#assertFilledString(params.uuid, 'create: uuid');
			const message = this.#assertFilledString(params.message, 'create: message');
			const sendAt = this.#assertFilledString(params.sendAt, 'create: sendAt');

			const response = await this.#callAction(
				RestMethod.imV2ChatMessageScheduledMessageCreate,
				{
					fields: {
						// C-001: with a JSON body the chat number of the create request reaches the
						// server as a string of digits only, a bare number is read as null there
						chatId: String(chatId),
						uuid,
						message,
						sendAt,
					},
					actionUuid: this.#createActionUuid(),
				},
				// the text of the record must not reach the device log (only field ids): a refusal
				// of the request writes the config there at the error level, which is on by default
				{ maskDataKeysInLog: ['fields'] },
			);

			const scheduledMessage = this.#assertScheduledMessage(response, 'create');
			await this.store.dispatch('scheduledMessageModel/add', { scheduledMessage });
			// the event about our own create comes back as an echo and is dropped, so the
			// presence of the chat is set here, in a chat without a loaded list too
			await this.store.dispatch('scheduledMessageModel/touchPresence', {
				chatId: scheduledMessage.chatId ?? chatId,
				hasScheduled: true,
			});

			return scheduledMessage;
		}

		/**
		 * Reads the section from the start and replaces the chat collection with what came.
		 *
		 * @param {ScheduledMessageListParams} params
		 * @return {Promise<Array<ScheduledMessageModelState>>}
		 */
		async loadFirstPage(params = {})
		{
			const chatId = this.#assertId(params.chatId, 'loadFirstPage: chatId');

			const response = await this.#callAction(
				RestMethod.imV2ChatMessageScheduledMessageGetList,
				this.#createListData(chatId, params.limit),
			);

			const page = this.#readPage(response);
			await this.store.dispatch('scheduledMessageModel/set', {
				chatId,
				scheduledMessages: page.scheduledMessages,
				cursor: page.cursor,
			});

			return page.scheduledMessages;
		}

		/**
		 * Continues the section from the cursor the model keeps. A chat whose pages are over asks
		 * the server nothing; the second guard, 'loading right now', belongs to the screen.
		 *
		 * @param {ScheduledMessageListParams} params
		 * @return {Promise<Array<ScheduledMessageModelState>>}
		 */
		async loadNextPage(params = {})
		{
			const chatId = this.#assertId(params.chatId, 'loadNextPage: chatId');

			const cursor = this.store.getters['scheduledMessageModel/getCursor'](chatId);
			if (!this.store.getters['scheduledMessageModel/hasNextPage'](chatId) || !cursor)
			{
				return [];
			}

			const data = this.#createListData(chatId, params.limit);
			// C-001: the cursor travels back whole, with the record number turned into digits
			data.cursor = { ...cursor, scheduledMessageId: String(cursor.scheduledMessageId) };

			const response = await this.#callAction(RestMethod.imV2ChatMessageScheduledMessageGetList, data);

			const page = this.#readPage(response);
			await this.store.dispatch('scheduledMessageModel/setFromPagination', {
				chatId,
				scheduledMessages: page.scheduledMessages,
				cursor: page.cursor,
			});

			return page.scheduledMessages;
		}

		/**
		 * Asks for a single record and leaves the model alone: the model holds pages of the section,
		 * and a page of one would pass for the whole list there.
		 *
		 * @param {{chatId: number}} params
		 * @return {Promise<boolean>}
		 */
		async hasScheduledMessages(params = {})
		{
			const chatId = this.#assertId(params.chatId, 'hasScheduledMessages: chatId');

			const response = await this.#callAction(
				RestMethod.imV2ChatMessageScheduledMessageGetList,
				this.#createListData(chatId, 1),
			);

			return this.#readPage(response).scheduledMessages.length > 0;
		}

		/**
		 * The answer carries the number of the published message and no record, so the item leaves
		 * the model here. Waiting for the delete event instead would leave it in the list forever:
		 * that event comes marked with our own request and is dropped as an echo.
		 *
		 * @param {ScheduledMessageIdParams} params
		 * @return {Promise<number|null>}
		 */
		async sendNow(params = {})
		{
			const id = this.#assertId(params.id, 'sendNow: id');

			const response = await this.#callAction(RestMethod.imV2ChatMessageScheduledMessageSendNow, {
				id,
				actionUuid: this.#createActionUuid(),
			});

			await this.#removeFromModel(id);

			return response?.messageId ?? null;
		}

		/**
		 * @param {ScheduledMessageRescheduleParams} params
		 * @return {Promise<ScheduledMessageModelState>}
		 */
		async reschedule(params = {})
		{
			const id = this.#assertId(params.id, 'reschedule: id');
			const sendAt = this.#assertFilledString(params.sendAt, 'reschedule: sendAt');

			const response = await this.#callAction(RestMethod.imV2ChatMessageScheduledMessageReschedule, {
				id,
				sendAt,
				actionUuid: this.#createActionUuid(),
			});

			return this.#applyRecordToModel(response, id, 'reschedule');
		}

		/**
		 * The answer carries the number of the record alone, so the item leaves the model here,
		 * for the same reason as in sendNow.
		 *
		 * @param {ScheduledMessageIdParams} params
		 * @return {Promise<number>}
		 */
		async delete(params = {})
		{
			const id = this.#assertId(params.id, 'delete: id');

			await this.#callAction(RestMethod.imV2ChatMessageScheduledMessageDelete, {
				id,
				actionUuid: this.#createActionUuid(),
			});

			await this.#removeFromModel(id);

			return id;
		}

		/**
		 * An item the model holds tells its chat, and the delete action sets the presence of that
		 * chat from what is left in the list. Without a loaded list the answer names no chat, so
		 * every yes may be wrong now and is reset to no value.
		 *
		 * @param {number} id
		 * @return {Promise<void>}
		 */
		async #removeFromModel(id)
		{
			if (this.store.getters['scheduledMessageModel/getById'](id))
			{
				await this.store.dispatch('scheduledMessageModel/delete', { id });

				return;
			}

			await this.store.dispatch('scheduledMessageModel/resetPresence');
		}

		/**
		 * @param {string} action
		 * @param {object} data
		 * @param {{maskDataKeysInLog?: Array<string>}} [options] keys of `data` whose content must
		 *   not reach the device log. Only creation carries a text of its own; every other
		 *   operation of the contract travels with identifiers and a moment alone.
		 * @return {Promise<object>}
		 */
		async #callAction(action, data, options = {})
		{
			try
			{
				return await runAction(action, { data }, options);
			}
			catch (rejection)
			{
				const error = this.#createError(action, rejection);
				logger.error(`${action} rejected`, error.code, error.errors);

				throw error;
			}
		}

		/**
		 * The code of the answer goes upward as it came: a code the client does not know is not a
		 * failure, the caller falls back to the common text of the module on it. A rejection with no
		 * error list at all, a broken network for one, leaves the code empty.
		 *
		 * @param {string} action
		 * @param {Array<ScheduledMessageRestError>} rejection
		 * @return {ScheduledMessageServiceError}
		 */
		#createError(action, rejection)
		{
			const errors = Type.isArray(rejection) ? rejection : [];
			const code = errors.find((item) => Type.isStringFilled(item?.code))?.code ?? null;

			const error = new Error(`${this.constructor.name}: ${action} rejected with ${code ?? 'no code'}.`);
			error.code = code;
			error.errors = errors;

			return error;
		}

		#createActionUuid()
		{
			return UuidManager.getInstance().getActionUuid();
		}

		/**
		 * @param {number} chatId
		 * @param {number} [limit]
		 * @return {{chatId: number, limit?: number}}
		 */
		#createListData(chatId, limit)
		{
			const data = { chatId };
			if (Type.isInteger(limit) && limit > 0)
			{
				data.limit = limit;
			}

			return data;
		}

		/**
		 * @param {object} response
		 * @return {{scheduledMessages: Array<ScheduledMessageModelState>, cursor: ScheduledMessageCursor|null}}
		 */
		#readPage(response)
		{
			return {
				scheduledMessages: Type.isArray(response?.scheduledMessages) ? response.scheduledMessages : [],
				cursor: Type.isPlainObject(response?.lastCursor) ? response.lastCursor : null,
			};
		}

		/**
		 * @param {object} response
		 * @param {number} id
		 * @param {string} context
		 * @return {Promise<ScheduledMessageModelState>}
		 */
		async #applyRecordToModel(response, id, context)
		{
			const scheduledMessage = this.#assertScheduledMessage(response, context);
			await this.store.dispatch('scheduledMessageModel/update', { id, fields: scheduledMessage });

			return scheduledMessage;
		}

		/**
		 * @param {object} response
		 * @param {string} context
		 * @return {ScheduledMessageModelState}
		 */
		#assertScheduledMessage(response, context)
		{
			const scheduledMessage = response?.scheduledMessage;
			if (!Type.isPlainObject(scheduledMessage))
			{
				throw new TypeError(`${this.constructor.name}.${context}: REST response has no record.`);
			}

			return scheduledMessage;
		}

		/**
		 * @param {number} value
		 * @param {string} context
		 * @return {number}
		 */
		#assertId(value, context)
		{
			if (!Type.isInteger(value) || value <= 0)
			{
				throw new TypeError(`${this.constructor.name}.${context} must be a positive integer.`);
			}

			return value;
		}

		/**
		 * @param {string} value
		 * @param {string} context
		 * @return {string}
		 */
		#assertFilledString(value, context)
		{
			if (!Type.isStringFilled(value))
			{
				throw new TypeError(`${this.constructor.name}.${context} must be a non-empty string.`);
			}

			return value;
		}
	}

	module.exports = { ScheduledMessageService };
});
