/**
 * @module selector/providers/chat/src/constants
 */
jn.define('selector/providers/chat/src/constants', (require, exports, module) => {
	const CHAT_ENTITY_ID = 'im-recent-v2';

	const ChatTab = Object.freeze({
		ALL: 'all',
		CHANNELS: 'channels',
		COLLABS: 'collabs',
		TASKS: 'tasks',
	});

	const TAB_SECTION = Object.freeze({
		[ChatTab.ALL]: 'chat',
		[ChatTab.CHANNELS]: 'channel',
		[ChatTab.COLLABS]: 'collab',
		[ChatTab.TASKS]: 'tasksTask',
	});

	const IMPLEMENTED_TABS = Object.freeze([ChatTab.CHANNELS, ChatTab.COLLABS, ChatTab.TASKS]);

	const RECENT_LIMIT = 30;

	const IncludeOnly = Object.freeze({
		CHATS: 'chats',
		USERS: 'users',
		BOTS: 'bots',
	});

	module.exports = {
		CHAT_ENTITY_ID,
		ChatTab,
		TAB_SECTION,
		IMPLEMENTED_TABS,
		RECENT_LIMIT,
		IncludeOnly,
	};
});
