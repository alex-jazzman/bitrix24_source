import { Type } from 'main.core';

import { type LoadEvent, type LoadPoint, type LoadSnapshot } from '../types';
import { normalizePoint, normalizeValue } from './normalize';
import { computeStats, openSma, DEFAULT_BAND_WINDOW, type SeriesStats } from './stats';

const DEFAULT_REVISION_DEPTH = 3;

export type ApplyResult = 'none' | 'progress' | 'shift' | 'reset';

export type SeriesView = {
	intervalMs: number;
	isDemo: boolean;
	closed: ReadonlyArray<LoadPoint>;
	open: LoadPoint | null;
	stats: ReturnType<typeof computeStats>;
	openSma: number | null;
	isEmpty: boolean;
	skippedShifts: number;
};

export type LoadSeriesModelOptions = {
	capacity: number;
	revisionDepth?: number;
};

const EMPTY_STATS: SeriesStats = Object.freeze({ sma: [], low: [], high: [] });

function normalizePoints(raw: unknown): LoadPoint[]
{
	if (!Type.isArray(raw))
	{
		return [];
	}

	return raw.map((item) => normalizePoint(item)).filter((item): item is LoadPoint => item !== null);
}

/**
 * Keeps the series of intervals shown by the graph. Pure state: no DOM and no time.
 * Closed intervals change only on snapshot and close; statistics are recomputed only then.
 * History is kept for the widest capacity seen so far, the view shows only the current one:
 * a header that narrows and widens again gets back its old bars without asking the source.
 */
export class LoadSeriesModel
{
	#capacity: number = 0;
	#retainedCapacity: number = 0;
	#revisionDepth: number;
	#initialized: boolean = false;
	#intervalMs: number = 0;
	#isDemo: boolean = false;
	#closed: LoadPoint[] = [];
	#open: LoadPoint | null = null;
	#pendingRevisions: Map<number, LoadPoint> = new Map();
	#stats: SeriesStats = EMPTY_STATS;
	#historyStats: SeriesStats = EMPTY_STATS;
	#skippedShifts: number = 0;
	#closedView: ReadonlyArray<LoadPoint> = Object.freeze([]);
	#view: SeriesView | null = null;

	constructor(options: LoadSeriesModelOptions)
	{
		this.setCapacity(options.capacity);
		this.#revisionDepth = Math.max(0, Math.floor(options.revisionDepth ?? DEFAULT_REVISION_DEPTH));
	}

