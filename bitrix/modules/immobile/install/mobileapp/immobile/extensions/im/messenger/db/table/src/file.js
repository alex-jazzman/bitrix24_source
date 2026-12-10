/**
 * @module im/messenger/db/table/file
 */
jn.define('im/messenger/db/table/file', (require, exports, module) => {
	const { Type } = require('type');
	const {
		Table,
		FieldType,
		FieldDefaultValue,
	} = require('im/messenger/db/table/table');
	const { Feature } = require('im/messenger/lib/feature');

	class FileTable extends Table
	{
		getName()
		{
			return 'b_im_file';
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
				{ name: 'dialogId', type: FieldType.text },
				{ name: 'name', type: FieldType.text },
				{ name: 'date', type: FieldType.date },
				{ name: 'type', type: FieldType.text },
				{ name: 'extension', type: FieldType.text },
				{ name: 'size', type: FieldType.integer },
				{ name: 'image', type: FieldType.json },
				{ name: 'status', type: FieldType.text },
				{ name: 'progress', type: FieldType.text },
				{ name: 'authorId', type: FieldType.integer },
				{ name: 'authorName', type: FieldType.text },
				{ name: 'urlPreview', type: FieldType.text },
				{ name: 'urlShow', type: FieldType.text },
				{ name: 'urlDownload', type: FieldType.text },
				{ name: 'mediaUrl', type: FieldType.json, defaultValue: FieldDefaultValue.emptyObject },
				{ name: 'isTranscribable', type: FieldType.boolean, defaultValue: FieldDefaultValue.falseBoolean },
				{ name: 'isVoiceNote', type: FieldType.boolean, defaultValue: FieldDefaultValue.falseBoolean },
				{ name: 'isVideoNote', type: FieldType.boolean, defaultValue: FieldDefaultValue.falseBoolean },
			];
		}

		/**
		 * Every row the chat is credited with, the ones no stored message points at included: a caller
		 * that cleans the files of a chat needs them as candidates, or the rows a message never reached
		 * would outlive the chat being cleared.
		 *
		 * @param {number} chatId
		 * @return {Promise<Array<number>>}
		 */
		async getIdListByChatId(chatId)
		{
			if (!this.isSupported || !Feature.isLocalStorageEnabled || !Type.isNumber(chatId))
			{
				return [];
			}

			const selectResult = await this.executeSql({
				query: `
					SELECT id
					FROM ${this.getName()}
					WHERE chatId = ?
				`,
				values: [chatId],
			});

			if (!Type.isArrayFilled(selectResult?.rows))
			{
				return [];
			}

			return selectResult.rows.map(([fileId]) => Number(fileId));
		}
	}

	module.exports = {
		FileTable,
	};
});
