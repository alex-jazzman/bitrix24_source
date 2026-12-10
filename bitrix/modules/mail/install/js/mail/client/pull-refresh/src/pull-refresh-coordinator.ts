import { Type } from 'main.core';

export type PullRefreshCommand =
	| 'new_message_is_synchronized'
	| 'recovered_message_is_synchronized'
	| 'counters_updated';

export type PullRefreshContext = {
	revision: number,
	mailboxIds: number[],
	folder: string,
	scope: 'physical' | 'aggregate' | 'scheduled',
};

export type PullRefreshEventParams = {
	mailboxId?: number | string,
	dir?: string,
};

export type PullRefreshCoordinatorOptions = {
	isVisible: () => boolean,
	getContext: () => PullRefreshContext,
	syncCountersMailbox: (mailboxId: number) => Promise<void>,
	refreshCounters: (revision: number) => Promise<void>,
	reloadGrid: () => void,
	getSuppressedUntil: () => number,
};

type PendingBatch = {
	mailboxIds: Set<number>,
	directories: Set<string>,
	refreshCounters: boolean,
	reloadGrid: boolean,
};

const REFRESH_WINDOW = 5000;

export class PullRefreshCoordinator
{
	#options: PullRefreshCoordinatorOptions;
	#pendingMailboxIds = new Set<number>();
	#pendingDirectories = new Set<string>();
	#pendingCounters = false;
	#pendingGrid = false;
	#pendingSince: number | null = null;
	#cycleStartedAt: number | null = null;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#busy = false;
	#stage: 'idle' | 'sync' | 'snapshot' = 'idle';
	#inFlightListInvalidation = false;
	#disposed = false;

	constructor(options: PullRefreshCoordinatorOptions)
	{
		this.#options = options;
	}

