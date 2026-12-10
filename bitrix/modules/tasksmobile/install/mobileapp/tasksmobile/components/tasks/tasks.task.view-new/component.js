(() => {
	const require = (ext) => jn.require(ext);

	require('analytics');

	const { guid: uuid } = require('utils/guid');
	const { TaskView } = require('tasks/layout/task/view-new');
	const { tariffPlanRestrictionsReady } = require('tariff-plan-restriction');

	const userId = parseInt(BX.componentParameters.get('USER_ID', 0), 10);
	const taskId = BX.componentParameters.get('TASK_ID', 0);
	const guid = BX.componentParameters.get('GUID') || uuid();
	const shouldOpenComments = BX.componentParameters.get('SHOULD_OPEN_COMMENTS', false);
	const analyticsLabel = BX.componentParameters.get('analyticsLabel') || {};
	const isFlowToolDisabled = BX.componentParameters.get('IS_FLOW_TOOL_DISABLED', false);
	const isTextEditorFeatureEnabled = BX.componentParameters.get('IS_TEXT_EDITOR_FEATURE_ENABLED', false);
	const isTaskEmailFeatureEnabled = BX.componentParameters.get('IS_TASK_EMAIL_FEATURE_ENABLED', false);

	tariffPlanRestrictionsReady()
		.then(() => {
			BX.onViewLoaded(() => {
				layout.showComponent(
					new TaskView({
						layout,
						userId,
						taskId,
						guid,
						shouldOpenComments,
						analyticsLabel,
						isFlowToolDisabled,
						isTextEditorFeatureEnabled,
						isTaskEmailFeatureEnabled,
					}),
				);
			});
		})
		.catch(console.error)
	;
})();
