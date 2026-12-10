/**
 * @module tasks/layout/task-completion/src/task-completion-coordinator
 */
jn.define('tasks/layout/task-completion/src/task-completion-coordinator', (require, exports, module) => {
	const AS_IS_COMPLETION_VARIANT = 'asIs';

	const invokeOptionalCallback = async (callback, logError) => {
		if (typeof callback !== 'function')
		{
			return;
		}

		try
		{
			await callback();
		}
		catch (error)
		{
			logError(error);
		}
	};

	class TaskCompletionCoordinator
	{
		#actionId;
		#activeCompletionTaskIds = new Set();
		#dependencies;

		/**
		 * @param {TaskCompletionCoordinatorOptions} options
		 * @param {TaskCompletionCoordinatorServices} dependencies
		 */
		constructor({ actionId }, dependencies)
		{
			this.#actionId = actionId;
			this.#dependencies = dependencies;
		}

		/**
		 * @param {TaskCompletionRequest} request
		 * @return {Promise<TaskCompletionOutcome>}
		 */
		async complete({ task, layoutWidget, callbacks = {}, analyticsLabel = {} })
		{
			try
			{
				return await this.#dependencies.executeIfOnline(
					() => this.#executeCompletion({ task, layoutWidget, callbacks, analyticsLabel }),
					layoutWidget,
				);
			}
			catch (error)
			{
				this.#dependencies.logError(error);

				return { action: 'failed', error };
			}
		}

		async #executeCompletion({ task, layoutWidget, callbacks, analyticsLabel })
		{
			if (!this.#canTaskBeCompleted(task, layoutWidget))
			{
				return { action: 'failed' };
			}

			return this.#runChecklistAwareCompletion({
				task,
				layoutWidget,
				callbacks,
				analyticsLabel,
			});
		}

		#runAfterDod({ task, layoutWidget, onComplete })
		{
			if (!task.isDodNecessary)
			{
				return onComplete();
			}

			return this.#dependencies.dodCompletionGate.run({
				task,
				layoutWidget,
				onComplete,
			});
		}

		#canTaskBeCompleted(task, layoutWidget)
		{
			const {
				Loc,
				env: runtimeEnv,
				notifyFailure,
				selectIsCreator,
				showSafeToast,
			} = this.#dependencies;

			if (
				task.isResultRequired
					&& !task.isOpenResultExists
					&& !selectIsCreator(task)
					&& !runtimeEnv.isAdmin
			)
			{
				showSafeToast(
					{
						code: this.#actionId,
						message: Loc.getMessage('M_TASKS_ACTIONS_MENU_COMPLETE_RESULT_REQUIRED'),
					},
					layoutWidget,
				);
				notifyFailure();

				return false;
			}

			return true;
		}

		async #runChecklistAwareCompletion({ task, layoutWidget, callbacks, analyticsLabel })
		{
			if (this.#activeCompletionTaskIds.has(task.id))
			{
				return { action: 'failed' };
			}

			this.#activeCompletionTaskIds.add(task.id);

			try
			{
				let checklistTree = null;
				try
				{
					checklistTree = await this.#loadChecklistTree(task.id);
				}
				catch (error)
				{
					this.#dependencies.logError(error);
					this.#dependencies.showErrorToast(
						{
							message: this.#dependencies.Loc.getMessage(
								'M_TASKS_ACTIONS_MENU_CHECKLIST_PREFLIGHT_ERROR',
							),
						},
						layoutWidget,
					);

					return { action: 'failed', error };
				}

				const projection = this.#dependencies.projectChecklistTree(checklistTree);
				if (projection.groups.length === 0)
				{
					return await this.#runAfterDod({
						task,
						layoutWidget,
						onComplete: () => this.#sendCompletionRequest({
							task,
							layoutWidget,
							callbacks,
							analyticsLabel,
							completeWithChecklist: true,
							showGenericErrorOnFailure: true,
						}),
					});
				}

				return await this.#openChecklistConfirmation({
					task,
					projection,
					layoutWidget,
					callbacks,
					analyticsLabel,
				});
			}
			finally
			{
				this.#activeCompletionTaskIds.delete(task.id);
			}
		}

		async #loadChecklistTree(taskId)
		{
			const response = await this.#dependencies.executeTaskAction({
				action: 'tasksmobile.Task.get',
				options: {
					taskId,
					params: {
						MARKED_AS_VIEWED: 'N',
						WITH_CHECKLIST_DATA: 'Y',
					},
				},
			});

			if (response?.status !== 'success' || !response?.data?.checklist?.tree)
			{
				throw new Error('Failed to load task checklist');
			}

			return response.data.checklist.tree;
		}

		async #openChecklistConfirmation({ task, projection, layoutWidget, callbacks, analyticsLabel })
		{
			let ChecklistOnComplete;
			try
			{
				ChecklistOnComplete = await this.#dependencies.loadChecklistOnComplete();
				if (typeof ChecklistOnComplete?.open !== 'function')
				{
					throw new TypeError('Checklist on complete drawer is unavailable');
				}
			}
			catch (error)
			{
				this.#dependencies.logError(error);

				try
				{
					this.#dependencies.showErrorToast({}, layoutWidget);
				}
				catch (toastError)
				{
					this.#dependencies.logError(toastError);
				}

				return { action: 'failed', error };
			}

			return ChecklistOnComplete.open({
				projection,
				parentWidget: layoutWidget,
				onReturn: () => invokeOptionalCallback(
					callbacks.focusChecklist,
					this.#dependencies.logError,
				),
				onComplete: async (variant, drawerWidget) => {
					const outcome = await this.#runAfterDod({
						task,
						layoutWidget: drawerWidget ?? layoutWidget,
						onComplete: () => this.#sendCompletionRequest({
							task,
							layoutWidget,
							callbacks,
							analyticsLabel,
							completeWithChecklist: variant !== AS_IS_COMPLETION_VARIANT,
							showGenericErrorOnFailure: false,
						}),
					});

					if (outcome.action === 'return')
					{
						return null;
					}

					if (outcome.action !== 'complete')
					{
						const completionError = outcome.error instanceof Error
							? outcome.error
							: new Error('Task completion failed')
						;
						completionError.errors = outcome.response?.payload?.errors
							?? outcome.response?.errors
							?? []
						;

						throw completionError;
					}

					return outcome.response;
				},
			});
		}

		async #sendCompletionRequest({
			task,
			layoutWidget,
			callbacks,
			analyticsLabel,
			completeWithChecklist,
			showGenericErrorOnFailure,
		})
		{
			await invokeOptionalCallback(callbacks.onCompletionStarted, this.#dependencies.logError);

			const outcome = await this.#dependencies.completionExecutor.execute({
				task,
				layoutWidget,
				analyticsLabel,
				completeWithChecklist,
				showGenericErrorOnFailure,
			});

			if (outcome.action === 'complete' && completeWithChecklist)
			{
				await invokeOptionalCallback(callbacks.refreshTask, this.#dependencies.logError);
			}

			return outcome;
		}
	}

	module.exports = { TaskCompletionCoordinator };
});
