/**
 * @module im/messenger/const/dialog-action-type
 */
jn.define('im/messenger/const/dialog-action-type', (require, exports, module) => {
	const DialogActionType = Object.freeze({
		avatar: 'avatar',
		call: 'call',
		extend: 'extend',
		update: 'update',
		leave: 'leave',
		leaveOwner: 'leaveOwner',
		kick: 'kick',
		mute: 'mute',
		rename: 'rename',
		send: 'send',
		deleteOthersMessage: 'deleteOthersMessage',
		deleteOwnMessage: 'deleteOwnMessage',
		userList: 'userList',
		changeOwner: 'changeOwner',
		changeManagers: 'changeManagers',
		delete: 'delete',
		deleteHistoryForAll: 'deleteHistoryForAll',
		deleteHistoryForSelf: 'deleteHistoryForSelf',

		mention: 'mention',
		reply: 'reply',
		goToMessage: 'goToMessage',
		readMessage: 'readMessage',
		openComments: 'openComments',
		followComments: 'followComments',
		createThread: 'createThread',
		postInThread: 'postInThread',
		openSidebar: 'openSidebar',
		pinMessage: 'pinMessage',
		setReaction: 'setReaction',
		partialQuote: 'partialQuote',
		createMeeting: 'createMeeting',
		createTask: 'createTask',
		openAvatarMenu: 'openAvatarMenu',
		openMessageMenu: 'openMessageMenu',
		openSidebarMenu: 'openSidebarMenu',
		changeMessagesAutoDeleteDelay: 'changeMessagesAutoDeleteDelay',
		attachToParent: 'attachToParent',
		detachFromParent: 'detachFromParent',
		manageGuestLink: 'manageGuestLink',
		linkStructureNode: 'linkStructureNode',
	});

	module.exports = { DialogActionType };
});
