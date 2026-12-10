/* eslint-disable no-await-in-loop */
/**
 * @module im/messenger/provider/services/chat/pin-tail
 */
jn.define('im/messenger/provider/services/chat/pin-tail', (require, exports, module) => {
	const { Type } = require('type');
	const { last } = require('utils/array');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RestMethod } = require('im/messenger/const');
	const { runAction } = require('im/messenger/lib/rest');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('chat-service--pin-tail');

	/** @type {PinTailReader} */
	const sharedPinsReader = {
		restMethod: RestMethod.imV2ChatPinTail,
		recordsKey: 'pins',
		modelName: 'messagesModel/pinModel',
	};

	// The maximum a page of CONTRACT-API-03 accepts, the same value the web reads with: a smaller page
	// would only make the chain longer.
	const TAIL_PAGE_LIMIT = 200;

	/**
	 * @class PinTailService
	 * @desc Reads the rest of a pin block the answer to a chat load brought truncated. While a block
	 * is incomplete its set carries no record numbers, no header sequence and no local search, so the
	 * reading goes on until the server says there is no next page (CONTRACT-ALG-01, rule 6).
	 */
	class PinTailService
	{
		constructor()
		{
			/**
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * Starts the reading of a truncated block and returns at once: the chat opens without waiting
		 * for the pages.
		 *
		 * Only the shared block is read on. A personal set always arrives whole: its ceiling is twenty
		 * marks per chat and the block of a chat load holds fifty, so the server never raises the flag
		 * of a next page over it, and the entity was introduced together with that ceiling - no chat
		 * holds more personal marks than the block carries either. The answer to a chat load replaces
		 * the personal set of the chat outright, so it is also the resynchronization the reading of the
		 * personal tail used to stand for.
		 *
		 * @param {ChatDataExtractor} extractor
		 */
		readIncompleteBlocks(extractor)
		{
			if (!extractor.hasNextPinsPage())
			{
				return;
			}

			this.#startBackgroundReading(this.loadPinsTail({
				chatId: extractor.getChatId(),
				dialogId: extractor.getDialogId(),
				lastMessageId: extractor.getLastPinnedMessageId(),
			}));
		}

		/**
		 * The shared set is read at any state of the personal pin flag: the shared list and its
		 * numbers do not depend on it (AC-011, AC-012).
		 *
		 * @param {PinTailReadParams} params
		 * @return {Promise<void>}
		 */
		loadPinsTail(params)
		{
			return this.#readTail(sharedPinsReader, params);
		}

		/**
		 * The set is read to its end and never up to a bound of pages: a set left half-read has no
		 * honest counter and no whole search over it, and a bound would leave exactly that behind -
		 * quietly. The chain is bounded by the cursor and by nothing else: it goes on while the cursor
		 * keeps moving towards older messages, and an answer that repeats itself stops it. Every end
		 * but the last page leaves the set marked as truncated.
		 *
		 * @param {PinTailReader} reader
		 * @param {PinTailReadParams} params
		 * @return {Promise<void>}
		 */
		async #readTail(reader, { chatId, dialogId, lastMessageId })
		{
			logger.log(`PinTailService.readTail: ${reader.recordsKey} of ${dialogId} from ${lastMessageId}`);

			let cursor = lastMessageId;

			while (Type.isNumber(cursor) && cursor > 0)
			{
				// the pages go one after another: the cursor of a request is the message of the last
				// record of the previous answer
				const page = await this.#readPage(reader, dialogId, cursor);
				if (!page)
				{
					// a refusal of the server or a broken connection: the pages already read stay in the
					// set, the set stays incomplete and the next opening of the chat repeats the reading
					return;
				}

				const records = page[reader.recordsKey] ?? [];
				await this.#fillModels(reader, page, records);

				if (page.hasNextPage !== true)
				{
					// a server that sends no flag has no next page to give: an absent flag is read here
					// the same way the answer to a chat load reads it
					await this.#markBlockComplete(reader, chatId);

					return;
				}

				const nextCursor = last(records)?.messageId ?? null;
				if (!Type.isNumber(nextCursor) || nextCursor >= cursor)
				{
					logger.error(
						`PinTailService.readTail: ${reader.recordsKey} of ${dialogId}: the cursor does not`
						+ ' move, the set stays incomplete',
					);

					return;
				}

				cursor = nextCursor;
			}
		}

		/**
		 * @param {PinTailReader} reader
		 * @param {string} dialogId
		 * @param {number} lastMessageId
		 * @return {Promise<PinTailPage | null>}
		 */
		#readPage(reader, dialogId, lastMessageId)
		{
			// the search of the list is local, so the filter carries the cursor alone
			const data = {
				dialogId,
				filter: {
					lastId: lastMessageId,
				},
				order: {
					id: 'DESC',
				},
				limit: TAIL_PAGE_LIMIT,
			};

			return runAction(reader.restMethod, { data })
				.catch((errors) => {
					logger.error(`PinTailService.readPage: ${reader.recordsKey} of ${dialogId}`, errors);

					return null;
				})
			;
		}

		/**
		 * @param {PinTailReader} reader
		 * @param {PinTailPage} page
		 * @param {Array<SyncRawPin>} records
		 * @return {Promise<void>}
		 */
		async #fillModels(reader, page, records)
		{
			const additionalMessages = page.additionalMessages ?? [];

			await Promise.all([
				this.store.dispatch('usersModel/set', page.users ?? []),
				this.store.dispatch('filesModel/set', page.files ?? []),
				this.store.dispatch('messagesModel/store', additionalMessages),
				// the path of the synchronization: set is idempotent, so a record that already arrived
				// with an addressed event is not doubled. The order of the answer is kept as it came
				// (CONTRACT-ALG-01, rule 1)
				this.store.dispatch(`${reader.modelName}/setList`, {
					pins: records,
					messages: additionalMessages,
				}),
			]);
		}

		/**
		 * @param {PinTailReader} reader
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		#markBlockComplete(reader, chatId)
		{
			return this.store.dispatch(`${reader.modelName}/setHasNextPage`, {
				chatId,
				hasNextPage: false,
			});
		}

		/**
		 * The reading is nothing the user waits for and nothing the chat load can present: a failure
		 * reaches the log alone, the set stays incomplete and the next opening of the chat repeats it.
		 *
		 * @param {Promise<void>} reading
		 */
		#startBackgroundReading(reading)
		{
			void reading.catch((error) => {
				logger.error('PinTailService.readIncompleteBlocks error', error);
			});
		}
	}

	module.exports = { PinTailService };
});
