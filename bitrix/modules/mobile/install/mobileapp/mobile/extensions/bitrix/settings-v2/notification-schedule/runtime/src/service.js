/**
 * @module settings-v2/notification-schedule/runtime/src/service
 */
jn.define('settings-v2/notification-schedule/runtime/src/service', (require, exports, module) => {
	const { RunActionExecutor } = require('rest/run-action-executor');
	const {
		NotificationScheduleStorage,
		normalizeSnapshot,
	} = require('settings-v2/notification-schedule/runtime/src/storage');
	const { NotificationScheduleState } = require('settings-v2/notification-schedule/runtime/src/state');
	const { isEqual } = require('utils/object');

	const GET_ACTION = 'pull.api.PushSchedule.get';
	const SAVE_ACTION = 'pull.api.PushSchedule.save';
	const REQUEST_TIMEOUT = 15_000;

	const createExecutor = (action, options) => new RunActionExecutor(action, options);
	const findFirstError = (response) => response?.errors?.[0] ?? null;

	class NotificationScheduleService
	{
		/**
		 * @param {NotificationScheduleServiceOptions} options
		 */
		constructor(options = {})
		{
			this.storage = options.storage ?? new NotificationScheduleStorage();
			this.state = options.state ?? new NotificationScheduleState();
			this.executorFactory = options.executorFactory ?? createExecutor;
			this.requestTimeout = options.requestTimeout ?? REQUEST_TIMEOUT;
			this.vacationClaimClient = options.vacationClaimClient ?? null;
			this.refreshPromise = null;
			this.savePromise = null;
			this.activeSaveParams = null;
			this.pendingSaveParams = null;
			this.policyGeneration = 0;
			this.reconcilePromise = null;
			this.activeReconcileGeneration = null;
			this.pendingReconcileGeneration = null;
		}

		/** @return {INotificationScheduleState} */
		getState()
		{
			return this.state;
		}

		/** @return {NotificationScheduleOpenResult} */
		open()
		{
			this.state.hydrate(this.storage.getSnapshot());

			return {
				state: this.state,
				refreshPromise: this.refresh(),
			};
		}

		/** @return {Promise<boolean>} */
		async refreshAvailability()
		{
			const result = await this.refresh();

			return result.success && result.snapshot?.available === true;
		}

		/** @return {Promise<PushScheduleOperationResult>} */
		async refresh()
		{
			if (this.refreshPromise !== null)
			{
				return this.refreshPromise;
			}

			this.refreshPromise = this.executeRefresh();

			try
			{
				return await this.refreshPromise;
			}
			finally
			{
				this.refreshPromise = null;
			}
		}

		/** @return {Promise<PushScheduleOperationResult>} */
		async executeRefresh()
		{
			const generation = this.policyGeneration;
			const { response, connectionFailed } = await this.execute(GET_ACTION, {});
			const error = findFirstError(response);
			const snapshot = normalizeSnapshot(response?.data);
			if (generation !== this.policyGeneration)
			{
				const currentRevision = this.state.getSnapshot()?.revision ?? -1;
				if (error || snapshot === null || snapshot.revision <= currentRevision)
				{
					return this.createResult(true, null);
				}
			}

			if (error || snapshot === null)
			{
				const errorCode = connectionFailed ? 'NETWORK_ERROR' : (error?.code ?? 'INTERNAL_ERROR');
				this.state.applyRefreshFailure(errorCode);

				return this.createResult(false, errorCode);
			}

			const previousSnapshot = this.state.getSnapshot();
			this.state.applyRefreshSuccess(snapshot);
			this.persistSnapshotIfChanged(previousSnapshot);

			return this.createResult(true, null);
		}

		/** @return {PushScheduleDraft|null} */
		startEditing()
		{
			return this.state.startEditing();
		}

		/**
		 * @param {PushScheduleDraft} draft
		 * @return {boolean}
		 */
		setDraft(draft)
		{
			const changed = this.state.setDraft(draft);
			if (changed)
			{
				this.policyGeneration += 1;
			}

			return changed;
		}

		/** @return {Promise<PushScheduleOperationResult>} */
		async save()
		{
			const params = this.state.getSaveParams();
			if (params === null)
			{
				return this.createResult(false, 'SAVE_BLOCKED');
			}

			return this.saveParams(params);
		}

		/** @return {Promise<PushScheduleOperationResult>} */
		async retrySave()
		{
			const params = this.state.getRetrySaveParams();
			if (params === null)
			{
				return this.createResult(false, 'SAVE_BLOCKED');
			}

			return this.saveParams(params);
		}

		/**
		 * @param {PushScheduleSaveParams} params
		 * @return {Promise<PushScheduleOperationResult>}
		 */
		async saveParams(params)
		{
			this.policyGeneration += 1;
			if (this.savePromise !== null)
			{
				this.pendingSaveParams = isEqual(params, this.activeSaveParams) ? null : params;

				return this.savePromise;
			}

			this.savePromise = this.executeSaveQueue(params);

			try
			{
				return await this.savePromise;
			}
			finally
			{
				this.savePromise = null;
				this.activeSaveParams = null;
				this.pendingSaveParams = null;
			}
		}

		/**
		 * @param {PushScheduleSaveParams} params
		 * @return {Promise<PushScheduleOperationResult>}
		 */
		async executeSaveQueue(params)
		{
			let nextParams = params;
			let result = null;

			while (nextParams !== null)
			{
				this.activeSaveParams = nextParams;
				result = await this.executeSave(nextParams);
				this.activeSaveParams = null;

				if (!result.success)
				{
					this.pendingSaveParams = null;

					return result;
				}

				nextParams = this.pendingSaveParams;
				this.pendingSaveParams = null;
				if (nextParams !== null)
				{
					nextParams = {
						...nextParams,
						revision: this.state.getSnapshot().revision,
					};
				}
			}

			return result;
		}

		/**
		 * @param {PushScheduleSaveParams} params
		 * @return {Promise<PushScheduleOperationResult>}
		 */
		async executeSave(params)
		{
			const confirmedSnapshot = this.state.getSnapshot();
			const { response, connectionFailed } = await this.execute(SAVE_ACTION, params);
			const error = findFirstError(response);
			const snapshot = normalizeSnapshot(response?.data);

			if (!error && snapshot !== null)
			{
				const previousSnapshot = this.state.getSnapshot();
				const applied = this.state.applySaveSuccess(snapshot, this.pendingSaveParams !== null);
				this.persistSnapshotIfChanged(previousSnapshot);
				if (!applied && this.pendingSaveParams !== null)
				{
					this.pendingSaveParams = null;

					return this.createResult(false, 'REVISION_CONFLICT');
				}

				if (
					applied
					&& confirmedSnapshot !== null
					&& confirmedSnapshot.automatic.enabled !== snapshot.automatic.enabled
				)
				{
					try
					{
						const { resolveVacationScope, invalidateVacationClaimCooldown } = require(
							'settings-v2/notification-schedule/vacation-runtime',
						);
						await invalidateVacationClaimCooldown(resolveVacationScope());
					}
					catch
					{
						// Cooldown invalidation must not change the result of a confirmed save.
					}
				}

				return this.createResult(true, null);
			}

			const currentSnapshot = normalizeSnapshot(error?.customData?.current);
			if (error?.code === 'REVISION_CONFLICT' && currentSnapshot !== null)
			{
				const previousSnapshot = this.state.getSnapshot();
				this.state.applyConflict(currentSnapshot);
				this.persistSnapshotIfChanged(previousSnapshot);

				return this.createResult(false, error.code);
			}

			if (error?.code === 'AUTOMATIC_MODE_UNAVAILABLE' && currentSnapshot !== null)
			{
				const state = this.state.getValue();
				if (state.shouldClose || state.snapshot?.available !== true)
				{
					return this.createResult(false, 'FEATURE_DISABLED');
				}

				if (this.state.isStaleSnapshot(currentSnapshot))
				{
					return this.pendingSaveParams === null
						? this.createResult(false, 'REVISION_CONFLICT')
						: this.createResult(true, null)
					;
				}

				const previousSnapshot = this.state.getSnapshot();
				const draftBaseRevision = this.state.getValue().draftBaseRevision;
				if (draftBaseRevision !== null && draftBaseRevision !== currentSnapshot.revision)
				{
					this.state.applyConflict(currentSnapshot);
				}
				else
				{
					this.state.applyAutomaticModeUnavailable(currentSnapshot);
				}
				this.persistSnapshotIfChanged(previousSnapshot);

				return this.createResult(false, error.code);
			}

			if (error?.code === 'FEATURE_DISABLED')
			{
				this.state.applyFeatureDisabled();

				return this.createResult(false, error.code);
			}

			const errorCode = connectionFailed ? 'NETWORK_ERROR' : (error?.code ?? 'INTERNAL_ERROR');
			this.state.applySaveFailure(errorCode);
			if (errorCode === 'NETWORK_ERROR')
			{
				void this.reconcileAfterNetworkFailure();
			}

			return this.createResult(false, errorCode);
		}

		/** @return {Promise<boolean>} */
		async reconcileAfterNetworkFailure()
		{
			const requestedGeneration = this.policyGeneration;
			if (this.reconcilePromise !== null)
			{
				if (this.activeReconcileGeneration !== requestedGeneration)
				{
					this.pendingReconcileGeneration = requestedGeneration;
				}

				return this.reconcilePromise;
			}

			this.pendingReconcileGeneration = requestedGeneration;
			this.reconcilePromise = this.executeReconcileQueue();
			try
			{
				return await this.reconcilePromise;
			}
			finally
			{
				this.reconcilePromise = null;
				this.activeReconcileGeneration = null;
				this.pendingReconcileGeneration = null;
			}
		}

		/** @return {Promise<boolean>} */
		async executeReconcileQueue()
		{
			let reconciled = false;
			while (this.pendingReconcileGeneration !== null)
			{
				const generation = this.pendingReconcileGeneration;
				this.pendingReconcileGeneration = null;
				this.activeReconcileGeneration = generation;
				reconciled = await this.executeReconcile(generation) || reconciled;
				this.activeReconcileGeneration = null;
			}

			return reconciled;
		}

		/**
		 * @param {number} generation
		 * @return {Promise<boolean>}
		 */
		async executeReconcile(generation)
		{
			const { response } = await this.execute(GET_ACTION, {});
			const error = findFirstError(response);
			const snapshot = normalizeSnapshot(response?.data);
			const state = this.state.getValue();
			if (
				error
				|| snapshot === null
				|| generation !== this.policyGeneration
				|| state.conflict !== null
				|| state.shouldClose
				|| state.isSynchronized !== true
				|| state.lastErrorCode !== 'NETWORK_ERROR'
			)
			{
				return false;
			}

			if (state.draft !== null && state.draftBaseRevision === snapshot.revision)
			{
				return false;
			}

			const previousSnapshot = state.snapshot;
			const applied = this.state.applyRefreshSuccess(snapshot);
			this.persistSnapshotIfChanged(previousSnapshot);

			return applied;
		}

		/** @return {Promise<PushScheduleOperationResult>} */
		async rebaseAndSave()
		{
			if (!this.state.rebase())
			{
				return this.createResult(false, 'REBASE_NOT_REQUIRED');
			}

			return this.save();
		}

		/** @return {Promise<PushScheduleVacationClaimResult>} */
		async claimVacationPopup()
		{
			return this.getVacationClaimClient().claimVacationPopup();
		}

		async confirmVacationPopup(absenceId)
		{
			return this.getVacationClaimClient().confirmVacationPopup(absenceId);
		}

		getVacationClaimClient()
		{
			if (this.vacationClaimClient === null)
			{
				const { VacationClaimClient } = require(
					'settings-v2/notification-schedule/vacation-runtime',
				);
				this.vacationClaimClient = new VacationClaimClient({
					executorFactory: this.executorFactory,
					requestTimeout: this.requestTimeout,
				});
			}

			return this.vacationClaimClient;
		}

		discard()
		{
			this.state.discard();
		}

		/**
		 * @param {string} action
		 * @param {Record<string, unknown>} options
		 * @return {Promise<{response: PushScheduleActionResponse<unknown>, connectionFailed: boolean}>}
		 */
		async execute(action, options)
		{
			let connectionFailed = false;
			const executor = this.executorFactory(action, options)
				.enableJson()
				.setTimeoutHandler(this.requestTimeout, () => {
					connectionFailed = true;
				})
				.setNetworkErrorHandler(() => {
					connectionFailed = true;
				})
				.setSkipDuplicateRequests()
			;

			try
			{
				return {
					response: await executor.call(),
					connectionFailed,
				};
			}
			catch (response)
			{
				return {
					response,
					connectionFailed: true,
				};
			}
		}

		/**
		 * @param {boolean} success
		 * @param {string|number|null} errorCode
		 * @return {PushScheduleOperationResult}
		 */
		createResult(success, errorCode)
		{
			return {
				success,
				errorCode,
				snapshot: this.state.getSnapshot(),
			};
		}

		/**
		 * @param {PushScheduleDto|null} previousSnapshot
		 */
		persistSnapshotIfChanged(previousSnapshot)
		{
			const snapshot = this.state.getSnapshot();
			if (snapshot !== null && !isEqual(previousSnapshot, snapshot))
			{
				this.storage.setSnapshot(snapshot);
			}
		}
	}

	module.exports = { NotificationScheduleService };
});
