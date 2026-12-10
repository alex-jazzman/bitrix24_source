/**
 * @module im/messenger/controller/recent/config/src/global/meeting
 */
jn.define('im/messenger/controller/recent/config/src/global/meeting', (require, exports, module) => {
	const {
		ChatSearchSelectorSection,
		RecentTab,
	} = require('im/messenger/const');
	const { RecentServiceName } = require('im/messenger/controller/recent/const');

	/**
	 * Config of the "Meetings" folder tab: a top-level tab over the single 'calendar' recent
	 * section. The folder flattens nested chats into the root list, so the meeting chat of a
	 * project belongs here too - neither the local page, nor the server request, nor the search,
	 * nor the live counter update may be limited to top-level chats. A meeting chat is born with
	 * a calendar event and never from this list, hence the dummy floating button.
	 */
	const MeetingConfig = {
		services: {
			[RecentServiceName.quickRecent]: {
				extension: 'im/messenger/controller/recent/service/quick-recent/common',
				props: {},
			},
			[RecentServiceName.databaseLoad]: {
				extension: 'im/messenger/controller/recent/service/database-load/common',
				props: {
					recentSection: RecentTab.calendar,
					savePageAction: 'recentModel/setByRecentSection',
					filter: {
						// The cold page keeps the flag inside `filter` - that is where its reader looks
						// (database-load/common). The server request and the live counter below read the
						// same flag from the top level of `props`, so the nesting level is not
						// interchangeable: a flag written one level off is silently ignored.
						ignoreParentChatId: true,
						limit: 50,
					},
				},
			},
			[RecentServiceName.serverLoad]: {
				extension: 'im/messenger/controller/recent/service/server-load/nested-list',
				props: {
					recentSection: RecentTab.calendar,
					ignoreParentChatId: true,
				},
			},
			[RecentServiceName.floatingButton]: {
				extension: 'im/messenger/controller/recent/service/floating-button/dummy',
				props: {},
			},
			[RecentServiceName.emptyState]: {
				extension: 'im/messenger/controller/recent/service/empty-state/common',
				props: {
					welcomeScreenExtension: 'im/messenger/controller/recent/service/empty-state/lib/welcome-screen/meeting',
				},
			},
			[RecentServiceName.pagination]: {
				extension: 'im/messenger/controller/recent/service/pagination/common',
				props: {},
			},
			[RecentServiceName.search]: {
				extension: 'im/messenger/controller/recent/service/search/common',
				props: {
					recentTab: RecentTab.calendar,
					sections: [ChatSearchSelectorSection.recent, ChatSearchSelectorSection.common],
					parentId: null,
				},
			},
			[RecentServiceName.filter]: {
				extension: 'im/messenger/controller/recent/service/filter/common',
				props: {},
			},
			[RecentServiceName.render]: {
				extension: 'im/messenger/controller/recent/service/render/common',
				props: {
					sections: ['pinned', 'general'],
					defaultSection: 'general',
					convertorExtension: 'im/messenger/controller/recent/service/render/lib/convertor/common',
				},
			},
			[RecentServiceName.vuex]: {
				extension: 'im/messenger/controller/recent/service/vuex/nested-list',
				props: {
					recentSection: RecentTab.calendar,
					ignoreParentChatId: true,
				},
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
		},
	};

	module.exports = { MeetingConfig };
});
