/**
 * @module tasks/layout/task-completion
 */
jn.define('tasks/layout/task-completion', (require, exports, module) => {
	const { Haptics } = require('haptics');
	const { requireLazy } = require('require-lazy');
	const { Loc } = require('tasks/loc');
	const { Dod } = require('tasks/layout/dod');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { showErrorToast, showSafeToast } = require('toast');
	const { AppRatingClient } = require('tasks/app-rating-client');
	const { executeIfOnline } = require('tasks/layout/online');
	const { projectChecklistTree } = require('tasks/checklist/completion');
	const { dispatch } = require('statemanager/redux/store');
	const {
		complete,
		selectIsCreator,
		tasksUpserted,
	} = require('tasks/statemanager/redux/slices/tasks');
	const {
		TaskCompletionCoordinator: BaseTaskCompletionCoordinator,
	} = require('tasks/layout/task-completion/src/task-completion-coordinator');
	const { DodCompletionGate } = require('tasks/layout/task-completion/src/dod-completion-gate');
	const { TaskCompletionExecutor } = require('tasks/layout/task-completion/src/task-completion-executor');

	const createDefaultDependencies = () => ({
		AppRatingClient,
		Dod,
		Loc,
		complete,
		dispatch,
		env,
		executeIfOnline,
		executeTaskAction: ({ action, options }) => (
			new RunActionExecutor(action, options).call(false)
		),
		projectChecklistTree,
		loadChecklistOnComplete: async () => {
			const extension = await requireLazy('tasks:layout/checklist-on-complete');

			return extension?.ChecklistOnComplete;
		},
		logError: (error) => console.error(error),
		notifyFailure: () => Haptics.notifyFailure(),
		selectIsCreator,
		showErrorToast,
		showSafeToast,
		tasksUpserted,
	});

	const createCoordinatorDependencies = (options, dependencies) => ({
		Loc: dependencies.Loc,
		completionExecutor: new TaskCompletionExecutor({
			AppRatingClient: dependencies.AppRatingClient,
			complete: dependencies.complete,
			dispatch: dependencies.dispatch,
			logError: dependencies.logError,
			showCompletionFeedback: options.showCompletionFeedback,
			showErrorToast: dependencies.showErrorToast,
			showParentTaskAlert: options.showParentTaskAlert,
			tasksUpserted: dependencies.tasksUpserted,
		}),
		dodCompletionGate: new DodCompletionGate({
			Dod: dependencies.Dod,
			env: dependencies.env,
			logError: dependencies.logError,
		}),
		env: dependencies.env,
		executeIfOnline: dependencies.executeIfOnline,
		executeTaskAction: dependencies.executeTaskAction,
		loadChecklistOnComplete: dependencies.loadChecklistOnComplete,
		logError: dependencies.logError,
		notifyFailure: dependencies.notifyFailure,
		projectChecklistTree: dependencies.projectChecklistTree,
		selectIsCreator: dependencies.selectIsCreator,
		showErrorToast: dependencies.showErrorToast,
		showSafeToast: dependencies.showSafeToast,
	});

	class TaskCompletionCoordinator extends BaseTaskCompletionCoordinator
	{
		constructor(options, dependencies = null)
		{
			const resolvedDependencies = dependencies ?? createDefaultDependencies();

			super(options, createCoordinatorDependencies(options, resolvedDependencies));
		}
	}

	module.exports = { TaskCompletionCoordinator };
});
