/**
 * @module im/messenger/controller/recent/config/src/global/task
 */
jn.define('im/messenger/controller/recent/config/src/global/task', (require, exports, module) => {
	const {
		DialogType,
		ChatSearchSelectorSection,
		NavigationTabId,
		RecentTab,
	} = require('im/messenger/const');
	const {
		createFolderScopedServerLoad,
		withFolderId,
	} = require('im/messenger/controller/recent/config/src/lib/folder-scope');
	const { createActiveCallServiceConfig } = require('im/messenger/controller/recent/config/src/lib/active-call');
	const { RecentServiceName } = require('im/messenger/controller/recent/const');

	const TaskConfig = {
		services: {
			[RecentServiceName.quickRecent]: {
				extension: 'im/messenger/controller/recent/service/quick-recent/common',
				props: {},
			},
			[RecentServiceName.databaseLoad]: {
				extension: 'im/messenger/controller/recent/service/database-load/common',
				props: withFolderId(NavigationTabId.task, {
					savePageAction: 'recentModel/setTask',
					filter: {
						ignoreParentChatId: true,
						limit: 50,
					},
				}),
			},
			[RecentServiceName.serverLoad]: createFolderScopedServerLoad(NavigationTabId.task, {
				extension: 'im/messenger/controller/recent/service/server-load/task',
				props: {},
			}),
			[RecentServiceName.floatingButton]: {
				extension: 'im/messenger/controller/recent/service/floating-button/common',
				props: {
					onTap: async () => {
						const { Entry } = await requireLazy('tasks:entry');
						void Entry.openTaskCreation({});
					},
				},
			},
			[RecentServiceName.emptyState]: {
				extension: 'im/messenger/controller/recent/service/empty-state/common',
				props: {
					welcomeScreenExtension: 'im/messenger/controller/recent/service/empty-state/lib/welcome-screen/task',
				},
			},
			[RecentServiceName.pagination]: {
				extension: 'im/messenger/controller/recent/service/pagination/common',
				props: {},
			},
			[RecentServiceName.search]: {
				extension: 'im/messenger/controller/recent/service/search/common',
				props: {
					recentTab: RecentTab.tasksTask,
					sections: [
						ChatSearchSelectorSection.recent,
						ChatSearchSelectorSection.common,
						ChatSearchSelectorSection.messages,
					],
					parentId: null,
					withMessageSection: true,
				},
			},
			[RecentServiceName.filter]: {
				extension: 'im/messenger/controller/recent/service/filter/common',
				props: {},
			},
			[RecentServiceName.render]: {
				extension: 'im/messenger/controller/recent/service/render/common',
				props: withFolderId(NavigationTabId.task, {
					sections: ['call', 'pinned', 'general'],
					defaultSection: 'general',
					convertorExtension: 'im/messenger/controller/recent/service/render/lib/convertor/common',
				}),
			},
			[RecentServiceName.vuex]: {
				extension: 'im/messenger/controller/recent/service/vuex/task',
				props: {},
			},
			[RecentServiceName.action]: {
				extension: 'im/messenger/controller/recent/service/action/common',
				props: {},
			},
			[RecentServiceName.select]: {
				extension: 'im/messenger/controller/recent/service/select/common',
				props: {
					openDialogOptions: {
						skipNestedStrategy: true,
					},
				},
			},
			[RecentServiceName.activeCall]: createActiveCallServiceConfig(),
		},
	};

	module.exports = { TaskConfig };
});
