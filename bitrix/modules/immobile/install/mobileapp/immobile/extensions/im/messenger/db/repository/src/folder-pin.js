/**
 * @module im/messenger/db/repository/folder-pin
 */
jn.define('im/messenger/db/repository/folder-pin', (require, exports, module) => {
	const { Type } = require('type');
	const { Feature } = require('im/messenger/lib/feature');
	const { Query } = require('im/messenger/db/query-builder/builder');
	const { FolderPinSchema } = require('im/messenger/db/table-schema');

	/**
	 * Pins of the 'folder - chat' pair. The general pin flag lives in RecentSchema.pinned
	 * and is served by RecentRepository.
	 */
	class FolderPinRepository
	{
		/**
		 * Replace the entire pin set of a folder.
		 *
		 * @param {number} folderId
		 * @param {Array<number>} chatIds
		 * @return {Promise<void>}
		 */
		async saveChatIds(folderId, chatIds)
		{
			if (!Feature.isLocalStorageEnabled || !Type.isNumber(folderId))
			{
				return;
			}

			await Query.delete()
				.from(FolderPinSchema)
				.where(FolderPinSchema.folderId.equal(folderId))
				.execute();

			if (!Type.isArrayFilled(chatIds))
			{
				return;
			}

			await Query.insertOrReplace()
				.from(FolderPinSchema)
				.values(chatIds.map((chatId) => ({ folderId, chatId })))
				.execute();
		}

		/**
		 * @param {number} folderId
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		async addChatId(folderId, chatId)
		{
			if (!Feature.isLocalStorageEnabled || !Type.isNumber(folderId) || !Type.isNumber(chatId))
			{
				return;
			}

			await Query.insertOrReplace()
				.from(FolderPinSchema)
				.values([{ folderId, chatId }])
				.execute();
		}

		/**
		 * @param {number} folderId
		 * @param {number} chatId
		 * @return {Promise<void>}
		 */
		async deleteChatId(folderId, chatId)
		{
			if (!Feature.isLocalStorageEnabled || !Type.isNumber(folderId) || !Type.isNumber(chatId))
			{
				return;
			}

			await Query.delete()
				.from(FolderPinSchema)
				.where(
					FolderPinSchema.folderId.equal(folderId),
					FolderPinSchema.chatId.equal(chatId),
				)
				.execute();
		}

		/**
		 * Drops the pins of every folder outside the list. The list is the folders that stay, so a
		 * full replace of the folder list takes the pins of the folders gone from it along - nothing
		 * reads those rows afterwards. An empty list leaves no folder at all, and with it no pin.
		 * The removal of a single folder is the other path that clears a set, and it clears the set
		 * of that folder alone.
		 *
		 * @param {Array<number>} folderIds folders whose pins stay
		 * @return {Promise<void>}
		 */
		async deleteExceptFolderIds(folderIds)
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return;
			}

			const remainingIds = Type.isArray(folderIds) ? folderIds.filter((id) => Type.isNumber(id)) : [];

			await Query.delete()
				.from(FolderPinSchema)
				.where(remainingIds.length > 0 && FolderPinSchema.folderId.notIn(remainingIds))
				.execute();
		}

		/**
		 * @param {number} folderId
		 * @return {Promise<Array<number>>}
		 */
		async getChatIds(folderId)
		{
			if (!Feature.isLocalStorageEnabled || !Type.isNumber(folderId))
			{
				return [];
			}

			const rows = await Query.select()
				.from(FolderPinSchema)
				.setSelect(FolderPinSchema.chatId)
				.where(FolderPinSchema.folderId.equal(folderId))
				.execute();

			return rows.map((row) => row.chatId);
		}
	}

	module.exports = { FolderPinRepository };
});
