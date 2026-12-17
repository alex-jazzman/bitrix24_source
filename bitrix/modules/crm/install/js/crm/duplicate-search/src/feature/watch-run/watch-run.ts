// Use-case: poll run state (API-02) on a growing interval, for as long as the run is being
// watched. Lives in the extension class (`application/duplicate-search`),
// not in a component: it must survive the result slider opening and closing.
//
// A failed poll is never treated as the run having failed — the run keeps going on the server
// independently of whether responses reach the browser (ADR § 4.3). Three consecutive failures
// only flip `onAvailabilityChange(false)`; polling itself never stops because of errors, only
// because the run reached a final state, `RUN_NOT_FOUND`/`RESTRICTED` came back, or `stop()` was
// called explicitly.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorCode } from '../../const/error';
import { FinalRunStates } from '../../const/run-state';
import { PollingSchedule } from '../../const/polling';
import type { RunStateValue } from '../../const/run-state';
import type { RunSnapshotOrNone } from '../../types';

export type WatchRunCallbacks = {
	onSnapshot: (snapshot: RunSnapshotOrNone) => void,
	onRestricted: (message: string) => void,
	onAvailabilityChange: (isAvailable: boolean) => void,
};

/** The schedule grows with elapsed time since the last reset. */
export function getPollingIntervalMs(elapsedSinceResetMs: number): number
{
	if (elapsedSinceResetMs < PollingSchedule.FastDurationMs)
	{
		return PollingSchedule.FastIntervalMs;
	}

	if (elapsedSinceResetMs < PollingSchedule.MediumDurationMs)
	{
		return PollingSchedule.MediumIntervalMs;
	}

	return PollingSchedule.SlowIntervalMs;
}

export class RunWatcher
{
	readonly #runId: number;

	readonly #callbacks: WatchRunCallbacks;

	readonly #now: () => number;

	#timerId: ReturnType<typeof setTimeout> | null = null;

	#isStopped: boolean = false;

	#isPaused: boolean = false;

	#isAvailable: boolean = true;

	#consecutiveErrors: number = 0;

	#scheduleAnchor: number;

	#lastState: RunStateValue | null = null;

	#lastProcessedItems: number = -1;

	/** Bumped at the start of every request and by `invalidatePending()`; a response is only
	 * applied if its token still matches when it lands. `#inFlightToken` prevents retry/visibility
	 * events from starting a parallel request. Invalidations can still happen repeatedly while a
	 * request is pending, so the token also ensures its stale response schedules exactly one
	 * replacement poll when it finishes. */
	#requestToken: number = 0;

	#inFlightToken: number | null = null;

	constructor(runId: number, callbacks: WatchRunCallbacks, now: () => number = (): number => Date.now())
	{
		this.#runId = runId;
		this.#callbacks = callbacks;
		this.#now = now;
		this.#scheduleAnchor = now();
	}

	/** Polls immediately, then keeps polling on the growing schedule until a final state, an
	 * unrecoverable error, or an explicit `stop()`. */
	start(): void
	{
		void this.#poll();
	}

	stop(): void
	{
		this.#isStopped = true;
		this.#clearTimer();
	}

	/** Manual retry from the "state unavailable" view — polls right away, not on the next tick. */
	retry(): void
	{
		if (this.#isStopped)
		{
			return;
		}

		this.#clearTimer();
		void this.#poll();
	}

	/** The host forwards `document.visibilityState` here; the watcher never touches the DOM itself.
	 * Polling stops while the tab is hidden and resumes with an immediate request when it returns. */
	handleVisibilityChange(isHidden: boolean): void
	{
		if (this.#isStopped)
		{
			return;
		}

		if (isHidden)
		{
			this.#isPaused = true;
			this.#clearTimer();

			return;
		}

		if (!this.#isPaused)
		{
			return;
		}

		this.#isPaused = false;
		void this.#poll();
	}

	#poll = async (): Promise<void> => {
		if (this.#isStopped || this.#isPaused || this.#inFlightToken !== null)
		{
			return;
		}

		this.#clearTimer();

		const token = ++this.#requestToken;
		this.#inFlightToken = token;

		try
		{
			const snapshot = await searchService.getState(this.#runId, null);
			if (token !== this.#requestToken)
			{
				this.#finishStaleRequest(token);

				return;
			}

			this.#inFlightToken = null;
			this.#handleSuccess(snapshot);
		}
		catch (error)
		{
			if (token !== this.#requestToken)
			{
				this.#finishStaleRequest(token);

				return;
			}

			this.#inFlightToken = null;
			this.#handleError(error);
		}
	};

	#finishStaleRequest(token: number): void
	{
		if (this.#inFlightToken === token)
		{
			this.#inFlightToken = null;
		}

		if (!this.#isStopped && !this.#isPaused)
		{
			this.#scheduleNext();
		}
	}

	/** Invalidates whichever request is currently in flight: its response, when it lands, is
	 * discarded instead of applied. For a channel other than polling that just updated the run (a
	 * stop response, a pull event) — a response issued *before* that channel's update can still
	 * arrive *after* it and would otherwise drag the displayed state back A no-op when nothing is
	 * in flight. */
	invalidatePending(): void
	{
		this.#requestToken += 1;
	}

	#handleSuccess(snapshot: RunSnapshotOrNone): void
	{
		if (this.#isStopped)
		{
			return;
		}

		this.#consecutiveErrors = 0;
		this.#setAvailable(true);

		if (snapshot.runId === null)
		{
			this.stop();
			this.#callbacks.onSnapshot(snapshot);

			return;
		}

		const hasMoved = snapshot.state !== this.#lastState || snapshot.processedItems !== this.#lastProcessedItems;
		if (hasMoved)
		{
			this.#scheduleAnchor = this.#now();
		}

		this.#lastState = snapshot.state;
		this.#lastProcessedItems = snapshot.processedItems;

		this.#callbacks.onSnapshot(snapshot);

		if (FinalRunStates.includes(snapshot.state))
		{
			this.stop();

			return;
		}

		this.#scheduleNext();
	}

	#handleError(error: unknown): void
	{
		if (this.#isStopped)
		{
			return;
		}

		if (error instanceof SearchServiceError)
		{
			if (error.code === ErrorCode.RunNotFound)
			{
				this.stop();
				this.#callbacks.onSnapshot({ runId: null });

				return;
			}

			if (error.code === ErrorCode.Restricted)
			{
				this.stop();
				this.#callbacks.onRestricted(error.message);

				return;
			}
		}

		this.#consecutiveErrors += 1;
		if (this.#consecutiveErrors >= PollingSchedule.MaxConsecutiveErrors)
		{
			this.#setAvailable(false);
		}

		this.#scheduleNext();
	}

	#setAvailable(isAvailable: boolean): void
	{
		if (this.#isAvailable === isAvailable)
		{
			return;
		}

		this.#isAvailable = isAvailable;
		this.#callbacks.onAvailabilityChange(isAvailable);
	}

	#scheduleNext(): void
	{
		if (this.#isStopped || this.#isPaused)
		{
			return;
		}

		const elapsed = this.#now() - this.#scheduleAnchor;
		this.#timerId = setTimeout(this.#poll, getPollingIntervalMs(elapsed));
	}

	#clearTimer(): void
	{
		if (this.#timerId !== null)
		{
			clearTimeout(this.#timerId);
			this.#timerId = null;
		}
	}
}
