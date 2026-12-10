/**
 * @module im/messenger/db/update/version/44
 */
jn.define('im/messenger/db/update/version/44', (require, exports, module) => {
	const { CommentTable } = require('im/messenger/db/table');

	/**
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		const commentTableName = new CommentTable().getName();

		await updater.ifTableExists(CommentTable, async () => {
			await updater.createIndex(commentTableName, 'parentChatId', false);
		});
	};
});
