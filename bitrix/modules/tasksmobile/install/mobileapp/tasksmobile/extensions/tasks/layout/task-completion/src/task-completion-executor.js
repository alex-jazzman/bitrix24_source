/**
 * @module tasks/layout/task-completion/src/task-completion-executor
 */
jn.define('tasks/layout/task-completion/src/task-completion-executor', (require, exports, module) => {
	const isCompletionResponseSuccessful = (response) => {
		return response?.meta?.requestStatus === 'fulfilled'
			&& response?.payload?.status === 'success'
			&& response?.payload?.data?.isSuccess
		;
	};

	class TaskCompletionExecutor
	{
		#dependencies;

		/**
		 * @param {TaskCompletionExecutorDependencies} dependencies
		 */
		constructor(dependencies)
		{
			this.#dependencies = dependencies;
		}

		/**
		 * @param {TaskCompletionExecutionParams} params
		 * @return {Promise<TaskCompletionOutcome>}
		 */
		async execute({
			task,
			layoutWidget,
			analyticsLabel,
			completeWithChecklist,
			showGenericErrorOnFailure,
		})
		{
			let response;
			try
			{
				response = await this.#dependencies.dispatch(
					this.#dependencies.complete({
						taskId: task.id,
						completeWithChecklist,
						analyticsLabel: {
							tool: 'tasks',
							category: 'task_operations',
							event: 'task_complete',
							type: 'task',
							p1: `taskId_${task.id}`,
							...analyticsLabel,
						},
					}),
				);
			}
			catch (error)
			{
				this.#dependencies.logError(error);

				return { action: 'failed', error };
			}

			if (!isCompletionResponseSuccessful(response))
			{
				if (showGenericErrorOnFailure)
				{
					this.#dependencies.showErrorToast({}, layoutWidget);
				}

				return { action: 'failed', response };
			}

			try
			{
				this.#dependencies.showCompletionFeedback(layoutWidget);
			}
			catch (error)
			{
				this.#dependencies.logError(error);
			}

			const { data } = response.payload;
			if (data.areAllSubtasksCompleted && data.parentTask)
			{
				this.#dependencies.dispatch(
					this.#dependencies.tasksUpserted({ tasks: [data.parentTask] }),
				);
				this.#dependencies.showParentTaskAlert(data.parentTask);
			}

			this.#dependencies.AppRatingClient.increaseTaskCompletedCounter()
				.then(() => {
					this.#dependencies.AppRatingClient.tryOpenAppRatingAfterTaskCompleted({
						parentWidget: layoutWidget,
					});
				})
				.catch(this.#dependencies.logError);

			return { action: 'complete', response };
		}
	}

	module.exports = { TaskCompletionExecutor };
});
