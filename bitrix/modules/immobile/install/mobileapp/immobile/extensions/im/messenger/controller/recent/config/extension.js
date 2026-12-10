/**
 * @module im/messenger/controller/recent/config
 */
jn.define('im/messenger/controller/recent/config', (require, exports, module) => {
	const { NavigationTabId } = require('im/messenger/const');
	// global navigation configs
	const { AllConfig } = require('im/messenger/controller/recent/config/src/global/all');
	const { ChannelConfig } = require('im/messenger/controller/recent/config/src/global/channel');
	const { ChatsConfig } = require('im/messenger/controller/recent/config/src/global/chats');
	const { CopilotConfig } = require('im/messenger/controller/recent/config/src/global/copilot');
	const { CollabConfig } = require('im/messenger/controller/recent/config/src/global/collab');
	const { MeetingConfig } = require('im/messenger/controller/recent/config/src/global/meeting');
	const { OpenlinesConfig } = require('im/messenger/controller/recent/config/src/global/openlines');
	const { TaskConfig } = require('im/messenger/controller/recent/config/src/global/task');
	const { VibecodeAppConfig } = require('im/messenger/controller/recent/config/src/global/vibecode-app');
	const { resolveFolderConfig } = require('im/messenger/controller/recent/config/src/global/folder');

	// nested navigation configs
	const { CollabDefaultConfig } = require('im/messenger/controller/recent/config/src/nested/collab-default');
	const { TasksTasksConfig } = require('im/messenger/controller/recent/config/src/nested/tasks-tasks');
	const { CollabChatConfig } = require('im/messenger/controller/recent/config/src/nested/collab-chat');
	const { CollabCopilotConfig } = require('im/messenger/controller/recent/config/src/nested/collab-copilot');
	const { CalendarConfig } = require('im/messenger/controller/recent/config/src/nested/calendar');

	const RecentConfig = {
		// the "All" tab comes from the backend with its code as recentId, so it is resolved here;
		// opening the same folder by its numeric id goes through resolveFolderConfig
		[NavigationTabId.all]: AllConfig,
		[NavigationTabId.chats]: ChatsConfig,
		[NavigationTabId.channel]: ChannelConfig,
		[NavigationTabId.copilot]: CopilotConfig,
		[NavigationTabId.collab]: CollabConfig,
		[NavigationTabId.openlines]: OpenlinesConfig,
		[NavigationTabId.task]: TaskConfig,
		[NavigationTabId.vibecodeApp]: VibecodeAppConfig,
		// the root meetings tab shares its id with the nested meetings tab of a project and is
		// told apart by the map it is read from: NestedRecentConfig below keeps the nested one
		[NavigationTabId.calendar]: MeetingConfig,
	};

	const NestedRecentConfig = {
		[NavigationTabId.collabDefault]: CollabDefaultConfig,
		[NavigationTabId.task]: TasksTasksConfig,
		[NavigationTabId.collabChat]: CollabChatConfig,
		[NavigationTabId.collabCopilot]: CollabCopilotConfig,
		[NavigationTabId.calendar]: CalendarConfig,
	};

	module.exports = { RecentConfig, NestedRecentConfig, resolveFolderConfig };
});
