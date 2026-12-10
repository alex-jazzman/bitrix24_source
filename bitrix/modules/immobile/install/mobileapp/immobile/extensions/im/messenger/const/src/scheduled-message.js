/**
 * @module im/messenger/const/scheduled-message
 */
jn.define('im/messenger/const/scheduled-message', (require, exports, module) => {
	const { DialogType } = require('im/messenger/const/dialog-type');

	const ScheduledMessageStatus = Object.freeze({
		scheduled: 'scheduled',
		failed: 'failed',
	});

	/**
	 * Size of one page of the feature, asked explicitly instead of relying on the default of the
	 * contract. The number is wired into the interface: the badge of the sidebar shows '50+' as soon
	 * as a page comes with a continuation, so the batch of the sidebar and the pagination of the
	 * section have to ask for the same amount, or the badge drifts away from the number of records.
	 *
	 * @type {number}
	 */
	const ScheduledMessagePageSize = 50;

	/**
	 * Chat types the feature is designed for. A whitelist and not a blacklist: chat types are added
	 * to the module regularly, and a type nobody thought about must keep the feature away instead of
	 * letting it in.
	 *
	 * The two task entries are one product type in two server generations: `tasks` is the legacy
	 * entity chat of a task, `tasksTask` is the chat a task opens today, so dropping either one takes
	 * the feature out of task chats on a portal of that generation.
	 *
	 * @type {ReadonlyArray<string>}
	 */
	const ScheduledMessageChatTypes = Object.freeze([
		DialogType.user,
		DialogType.chat,
		DialogType.sonetGroup,
		DialogType.tasks,
		DialogType.tasksTask,
		DialogType.collab,
		DialogType.channel,
		DialogType.openChannel,
		DialogType.generalChannel,
	]);

	/**
	 * Identifiers of the feature entry points in shared native channels, where the tap event carries
	 * the identifier alone and the handler has to tell its own point from a foreign one: the button
	 * of the input row and the item of the menu behind the long press of the send button.
	 * The sidebar row identifier is not here: it belongs to SidebarPrimaryActionButtonId.
	 */
	const ScheduledMessageEntryPointId = Object.freeze({
		inputButton: 'scheduledMessage',
		menuSendLater: 'scheduledMessageSendLater',
	});

	/**
	 * Scenarios of the sheet, one per operation of the contract. The operations do not mix: creation
	 * carries the text of a record and the moment of sending, moving carries the moment alone.
	 */
	const ScheduledMessageSheetMode = Object.freeze({
		create: 'create',
		reschedule: 'reschedule',
	});

	module.exports = {
		ScheduledMessageStatus,
		ScheduledMessagePageSize,
		ScheduledMessageChatTypes,
		ScheduledMessageEntryPointId,
		ScheduledMessageSheetMode,
	};
});
