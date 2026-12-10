/**
 * @module bizproc/in-app-url/routes
 */
jn.define('bizproc/in-app-url/routes', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const { openPortalPage } = require('in-app-url/portal-page');

	const openTask = ({ taskOrWorkflowId, targetUserId = null, context, url }) => (
		requireLazy('bizproc:workflow/info')
			.then(({ WorkflowInfo } = {}) => {
				if (!WorkflowInfo)
				{
					return openPortalPage(url, context);
				}

				const isTaskId = String(parseInt(taskOrWorkflowId, 10)) === taskOrWorkflowId;
				const isCorrectUserId = String(parseInt(targetUserId, 10)) === targetUserId;

				// the widget resolves its own screen, so its failure is a failure of this link
				return WorkflowInfo.open(
					{
						workflowId: isTaskId ? null : taskOrWorkflowId,
						taskId: isTaskId ? parseInt(taskOrWorkflowId, 10) : null,
						targetUserId: isCorrectUserId ? parseInt(targetUserId, 10) : null,
						presentation: context?.presentation,
						canOpenInDefault: context?.canOpenInDefault ?? Boolean(context?.deeplink),
					},
					context?.parentWidget || PageManager,
				);
			})
			.catch((error) => {
				console.error('bizproc/in-app-url: unable to open workflow info', error);

				return openPortalPage(url, context);
			})
	);

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		inAppUrl
			.addRoute('/company/personal/bizproc/:taskOrWorkflowId/$')
			.handler(({ taskOrWorkflowId }, { context, url }) => openTask({ taskOrWorkflowId, context, url }))
			.name('bizproc:myWorkflow')
		;
		inAppUrl
			.addRoute('/company/personal/bizproc/:taskOrWorkflowId/\\?USER_ID=:userId')
			.handler(
				({ taskOrWorkflowId, userId }, { context, url }) => openTask({
					taskOrWorkflowId,
					targetUserId: userId,
					context,
					url,
				}),
			)
			.name('bizproc:workflow')
		;
		inAppUrl
			.addRoute('/bizproc/userprocesses/')
			.handler(() => {
				// eslint-disable-next-line no-undef
				ComponentHelper.openLayout(
					{
						name: 'bizproc:tab',
						canOpenInDefault: true,
						componentParams: {
							setTitle: true,
						},
						object: 'layout',
					},
				);
			})
			.name('bizproc:tab')
		;
	};
});
