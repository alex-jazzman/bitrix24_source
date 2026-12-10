/**
 * @module im/messenger/db/repository/personal-pin-message
 */
jn.define('im/messenger/db/repository/personal-pin-message', (require, exports, module) => {
	const { Type } = require('type');
	const {
		LinkPersonalPinTable,
		LinkPersonalPinMessageTable,
		FileTable,
		UserTable,
	} = require('im/messenger/db/table');
	const { getLogger } = require('im/messenger/lib/logger');
	const { validate: validateMessage } = require('im/messenger/db/repository/validators/message');
	const { validate: validatePin } = require('im/messenger/db/repository/validators/pin');
	const { merge } = require('utils/object');

	const logger = getLogger('repository--personal-pin');

	// the same read window as the shared set: the cap belongs to the server, and the headroom keeps
	// rows still waiting for a cleanup pass from being cut off
	const READ_LIMIT = 50;

	/**
	 * @class PersonalPinMessageRepository
	 * @desc The personal set is stored in tables of its own, so a cascade of the shared set never
	 * reaches a personal mark and the other way round. Which set a row belongs to is decided by the
	 * table it lies in, never by authorId.
	 */
	class PersonalPinMessageRepository
	{
		constructor()
		{
			this.personalPinTable = new LinkPersonalPinTable();
			this.personalPinMessageTable = new LinkPersonalPinMessageTable();
			this.fileTable = new FileTable();
			this.userTable = new UserTable();
		}

		/**
		 * @param {number} chatId
		 * @return {Promise<{
		 * messages: Array<PinMessageRaw> | null,
		 * pins: Array<RawPin> | null,
		 * files: Array<FilesModelState> | null,
		 * users: Array<UsersModelState> | null,
		 * }>}
		 */
		async getByChatId(chatId)
		{
			const pinRows = await this.personalPinTable.getList({
				filter: {
					chatId,
				},
				// the canonical order of CONTRACT-ALG-01: consumers render the set as received and
				// never re-sort it, so the order has to come out of the read itself. Without it rows
				// arrive in insertion order, and READ_LIMIT would cut off arbitrary ones.
				order: {
					messageId: 'desc',
				},
				limit: READ_LIMIT,
			});

			if (pinRows.items.length === 0)
			{
				return this.createEmptyChatResult();
			}

			const pins = pinRows.items;
			const pinMessageIdList = pins.map((pin) => pin.messageId);

			const pinnedMessageRows = await this.personalPinMessageTable.getListByIds(pinMessageIdList);

			if (pinnedMessageRows.items.length === 0)
			{
				return this.createEmptyChatResult();
			}

			const pinnedMessageList = pinnedMessageRows.items;

			const result = {
				pins: [],
				messages: [],
				files: [],
				users: [],
			};

			const userIds = new Set();
			const fileIds = new Set();

			for (const pin of pins)
			{
				/** @type {PinMessageRaw} */
				const pinnedMessage = pinnedMessageList.find((message) => message.id === pin.messageId);

				if (!pinnedMessage)
				{
					continue;
				}

				result.pins.push(pin);
				result.messages.push(pinnedMessage);
				if (Type.isArrayFilled(pinnedMessage.files))
				{
					pinnedMessage.files.forEach((fileId) => {
						fileIds.add(fileId);
					});
				}

				if (pinnedMessage.authorId !== 0)
				{
					userIds.add(pinnedMessage.authorId);
				}
			}

			const userRows = await this.userTable.getListByIds([...userIds]);
			const fileRows = await this.fileTable.getListByIds([...fileIds]);

			result.files = fileRows.items;
			result.users = userRows.items;

			return result;
		}

		/**
		 * @param {Array<PersonalPin>} pins
		 * @param {Array<MessagesModelState>} messages
		 * @return {Promise<void>}
		 */
		async saveFromModel(pins, messages)
		{
			const messageListToAdd = messages.map((message) => this.personalPinMessageTable.validate(message));
			const pinListToAdd = pins.map((pin) => this.personalPinTable.validate(pin));

			await this.personalPinTable.add(pinListToAdd, true);
			await this.personalPinMessageTable.add(messageListToAdd, true);
		}

		/**
		 * The set of a chat as the server sees it: the records that came are written over, and the ones
		 * the answer no longer carries leave both personal tables. A plain save would only add: a mark
		 * taken off while this client was away - offline, or with the feature switch down - would keep
		 * its row on the disk and come back on the next opening of the chat from the local base.
		 *
		 * The caller passes only an answer that covered the whole chat: over a truncated one the records
		 * beyond the window would look taken off, and nothing would bring them back.
		 *
		 * Rows are matched by their own id and not by the message they mark: the row is the primary key
		 * the write goes through, so a mark taken off and put back on the same message arrives as a new
		 * row. Matched by the message, the old row would look actual, stay on the disk next to the new
		 * one, and the next opening from the local base would show one mark twice.
		 *
		 * @param {number} chatId
		 * @param {Array<PersonalPin>} pins
		 * @param {Array<MessagesModelState>} messages
		 * @return {Promise<void>}
		 */
		async replaceChatSet(chatId, pins, messages)
		{
			await this.saveFromModel(pins, messages);

			const storedRows = await this.personalPinTable.getList({
				filter: {
					chatId,
				},
			});

			const actualIdList = new Set(pins.map((pin) => pin.id));
			const staleRows = storedRows.items.filter((row) => !actualIdList.has(row.id));

			if (!Type.isArrayFilled(staleRows))
			{
				return;
			}

			await this.deleteStaleRows(staleRows, pins);
		}

		/**
		 * The copy of a message is keyed by the message and not by the row, so it is dropped only when
		 * no row of the answer needs it any more: a mark put back on the same message has a row of its
		 * own but the very same copy, and a read that finds a row without a copy shows nothing.
		 *
		 * @param {Array<RawPin>} staleRows
		 * @param {Array<PersonalPin>} actualPins
		 * @return {Promise<void>}
		 */
		async deleteStaleRows(staleRows, actualPins)
		{
			const actualMessageIdList = new Set(actualPins.map((pin) => pin.messageId));
			const staleMessageIdList = staleRows
				.map((row) => row.messageId)
				.filter((messageId) => !actualMessageIdList.has(messageId))
			;

			try
			{
				await this.personalPinTable.deleteByIdList(staleRows.map((row) => row.id));
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinTable.deleteByIdList error: `, error);
			}

			if (!Type.isArrayFilled(staleMessageIdList))
			{
				return;
			}

			try
			{
				await this.personalPinMessageTable.deleteByIdList(staleMessageIdList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinMessageTable.deleteByIdList error: `, error);
			}
		}

		/**
		 * @param {Array<RawPin>} pins
		 * @param {Array<RawMessage>} messages
		 * @return {Promise<void>}
		 */
		async saveFromRest(pins, messages)
		{
			const pinsToAdd = pins
				.map((pin) => this.personalPinTable.validate(validatePin(pin)))
			;
			const messageToAdd = messages
				.map((message) => this.personalPinMessageTable.validate(validateMessage(message)))
			;

			await this.personalPinTable.add(pinsToAdd, true);
			await this.personalPinMessageTable.add(messageToAdd, true);
		}

		/**
		 * @param {Array<PinUpdateMessageData>} messageDataList
		 * @return {Promise<void>}
		 */
		async updateMessages(messageDataList)
		{
			const messageIdList = messageDataList.map((message) => message.id);
			const messageRows = await this.personalPinMessageTable.getListByIds(messageIdList);
			if (!Type.isArrayFilled(messageRows.items))
			{
				return;
			}

			const messagesToAdd = messageRows.items.map((messageRow) => {
				const sourceModelMessage = messageDataList.find((messageData) => messageData.id === messageRow.id);

				return this.personalPinMessageTable.validate(merge(messageRow, sourceModelMessage.fields));
			});

			await this.personalPinMessageTable.add(messagesToAdd, true);
		}

		/**
		 * @param {Array<number>} messageIdList
		 * @return {Promise<void>}
		 */
		async deleteByMessageIdList(messageIdList)
		{
			try
			{
				await this.personalPinTable.deleteByMessageIdList(messageIdList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinTable.deleteByMessageIdList error: `, error);
			}

			try
			{
				await this.personalPinMessageTable.deleteByIdList(messageIdList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinMessageTable.deleteByIdList error: `, error);
			}
		}

		/**
		 * The record of the journal goes away together with the copy of its message: a record left
		 * without a copy is invisible to the reading and still takes a place in its window, so every
		 * mark taken off would shrink the set the chat can show.
		 *
		 * @param {Array<number>} idList ids of the personal pin rows, not of the messages
		 * @return {Promise<void>}
		 */
		async deletePinsByIdList(idList)
		{
			const result = await this.personalPinTable.getListByIds(idList);

			if (!Type.isArrayFilled(result.items))
			{
				return;
			}

			const messageIdList = result.items.map((pinData) => pinData.messageId);

			try
			{
				await this.personalPinTable.deleteByIdList(idList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinTable.deleteByIdList error: `, error);
			}

			try
			{
				await this.personalPinMessageTable.deleteByIdList(messageIdList);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinMessageTable.deleteByIdList error: `, error);
			}
		}

		/**
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		async deleteByChatId(chatId)
		{
			try
			{
				await this.personalPinTable.delete({ chatId });
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinTable.deleteByChatId error: `, error);
			}

			try
			{
				await this.personalPinMessageTable.delete({ chatId });
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}: personalPinMessageTable.deleteByChatId error: `, error);
			}
		}

		/**
		 * @param {Array<number>} chatIdList
		 * @return {Promise<Array<void>>}
		 */
		async deleteByChatIdList(chatIdList)
		{
			const deletePromiseList = chatIdList.map((chatId) => this.deleteByChatId(chatId));

			return Promise.all(deletePromiseList);
		}

		/**
		 * @private
		 * @return {{messages: null, pins: null, files: null, users: null}}
		 */
		createEmptyChatResult()
		{
			return {
				pins: null,
				messages: null,
				files: null,
				users: null,
			};
		}
	}

	module.exports = { PersonalPinMessageRepository };
});
