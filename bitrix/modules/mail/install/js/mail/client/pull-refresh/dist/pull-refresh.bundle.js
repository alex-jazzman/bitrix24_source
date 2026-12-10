/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
this.BX.Mail.Client = this.BX.Mail.Client || {};
(function (exports, main_core) {
	'use strict';

	const REFRESH_WINDOW = 5000;
	class PullRefreshCoordinator {
		#options;
		#pendingMailboxIds = new Set();
		#pendingDirectories = new Set();
		#pendingCounters = false;
		#pendingGrid = false;
		#pendingSince = null;
		#cycleStartedAt = null;
		#timer = null;
		#busy = false;
		#stage = 'idle';
		#inFlightListInvalidation = false;
		#disposed = false;
		constructor(options) {
			this.#options = options;
		}
		enqueue(command, params) {
			if (this.#disposed) {
				return;
			}
			const mailboxId = this.#getAvailableMailboxId(params.mailboxId);
			if (mailboxId === null) {
				return;
			}
			if (command === 'new_message_is_synchronized' || command === 'recovered_message_is_synchronized') {
				this.#pendingMailboxIds.add(mailboxId);
				this.#pendingCounters = true;
				if (main_core.Type.isString(params.dir)) {
					this.#pendingDirectories.add(params.dir);
				}
			} else if (command === 'counters_updated') {
				if (this.#busy && this.#stage === 'sync') {
					return;
				}
				this.#pendingCounters = true;
			} else {
				return;
			}
			this.#markPending();
		}
		invalidateSyncUi(mailboxId) {
			if (this.#disposed || this.#getAvailableMailboxId(mailboxId) === null) {
				return;
			}
			this.#pendingCounters = true;
			this.#pendingGrid = true;
			this.#markPending();
		}
		onVisibilityChange() {
			if (this.#disposed) {
				return;
			}
			if (!this.#options.isVisible()) {
				this.#clearTimer();
				return;
			}
			this.#schedule();
		}
		contextChanged() {
			if (this.#disposed) {
				return;
			}
			this.#pendingCounters = true;
			this.#pendingGrid ||= this.#hasPendingListInvalidation() || this.#inFlightListInvalidation;
			this.#markPending();
		}
		destroy() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#clearTimer();
			this.#clearPending();
		}
		#markPending() {
			this.#pendingSince ??= Date.now();
			this.#schedule();
		}
		#schedule() {
			if (this.#disposed || this.#busy || this.#timer !== null || !this.#hasPending() || !this.#options.isVisible()) {
				return;
			}
			const firstAllowedAt = Math.max((this.#pendingSince ?? Date.now()) + REFRESH_WINDOW, (this.#cycleStartedAt ?? -REFRESH_WINDOW) + REFRESH_WINDOW, this.#options.getSuppressedUntil());
			const delay = Math.max(0, firstAllowedAt - Date.now());
			if (delay === 0) {
				this.#flush();
				return;
			}
			this.#timer = setTimeout(() => {
				this.#timer = null;
				this.#flush();
			}, delay);
		}
		async #flush() {
			if (this.#disposed || this.#busy || !this.#hasPending() || !this.#options.isVisible()) {
				return;
			}
			const suppressedUntil = this.#options.getSuppressedUntil();
			if (suppressedUntil > Date.now()) {
				this.#schedule();
				return;
			}
			const context = this.#options.getContext();
			const batch = this.#detachPending();
			this.#inFlightListInvalidation = this.#hasListInvalidation(batch);
			const availableMailboxIds = new Set(context.mailboxIds);
			batch.mailboxIds = new Set([...batch.mailboxIds].filter(mailboxId => availableMailboxIds.has(mailboxId)));
			this.#cycleStartedAt = Date.now();
			this.#busy = true;
			this.#stage = 'sync';
			const failedMailboxIds = await this.#syncMailboxes(batch.mailboxIds);
			if (this.#disposed) {
				this.#busy = false;
				this.#stage = 'idle';
				this.#inFlightListInvalidation = false;
				return;
			}
			if (!this.#options.isVisible()) {
				this.#restoreBatch(batch, failedMailboxIds);
				this.#busy = false;
				this.#stage = 'idle';
				this.#inFlightListInvalidation = false;
				return;
			}
			this.#stage = 'snapshot';
			const countersUpdated = await this.#refreshCounters(batch.refreshCounters, context.revision);
			if (this.#disposed) {
				this.#busy = false;
				this.#stage = 'idle';
				this.#inFlightListInvalidation = false;
				return;
			}
			if (!this.#options.isVisible()) {
				this.#restoreAfterCounters(batch, context, failedMailboxIds, countersUpdated);
				this.#busy = false;
				this.#stage = 'idle';
				this.#inFlightListInvalidation = false;
				return;
			}
			const hasNewPending = this.#hasPending();
			if (!countersUpdated) {
				this.#pendingCounters = true;
				this.#pendingGrid ||= batch.reloadGrid;
				this.#mergeDirectories(batch.directories);
				this.#pendingSince ??= Date.now();
			}
			if (failedMailboxIds.length > 0) {
				this.#preserveFailedMailboxes(failedMailboxIds, batch.directories);
			}
			this.#busy = false;
			this.#stage = 'idle';
			this.#inFlightListInvalidation = false;
			if (countersUpdated && !this.#disposed && this.#options.isVisible() && this.#options.getContext().revision === context.revision && this.#shouldReloadGrid(batch, context)) {
				try {
					this.#options.reloadGrid();
				} catch {
					this.#pendingGrid = true;
					this.#pendingSince ??= Date.now();
				}
			}
			if (hasNewPending) {
				this.#schedule();
			}
		}
		async #syncMailboxes(mailboxIds) {
			const results = await Promise.allSettled([...mailboxIds].map(mailboxId => {
				return Promise.resolve().then(() => this.#options.syncCountersMailbox(mailboxId));
			}));
			return [...mailboxIds].filter((mailboxId, index) => results[index].status === 'rejected');
		}
		async #refreshCounters(refreshCounters, revision) {
			if (!refreshCounters) {
				return true;
			}
			try {
				await this.#options.refreshCounters(revision);
				return true;
			} catch {
				return false;
			}
		}
		#restoreAfterCounters(batch, context, failedMailboxIds, countersUpdated) {
			this.#mergeMailboxIds(failedMailboxIds);
			this.#pendingCounters ||= failedMailboxIds.length > 0 || !countersUpdated;
			this.#pendingGrid ||= batch.reloadGrid || this.#shouldReloadGrid(batch, context);
			this.#mergeDirectories(batch.directories);
			this.#pendingSince ??= Date.now();
		}
		#preserveFailedMailboxes(mailboxIds, directories) {
			this.#mergeMailboxIds(mailboxIds);
			this.#pendingCounters = true;
			this.#mergeDirectories(directories);
			this.#pendingSince ??= Date.now();
		}
		#detachPending() {
			const batch = {
				mailboxIds: this.#pendingMailboxIds,
				directories: this.#pendingDirectories,
				refreshCounters: this.#pendingCounters,
				reloadGrid: this.#pendingGrid
			};
			this.#pendingMailboxIds = new Set();
			this.#pendingDirectories = new Set();
			this.#pendingCounters = false;
			this.#pendingGrid = false;
			this.#pendingSince = null;
			return batch;
		}
		#restoreBatch(batch, failedMailboxIds) {
			this.#mergeMailboxIds(failedMailboxIds);
			this.#pendingCounters ||= batch.refreshCounters;
			this.#pendingGrid ||= batch.reloadGrid;
			this.#mergeDirectories(batch.directories);
			this.#pendingSince ??= Date.now();
		}
		#shouldReloadGrid(batch, context) {
			if (batch.reloadGrid) {
				return true;
			}
			if (context.scope === 'scheduled') {
				return false;
			}
			return context.scope === 'aggregate' ? this.#hasListInvalidation(batch) : batch.directories.has(context.folder);
		}
		#hasListInvalidation(batch) {
			return batch.reloadGrid || batch.mailboxIds.size > 0 || batch.directories.size > 0;
		}
		#hasPendingListInvalidation() {
			return this.#pendingGrid || this.#pendingMailboxIds.size > 0 || this.#pendingDirectories.size > 0;
		}
		#getAvailableMailboxId(mailboxId) {
			const normalizedMailboxId = Number(mailboxId);
			if (!Number.isInteger(normalizedMailboxId)) {
				return null;
			}
			return this.#options.getContext().mailboxIds.includes(normalizedMailboxId) ? normalizedMailboxId : null;
		}
		#mergeMailboxIds(mailboxIds) {
			for (const mailboxId of mailboxIds) {
				this.#pendingMailboxIds.add(mailboxId);
			}
		}
		#mergeDirectories(directories) {
			for (const directory of directories) {
				this.#pendingDirectories.add(directory);
			}
		}
		#hasPending() {
			return this.#pendingMailboxIds.size > 0 || this.#pendingCounters || this.#pendingGrid || this.#pendingDirectories.size > 0;
		}
		#clearPending() {
			this.#pendingMailboxIds.clear();
			this.#pendingDirectories.clear();
			this.#pendingCounters = false;
			this.#pendingGrid = false;
			this.#pendingSince = null;
		}
		#clearTimer() {
			if (this.#timer !== null) {
				clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
	}

	exports.PullRefreshCoordinator = PullRefreshCoordinator;

})(this.BX.Mail.Client.PullRefresh = this.BX.Mail.Client.PullRefresh || {}, BX);
//# sourceMappingURL=pull-refresh.bundle.js.map
