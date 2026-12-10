/* eslint-disable */
type LoadGraphClientConfig = {
	source: string;
	isDemo: boolean;
	intervalMs: number;
};

type ControllerParams = {
	wrapper: HTMLElement;
	scene: HTMLElement;
	source: LoadSource;
	config: LoadGraphClientConfig;
	environment: ControllerEnvironment;
};

interface LoadSource {
	requestWindow(count: number): void;
	subscribe(listener: (event: LoadEvent) => void): () => void;
	pause(): void;
	resume(): void;
	destroy(): void;
}

type LoadEvent = {
	type: 'snapshot';
	snapshot: LoadSnapshot;
} | {
	type: 'progress';
	start: number;
	value: number | null;
} | {
	type: 'close';
	point: LoadPoint;
	nextOpenStart: number;
} | {
	type: 'revise';
	points: LoadPoint[];
};

type LoadSnapshot = {
	intervalMs: number;
	closed: LoadPoint[];
	open: LoadPoint | null;
	isDemo: boolean;
};

type LoadPoint = {
	start: number;
	value: number | null;
	absolute?: number | null;
};

type ControllerEnvironment = VisibilityGateEnvironment & {
	window: EventTarget & Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame' | 'devicePixelRatio'>;
	now(): number;
	ResizeObserver: typeof ResizeObserver | undefined;
};

type VisibilityGateEnvironment = {
	document: Document;
	IntersectionObserver: typeof IntersectionObserver | undefined;
	matchMedia: ((query: string) => MediaQueryList) | undefined;
};

type SeriesView = {
	intervalMs: number;
	isDemo: boolean;
	closed: ReadonlyArray<LoadPoint>;
	open: LoadPoint | null;
	stats: ReturnType<typeof BX.Bizproc.Ai.Agents.LoadGraph.computeStats>;
	openSma: number | null;
	isEmpty: boolean;
	skippedShifts: number;
};

type StatsOptions = {
	smaWindow?: number;
	bandWindow?: number;
	bandK?: number;
};

type SeriesStats = {
	sma: Array<number | null>;
	low: Array<number | null>;
	high: Array<number | null>;
};

type DemoLoadSourceOptions = {
	intervalMs?: number;
	seed?: number;
	clock?: DemoLoadSourceClock;
};

type DemoLoadSourceClock = {
	now(): number;
	setTimeout(fn: () => void, ms: number): number;
	clearTimeout(id: number): void;
};

type LoadSeriesModelOptions = {
	capacity: number;
	revisionDepth?: number;
};

type ApplyResult = 'none' | 'progress' | 'shift' | 'reset';

declare namespace BX.Bizproc.Ai.Agents.LoadGraph {
	function mount(wrapper: HTMLElement | null, config: LoadGraphClientConfig): LoadGraphController | null;

	/**
	 * Runs the graph: source events go to the model, the model is painted on canvas.
	 * Animation frames run only while the visibility gate is active and something moves.
	 */
	class LoadGraphController {
		constructor(params: ControllerParams);
		start(): void;
		destroy(): void;
		getFrameCount(): number;
		getView(): SeriesView;
	}

	/**
	 * Causal statistics: point k depends only on points 0..k, nulls are gaps.
	 * Band is rolling mean ± k·σ (σ is at least 1), which approximates p10–p90.
	 */
	function computeStats(values: ReadonlyArray<number | null>, options?: StatsOptions): SeriesStats;

	function getInstance(wrapper: HTMLElement | null): LoadGraphController | null;

	/**
	 * Plausible load generator behind the LoadSource contract.
	 * Generator time runs only while the source is started and not paused.
	 * A wall-clock gap longer than two intervals (sleep without a pause, clock change) is not caught up:
	 * the excess is frozen as if the source had been paused.
	 */
	class DemoLoadSource implements LoadSource {
		constructor(options?: DemoLoadSourceOptions);
		requestWindow(count: number): void;
		subscribe(listener: (event: LoadEvent) => void): () => void;
		pause(): void;
		resume(): void;
		destroy(): void;
	}

	/**
	 * Keeps the series of intervals shown by the graph. Pure state: no DOM and no time.
	 * Closed intervals change only on snapshot and close; statistics are recomputed only then.
	 * History is kept for the widest capacity seen so far, the view shows only the current one:
	 * a header that narrows and widens again gets back its old bars without asking the source.
	 */
	class LoadSeriesModel {
		constructor(options: LoadSeriesModelOptions);
		setCapacity(capacity: number): void;
		apply(event: LoadEvent): ApplyResult;
		getView(): SeriesView;
	}
}
