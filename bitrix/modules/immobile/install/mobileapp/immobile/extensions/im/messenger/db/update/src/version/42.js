/**
 * @module im/messenger/db/update/version/42
 */
jn.define('im/messenger/db/update/version/42', (require, exports, module) => {
	const {
		CommentTable,
		DialogTable,
	} = require('im/messenger/db/table');

	/**
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		await updater.ifTableExists(DialogTable, async () => {
			await updater.ifColumnNotExists(DialogTable, 'canHaveThreads', async () => {
				await updater.addColumn(DialogTable, 'canHaveThreads');
			});
		});

		await updater.ifTableExists(CommentTable, async () => {
			await updater.ifColumnNotExists(CommentTable, 'isUserSubscribed', async () => {
				await updater.addColumn(CommentTable, 'isUserSubscribed');
			});

			await updater.ifColumnNotExists(CommentTable, 'replyCount', async () => {
				await updater.addColumn(CommentTable, 'replyCount');
			});

			await updater.executeSql({
				query: "UPDATE b_im_comment SET replyCount = messageCount - 1 WHERE replyCount IS NULL AND typeof(messageCount) = 'integer' AND messageCount > 0",
			});
		});
	};
});
