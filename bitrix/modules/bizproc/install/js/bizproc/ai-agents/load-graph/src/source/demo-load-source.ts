import { type LoadEvent, type LoadPoint, type LoadSource } from '../types';
import { LoadProcess } from './load-process';
import { createRng, gauss, type Rng } from './random';

export type DemoLoadSourceClock = {
	now(): number;
	setTimeout(fn: () => void, ms: number): number;
	clearTimeout(id: number): void;
};

export type DemoLoadSourceOptions = {
	intervalMs?: number;
	seed?: number;
	clock?: DemoLoadSourceClock;
};

type Listener = (event: LoadEvent) => void;

type OpenInterval = {
	start: number;
	target: number;
	sum: number;
	count: number;
	mean: number | null;
};

const DEFAULT_INTERVAL_MS = 2500;
const WARMUP_STEPS = 80;
const FIRST_SAMPLE_DELAY_MS = 100;
const SAMPLE_MIN_DELAY_MS = 350;
const SAMPLE_DELAY_SPREAD_MS = 300;
const SAMPLE_NOISE = 3.2;
const SAMPLE_SEED_OFFSET = 9;
const BACKFILL_SEED_SALT = 0x5BD1E995;
const MAX_CATCH_UP_INTERVALS = 2;

const systemClock: DemoLoadSourceClock = {
	now: (): number => Date.now(),
	setTimeout: (fn: () => void, ms: number): number => window.setTimeout(fn, ms),
	clearTimeout: (id: number): void => window.clearTimeout(id),
};

/**
 * Plausible load generator behind the LoadSource contract.
 * Generator time runs only while the source is started and not paused.
 * A wall-clock gap longer than two intervals (sleep without a pause, clock change) is not caught up:
 * the excess is frozen as if the source had been paused.
 */
export class DemoLoadSource implements LoadSource
{
	readonly #intervalMs: number;
	readonly #clock: DemoLoadSourceClock;
	readonly #seed: number;
	readonly #process: LoadProcess;
	readonly #sampleRng: Rng;
	readonly #listeners: Set<Listener> = new Set();

	#history: LoadPoint[] = [];
	#historyLimit: number = 0;
	#backfillRound: number = 0;
	#open: OpenInterval | null = null;
	#nextSampleAt: number = 0;
	#virtualTime: number;
	#wallTime: number = 0;
	#timerId: number | null = null;
	#started: boolean = false;
	#paused: boolean = false;
	#destroyed: boolean = false;

	constructor(options: DemoLoadSourceOptions = {})
	{
		const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
		this.#intervalMs = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : DEFAULT_INTERVAL_MS;
		this.#clock = options.clock ?? systemClock;
		this.#virtualTime = this.#clock.now();
		this.#seed = (options.seed ?? this.#virtualTime) >>> 0;
		this.#process = new LoadProcess(this.#seed);
		this.#sampleRng = createRng((this.#seed + SAMPLE_SEED_OFFSET) >>> 0);
	}

