/**
 * @module im/messenger/db/update/version/46
 */
jn.define('im/messenger/db/update/version/46', (require, exports, module) => {
	/**
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		const tableName = 'b_im_folder';
		const columnName = 'isMuted';

		const isTableExists = await updater.isTableExists(tableName);
		if (!isTableExists)
		{
			return;
		}

		const isColumnExists = await updater.isColumnExists(tableName, columnName);
		if (!isColumnExists)
		{
			// SQLite fills the existing rows with the column DEFAULT, and that is the whole of it:
			// the rule lives on the server, so the folders already stored sound until the first
			// snapshot after the update brings their rules back.
			await updater.executeSql({
				query: "ALTER TABLE b_im_folder ADD COLUMN isMuted TEXT DEFAULT '0'",
			});
		}
	};
});
