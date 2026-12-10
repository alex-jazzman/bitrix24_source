/**
 * @module im/messenger/db/update/version/43
 */
jn.define('im/messenger/db/update/version/43', (require, exports, module) => {
	const { DialogTable } = require('im/messenger/db/table');

	/**
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		await updater.ifTableExists(DialogTable, async () => {
			await updater.ifColumnNotExists(DialogTable, 'threadsEnabled', async () => {
				await updater.addColumn(DialogTable, 'threadsEnabled');
			});

			await updater.executeSql({
				query: "UPDATE b_im_dialog SET threadsEnabled = '1' WHERE threadsEnabled IS NULL",
			});
		});
	};
});
