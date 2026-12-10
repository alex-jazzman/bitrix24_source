/**
 * @module im/messenger/db/update/version/41
 */
jn.define('im/messenger/db/update/version/41', (require, exports, module) => {
	const { MessageTable } = require('im/messenger/db/table');

	/**
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		// b_im_message is read by chatId ordered by id on every page of history and deleted by chatId
		// with a border when the history is cleared; the only index it had was the one on id, so each
		// of them walked the messages of every other chat as well
		new MessageTable().createDatabaseTableInstance();

		await updater.ifTableExists(MessageTable, async () => {
			await updater.createIndex('b_im_message', ['chatId', 'id'], false);
		});
	};
});