	requestWindow(count: number): void
	{
		if (this.#destroyed)
		{
			return;
		}

		const size = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
		let open = this.#open;
		if (open === null)
		{
			open = this.#initialize(size);
		}
		else if (size > this.#history.length)
		{
			this.#backfill(open, size - this.#history.length);
		}

		this.#historyLimit = Math.max(this.#historyLimit, size);

		this.#emit({
			type: 'snapshot',
			snapshot: {
				intervalMs: this.#intervalMs,
				closed: size > 0 ? this.#history.slice(-size).map((point) => ({ ...point })) : [],
				open: { start: open.start, value: open.mean ?? open.target },
				isDemo: true,
			},
		});

		if (!this.#started)
		{
			this.#started = true;
			this.#activate();
		}
	}

	subscribe(listener: (event: LoadEvent) => void): () => void
	{
		if (this.#destroyed)
		{
			return (): void => {};
		}

		this.#listeners.add(listener);

		return (): void => {
			this.#listeners.delete(listener);
		};
	}

	pause(): void
	{
		if (this.#destroyed || this.#paused)
		{
			return;
		}

		this.#syncTime();
		this.#paused = true;
		this.#clearTimer();
	}

	resume(): void
	{
		if (this.#destroyed || !this.#paused)
		{
			return;
		}

		this.#paused = false;
		this.#activate();
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#clearTimer();
		this.#listeners.clear();
		this.#history = [];
		this.#open = null;
	}

	#initialize(size: number): OpenInterval
	{
		for (let i = 0; i < WARMUP_STEPS; i++)
		{
			this.#process.step();
		}

		const openStart = Math.floor(this.#virtualTime / this.#intervalMs) * this.#intervalMs;
		for (let i = 0; i < size; i++)
		{
			this.#history.push({
				start: openStart - (size - i) * this.#intervalMs,
				value: this.#process.step(),
			});
		}

		this.#nextSampleAt = this.#virtualTime + FIRST_SAMPLE_DELAY_MS;

		return this.#openInterval(openStart);
	}

	/**
	 * Prepends older intervals: the forward path of a stationary process started at the oldest value,
	 * read backwards, is a plausible past that joins the visible history without a jump.
	 */
	#backfill(open: OpenInterval, count: number): void
	{
		const oldest = this.#history[0] ?? { start: open.start, value: open.target };
		this.#backfillRound++;
		const seed = (this.#seed ^ BACKFILL_SEED_SALT) + this.#backfillRound;
		const process = new LoadProcess(seed >>> 0, { start: oldest.value ?? undefined });

		const older: LoadPoint[] = [];
		for (let i = 1; i <= count; i++)
		{
			older.push({ start: oldest.start - i * this.#intervalMs, value: process.step() });
		}

		this.#history = [...older.reverse(), ...this.#history];
	}

	#openInterval(start: number): OpenInterval
	{
		this.#open = { start, target: this.#process.step(), sum: 0, count: 0, mean: null };

		return this.#open;
	}

	#isActive(): boolean
	{
		return this.#started && !this.#paused && !this.#destroyed;
	}

	#activate(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		this.#wallTime = this.#clock.now();
		this.#schedule();
	}

	#syncTime(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		const now = this.#clock.now();
		const elapsed = Math.max(0, now - this.#wallTime);
		this.#virtualTime += Math.min(elapsed, MAX_CATCH_UP_INTERVALS * this.#intervalMs);
		this.#wallTime = now;
	}

	#schedule(): void
	{
		this.#clearTimer();
		const open = this.#open;
		if (!this.#isActive() || open === null)
		{
			return;
		}

		const dueAt = Math.min(this.#nextSampleAt, this.#closeAt(open));
		// Whole milliseconds: a fractional delay may fire short of dueAt and reschedule itself without progress.
		this.#timerId = this.#clock.setTimeout(() => {
			this.#timerId = null;
			this.#tick();
		}, Math.max(0, Math.ceil(dueAt - this.#virtualTime)));
	}

	#tick(): void
	{
		this.#syncTime();
		let open = this.#open;
		while (this.#isActive() && open !== null)
		{
			const closeAt = this.#closeAt(open);
			if (Math.min(this.#nextSampleAt, closeAt) > this.#virtualTime)
			{
				break;
			}

			if (this.#nextSampleAt < closeAt)
			{
				this.#sample(this.#nextSampleAt);
			}
			else
			{
				this.#close(open, closeAt);
			}

			open = this.#open;
		}

		this.#schedule();
	}

	#closeAt(open: OpenInterval): number
	{
		return open.start + this.#intervalMs;
	}

	#sample(at: number): void
	{
		const open = this.#open;
		if (open === null)
		{
			return;
		}

		open.sum += open.target + gauss(this.#sampleRng) * SAMPLE_NOISE;
		open.count++;
		open.mean = open.sum / open.count;
		this.#nextSampleAt = at + SAMPLE_MIN_DELAY_MS + this.#sampleRng() * SAMPLE_DELAY_SPREAD_MS;

		this.#emit({ type: 'progress', start: open.start, value: open.mean });
	}

	#close(open: OpenInterval, at: number): void
	{
		const point: LoadPoint = { start: open.start, value: open.mean ?? open.target };
		this.#history.push(point);
		if (this.#history.length > this.#historyLimit)
		{
			this.#history.splice(0, this.#history.length - this.#historyLimit);
		}

		this.#openInterval(at);
		this.#nextSampleAt = at + FIRST_SAMPLE_DELAY_MS;

		this.#emit({ type: 'close', point: { ...point }, nextOpenStart: at });
	}

	#clearTimer(): void
	{
		if (this.#timerId !== null)
		{
			this.#clock.clearTimeout(this.#timerId);
			this.#timerId = null;
		}
	}

	#emit(event: LoadEvent): void
	{
		for (const listener of this.#listeners)
		{
			listener(event);
		}
	}
}
