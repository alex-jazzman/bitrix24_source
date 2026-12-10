/**
 * @module tasks/in-app-url/routes
 */
jn.define('tasks/in-app-url/routes', (require, exports, module) => {
	const { Loc } = require('loc');
	const { registerProjectRoutes } = require('tasks/in-app-url/routes/src/project-routes');
	const { openRouteComponent } = require('tasks/in-app-url/routes/src/open-route-component');
	const { requireLazy } = require('require-lazy');

	const FLOW_LIST_COMPONENT = 'tasks:tasks.flow.list';

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		inAppUrl.register(
			'/company/personal/user/:userId/tasks/task/view/:taskId/\\?chatAction=:action(?:&entityId=:entityId(?:&.*)?)?$',
			async ({ userId, taskId, action, entityId = null }) => {
				const { Entry } = await requireLazy('tasks:entry');
				const analyticsLabel = getAnalyticsData();

				const map = {
					showCheckList: () => Entry.openChecklist({ userId, taskId, entityId, analyticsLabel }),
					changeDeadline: () => Entry.openDeadlinePicker({ userId, taskId, analyticsLabel }),
					openResult: () => Entry.openResult({
						userId,
						entityId,
						isFocused: false,
						taskId,
						isWithAnotherResultsEmptyState: true,
					}),
					completeTask: () => Entry.completeTask({ userId, taskId }),
					addObserver: () => Entry.addTaskObserver({ taskId, entityId }),
					default: () => Entry.openTask({ taskId }, { analyticsLabel }),
				};

				((map[action] || map.default)());
			},
		).name('tasks:task:openChatAction');

		inAppUrl.register(
			'/company/personal/user/:userId/tasks/task/view/:taskId/',
			async ({ taskId }, { context }) => {
				const { Entry } = await requireLazy('tasks:entry');

				const analyticsLabel = getAnalyticsData();

				Entry.openTask({ taskId }, { analyticsLabel, presentation: context?.presentation });
			},
		).name('tasks:task:openForUser');

		inAppUrl.register(
			'/workgroups/group/:groupId/tasks/task/view/:taskId/\\?chatAction=:action(?:&entityId=:entityId(?:&.*)?)?$',
			async ({ taskId, action, entityId = null }) => {
				const { Entry } = await requireLazy('tasks:entry');
				const analyticsLabel = getAnalyticsData();
				const userId = Number(env.userId);

				const map = {
					showCheckList: () => Entry.openChecklist({ userId, taskId, entityId, analyticsLabel }),
					changeDeadline: () => Entry.openDeadlinePicker({ userId, taskId, analyticsLabel }),
					openResult: () => Entry.openResult({
						userId,
						entityId,
						isFocused: false,
						taskId,
						isWithAnotherResultsEmptyState: true,
					}),
					completeTask: () => Entry.completeTask({ userId, taskId }),
					addObserver: () => Entry.addTaskObserver({ taskId, entityId }),
					default: () => Entry.openTask({ taskId }, { analyticsLabel }),
				};

				((map[action] || map.default)());
			},
		).name('tasks:task:openChatActionForGroup');

		inAppUrl.register(
			'/workgroups/group/:groupId/tasks/task/view/:taskId/',
			async ({ taskId }, { context }) => {
				const { Entry } = await requireLazy('tasks:entry');

				const analyticsLabel = getAnalyticsData();

				Entry.openTask({ taskId }, { analyticsLabel, presentation: context?.presentation });
			},
		).name('tasks:task:openForGroup');

		/**
		 * @deprecated task comments moved to chat, so the screen behind this link is read-only.
		 * The web opens the same screen, so the route keeps its target and is removed together
		 * with the rest of the legacy comments stack (task 726159).
		 */
		inAppUrl.register(
			'/task/comments/:taskId/',
			async ({ taskId }) => {
				const { Entry } = await requireLazy('tasks:entry');

				const analyticsLabel = getAnalyticsData();

				void Entry.openComments({
					taskId,
					analyticsLabel,
				});
			},
		).name('tasks:task:openComments');

		inAppUrl.register(
			'/company/personal/user/:userId/tasks/effective/',
			async ({ userId }) => {
				const { Entry } = await requireLazy('tasks:entry');

				Entry.openEfficiency({ userId, groupId: 0 });
			},
		).name('tasks:efficiency:open');

		registerProjectRoutes(inAppUrl);

		inAppUrl.register('/flow/', (params, { context }) => {
			const title = context?.title || Loc.getMessage('TASKSMOBILE_IN_APP_URL_FLOW_LIST_TITLE');

			openRouteComponent({
				componentCode: FLOW_LIST_COMPONENT,
				context,
				params: {
					NAVIGATION_TITLE: title,
				},
				rootWidget: {
					name: 'layout',
					settings: {
						objectName: 'layout',
						title,
						useSearch: true,
						useLargeTitleMode: true,
						emptyListMode: true,
					},
				},
			});
		}).name('tasks:flow');
	};

	function getAnalyticsData()
	{
		let analyticsLabel = {};

		const componentName = PageManager.getNavigator().getVisible()?.type;
		if (componentName === 'im.messenger')
		{
			analyticsLabel = {
				c_section: 'chat',
				c_element: 'title_click',
			};
		}

		return analyticsLabel;
	}
});
