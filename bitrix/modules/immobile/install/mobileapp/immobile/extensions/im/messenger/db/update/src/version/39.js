/**
 * @module im/messenger/db/update/version/39
 */
jn.define('im/messenger/db/update/version/39', (require, exports, module) => {
	/**
	 * Both visibility columns arrive here, hiddenBySystem included, although it only renames
	 * the `visible` column of version 37. That version already shipped in
	 * update/immobile/26.1400.0, and a device that ran it never runs it again, so rewriting its
	 * text would leave those bases with a column the schema no longer knows. The stale `visible`
	 * is left in place instead, and read once here to carry its value over.
	 *
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		const tableName = 'b_im_folder';

		const isTableExists = await updater.isTableExists(tableName);
		if (!isTableExists)
		{
			return;
		}

		const isHiddenBySystemExists = await updater.isColumnExists(tableName, 'hiddenBySystem');
		if (!isHiddenBySystemExists)
		{
			await updater.executeSql({
				query: "ALTER TABLE b_im_folder ADD COLUMN hiddenBySystem TEXT DEFAULT '0'",
			});

			// SQLite fills the existing rows with the DEFAULT, and the column only renames the
			// `visible` of version 37, so the value it held is carried over. Without it a base that
			// ran version 37 reads the folders the portal hides as visible until the first snapshot
			// from the server, and a start without a network has no such snapshot at all. `visible`
			// exists on those bases alone; the rest have nothing to carry. The whole branch runs
			// once, when the column is being added.
			const isVisibleExists = await updater.isColumnExists(tableName, 'visible');
			if (isVisibleExists)
			{
				await updater.executeSql({
					query: "UPDATE b_im_folder SET hiddenBySystem = '1' WHERE visible = '0'",
				});
			}
		}

		const isHiddenByUserExists = await updater.isColumnExists(tableName, 'hiddenByUser');
		if (!isHiddenByUserExists)
		{
			await updater.executeSql({
				query: "ALTER TABLE b_im_folder ADD COLUMN hiddenByUser TEXT DEFAULT '0'",
			});
		}
	};
});
