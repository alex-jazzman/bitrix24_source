/**
 * @module im/messenger/db/table/link-pin-message
 */
jn.define('im/messenger/db/table/link-pin-message', (require, exports, module) => {
	const { Type } = require('type');
	const {
		Table,
		FieldType,
	} = require('im/messenger/db/table/table');
	const { Feature } = require('im/messenger/lib/feature');

	/**
	 * @class LinkPinMessageTable
	 * @typedef {ITable<PinMessageRaw>} LinkPinMessageTable
	 */
	class LinkPinMessageTable extends Table
	{
		getName()
		{
			return 'b_im_link_pin_message';
		}

		getPrimaryKey()
		{
			return 'id';
		}

		getFields()
		{
			return [
				{ name: 'id', type: FieldType.integer, unique: true, index: true },
				{ name: 'chatId', type: FieldType.integer },
				{ name: 'authorId', type: FieldType.integer },
				{ name: 'date', type: FieldType.date },
				{ name: 'text', type: FieldType.text },
				{ name: 'params', type: FieldType.json },
				{ name: 'files', type: FieldType.json },
				{ name: 'unread', type: FieldType.boolean },
				{ name: 'viewed', type: FieldType.boolean },
				{ name: 'viewedByOthers', type: FieldType.boolean },
				{ name: 'sending', type: FieldType.boolean },
				{ name: 'error', type: FieldType.boolean },
				{ name: 'retry', type: FieldType.boolean },
				{ name: 'attach', type: FieldType.json },
				{ name: 'forward', type: FieldType.json },
				{ name: 'richLinkId', type: FieldType.integer },
				{ name: 'stickerParams', type: FieldType.object },
			];
		}

		/**
		 * A pinned copy is kept by the id of its message, so a cleared range of history takes it by the
		 * same border instead of an IN list of every message the clear deleted.
		 *
		 * @param {number} chatId
		 * @param {?number} [lastId] the last message to delete; without it the whole chat goes
		 */
		async deleteByChatIdUpTo(chatId, lastId = null)
		{
			if (!this.isSupported || this.readOnly || !Feature.isLocalStorageEnabled || !Type.isNumber(chatId))
			{
				return Promise.resolve();
			}

			const border = Type.isNumber(lastId) ? lastId : null;

			return this.executeSql({
				query: `
					DELETE
					FROM ${this.getName()}
					WHERE chatId = ?${border === null ? '' : ` AND ${this.getPrimaryKey()} <= ?`}
				`,
				values: border === null ? [chatId] : [chatId, border],
			});
		}
	}

	module.exports = { LinkPinMessageTable };
});
