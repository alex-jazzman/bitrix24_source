/**
 * @module im/messenger/db/update/version/45
 */
jn.define('im/messenger/db/update/version/45', (require, exports, module) => {
	const updateFolderVisibility = require('im/messenger/db/update/version/39');
	const updatePersonalPinTables = require('im/messenger/db/update/version/40');
	const updateMessageHistoryIndex = require('im/messenger/db/update/version/41');

	/**
	 * Converges databases that ran versions 39-41 from either side of the merged branches.
	 * All three migrations are idempotent and can safely be replayed on the master lineage.
	 *
	 * @param {Updater} updater
	 */
	module.exports = async (updater) => {
		await updateFolderVisibility(updater);
		await updatePersonalPinTables(updater);
		await updateMessageHistoryIndex(updater);
	};
});
