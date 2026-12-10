/**
 * @module im/messenger/db/update/version/40
 */
jn.define('im/messenger/db/update/version/40', (require, exports, module) => {
	const {
		LinkPersonalPinTable,
		LinkPersonalPinMessageTable,
	} = require('im/messenger/db/table');

	/**
	 * @desc Two tables of the personal pin. They repeat the columns of the shared ones, but the rows
	 * live apart, so a cascade of the shared set never reaches a personal mark. Inheritance carries
	 * the columns into the class only: a column added to LinkPinTable or LinkPinMessageTable needs a
	 * migration for the personal tables as well.
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		await updater.ifTableNotExists(LinkPersonalPinTable, async () => {
			await updater.createTable(LinkPersonalPinTable);
		});

		await updater.ifTableNotExists(LinkPersonalPinMessageTable, async () => {
			await updater.createTable(LinkPersonalPinMessageTable);
		});
	};
});
