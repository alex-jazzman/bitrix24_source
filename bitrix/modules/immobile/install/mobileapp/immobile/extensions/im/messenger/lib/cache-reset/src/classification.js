/**
 * @module im/messenger/lib/cache-reset/classification
 */
jn.define('im/messenger/lib/cache-reset/classification', (require, exports, module) => {
	/**
	 * @desc What a full reset of the recoverable IM cache does with a local table:
	 * clear - every row is deleted, the data comes back from the server;
	 * preserve - untouched, holds user data that exists only on the device;
	 * special - handled by its own rule in the reset applier.
	 */
	const TableRecovery = Object.freeze({
		clear: 'clear',
		preserve: 'preserve',
		special: 'special',
	});

	/**
	 * @desc Every local table of db/table and db/table-schema. A table missing here fails
	 * the classification contract test.
	 *
	 * Where the clear tables are restored from:
	 * - b_im_recent, b_im_recent_section, b_im_dialog, b_im_user, b_im_counter, b_im_chat_command,
	 *   b_im_folder, b_im_folder_chat, b_im_folder_source, b_im_folder_pin - bootstrap and list loading;
	 * - b_im_message, b_im_file, b_im_reaction, b_im_comment, b_im_copilot, b_im_transcript, b_im_vote,
	 *   b_im_link_pin, b_im_link_pin_message, b_im_link_personal_pin, b_im_link_personal_pin_message,
	 *   b_im_sidebar_file - chat history loaded on opening a chat;
	 * - b_im_sticker - stickers come with the loaded messages that use them;
	 * - b_im_smile - SmileManager requests smiles from the server when the list is empty.
	 *
	 * Special rules:
	 * - b_im_option - rows stay, sync cursors are overwritten, the schema version is kept,
	 *   SMILE_LAST_UPDATE_DATE is removed together with b_im_smile;
	 * - b_im_dialog_internal - deleted entirely, the state is built again;
	 * - b_im_message_push - deleted entirely, as MessageRepository.clearPushMessages() does after sync;
	 * - b_im_read_message_queue - kept: unsent read marks by message ID.
	 *
	 * @type {Readonly<Record<string, string>>}
	 */
	const TableClassification = Object.freeze({
		b_im_draft: TableRecovery.preserve,
		b_im_queue: TableRecovery.preserve,
		b_im_temp_message: TableRecovery.preserve,
		b_im_counter_pending_operation_internal: TableRecovery.preserve,

		b_im_option: TableRecovery.special,
		b_im_dialog_internal: TableRecovery.special,
		b_im_message_push: TableRecovery.special,
		b_im_read_message_queue: TableRecovery.special,

		b_im_message: TableRecovery.clear,
		b_im_dialog: TableRecovery.clear,
		b_im_recent: TableRecovery.clear,
		b_im_recent_section: TableRecovery.clear,
		b_im_user: TableRecovery.clear,
		b_im_file: TableRecovery.clear,
		b_im_counter: TableRecovery.clear,
		b_im_reaction: TableRecovery.clear,
		b_im_comment: TableRecovery.clear,
		b_im_copilot: TableRecovery.clear,
		b_im_transcript: TableRecovery.clear,
		b_im_vote: TableRecovery.clear,
		b_im_sticker: TableRecovery.clear,
		b_im_smile: TableRecovery.clear,
		b_im_chat_command: TableRecovery.clear,
		b_im_sidebar_file: TableRecovery.clear,
		b_im_link_pin: TableRecovery.clear,
		b_im_link_pin_message: TableRecovery.clear,
		b_im_link_personal_pin: TableRecovery.clear,
		b_im_link_personal_pin_message: TableRecovery.clear,
		b_im_folder: TableRecovery.clear,
		b_im_folder_chat: TableRecovery.clear,
		b_im_folder_source: TableRecovery.clear,
		b_im_folder_pin: TableRecovery.clear,
	});

	/**
	 * @param {string} recovery
	 * @return {string[]}
	 */
	function getTablesByRecovery(recovery)
	{
		return Object.keys(TableClassification).filter((tableName) => TableClassification[tableName] === recovery);
	}

	module.exports = {
		TableRecovery,
		TableClassification,
		getTablesByRecovery,
	};
});
