/**
 * @module im/messenger/db/update/version/47
 */
jn.define('im/messenger/db/update/version/47', (require, exports, module) => {
	const { StickerTable } = require('im/messenger/db/table');
	const updateThreads = require('im/messenger/db/update/version/42');

	/**
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		await updateThreads(updater);

		await updater.ifTableExists(StickerTable, async () => {
			await updater.addColumnIfNotExists(StickerTable, 'previewUri');
		});
	};
});