	enqueue(command: PullRefreshCommand, params: PullRefreshEventParams): void
	{
		if (this.#disposed)
		{
			return;
		}

		const mailboxId = this.#getAvailableMailboxId(params.mailboxId);
		if (mailboxId === null)
		{
			return;
		}

		if (command === 'new_message_is_synchronized' || command === 'recovered_message_is_synchronized')
		{
			this.#pendingMailboxIds.add(mailboxId);
			this.#pendingCounters = true;
			if (Type.isString(params.dir))
			{
				this.#pendingDirectories.add(params.dir);
			}
		}
		else if (command === 'counters_updated')
		{
			if (this.#busy && this.#stage === 'sync')
			{
				return;
			}

			this.#pendingCounters = true;
		}
		else
		{
			return;
		}

		this.#markPending();
	}

	invalidateSyncUi(mailboxId: number): void
	{
		if (this.#disposed || this.#getAvailableMailboxId(mailboxId) === null)
		{
			return;
		}

		this.#pendingCounters = true;
		this.#pendingGrid = true;
		this.#markPending();
	}

	onVisibilityChange(): void
	{
		if (this.#disposed)
		{
			return;
		}

		if (!this.#options.isVisible())
		{
			this.#clearTimer();

			return;
		}

		this.#schedule();
	}

	contextChanged(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#pendingCounters = true;
		this.#pendingGrid ||= this.#hasPendingListInvalidation() || this.#inFlightListInvalidation;
		this.#markPending();
	}

	destroy(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#clearTimer();
		this.#clearPending();
	}

	#markPending(): void
	{
		this.#pendingSince ??= Date.now();
		this.#schedule();
	}

	#schedule(): void
	{
		if (
			this.#disposed
			|| this.#busy
			|| this.#timer !== null
			|| !this.#hasPending()
			|| !this.#options.isVisible()
		)
		{
			return;
		}

		const firstAllowedAt = Math.max(
			(this.#pendingSince ?? Date.now()) + REFRESH_WINDOW,
			(this.#cycleStartedAt ?? -REFRESH_WINDOW) + REFRESH_WINDOW,
			this.#options.getSuppressedUntil(),
		);
		const delay = Math.max(0, firstAllowedAt - Date.now());
		if (delay === 0)
		{
			this.#flush();

			return;
		}

		this.#timer = setTimeout(() => {
			this.#timer = null;
			this.#flush();
		}, delay);
	}

	async #flush(): Promise<void>
	{
		if (this.#disposed || this.#busy || !this.#hasPending() || !this.#options.isVisible())
		{
			return;
		}

		const suppressedUntil = this.#options.getSuppressedUntil();
		if (suppressedUntil > Date.now())
		{
			this.#schedule();

			return;
		}

		const context = this.#options.getContext();
		const batch = this.#detachPending();
		this.#inFlightListInvalidation = this.#hasListInvalidation(batch);
		const availableMailboxIds = new Set(context.mailboxIds);
		batch.mailboxIds = new Set(
			[...batch.mailboxIds].filter((mailboxId) => availableMailboxIds.has(mailboxId)),
		);
		this.#cycleStartedAt = Date.now();
		this.#busy = true;
		this.#stage = 'sync';

		const failedMailboxIds = await this.#syncMailboxes(batch.mailboxIds);

		if (this.#disposed)
		{
			this.#busy = false;
			this.#stage = 'idle';
			this.#inFlightListInvalidation = false;

			return;
		}

		if (!this.#options.isVisible())
		{
			this.#restoreBatch(batch, failedMailboxIds);
			this.#busy = false;
			this.#stage = 'idle';
			this.#inFlightListInvalidation = false;

			return;
		}

		this.#stage = 'snapshot';
		const countersUpdated = await this.#refreshCounters(batch.refreshCounters, context.revision);

		if (this.#disposed)
		{
			this.#busy = false;
			this.#stage = 'idle';
			this.#inFlightListInvalidation = false;

			return;
		}

		if (!this.#options.isVisible())
		{
			this.#restoreAfterCounters(batch, context, failedMailboxIds, countersUpdated);
			this.#busy = false;
			this.#stage = 'idle';
			this.#inFlightListInvalidation = false;

			return;
		}

		const hasNewPending = this.#hasPending();
		if (!countersUpdated)
		{
			this.#pendingCounters = true;
			this.#pendingGrid ||= batch.reloadGrid;
			this.#mergeDirectories(batch.directories);
			this.#pendingSince ??= Date.now();
		}

		if (failedMailboxIds.length > 0)
		{
			this.#preserveFailedMailboxes(failedMailboxIds, batch.directories);
		}

		this.#busy = false;
		this.#stage = 'idle';
		this.#inFlightListInvalidation = false;

		if (
			countersUpdated
			&& !this.#disposed
			&& this.#options.isVisible()
			&& this.#options.getContext().revision === context.revision
			&& this.#shouldReloadGrid(batch, context)
		)
		{
			try
			{
				this.#options.reloadGrid();
			}
			catch
			{
				this.#pendingGrid = true;
				this.#pendingSince ??= Date.now();
			}
		}

		if (hasNewPending)
		{
			this.#schedule();
		}
	}

	async #syncMailboxes(mailboxIds: Set<number>): Promise<number[]>
	{
		const results = await Promise.allSettled(
			[...mailboxIds].map((mailboxId) => {
				return Promise.resolve().then(() => this.#options.syncCountersMailbox(mailboxId));
			}),
		);

		return [...mailboxIds].filter((mailboxId, index) => results[index].status === 'rejected');
	}

	async #refreshCounters(refreshCounters: boolean, revision: number): Promise<boolean>
	{
		if (!refreshCounters)
		{
			return true;
		}

		try
		{
			await this.#options.refreshCounters(revision);

			return true;
		}
		catch
		{
			return false;
		}
	}

	#restoreAfterCounters(
		batch: PendingBatch,
		context: PullRefreshContext,
		failedMailboxIds: number[],
		countersUpdated: boolean,
	): void
	{
		this.#mergeMailboxIds(failedMailboxIds);
		this.#pendingCounters ||= failedMailboxIds.length > 0 || !countersUpdated;
		this.#pendingGrid ||= batch.reloadGrid || this.#shouldReloadGrid(batch, context);
		this.#mergeDirectories(batch.directories);
		this.#pendingSince ??= Date.now();
	}

	#preserveFailedMailboxes(mailboxIds: number[], directories: Set<string>): void
	{
		this.#mergeMailboxIds(mailboxIds);
		this.#pendingCounters = true;
		this.#mergeDirectories(directories);
		this.#pendingSince ??= Date.now();
	}

	#detachPending(): PendingBatch
	{
		const batch = {
			mailboxIds: this.#pendingMailboxIds,
			directories: this.#pendingDirectories,
			refreshCounters: this.#pendingCounters,
			reloadGrid: this.#pendingGrid,
		};

		this.#pendingMailboxIds = new Set();
		this.#pendingDirectories = new Set();
		this.#pendingCounters = false;
		this.#pendingGrid = false;
		this.#pendingSince = null;

		return batch;
	}

	#restoreBatch(batch: PendingBatch, failedMailboxIds: number[]): void
	{
		this.#mergeMailboxIds(failedMailboxIds);
		this.#pendingCounters ||= batch.refreshCounters;
		this.#pendingGrid ||= batch.reloadGrid;
		this.#mergeDirectories(batch.directories);
		this.#pendingSince ??= Date.now();
	}

	#shouldReloadGrid(batch: PendingBatch, context: PullRefreshContext): boolean
	{
		if (batch.reloadGrid)
		{
			return true;
		}

		if (context.scope === 'scheduled')
		{
			return false;
		}

		return context.scope === 'aggregate'
			? this.#hasListInvalidation(batch)
			: batch.directories.has(context.folder)
		;
	}

	#hasListInvalidation(batch: PendingBatch): boolean
	{
		return batch.reloadGrid || batch.mailboxIds.size > 0 || batch.directories.size > 0;
	}

	#hasPendingListInvalidation(): boolean
	{
		return this.#pendingGrid || this.#pendingMailboxIds.size > 0 || this.#pendingDirectories.size > 0;
	}

	#getAvailableMailboxId(mailboxId: number | string | undefined): number | null
	{
		const normalizedMailboxId = Number(mailboxId);
		if (!Number.isInteger(normalizedMailboxId))
		{
			return null;
		}

		return this.#options.getContext().mailboxIds.includes(normalizedMailboxId)
			? normalizedMailboxId
			: null;
	}

	#mergeMailboxIds(mailboxIds: Iterable<number>): void
	{
		for (const mailboxId of mailboxIds)
		{
			this.#pendingMailboxIds.add(mailboxId);
		}
	}

	#mergeDirectories(directories: Iterable<string>): void
	{
		for (const directory of directories)
		{
			this.#pendingDirectories.add(directory);
		}
	}

	#hasPending(): boolean
	{
		return this.#pendingMailboxIds.size > 0
			|| this.#pendingCounters
			|| this.#pendingGrid
			|| this.#pendingDirectories.size > 0;
	}

	#clearPending(): void
	{
		this.#pendingMailboxIds.clear();
		this.#pendingDirectories.clear();
		this.#pendingCounters = false;
		this.#pendingGrid = false;
		this.#pendingSince = null;
	}

	#clearTimer(): void
	{
		if (this.#timer !== null)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}
	}
}
