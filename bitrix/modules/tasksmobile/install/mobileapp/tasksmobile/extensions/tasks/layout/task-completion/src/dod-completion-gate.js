/**
 * @module tasks/layout/task-completion/src/dod-completion-gate
 */
jn.define('tasks/layout/task-completion/src/dod-completion-gate', (require, exports, module) => {
	class DodCompletionGate
	{
		#activeTaskIds = new Set();
		#dependencies;

		/**
		 * @param {DodCompletionGateDependencies} dependencies
		 */
		constructor(dependencies)
		{
			this.#dependencies = dependencies;
		}

		/**
		 * @param {DodCompletionGateParams} params
		 * @return {Promise<TaskCompletionOutcome>}
		 */
		async run({ task, layoutWidget, onComplete })
		{
			if (this.#activeTaskIds.has(task.id))
			{
				return { action: 'failed' };
			}

			this.#activeTaskIds.add(task.id);

			return new Promise((resolve) => {
				let isCompletionStarted = false;
				let isOutcomeSettled = false;
				const settleOutcome = (outcome) => {
					if (isOutcomeSettled)
					{
						return;
					}

					isOutcomeSettled = true;
					this.#activeTaskIds.delete(task.id);
					resolve(outcome);
				};

				void this.#dependencies.Dod.show({
					userId: Number(this.#dependencies.env.userId),
					taskId: task.id,
					groupId: task.groupId,
					parentWidget: layoutWidget,
					dodTypes: task.dodTypes,
					activeTypeId: task.activeDodTypeId,
					onClose: () => {
						if (!isCompletionStarted)
						{
							settleOutcome({ action: 'return' });
						}
					},
					onComplete: async () => {
						isCompletionStarted = true;

						try
						{
							settleOutcome(await onComplete());
						}
						catch (error)
						{
							this.#dependencies.logError(error);
							settleOutcome({ action: 'failed', error });
						}
					},
				}).catch((error) => {
					this.#dependencies.logError(error);
					settleOutcome({ action: 'failed', error });
				});
			});
		}
	}

	module.exports = { DodCompletionGate };
});
