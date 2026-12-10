/**
 * @module im/messenger/db/repository/temp-message
 */
jn.define('im/messenger/db/repository/temp-message', (require, exports, module) => {
	const { Type } = require('type');
	const { Feature } = require('im/messenger/lib/feature');
	const {
		TempMessageTable,
	} = require('im/messenger/db/table');

	/**
	 * @class TempMessageRepository
	 */
	class TempMessageRepository
	{
		constructor()
		{
			this.tempMessageTable = new TempMessageTable();
		}

		/**
		 * @return {Promise<{messageList: []}>}
		 */
		async getList()
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return {
					messageList: [],
				};
			}

			const messageList = await this.tempMessageTable.getList({});

			const modelMessageList = [];
			messageList.items.forEach((message) => {
				modelMessageList.push(message);
			});

			return {
				messageList: modelMessageList,
			};
		}

		/**
		 * Whether the chat keeps a message that has not reached the server. One row is enough for
		 * the answer, so the list itself is never read.
		 *
		 * @param {number} chatId
		 * @return {Promise<boolean>}
		 */
		async hasByChatId(chatId)
		{
			const { items } = await this.tempMessageTable.getList({
				filter: { chatId },
				limit: 1,
			});

			return Type.isArrayFilled(items);
		}

		async saveFromModel(messageList)
		{
			const messageListToAdd = [];

			messageList.forEach((message) => {
				const messageToAdd = this.tempMessageTable.validate(message);

				messageListToAdd.push(messageToAdd);
			});

			return this.tempMessageTable.add(messageListToAdd, true);
		}

		async deleteByIdList(idList)
		{
			return this.tempMessageTable.deleteByIdList(idList);
		}

		/**
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		async deleteByChatId(chatId)
		{
			return this.tempMessageTable.delete({
				chatId,
			});
		}
	}

	module.exports = {
		TempMessageRepository,
	};
});
