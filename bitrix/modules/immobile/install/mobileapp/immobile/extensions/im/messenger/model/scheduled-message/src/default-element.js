/**
 * @module im/messenger/model/scheduled-message/src/default-element
 */
jn.define('im/messenger/model/scheduled-message/src/default-element', (require, exports, module) => {
	const { ScheduledMessageStatus } = require('im/messenger/const');

	/** @type {ScheduledMessageModelState} */
	const scheduledMessageDefaultElement = Object.freeze({
		id: 0,
		chatId: 0,
		authorId: 0,
		uuid: '',
		message: '',
		sendAt: '',
		status: ScheduledMessageStatus.scheduled,
	});

	/**
	 * Whether the chat has scheduled messages, apart from the list: `hasScheduled` is null until
	 * something is known, `checkedAt` and `checkedGeneration` are taken at the moment of sending the
	 * check, and `epoch` grows with every write that is not an answer of the server.
	 *
	 * @return {ScheduledMessagePresenceState}
	 */
	function scheduledMessagePresenceDefaultElement()
	{
		return {
			hasScheduled: null,
			checkedAt: 0,
			checkedGeneration: -1,
			epoch: 0,
		};
	}

	/**
	 * A chat record keeps its items next to the pagination cursor and both flags: the list frame of
	 * the messenger reads `hasNextPage` straight from the store, and `isChatLoaded` tells a loaded
	 * empty chat from a chat nobody has opened yet.
	 *
	 * @return {ScheduledMessageChatState}
	 */
	function scheduledMessageChatDefaultElement()
	{
		return {
			items: {},
			cursor: null,
			hasNextPage: false,
			isChatLoaded: false,
			...scheduledMessagePresenceDefaultElement(),
		};
	}

	module.exports = {
		scheduledMessageDefaultElement,
		scheduledMessageChatDefaultElement,
		scheduledMessagePresenceDefaultElement,
	};
});
