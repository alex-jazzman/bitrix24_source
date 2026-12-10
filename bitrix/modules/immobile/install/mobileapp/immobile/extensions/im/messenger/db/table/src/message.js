/* eslint-disable no-await-in-loop */

/**
 * @module im/messenger/db/table/message
 */
jn.define('im/messenger/db/table/message', (require, exports, module) => {
	const { Type } = require('type');

	const { Feature } = require('im/messenger/lib/feature');
	const {
		Table,
		FieldType,
		FieldDefaultValue,
	} = require('im/messenger/db/table/table');
	const { getFullTextSearchVariants } = require('im/messenger/db/helper/fulltext');
	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('database-table--message');

	// every candidate takes a bound value of its own, and sqlite caps how many a statement takes: above
	// this many the reference check reads the attachments instead of asking about each candidate
	const REFERENCE_CANDIDATE_BATCH_SIZE = 200;

	const MessageTableGetLinkedListDirection = Object.freeze({
		top: 'top',
		bottom: 'bottom',
	});

	class MessageTable extends Table
	{
		getName()
		{
			return 'b_im_message';
		}

		getPrimaryKey()
		{
			return 'id';
		}

		getFields()
		{
			// null is temporary here for json fields, in the future we need an empty object by default {}

			return [
				{ name: 'id', type: FieldType.integer, unique: true, index: true },
				{ name: 'chatId', type: FieldType.integer },
				{ name: 'authorId', type: FieldType.integer },
				{ name: 'date', type: FieldType.date },
				{ name: 'text', type: FieldType.text },
				{ name: 'params', type: FieldType.json, defaultValue: FieldDefaultValue.null },
				{ name: 'files', type: FieldType.json, defaultValue: FieldDefaultValue.null },
				{ name: 'unread', type: FieldType.boolean },
				{ name: 'viewed', type: FieldType.boolean },
				{ name: 'viewedByOthers', type: FieldType.boolean },
				{ name: 'sending', type: FieldType.boolean },
				{ name: 'error', type: FieldType.boolean },
				{ name: 'retry', type: FieldType.boolean },
				{ name: 'attach', type: FieldType.json, defaultValue: FieldDefaultValue.null },
				{ name: 'keyboard', type: FieldType.json, defaultValue: FieldDefaultValue.emptyArray },
				{ name: 'forward', type: FieldType.json, defaultValue: FieldDefaultValue.null },
				{ name: 'richLinkId', type: FieldType.integer },
				{ name: 'previousId', type: FieldType.integer },
				{ name: 'nextId', type: FieldType.integer },
				{ name: 'stickerParams', type: FieldType.object },
				{ name: 'builder', type: FieldType.object },
			];
		}

		/**
		 * @param {number} options.chatId
		 * @param {number} [options.fromMessageId]
		 * @param {number} options.limit
		 * @param {'top'|'bottom'} options.direction
		 * @param {boolean} options.includeFromMessageId
		 *
		 * @return {Promise<{items: Array}>}
		 */
		async getLinkedList(options)
		{
			if (!this.isSupported || !Feature.isLocalStorageEnabled)
			{
				return Promise.resolve({
					items: [],
				});
			}

			const fromMessageId = options.fromMessageId;
			let fromMessageIdQueryString;
			if (Type.isNumber(fromMessageId) && fromMessageId > 0)
			{
				fromMessageIdQueryString = `id = ${fromMessageId} AND chatId = ${options.chatId}`;
			}
			else
			{
				fromMessageIdQueryString = `
					id = (
						SELECT id
						FROM ${this.getName()}
						WHERE chatId = ${options.chatId}
						ORDER BY id DESC
						LIMIT 1
					)
				`;
			}

			const direction = [
				MessageTableGetLinkedListDirection.top,
				MessageTableGetLinkedListDirection.bottom,
			].includes(options.direction) ? options.direction : MessageTableGetLinkedListDirection.top;
			const directionFieldName = direction === MessageTableGetLinkedListDirection.top ? 'previousId' : 'nextId';

			const includeFromMessageId = Type.isBoolean(options.includeFromMessageId) ? options.includeFromMessageId : true;

			const query = `
				WITH RECURSIVE linked_messages AS (
					SELECT *
					FROM ${this.getName()}
					WHERE ${fromMessageIdQueryString}
					UNION ALL
						SELECT m.*
						FROM ${this.getName()} m
						INNER JOIN linked_messages lm ON lm.${directionFieldName} = m.id
						LIMIT ${options.limit}
				)
				SELECT * FROM linked_messages
				ORDER BY id DESC;
			`;

			const selectResult = await this.executeSql({
				query,
			});

			const getListResult = this.convertSelectResultToGetListResult(selectResult, true);
			const linkedList = {
				items: [],
			};
			if (includeFromMessageId)
			{
				linkedList.items = getListResult.items;
			}
			else
			{
				linkedList.items = getListResult.items.filter((message) => message.id !== fromMessageId);
			}

			return linkedList;
		}

		/**
		 * @param {number} chatId
		 * @param {string} searchText
		 * @param {'asc'|'desc'} order='asc'
		 * @param {number} limit=50
		 * @param {boolean} shouldRestoreRows=true
		 *
		 * @returns {{items: *[]}}
		 */
		async searchByText(
			chatId,
			searchText,
			order = 'asc',
			limit = 50,
			shouldRestoreRows = true,
		)
		{
			if (!this.isSupported || !Feature.isLocalStorageEnabled || !Type.isStringFilled(searchText))
			{
				return {
					items: [],
				};
			}

			const { sqlCondition, values } = getFullTextSearchVariants('text', searchText);

			const result = await this.executeSql({
				query: `
					SELECT * 
					FROM ${this.getName()} 
					WHERE 
						(chatId = ?) AND ${sqlCondition}
					ORDER BY id ${order}
					LIMIT ${limit}
				`,
				values: [
					chatId,
					...values,
				],
			});

			return this.prepareListResult(result, shouldRestoreRows);
		}

		/**
		 * @param {Array} items
		 * @param {boolean} replace
		 * @param {boolean} ignoreErrors
		 * @return {Promise<{lastInsertId: number, columns: *[], changes: number, rows: *[], errors: Error[]} | void>}
		 */
		async add(items, replace = true, ignoreErrors = false)
		{
			if (!this.isSupported || this.readOnly || !Feature.isLocalStorageEnabled)
			{
				return Promise.resolve();
			}

			if (!Type.isArrayFilled(items))
			{
				logger.log(`Table.add: ${this.getName()} nothing to add.`);

				return Promise.resolve({
					changes: 0,
					columns: [],
					rows: [],
					lastInsertId: -1,
					errors: [
						new Error('NOTHING_TO_ADD'),
					],
				});
			}

			await this.#updateBoundMessages(items);

			const chatId = items[0].chatId;

			return this.#upsertChatMessages(items, chatId);
		}

		/**
		 * Provides recording of a doubly linked list of messages.
		 * Example we add a message with id === 3 and previousId === 2,
		 * this means that we need to update the message with id === 2 and set it to nextId = 3.
		 *
		 * @param message
		 * @return {Promise<*>}
		 */
		async updatePreviousMessageByNextMessage(message)
		{
			logger.log('MessageTable.updatePreviousMessageByNextMessage: ', message);

			return this.updateNextId(message.previousId, message.id);
		}

		async updatePreviousId(messageId, newPreviousId)
		{
			logger.log('MessageTable.updatePreviousId: ', messageId, newPreviousId);

			const updateOptions = {
				filter: {
					id: messageId,
				},
				fields: {
					previousId: newPreviousId,
				},
			};

			return this.update(updateOptions);
		}

		async updateNextId(messageId, nextPreviousId)
		{
			logger.log('MessageTable.updateNextId: ', messageId, nextPreviousId);

			const updateOptions = {
				filter: {
					id: messageId,
				},
				fields: {
					nextId: nextPreviousId,
				},
			};

			return this.update(updateOptions);
		}

		async deleteByIdList(idList)
		{
			if (
				!this.isSupported
				|| this.readOnly
				|| !Feature.isLocalStorageEnabled
				|| !Type.isArrayFilled(idList)
			)
			{
				return Promise.resolve({});
			}

			for (const id of idList)
			{
				const messageToBeDeleted = await this.getById(id);
				if (!messageToBeDeleted)
				{
					continue;
				}

				const messageBeforeBeingDeleted = await this.getById(messageToBeDeleted.previousId);
				const messageAfterBeingDeleted = await this.getById(messageToBeDeleted.nextId);
				if (messageBeforeBeingDeleted && messageAfterBeingDeleted)
				{
					await this.updateNextId(messageBeforeBeingDeleted.id, messageAfterBeingDeleted.id);
					await this.updatePreviousId(messageAfterBeingDeleted.id, messageBeforeBeingDeleted.id);
				}

				if (!messageBeforeBeingDeleted && messageAfterBeingDeleted)
				{
					await this.updatePreviousId(messageAfterBeingDeleted.id, 0);
				}

				if (!messageAfterBeingDeleted && messageBeforeBeingDeleted)
				{
					await this.updateNextId(messageBeforeBeingDeleted.id, 0);
				}

				await this.delete({ id });
			}

			logger.log(`MessageTable.deleteByIdList complete: ${this.getName()}`, idList);

			return Promise.resolve({});
		}

		/**
		 * Clears the history of a chat by a border instead of walking the linked list message by
		 * message: ids grow monotonically, so everything up to the border goes in one delete, and the
		 * only broken link left is the previousId of the first message that survives. The nextId of a
		 * survivor is greater than its own id, so it never points below the border.
		 *
		 * Only the files of the range come back: no caller needs the ids of the deleted messages any
		 * more, and a cleared history would materialize an object and a couple of arrays of every one
		 * of them for nothing.
		 *
		 * @param {number} chatId
		 * @param {?number} [lastId] the last message to delete; without it the whole chat goes
		 * @return {Promise<Array<number>>} the files the deleted messages held
		 */
		async deleteByChatIdUpTo(chatId, lastId = null)
		{
			if (
				!this.isSupported
				|| this.readOnly
				|| !Feature.isLocalStorageEnabled
				|| !Type.isNumber(chatId)
			)
			{
				return [];
			}

			const border = Type.isNumber(lastId) ? lastId : null;
			const rangeCondition = border === null ? 'chatId = ?' : 'chatId = ? AND id <= ?';
			const rangeValues = border === null ? [chatId] : [chatId, border];

			// only the rows that carry an attachment: the rest of the range holds nothing the caller
			// cleans up by, and reading it back costs the whole cleared history
			const selectResult = await this.executeSql({
				query: `
					SELECT files
					FROM ${this.getName()}
					WHERE ${rangeCondition} AND files IS NOT NULL AND files NOT IN ('', 'null', '[]')
				`,
				values: rangeValues,
			});

			const fileIdList = this.#collectFileIdListFromRows(selectResult?.rows);

			await this.executeSql({
				query: `
					DELETE
					FROM ${this.getName()}
					WHERE ${rangeCondition}
				`,
				values: rangeValues,
			});

			if (border !== null)
			{
				await this.executeSql({
					query: `
						UPDATE ${this.getName()}
						SET previousId = 0
						WHERE chatId = ? AND previousId != 0 AND previousId <= ?
					`,
					values: [chatId, border],
				});
			}

			logger.log(`MessageTable.deleteByChatIdUpTo complete: ${this.getName()}`, chatId, border);

			return fileIdList;
		}

		/**
		 * @param {?Array<Array<*>>} rows raw rows of a single files column
		 * @return {Array<number>}
		 */
		#collectFileIdListFromRows(rows)
		{
			const fileIdList = [];
			if (!Type.isArrayFilled(rows))
			{
				return fileIdList;
			}

			for (const [rawFiles] of rows)
			{
				fileIdList.push(...this.#readFileIdList(rawFiles));
			}

			return fileIdList;
		}

		/**
		 * Which of the given files a stored message still points at. b_im_file and b_im_transcript keep
		 * a single global row per file id, while the same file can hang on several messages of several
		 * chats, so a row of a file a message still keeps must outlive that message being deleted.
		 *
		 * The column is a JSON array with no index of its own, so the candidates narrow the query
		 * instead of the whole table being read: only the rows that carry one of them travel over the
		 * bridge, and the exact ids are matched here on the raw column.
		 *
		 * A list that does not fit one statement would cost a scan of the messages per batch, and every
		 * batch matches the same rows over again. Above that the attachments are read once and matched
		 * here, so the read stays a single query whatever the number of candidates.
		 *
		 * @param {Array<number>} fileIdList
		 * @return {Promise<Set<number>>} the ids that are still referenced
		 */
		async getReferencedFileIdSet(fileIdList)
		{
			const referencedFileIdSet = new Set();
			if (!this.isSupported || !Feature.isLocalStorageEnabled || !Type.isArrayFilled(fileIdList))
			{
				return referencedFileIdSet;
			}

			const wantedFileIdSet = new Set(fileIdList.map(Number));
			const candidateList = [...wantedFileIdSet];

			const rows = candidateList.length > REFERENCE_CANDIDATE_BATCH_SIZE
				? await this.#selectFileRows()
				: await this.#selectFileRowsByCandidates(candidateList);

			for (const [rawFiles] of rows)
			{
				for (const referencedFileId of this.#readFileIdList(rawFiles))
				{
					if (wantedFileIdSet.has(referencedFileId))
					{
						referencedFileIdSet.add(referencedFileId);
					}
				}
			}

			return referencedFileIdSet;
		}

		/**
		 * Every attachment the database holds, the caller matching the ids it wants against them.
		 *
		 * @return {Promise<Array<Array<*>>>} the raw rows, one value each
		 */
		async #selectFileRows()
		{
			const selectResult = await this.executeSql({
				query: `
					SELECT files
					FROM ${this.getName()}
					WHERE files IS NOT NULL AND files NOT IN ('', 'null', '[]')
				`,
			});

			return Type.isArrayFilled(selectResult?.rows) ? selectResult.rows : [];
		}

		/**
		 * The pattern is deliberately loose: it matches 123 inside 1234 as well, and the caller confirms
		 * the ids of every row it brings. A stricter pattern would have to know how the column was
		 * serialized, and a candidate it failed to match would take down a file a message still shows.
		 *
		 * @param {Array<number>} fileIdBatch
		 * @return {Promise<Array<Array<*>>>} the raw rows, one value each
		 */
		async #selectFileRowsByCandidates(fileIdBatch)
		{
			const candidateCondition = fileIdBatch.map(() => 'files LIKE ?').join(' OR ');

			const selectResult = await this.executeSql({
				query: `
					SELECT files
					FROM ${this.getName()}
					WHERE files IS NOT NULL AND files NOT IN ('', 'null', '[]')
						AND (${candidateCondition})
				`,
				values: fileIdBatch.map((fileId) => `%${fileId}%`),
			});

			return Type.isArrayFilled(selectResult?.rows) ? selectResult.rows : [];
		}

		/**
		 * The raw column instead of a restored row: the ids inside it are all that is read, and building
		 * an object and parsing its JSON for that costs the whole cleared history.
		 *
		 * @param {*} rawFiles the column as it is stored, a JSON array of ids
		 * @return {Array<number>}
		 */
		#readFileIdList(rawFiles)
		{
			if (!Type.isStringFilled(rawFiles))
			{
				return [];
			}

			return [...rawFiles.matchAll(/\d+/g)].map(([rawFileId]) => Number(rawFileId));
		}

		async #upsertChatMessages(items, chatId)
		{
			const columnNames = this.table.getMap().map((desc) => desc.name);
			const data = this.table.prepareInsert(Array.isArray(items) ? items : [items]);
			const columnValueParameters = data.values.map((item) => `(${item.join(',')})`);
			const values = data.binding;
			const columnsWithoutUpsert = this.#getFieldsWithoutUpsert();
			const upsertingColumns = columnNames.filter((column) => !(columnsWithoutUpsert.has(column)));
			const messageTableName = this.getName();

			const query = `
				WITH bounds AS (
					SELECT
						COALESCE(MIN(id), 0) AS minId,
						COALESCE(MAX(id), 0) AS maxId
					FROM ${messageTableName}
					WHERE chatId = ${chatId}
				)
				INSERT INTO ${messageTableName} (${columnNames.join(', ')})
					VALUES ${columnValueParameters.join(',')}
				ON CONFLICT (id) DO UPDATE SET
					${upsertingColumns.map((column) => `${column} = excluded.${column},`).join('\n')}
					previousId = CASE
						WHEN excluded.previousId != 0 THEN excluded.previousId
						WHEN excluded.id = (SELECT minId FROM bounds) THEN 0
						ELSE ${messageTableName}.previousId
					END,
					nextId = CASE
						WHEN excluded.nextId != 0 THEN excluded.nextId
						WHEN excluded.id = (SELECT maxId FROM bounds) THEN 0
						ELSE ${messageTableName}.nextId
					END
			`;

			return this.executeSql({
				query,
				values,
			});
		}

		async #updateBoundMessages(messageList)
		{
			const messageIdCollection = {};
			messageList.forEach((message) => {
				messageIdCollection[message.id] = true;
			});

			const messagesToUpdatePrevious = [];
			messageList.forEach((message) => {
				if (messageIdCollection[message.previousId])
				{
					return;
				}

				messagesToUpdatePrevious.push(message);
			});

			const updatePromiseList = [];
			messagesToUpdatePrevious.forEach((message) => {
				const updatePromise = this.updatePreviousMessageByNextMessage(message);
				updatePromiseList.push(updatePromise);
			});

			try
			{
				await Promise.all(updatePromiseList);
			}
			catch (error)
			{
				logger.error(
					'MessageTable.updatePreviousMessageByNextMessage: error: ',
					messagesToUpdatePrevious,
					updatePromiseList,
					error,
				);
			}
		}

		#getFieldsWithoutUpsert()
		{
			return new Set([
				this.getFieldsCollection().previousId.name,
				this.getFieldsCollection().nextId.name,
			]);
		}
	}

	module.exports = {
		MessageTable,
		MessageTableGetLinkedListDirection,
	};
});
