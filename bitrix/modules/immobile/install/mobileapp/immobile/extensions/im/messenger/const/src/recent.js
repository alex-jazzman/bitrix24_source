/**
 * @module im/messenger/const/recent
 */
jn.define('im/messenger/const/recent', (require, exports, module) => {
	const { NavigationTabId } = require('im/messenger/const/navigation-tab');
	const { DialogType } = require('im/messenger/const/dialog-type');

	const ChatTypes = Object.freeze({
		chat: 'chat',
		open: 'open',
		user: 'user',
		notification: 'notification',
	});

	const RecentTab = Object.freeze({
		chat: 'default',
		copilot: 'copilot',
		openChannel: 'openChannel',
		collab: 'collab',
		tasksTask: 'tasksTask',
		vibecodeApp: 'vibecodeApp',
		openlines: 'lines',
		// nested navigation tabs — values match NavigationTabId strings sent by backend
		collabDefault: 'collabDefault',
		collabChat: 'collabChat',
		calendar: 'calendar',
	});

	// Server-side recent section codes that have no navigation tab of their own.
	// They are composition sections: a chat may belong to them in addition to its tab
	// section. Values differ from RecentTab on purpose: RecentSectionCode.chat is 'chat',
	// while RecentTab.chat is 'default'.
	const RecentSectionCode = Object.freeze({
		chat: 'chat',
		channel: 'channel',
	});

	const RecentTabByNavigationTab = Object.freeze({
		[NavigationTabId.chats]: RecentTab.chat,
		[NavigationTabId.copilot]: RecentTab.copilot,
		[NavigationTabId.collab]: RecentTab.collab,
		[NavigationTabId.channel]: RecentTab.openChannel,
		[NavigationTabId.task]: RecentTab.tasksTask,
		[NavigationTabId.vibecodeApp]: RecentTab.vibecodeApp,
		[NavigationTabId.openlines]: RecentTab.openlines,
		[NavigationTabId.collabDefault]: RecentTab.collabDefault,
		[NavigationTabId.collabChat]: RecentTab.collabChat,
		// collabCopilot sends recentSection='copilot' to the server (same as root copilot);
		// distinction between global and project scope is done by parentId on the server side.
		[NavigationTabId.collabCopilot]: RecentTab.copilot,
		[NavigationTabId.calendar]: RecentTab.calendar,
	});

	const NavigationTabByRecentTab = Object.freeze({
		[RecentTab.chat]: NavigationTabId.chats,
		[RecentTab.copilot]: NavigationTabId.copilot,
		[RecentTab.collab]: NavigationTabId.collab,
		[RecentTab.openChannel]: NavigationTabId.channel,
		[RecentTab.tasksTask]: NavigationTabId.task,
		[RecentTab.vibecodeApp]: NavigationTabId.vibecodeApp,
		[RecentTab.openlines]: NavigationTabId.openlines,
		[RecentTab.collabDefault]: NavigationTabId.collabDefault,
		[RecentTab.collabChat]: NavigationTabId.collabChat,
		[RecentTab.calendar]: NavigationTabId.calendar,
	});

	// System folder.code → NavigationTabId. The Open Lines folder rest-code is
	// 'lines' (backend FolderTable rest-code; domain code is unchanged), which
	// matches RecentTab.openlines ('lines').
	// The "All" folder has a tab of its own but no recent section: its content is
	// resolved into a SET of member sections, so it is absent from RecentTab.
	// The "Meetings" folder shares NavigationTabId.calendar with the nested meetings tab of a
	// project: the id is the name of a list of meetings, and the scope is told apart by the
	// nested navigation being open, not by the id. The hidden 'meetingRoot' source gets no tab.
	const NavigationTabByFolderCode = Object.freeze({
		all: NavigationTabId.all,
		default: NavigationTabId.chats,
		copilot: NavigationTabId.copilot,
		collab: NavigationTabId.collab,
		openChannel: NavigationTabId.channel,
		tasksTask: NavigationTabId.task,
		vibecodeApp: NavigationTabId.vibecodeApp,
		lines: NavigationTabId.openlines,
		meeting: NavigationTabId.calendar,
	});

	// Folders the server never lets take a notification rule (`MuteService::setMuted()`): 'all' owns
	// no rule of its own, the open-channel showcase lists no section of the recent list for a rule
	// to cover, and the list of open lines ('lines', the rest code of the folder) follows no rule of
	// a folder. A rule such a folder still carries is ignored on the server and here as well.
	const UnmutableFolderCodes = Object.freeze(['all', 'openChannel', 'lines']);

	const MessageStatus = Object.freeze({
		received: 'received',
		delivered: 'delivered',
		error: 'error',
	});

	const SubTitleIconType = Object.freeze({
		reply: 'reply',
		wait: 'wait',
		error: 'error',
	});

	// The dialog types the chats tab never lists. Two reads of the tab are cut by it - the page the tab
	// takes from the local database and the rows the convergence compares with the server page - and
	// a draft neither creates nor holds a row of these types, see isChatOutsideDraftRow of the model
	// of the recent list: a row of theirs would be held only for the next page to drop it.
	const ChatsTabExceptDialogTypes = Object.freeze([
		DialogType.lines,
		DialogType.comment,
		DialogType.tasksTask,
	]);

	module.exports = {
		ChatTypes,
		RecentTab,
		RecentSectionCode,
		RecentTabByNavigationTab,
		NavigationTabByRecentTab,
		NavigationTabByFolderCode,
		UnmutableFolderCodes,
		MessageStatus,
		SubTitleIconType,
		ChatsTabExceptDialogTypes,
	};
});
