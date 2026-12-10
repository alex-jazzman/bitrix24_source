/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/vacation-coordinator
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/vacation-coordinator', (require, exports, module) => {
	const { VacationCooldownStore, VACATION_CLAIM_ERROR } = require(
		'settings-v2/notification-schedule/vacation-runtime/src/cooldown-store',
	);

	class VacationPopupCoordinator
	{
		/** @param {VacationPopupCoordinatorDependencies} options */
		constructor(options)
		{
			this.claimClient = options.claimClient;
			this.journal = options.journal;
			this.getRootContext = options.getRootContext;
			this.openPopup = options.openPopup;
			this.isSupported = options.isSupported;
			this.presentation = null;
			this.cancellation = Promise.resolve();
			this.now = options.now ?? Date.now;
			this.cooldownStore = options.cooldownStore ?? new VacationCooldownStore(options);
			this.knownShowsByScope = new Map();
			this.confirmationRetries = new Map();
			this.confirmationsInFlight = new Map();
			this.journalOperation = Promise.resolve();
			this.inFlightPromise = null;
			this.inFlightScope = null;
			this.inFlightGeneration = null;
			this.newClaimsDisabled = false;
			this.claimScope = this.resolveScope();
			this.scopeGeneration = 0;
		}

		resolveScope()
		{
			try
			{
				return this.journal?.resolveScope() ?? null;
			}
			catch
			{
				return null;
			}
		}

		/** @return {Promise<boolean>} */
		run()
		{
			const scope = this.resolveScope();
			if (scope?.key !== this.claimScope?.key)
			{
				this.claimScope = scope;
				this.scopeGeneration += 1;
				this.cancellation = Promise.all([this.cancellation, this.presentation?.close()]);
				this.presentation = null;
			}
			if (this.inFlightPromise !== null)
			{
				return this.inFlightScope === scope?.key && this.inFlightGeneration === this.scopeGeneration
					? this.inFlightPromise
					: this.inFlightPromise.then(() => this.run());
			}
			if (scope === null)
			{
				return Promise.resolve(false);
			}
			const generation = this.scopeGeneration;
			this.inFlightScope = scope.key;
			this.inFlightGeneration = generation;
			this.inFlightPromise = this.execute(scope, generation)
				.finally(() => {
					this.inFlightPromise = null;
					this.inFlightScope = null;
					this.inFlightGeneration = null;
				});

			return this.inFlightPromise;
		}

		isExecutionCurrent(scope, generation)
		{
			return this.scopeGeneration === generation
				&& this.claimScope?.key === scope.key
				&& this.resolveScope()?.key === scope.key;
		}

		isContextCurrent(rootContext, scope, generation)
		{
			return this.getRootContext() === rootContext && this.isExecutionCurrent(scope, generation);
		}

		knownShows(scope)
		{
			if (!this.knownShowsByScope.has(scope.key))
			{
				this.knownShowsByScope.set(scope.key, new Set());
			}

			return this.knownShowsByScope.get(scope.key);
		}

		async execute(scope, generation)
		{
			let widget = null;
			let popupShown = false;
			let rootContext = null;
			try
			{
				await this.cancellation;
				const snapshot = await this.useJournal(() => this.journal.read(scope));
				if (snapshot.status === 'unavailable' || !this.isExecutionCurrent(scope, generation))
				{
					return false;
				}

				this.startConfirmationRetry(scope, generation);
				const cooldown = await this.cooldownStore.read(scope);
				if (
					!this.isExecutionCurrent(scope, generation)
					|| this.newClaimsDisabled
					|| cooldown.blocked
					|| !this.isSupported()
				)
				{
					return false;
				}
				rootContext = this.getRootContext();
				if (rootContext === null || rootContext === undefined || !this.isContextCurrent(rootContext, scope, generation))
				{
					return false;
				}

				const result = await this.claimClient.claimVacationPopup();
				const receivedAt = this.now();
				if (!this.isContextCurrent(rootContext, scope, generation))
				{
					return false;
				}
				if (result.errorCode === 'FEATURE_DISABLED')
				{
					this.newClaimsDisabled = true;

					return false;
				}
				if (result.success !== true || result.claim?.allowed !== true)
				{
					const reason = result.success === true ? (result.claim?.reason ?? 'UNKNOWN') : VACATION_CLAIM_ERROR;
					await this.cooldownStore.write(scope, reason, receivedAt, cooldown);

					return false;
				}

				const claim = result.claim;
				const previous = snapshot.records[claim.absenceId];
				if (previous?.state === 'presenting' || previous?.state === 'shown' || this.knownShows(scope).has(claim.absenceId))
				{
					// This absence is already shown here, so the claim is spent.
					await this.cooldownStore.write(scope, 'ALREADY_CLAIMED', receivedAt, cooldown);

					return false;
				}
				await this.cooldownStore.write(scope, null, receivedAt, cooldown);
				const pending = await this.useJournal(() => this.journal.ensurePending(scope, claim));
				if (!pending || !this.isContextCurrent(rootContext, scope, generation))
				{
					return false;
				}

				widget = this.openPopup({ rootContext, scope, claim });
				this.presentation = widget;
				await widget.ready;
				if (!this.isContextCurrent(rootContext, scope, generation))
				{
					return false;
				}
				const presenting = await this.useJournal(() => this.journal.markPresenting(scope, claim.absenceId));
				if (!presenting || !this.isContextCurrent(rootContext, scope, generation))
				{
					return false;
				}

				await widget.show();
				popupShown = true;
				this.knownShows(scope).add(claim.absenceId);
				await this.useJournal(() => this.journal.markShown(scope, claim.absenceId));
				if (!this.isContextCurrent(rootContext, scope, generation))
				{
					return false;
				}

				this.confirmKnownShow(scope, generation, claim.absenceId).then(() => {
					if (!this.isContextCurrent(rootContext, scope, generation))
					{
						return this.closeWidget(widget);
					}

					return undefined;
				});

				return this.isContextCurrent(rootContext, scope, generation);
			}
			catch
			{
				return popupShown && this.isContextCurrent(rootContext, scope, generation);
			}
			finally
			{
				if (widget !== null && (!popupShown || !this.isContextCurrent(rootContext, scope, generation)))
				{
					await this.closeWidget(widget);
				}
			}
		}

		useJournal(operation)
		{
			const promise = this.journalOperation.then(operation);
			this.journalOperation = promise.catch(() => {});

			return promise;
		}

		startConfirmationRetry(scope, generation)
		{
			const previous = this.confirmationRetries.get(scope.key);
			if (previous?.generation === generation)
			{
				return previous.promise;
			}
			const retry = { generation, promise: null };
			retry.promise = Promise.resolve(previous?.promise)
				.then(() => this.retryConfirmations(scope, generation))
				.catch(() => {})
				.finally(() => {
					if (this.confirmationRetries.get(scope.key) === retry)
					{
						this.confirmationRetries.delete(scope.key);
					}
				});
			this.confirmationRetries.set(scope.key, retry);

			return retry.promise;
		}

		async retryConfirmations(scope, generation)
		{
			if (!this.isExecutionCurrent(scope, generation))
			{
				return;
			}
			const snapshot = await this.useJournal(() => this.journal.read(scope));
			if (snapshot.status === 'unavailable' || !this.isExecutionCurrent(scope, generation))
			{
				return;
			}
			const knownShows = this.knownShows(scope);
			const ids = new Set([
				...Object.values(snapshot.records)
					.filter((record) => record.state === 'shown' && record.serverConfirmed !== true)
					.map((record) => record.absenceId),
				...knownShows,
			]);
			for (const absenceId of ids)
			{
				if (!this.isExecutionCurrent(scope, generation))
				{
					return;
				}
				if (snapshot.records[absenceId]?.serverConfirmed === true)
				{
					knownShows.delete(absenceId);
					continue;
				}
				if (knownShows.has(absenceId) && snapshot.records[absenceId]?.state !== 'shown')
				{
					await this.useJournal(() => this.journal.markShown(scope, absenceId));
					if (!this.isExecutionCurrent(scope, generation))
					{
						return;
					}
				}
				await this.confirmKnownShow(scope, generation, absenceId);
			}
		}

		confirmKnownShow(scope, generation, absenceId)
		{
			if (!this.isExecutionCurrent(scope, generation))
			{
				return Promise.resolve();
			}
			const key = `${scope.key}:${absenceId}`;
			const previous = this.confirmationsInFlight.get(key);
			if (previous)
			{
				return previous.generation === generation
					? previous.promise
					: previous.promise.then(() => this.confirmKnownShow(scope, generation, absenceId));
			}
			const confirmation = { generation, promise: null };
			confirmation.promise = this.confirmShow(scope, generation, absenceId)
				.catch(() => {})
				.finally(() => {
					this.confirmationsInFlight.delete(key);
				});
			this.confirmationsInFlight.set(key, confirmation);

			return confirmation.promise;
		}

		async confirmShow(scope, generation, absenceId)
		{
			const snapshot = await this.useJournal(() => this.journal.read(scope));
			if (snapshot.status === 'unavailable' || !this.isExecutionCurrent(scope, generation))
			{
				return;
			}
			if (snapshot.records[absenceId]?.serverConfirmed === true)
			{
				this.knownShows(scope).delete(absenceId);

				return;
			}
			let confirmed = false;
			try
			{
				confirmed = await this.claimClient.confirmVacationPopup(absenceId) === true;
			}
			catch
			{
				return;
			}
			if (!confirmed || !this.isExecutionCurrent(scope, generation))
			{
				return;
			}
			const acknowledged = await this.useJournal(() => (
				this.isExecutionCurrent(scope, generation) && this.journal.markConfirmed(scope, absenceId)
			));
			if (acknowledged)
			{
				this.knownShows(scope).delete(absenceId);
			}
		}

		async closeWidget(widget)
		{
			try
			{
				await widget?.close?.();
			}
			catch
			{
				// Closing a stale widget must not prevent a later activation.
			}
		}
	}

	module.exports = { VacationPopupCoordinator };
});
