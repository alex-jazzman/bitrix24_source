import { type ViewerChange, type ViewerState } from '../model/viewer-state';

export type PauseReason = 'space' | 'hold' | 'hidden' | 'share';

const INTERVAL_MS = 7000;

export class MetricTimer
{
	#state: ViewerState;
	#unsubscribe: () => void;
	#timeout: ReturnType<typeof setTimeout> | null = null;
	#startedAt: number | null = null;
	#remaining = 0;
	#pauseReasons = new Set<PauseReason>();
	#generation = 0;
	#destroyed = false;

	constructor(state: ViewerState)
	{
		this.#state = state;
		this.#unsubscribe = state.subscribe((change) => this.#handleChange(change));
		this.#reset();
	}

	get remainingMs(): number
	{
		if (this.#startedAt === null)
		{
			return this.#remaining;
		}

		return Math.max(0, Math.min(INTERVAL_MS, this.#remaining - (performance.now() - this.#startedAt)));
	}

	get progress(): number
	{
		return this.#state.currentScreen?.kind === 'metric' ? 1 - this.remainingMs / INTERVAL_MS : 0;
	}

	get isPaused(): boolean
	{
		return this.#pauseReasons.size > 0;
	}

	pause(reason: PauseReason): void
	{
		if (this.#destroyed || this.#pauseReasons.has(reason))
		{
			return;
		}

		this.#remaining = this.remainingMs;
		this.#cancel();
		this.#pauseReasons.add(reason);
	}

	resume(reason: PauseReason): void
	{
		if (this.#destroyed || !this.#pauseReasons.delete(reason) || this.isPaused)
		{
			return;
		}

		this.#schedule();
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#cancel();
		this.#remaining = 0;
		this.#pauseReasons.clear();
		this.#unsubscribe();
	}

	#handleChange(change: ViewerChange): void
	{
		if (change.kind === 'open' || change.kind === 'close')
		{
			this.#pauseReasons.clear();
		}
		else if (change.kind === 'move' && change.reason === 'manual')
		{
			this.#pauseReasons.delete('space');
		}

		this.#reset();
	}

	#reset(): void
	{
		this.#cancel();
		this.#remaining = this.#state.currentScreen?.kind === 'metric' ? INTERVAL_MS : 0;
		this.#schedule();
	}

	#cancel(): void
	{
		this.#generation++;
		if (this.#timeout !== null)
		{
			clearTimeout(this.#timeout);
			this.#timeout = null;
		}

		this.#startedAt = null;
	}

	#schedule(): void
	{
		if (this.#destroyed || this.isPaused || this.#state.currentScreen?.kind !== 'metric')
		{
			return;
		}

		const generation = this.#generation;
		this.#startedAt = performance.now();
		this.#timeout = setTimeout(() => {
			if (this.#destroyed || generation !== this.#generation)
			{
				return;
			}

			this.#timeout = null;
			this.#startedAt = null;
			this.#remaining = 0;
			this.#state.move('next', 'auto');
		}, this.#remaining);
	}
}
