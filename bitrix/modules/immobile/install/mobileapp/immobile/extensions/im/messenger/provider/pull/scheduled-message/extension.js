/**
 * @module im/messenger/provider/pull/scheduled-message
 */
jn.define('im/messenger/provider/pull/scheduled-message', (require, exports, module) => {
	const { Type } = require('type');

	const { BasePullHandler } = require('im/messenger/provider/pull/base');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { UuidManager } = require('im/messenger/lib/uuid-manager');

	// sync never reloads scheduled messages, so an event dropped in its window would be lost for good
	const INTERCEPT_OPTIONS = Object.freeze({ ignoreSyncInterception: true });

	/**
	 * Scheduled messages of the current author in real time. Every event only synchronizes the
	 * model: the section stays correct without events at all, because its truth is guaranteed at
	 * the moment it opens. Events shorten the window of staleness, they are not the source of it.
	 *
	 * @class ScheduledMessagePullHandler
	 */
	class ScheduledMessagePullHandler extends BasePullHandler
	{
		constructor()
		{
			const logger = getLoggerWithContext('pull-handler--scheduled-message', 'ScheduledMessagePullHandler');
			super({ logger });

			this.uuidManager = UuidManager.getInstance();
		}

		handleScheduledMessageCreate(params, extra)
		{
			if (this.interceptEvent(extra, INTERCEPT_OPTIONS) || this.#isOwnEcho(extra))
			{
				return;
			}

			const scheduledMessage = params?.scheduledMessage;
			if (this.#isForeignRecord(scheduledMessage))
			{
				return;
			}

			this.logger.info('handleScheduledMessageCreate: ', this.#describeRecord(scheduledMessage));

			// the action drops an event about a chat nobody has loaded: a lone item in a list that
			// was never read from the server would look like the whole list
			this.store.dispatch('scheduledMessageModel/add', { scheduledMessage })
				.catch((error) => this.logger.error('handleScheduledMessageCreate.catch error:', error))
			;

			// the presence is a field apart from the list, so it is set in a chat without a list too
			this.store.dispatch('scheduledMessageModel/touchPresence', {
				chatId: scheduledMessage?.chatId,
				hasScheduled: true,
			})
				.catch((error) => this.logger.error('handleScheduledMessageCreate.catch error:', error))
			;
		}

		handleScheduledMessageUpdate(params, extra)
		{
			if (this.interceptEvent(extra, INTERCEPT_OPTIONS) || this.#isOwnEcho(extra))
			{
				return;
			}

			const scheduledMessage = params?.scheduledMessage;
			if (!Type.isPlainObject(scheduledMessage) || this.#isForeignRecord(scheduledMessage))
			{
				return;
			}

			this.logger.info('handleScheduledMessageUpdate: ', this.#describeRecord(scheduledMessage));

			// the action drops an identifier it does not hold, so an event about an item outside the
			// collection changes nothing; a new sendAt moves the item by the sorting on read
			this.store.dispatch('scheduledMessageModel/update', {
				id: scheduledMessage.id,
				fields: scheduledMessage,
			})
				.catch((error) => this.logger.error('handleScheduledMessageUpdate.catch error:', error))
			;

			this.#touchPresence(scheduledMessage.chatId);
		}

		handleScheduledMessageDelete(params, extra)
		{
			if (this.interceptEvent(extra, INTERCEPT_OPTIONS) || this.#isOwnEcho(extra))
			{
				return;
			}

			const id = params?.scheduledMessageId;
			this.logger.info('handleScheduledMessageDelete: ', { id });

			// the event names an identifier and no chat: a known item tells its chat and the action
			// sets the presence of that chat; an unknown one may be in any chat, so every yes is reset
			//
			// sending a scheduled message shows up as two events: this one and the usual event about
			// a new message in the chat, which the message handler takes on its own
			const isKnownItem = Boolean(this.store.getters['scheduledMessageModel/getById'](id));
			const action = isKnownItem
				? this.store.dispatch('scheduledMessageModel/delete', { id })
				: this.store.dispatch('scheduledMessageModel/resetPresence')
			;

			action.catch((error) => this.logger.error('handleScheduledMessageDelete.catch error:', error));
		}

		/**
		 * The server sends it on its own when a moment passes unsent, so there is no echo of ours
		 * to skip. An item names its status alone, without an author to check.
		 *
		 * @param {ScheduledMessagesStatusUpdateParams} params
		 * @param {PullExtraParams} extra
		 */
		handleScheduledMessagesStatusUpdate(params, extra)
		{
			if (this.interceptEvent(extra, INTERCEPT_OPTIONS))
			{
				return;
			}

			const scheduledMessages = params?.scheduledMessages;
			if (!Type.isArrayFilled(scheduledMessages))
			{
				return;
			}

			this.logger.info(
				'handleScheduledMessagesStatusUpdate: ',
				scheduledMessages.map((scheduledMessage) => this.#describeRecord(scheduledMessage)),
			);

			// the action drops an identifier it does not hold, so a batch spanning several chats
			// changes the loaded ones alone
			scheduledMessages.forEach((scheduledMessage) => {
				this.store.dispatch('scheduledMessageModel/update', {
					id: scheduledMessage?.id,
					fields: { status: scheduledMessage?.status },
				})
					.catch((error) => this.logger.error('handleScheduledMessagesStatusUpdate.catch error:', error))
				;
			});

			// a failed item still counts as present, so the value stays and only the epoch moves
			const chatIds = new Set(scheduledMessages.map((scheduledMessage) => {
				return scheduledMessage?.chatId
					?? this.store.getters['scheduledMessageModel/getById'](scheduledMessage?.id)?.chatId
				;
			}));
			chatIds.forEach((chatId) => this.#touchPresence(chatId));
		}

		/**
		 * Moves the epoch of the chat alone, so an answer about it still in flight is dropped.
		 *
		 * @param {number} chatId
		 */
		#touchPresence(chatId)
		{
			this.store.dispatch('scheduledMessageModel/touchPresence', { chatId })
				.catch((error) => this.logger.error('#touchPresence.catch error:', error))
			;
		}

		/**
		 * What the journal is allowed to know about a record: what happened to which record of which
		 * chat and in what state it is now. The text of the record stays out - the journal is a file
		 * of the device, and the text is the very thing the feature keeps unsent.
		 *
		 * @param {ScheduledMessageModelState} [scheduledMessage]
		 * @return {object}
		 */
		#describeRecord(scheduledMessage)
		{
			return {
				id: scheduledMessage?.id,
				chatId: scheduledMessage?.chatId,
				sendAt: scheduledMessage?.sendAt,
				status: scheduledMessage?.status,
			};
		}

		/**
		 * Defence in depth over the addressing of the contract: every event of the feature is sent
		 * to the author of the record and to nobody else, so a record of another author arriving
		 * here means that addressing has broken on the server. Such a record must not reach the
		 * model, where the unsent text of a stranger would be shown to the chat.
		 *
		 * A record naming no author at all is not evidence of a foreign one and goes through: the
		 * question here is 'does this belong to someone else', not 'is this proven mine'.
		 *
		 * The drop is written at the error level, on by default, because under the contract it
		 * never happens and a regression has to be visible without turning logging on. The entry
		 * carries identifiers alone: the text of the record is the very thing being held back.
		 *
		 * @param {ScheduledMessageModelState} [scheduledMessage]
		 * @return {boolean}
		 */
		#isForeignRecord(scheduledMessage)
		{
			const authorId = scheduledMessage?.authorId;
			if (!Type.isNumber(authorId) || authorId === MessengerParams.getUserId())
			{
				return false;
			}

			this.logger.error('#isForeignRecord: dropped a record of another author', {
				id: scheduledMessage?.id,
				authorId,
			});

			return true;
		}

		/**
		 * The mark of our own request travels back asymmetrically: the request carries actionUuid,
		 * the event brings action_uuid.
		 *
		 * @param {PullExtraParams} extra
		 * @return {boolean}
		 */
		#isOwnEcho(extra)
		{
			if (Type.isNil(extra?.action_uuid))
			{
				return false;
			}

			return this.uuidManager.hasActionUuid(extra.action_uuid);
		}
	}

	module.exports = { ScheduledMessagePullHandler };
});
