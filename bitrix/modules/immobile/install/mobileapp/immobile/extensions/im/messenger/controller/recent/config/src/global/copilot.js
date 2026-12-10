/**
 * @module im/messenger/controller/recent/config/src/global/copilot
 */
jn.define('im/messenger/controller/recent/config/src/global/copilot', (require, exports, module) => {
	const {
		DialogType,
		NavigationTabId,
		RecentTab,
		ChatSearchSelectorSection,
	} = require('im/messenger/const');
	const { openChatCreateByActiveRecentTab, openCopilotDraftChatOnEmpty } = require('im/messenger/lib/open-chat-create');
	const {
		createFolderScopedServerLoad,
		withFolderId,
	} = require('im/messenger/controller/recent/config/src/lib/folder-scope');
	const { createActiveCallServiceConfig } = require('im/messenger/controller/recent/config/src/lib/active-call');
	const { RecentServiceName } = require('im/messenger/controller/recent/const');

	const CopilotConfig = {
		services: {
			[RecentServiceName.quickRecent]: {
				extension: 'im/messenger/controller/recent/service/quick-recent/common',
				props: {},
			},
			[RecentServiceName.databaseLoad]: {
				extension: 'im/messenger/controller/recent/service/database-load/common',
				props: withFolderId(NavigationTabId.copilot, {
					savePageAction: 'recentModel/setCopilot',
					filter: {
						dialogTypes: [DialogType.copilot],
						parentChatId: 0,
						limit: 50,
					},
				}),
			},
			[RecentServiceName.serverLoad]: createFolderScopedServerLoad(NavigationTabId.copilot, {
				extension: 'im/messenger/controller/recent/service/server-load/copilot',
				props: {},
			}),
			[RecentServiceName.floatingButton]: {
				extension: 'im/messenger/controller/recent/service/floating-button/common',
				props: {
					onTap: async () => {
						return openChatCreateByActiveRecentTab();
					},
				},
			},
			[RecentServiceName.emptyState]: {
				extension: 'im/messenger/controller/recent/service/empty-state/common',
				props: {
					welcomeScreenExtension: 'im/messenger/controller/recent/service/empty-state/lib/welcome-screen/copilot',
					onActivatedWhenEmpty: () => openCopilotDraftChatOnEmpty(),
				},
			},
			[RecentServiceName.pagination]: {
				extension: 'im/messenger/controller/recent/service/pagination/common',
				props: {},
			},
			[RecentServiceName.search]: {
				extension: 'im/messenger/controller/recent/service/search/common',
				props: {
					recentTab: RecentTab.copilot,
					sections: [ChatSearchSelectorSection.recent, ChatSearchSelectorSection.common],
				},
			},
			[RecentServiceName.render]: {
				extension: 'im/messenger/controller/recent/service/render/common',
				props: withFolderId(NavigationTabId.copilot, {
					sections: ['call', 'pinned', 'general'],
					defaultSection: 'general',
					convertorExtension: 'im/messenger/controller/recent/service/render/lib/convertor/common',
				}),
			},
			[RecentServiceName.vuex]: {
				extension: 'im/messenger/controller/recent/service/vuex/copilot',
				props: {},
			},
			[RecentServiceName.action]: {
				extension: 'im/messenger/controller/recent/service/action/common',
				props: {},
			},
			[RecentServiceName.select]: {
				extension: 'im/messenger/controller/recent/service/select/common',
				props: {},
			},
			[RecentServiceName.activeCall]: createActiveCallServiceConfig(),
		},
	};

	module.exports = { CopilotConfig };
});
