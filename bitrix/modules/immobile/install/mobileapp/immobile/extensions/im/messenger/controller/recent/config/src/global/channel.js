/**
 * @module im/messenger/controller/recent/config/src/global/channel
 */
jn.define('im/messenger/controller/recent/config/src/global/channel', (require, exports, module) => {
	const {
		ActionByUserType,
	} = require('im/messenger/const');
	const { UserPermission } = require('im/messenger/lib/permission-manager');
	const { openChatCreateByActiveRecentTab } = require('im/messenger/lib/open-chat-create');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { createActiveCallServiceConfig } = require('im/messenger/controller/recent/config/src/lib/active-call');
	const { RecentServiceName } = require('im/messenger/controller/recent/const');

	const ChannelConfig = {
		services: {
			[RecentServiceName.quickRecent]: {
				extension: 'im/messenger/controller/recent/service/quick-recent/common',
				props: {},
			},
			[RecentServiceName.serverLoad]: {
				extension: 'im/messenger/controller/recent/service/server-load/channel',
				props: {},
			},
			[RecentServiceName.floatingButton]: {
				extension: 'im/messenger/controller/recent/service/floating-button/common',
				props: {
					checkShouldShowButton: () => {
						return UserPermission.canPerformActionByUserType(ActionByUserType.createChannel);
					},
					onTap: async () => {
						void openChatCreateByActiveRecentTab();
					},
				},
			},
			[RecentServiceName.emptyState]: {
				extension: 'im/messenger/controller/recent/service/empty-state/common',
				props: {
					welcomeScreenExtension: 'im/messenger/controller/recent/service/empty-state/lib/welcome-screen/channel',
				},
			},
			[RecentServiceName.pagination]: {
				extension: 'im/messenger/controller/recent/service/pagination/common',
				props: {},
			},
			[RecentServiceName.render]: {
				extension: 'im/messenger/controller/recent/service/render/common',
				props: {
					sections: ['call', 'general'],
					defaultSection: 'general',
					itemOptions: {
						showCounter: false,
						showActions: false,
						showDraft: false,
						showPin: false,
						getOrder: (item) => {
							return Math.round(item.getMessageDate().getTime() / 1000);
						},
						getDisplayedDate: (item) => {
							return DateFormatter.getRecentFormat(item.getMessageDate());
						},
					},
					convertorExtension: 'im/messenger/controller/recent/service/render/lib/convertor/common',
				},
			},
			[RecentServiceName.vuex]: {
				extension: 'im/messenger/controller/recent/service/vuex/channel',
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

	module.exports = { ChannelConfig };
});
