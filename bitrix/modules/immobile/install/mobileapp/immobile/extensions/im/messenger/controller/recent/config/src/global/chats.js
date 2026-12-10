/**
 * @module im/messenger/controller/recent/config/src/global/chats
 */
jn.define('im/messenger/controller/recent/config/src/global/chats', (require, exports, module) => {
	const {
		DialogType,
		ActionByUserType,
		RecentTab,
	} = require('im/messenger/const');
	const { UserPermission } = require('im/messenger/lib/permission-manager');
	const { openChatCreateByActiveRecentTab } = require('im/messenger/lib/open-chat-create');
	const {
		createItemButtonItemOptions,
		createItemButtonServiceConfig,
	} = require('im/messenger/controller/recent/config/src/lib/item-button');
	const { createActiveCallServiceConfig } = require('im/messenger/controller/recent/config/src/lib/active-call');
	const { RecentServiceName } = require('im/messenger/controller/recent/const');

	const ChatsConfig = {
		services: {
			[RecentServiceName.quickRecent]: {
				extension: 'im/messenger/controller/recent/service/quick-recent/common',
				props: {},
			},
			[RecentServiceName.databaseLoad]: {
				extension: 'im/messenger/controller/recent/service/database-load/common',
				props: {
					savePageAction: 'recentModel/setChat',
					filter: {
						exceptDialogTypes: [
							DialogType.lines,
							DialogType.comment,
							DialogType.tasksTask,
						],
						parentChatId: 0,
						limit: 50,
					},
				},
			},
			[RecentServiceName.serverLoad]: {
				extension: 'im/messenger/controller/recent/service/server-load/chat',
				props: {
					// Convergence ships enabled HERE and not through the module constant on purpose:
					// the forward selector and the chat-attachment selector build this service
					// directly, bypassing the tab config, and have neither a filter service nor a
					// request context. Keeping the constant off is what limits the write radius to
					// this tab. Without convergence the local base never loses rows that left the
					// feed, so stale pinned chats climb back to the top on every start.
					convergenceEnabled: true,

					// The light refresh ships from the tab config for the same reason: those two
					// selectors ask for a first page of their own, and the short form carries no rows
					// to show them. The folder tabs enable it in their own configs.
					lightRefreshEnabled: true,
				},
			},
			[RecentServiceName.floatingButton]: {
				extension: 'im/messenger/controller/recent/service/floating-button/common',
				props: {
					checkShouldShowButton: () => {
						return (
							UserPermission.canPerformActionByUserType(ActionByUserType.createChat)
							|| UserPermission.canPerformActionByUserType(ActionByUserType.createChannel)
							|| UserPermission.canPerformActionByUserType(ActionByUserType.createCollab)
						);
					},
					onTap: async () => {
						void openChatCreateByActiveRecentTab();
					},
				},
			},
			[RecentServiceName.emptyState]: {
				extension: 'im/messenger/controller/recent/service/empty-state/common',
				props: {
					welcomeScreenExtension: 'im/messenger/controller/recent/service/empty-state/lib/welcome-screen/chat',
				},
			},
			[RecentServiceName.pagination]: {
				extension: 'im/messenger/controller/recent/service/pagination/common',
				props: {},
			},
			[RecentServiceName.search]: {
				extension: 'im/messenger/controller/recent/service/search/common',
				props: {
					recentTab: RecentTab.chat,
					searchUsers: true,
					withMessageSection: true,
				},
			},
			[RecentServiceName.filter]: {
				extension: 'im/messenger/controller/recent/service/filter/common',
				props: {},
			},
			[RecentServiceName.render]: {
				extension: 'im/messenger/controller/recent/service/render/common',
				props: {
					sections: ['call', 'pinned', 'general'],
					defaultSection: 'general',
					convertorExtension: 'im/messenger/controller/recent/service/render/lib/convertor/chats',
					itemOptions: createItemButtonItemOptions(),
				},
			},
			[RecentServiceName.vuex]: {
				extension: 'im/messenger/controller/recent/service/vuex/chat',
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
			[RecentServiceName.itemButton]: createItemButtonServiceConfig(),
			[RecentServiceName.inviteBanner]: {
				extension: 'im/messenger/controller/recent/service/invite-banner/common',
				props: {},
			},
			[RecentServiceName.activeCall]: createActiveCallServiceConfig(),
		},
	};

	module.exports = { ChatsConfig };
});