	setCapacity(capacity: number): void
	{
		const normalized = Number.isFinite(capacity) ? Math.max(0, Math.floor(capacity)) : 0;
		if (normalized === this.#capacity)
		{
			return;
		}

		this.#capacity = normalized;
		this.#retainedCapacity = Math.max(this.#retainedCapacity, normalized);
		this.#commitView();
	}

	apply(event: LoadEvent): ApplyResult
	{
		if (!Type.isPlainObject(event))
		{
			return 'none';
		}

		if (event.type === 'snapshot')
		{
			return this.#applySnapshot(event.snapshot);
		}

		if (!this.#initialized)
		{
			return 'none';
		}

		switch (event.type)
		{
			case 'progress':
				return this.#applyProgress(event.start, event.value);
			case 'close':
				return this.#applyClose(event.point, event.nextOpenStart);
			case 'revise':
				return this.#applyRevise(event.points);
			default:
				return 'none';
		}
	}

	getView(): SeriesView
	{
		if (this.#view === null)
		{
			const values = this.#closedView.map((item) => item.value);
			const openValue = this.#open?.value ?? null;

			this.#view = Object.freeze({
				intervalMs: this.#intervalMs,
				isDemo: this.#isDemo,
				closed: this.#closedView,
				open: this.#open === null ? null : Object.freeze({ ...this.#open }),
				stats: this.#stats,
				openSma: openSma(values, openValue),
				isEmpty: openValue === null && values.every((value) => value === null),
				skippedShifts: this.#skippedShifts,
			});
		}

		return this.#view;
	}

	#applySnapshot(snapshot: LoadSnapshot): ApplyResult
	{
		if (!Type.isPlainObject(snapshot) || !Number.isFinite(snapshot.intervalMs) || snapshot.intervalMs <= 0)
		{
			return 'none';
		}

		const byStart: Map<number, LoadPoint> = new Map();
		normalizePoints(snapshot.closed).forEach((item) => byStart.set(item.start, item));

		this.#initialized = true;
		this.#intervalMs = snapshot.intervalMs;
		this.#isDemo = snapshot.isDemo === true;
		this.#closed = [...byStart.values()].sort((a, b) => a.start - b.start);
		this.#pendingRevisions.clear();
		this.#skippedShifts = 0;

		const open = normalizePoint(snapshot.open);
		this.#open = open !== null && open.start > this.#lastClosedStart() ? open : null;

		this.#commitClosed();

		return 'reset';
	}

	#applyProgress(start: number, value: number | null): ApplyResult
	{
		if (this.#open === null || start !== this.#open.start)
		{
			return 'none';
		}

		this.#open = { ...this.#open, value: normalizeValue(value) };
		this.#view = null;

		return 'progress';
	}

	#applyClose(rawPoint: unknown, nextOpenStart: number): ApplyResult
	{
		const point = normalizePoint(rawPoint);
		const lastClosedStart = this.#lastClosedStart();
		if (point === null || point.start <= lastClosedStart)
		{
			return 'none';
		}

		this.#skippedShifts = this.#insertGaps(point.start);
		this.#closed.push(point);
		this.#applyPendingRevisions();

		this.#open = Number.isFinite(nextOpenStart) && nextOpenStart > point.start
			? { start: nextOpenStart, value: null }
			: null;

		this.#commitClosed();

		return 'shift';
	}

	#applyRevise(rawPoints: unknown): ApplyResult
	{
		const recent = this.#revisionDepth > 0 ? this.#closed.slice(-this.#revisionDepth) : [];
		const recentStarts = new Set(recent.map((item) => item.start));

		normalizePoints(rawPoints).forEach((item) => {
			if (recentStarts.has(item.start))
			{
				this.#pendingRevisions.set(item.start, item);
			}
		});

		return 'none';
	}

	#insertGaps(closeStart: number): number
	{
		const expectedStart = this.#open?.start ?? this.#lastClosedStart() + this.#intervalMs;
		if (!Number.isFinite(expectedStart) || closeStart <= expectedStart)
		{
			return 0;
		}

		const missing = Math.ceil((closeStart - expectedStart) / this.#intervalMs);
		const inserted = Math.min(missing, this.#retainedLength());
		const firstStart = expectedStart + (missing - inserted) * this.#intervalMs;
		for (let index = 0; index < inserted; index++)
		{
			this.#closed.push({ start: firstStart + index * this.#intervalMs, value: null });
		}

		return missing;
	}

	#applyPendingRevisions(): void
	{
		if (this.#pendingRevisions.size === 0)
		{
			return;
		}

		this.#closed = this.#closed.map((item) => this.#pendingRevisions.get(item.start) ?? item);
		this.#pendingRevisions.clear();
	}

	#commitClosed(): void
	{
		const overflow = this.#closed.length - this.#retainedLength();
		if (overflow > 0)
		{
			this.#closed = this.#closed.slice(overflow);
		}

		this.#historyStats = computeStats(this.#closed.map((item) => item.value));
		this.#commitView();
	}

	// Cuts the shown tail out of the kept history; statistics are sliced, not recomputed.
	#commitView(): void
	{
		const from = Math.max(0, this.#closed.length - this.#visibleLength());
		this.#stats = from === 0 ? this.#historyStats : {
			sma: this.#historyStats.sma.slice(from),
			low: this.#historyStats.low.slice(from),
			high: this.#historyStats.high.slice(from),
		};
		this.#closedView = Object.freeze(this.#closed.slice(from).map((item) => Object.freeze({ ...item })));
		this.#view = null;
	}

	#lastClosedStart(): number
	{
		return this.#closed.length > 0 ? this.#closed[this.#closed.length - 1].start : -Infinity;
	}

	#visibleLength(): number
	{
		return this.#capacity + DEFAULT_BAND_WINDOW;
	}

	#retainedLength(): number
	{
		return this.#retainedCapacity + DEFAULT_BAND_WINDOW;
	}
}
