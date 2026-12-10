/**
 * @module im/messenger/db/table-schema/src/folder-pin
 */
jn.define('im/messenger/db/table-schema/src/folder-pin', (require, exports, module) => {
	const { IntegerField } = require('im/messenger/db/schema/field');
	const { Index } = require('im/messenger/db/schema/index');
	const { BaseSchema } = require('im/messenger/db/schema/base-schema');

	/**
	 * Schema for `b_im_folder_pin` - pins per folder, mirroring the server storage.
	 *
	 * A row means the chat is pinned inside that folder; the general pin flag stays in
	 * `RecentSchema.pinned`. No sort column: pins carry no order. Composite PK
	 * (folderId, chatId) without a synthetic field, like FolderChatSchema.
	 * Auto-created by ensureSchema (CREATE TABLE IF NOT EXISTS) - no migration.
	 */
	class FolderPinSchema extends BaseSchema
	{
		static folderId = new IntegerField('folderId').configurePrimary().configureNullable(false);
		static chatId = new IntegerField('chatId').configurePrimary().configureNullable(false);

		static getTableName()
		{
			return 'b_im_folder_pin';
		}

		/** @protected */
		static getMap()
		{
			return [
				this.folderId,
				this.chatId,
			];
		}

		static getIndexes()
		{
			return [
				new Index([this.folderId]),
				new Index([this.chatId]),
			];
		}
	}

	module.exports = { FolderPinSchema };
});
