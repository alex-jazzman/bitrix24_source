/**
 * @module im/messenger/db/repository/src/draft
 */
jn.define('im/messenger/db/repository/src/draft', (require, exports, module) => {

	const { DraftType } = require('im/messenger/const');
	const { DraftTable } = require('im/messenger/db/table');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('repository--draft', 'DraftRepository');

	/**
	 * @class DraftRepository
	 */
	class DraftRepository
	{
		constructor()
		{
			this.draftTable = new DraftTable();
		}

		/**
		 * @param {DraftAddData} draftItem
		 * @returns {Promise<void>}
		 */
		async saveFromModel(draftItem)
		{
			const { fields } = draftItem;
			const items = [this.draftTable.validate(fields)];

			return this.draftTable.add(items, true);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		async deleteById(dialogId)
		{
			return this.draftTable.deleteByIdList([dialogId]);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		async deleteLegacyEditById(dialogId)
		{
			// Match the type in the DELETE itself: a newer saved draft may have replaced the loaded row.
			return this.draftTable.delete({ dialogId, type: DraftType.edit });
		}

		/**
		 * @returns {Promise<DraftStoredData[]>}
		 */
		async getDraftList()
		{
			const { items } = await this.draftTable.getDraftList() || {};

			return items;
		}

		/**
		 * @param {DialogId} dialogId
		 * @returns {Promise<?DraftStoredData>}
		 */
		async getByDialogId(dialogId)
		{
			try
			{
				return await this.draftTable.getById(dialogId);
			}
			catch (error)
			{
				logger.error('getByDialogId error:', error);

				return null;
			}
		}
	}

	module.exports = {
		DraftRepository,
	};
});
