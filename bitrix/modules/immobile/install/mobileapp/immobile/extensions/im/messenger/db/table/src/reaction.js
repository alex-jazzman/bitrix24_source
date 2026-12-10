/**
 * @module im/messenger/db/table/reaction
 */
jn.define('im/messenger/db/table/reaction', (require, exports, module) => {
	const { Type } = require('type');

	const { Feature } = require('im/messenger/lib/feature');
	const {
		Table,
		FieldType,
		FieldDefaultValue,
	} = require('im/messenger/db/table/table');

	class ReactionTable extends Table
	{
		getName()
		{
			return 'b_im_reaction';
		}

		getPrimaryKey()
		{
			return 'messageId';
		}

		getFields()
		{
			return [
				{ name: 'messageId', type: FieldType.integer, unique: true, index: true },
				{ name: 'ownReactions', type: FieldType.set },
				{ name: 'reactionCounters', type: FieldType.json },
				{ name: 'reactionUsers', type: FieldType.map },
				{ name: 'dialogId', type: FieldType.text, defaultValue: FieldDefaultValue.emptyText },
			];
		}

		async getListByMessageIds(idList)
		{
			if (!Feature.isLocalStorageEnabled || !Type.isArrayFilled(idList))
			{
				return {
					items: [],
				};
			}
			const idsFormatted = this.createWhereInCondition(this.getPrimaryKey(), idList);
			const result = await this.executeSql({
				query: `
					SELECT * 
					FROM ${this.getName()} 
					WHERE messageId IN (${idsFormatted})
				`,
			});

			const {
				columns,
				rows,
			} = result;

			const list = {
				items: [],
			};

			rows.forEach((row) => {
				const listRow = {};
				row.forEach((value, index) => {
					const key = columns[index];
					listRow[key] = value;
				});

				list.items.push(this.restoreDatabaseRow(listRow));
			});

			return list;
		}

		/**
		 * @param {number} chatId
		 * @return {Promise<Awaited<{}>>}
		 */
		async deleteByChatId(chatId)
		{
			if (!Feature.isLocalStorageEnabled || this.readOnly || !Type.isNumber(chatId))
			{
				return Promise.resolve({});
			}

			const query = `
				DELETE FROM b_im_reaction
				WHERE messageId IN (
					SELECT id FROM b_im_message
					WHERE chatId = ${chatId}
				);
			`;

			return this.executeSql({ query });
		}

		/**
		 * A reaction is kept by the id of its message alone, so a cleared range of history reaches it
		 * only through b_im_message: the call belongs before the messages of the range are deleted.
		 *
		 * @param {number} chatId
		 * @param {?number} [lastId] the last message to delete; without it the whole chat goes
		 * @return {Promise<Awaited<{}>>}
		 */
		async deleteByChatIdUpTo(chatId, lastId = null)
		{
			if (!Feature.isLocalStorageEnabled || this.readOnly || !Type.isNumber(chatId))
			{
				return Promise.resolve({});
			}

			if (!Type.isNumber(lastId))
			{
				return this.deleteByChatId(chatId);
			}

			return this.executeSql({
				query: `
					DELETE FROM ${this.getName()}
					WHERE messageId IN (
						SELECT id FROM b_im_message
						WHERE chatId = ? AND id <= ?
					);
				`,
				values: [chatId, lastId],
			});
		}

		/**
		 * @param {Array<number>} messageIdList
		 * @return {Promise<Awaited<{}>>}
		 */
		async deleteByMessageIdList(messageIdList)
		{
			if (!Feature.isLocalStorageEnabled || this.readOnly)
			{
				return Promise.resolve({});
			}

			let ids = [];
			if (Type.isArray(messageIdList))
			{
				ids = messageIdList.filter((id) => Type.isNumber(id));
			}

			if (ids.length === 0)
			{
				return Promise.resolve({});
			}

			const idsFormatted = this.createWhereInCondition(this.getPrimaryKey(), ids);

			const query = `
				DELETE FROM b_im_reaction
				WHERE messageId IN (${idsFormatted});
			`;

			return this.executeSql({ query });
		}
	}

	module.exports = {
		ReactionTable,
	};
});
