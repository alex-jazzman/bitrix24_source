import 'main.polyfill.intersectionobserver';

/**
 * How long a row has to stand in the visible area, whole and without a break, before it counts as looked at.
 * The rule belongs to the product.
 */
export const SEEN_DWELL_MS = 3000;

/**
 * The share of a row that has to be inside the root: the circle sits at the foot of the column of the right edge,
 * so a row shown by halves may have shown no circle. The ratio is read off the entry and never off isIntersecting:
 * the flag is true for a row touching the root by a single pixel, whatever the threshold.
 */
const FULL_VISIBILITY = 1;

export type IntersectionObserverFactory = (
	callback: IntersectionObserverCallback,
	options: IntersectionObserverInit,
) => IntersectionObserver;

export type SeenWatcherOptions = {
	dwellMs?: number;
	onSettled: (rowId: number) => void;
	// the unit suite hands a double in
	createObserver?: IntersectionObserverFactory;
};

export type SeenWatcher = {
	// called once, when the root of the observation becomes reachable
	start: (root: Element) => void;
	observe: (node: Element, rowId: number) => void;
	unobserve: (node: Element) => void;
	destroy: () => void;
};

type DwellTimers = {
	// starts the dwell of a row from zero, whatever was counted before
	restart: (rowId: number) => void;
	cancel: (rowId: number) => void;
	cancelAll: () => void;
};

// A row leaving the visible area drops its count whole, and coming back starts it from zero.
function createDwellTimers(dwellMs: number, onSettled: (rowId: number) => void): DwellTimers
{
	const timers: Map<number, ReturnType<typeof setTimeout>> = new Map();

	function cancel(rowId: number): void
	{
		const timer = timers.get(rowId);

		if (timer === undefined)
		{
			return;
		}

		clearTimeout(timer);
		timers.delete(rowId);
	}

	return {
		restart(rowId: number): void
		{
			cancel(rowId);

			timers.set(rowId, setTimeout((): void => {
				timers.delete(rowId);
				onSettled(rowId);
			}, dwellMs));
		},
		cancel,
		cancelAll(): void
		{
			timers.forEach((timer: ReturnType<typeof setTimeout>): void => clearTimeout(timer));
			timers.clear();
		},
	};
}

function defaultObserverFactory(
	callback: IntersectionObserverCallback,
	options: IntersectionObserverInit,
): IntersectionObserver
{
	return new IntersectionObserver(callback, options);
}

/**
 * The counter of the dwell over an observation of the intersection.
 *
 * The root arrives later than the first rows: the rows register themselves from hooks of their own, and those run
 * before the hook of the parent that holds the scrolling area. Until the root is there the nodes wait in a buffer.
 *
 * A tab going into the background puts every count down: its timers are throttled and give no accuracy to trust.
 * Coming back, every watched node is taken off the observation and put back on it -- the intersection has not
 * changed while the tab was away, so the observation would make no callback of its own, and its first callback
 * after the return answers the state of each node. No geometry is measured here.
 */
export function createSeenWatcher(options: SeenWatcherOptions): SeenWatcher
{
	const createObserver = options.createObserver ?? defaultObserverFactory;
	const timers = createDwellTimers(options.dwellMs ?? SEEN_DWELL_MS, options.onSettled);

	let observer: IntersectionObserver | null = null;

	const ids: WeakMap<Element, number> = new WeakMap();
	// what stands under observation right now
	const watched: Set<Element> = new Set();
	// nodes handed in before the root was reachable
	let buffered: Element[] = [];

	function handleEntries(entries: IntersectionObserverEntry[]): void
	{
		entries.forEach((entry: IntersectionObserverEntry): void => {
			const rowId = ids.get(entry.target);

			if (rowId === undefined)
			{
				return;
			}

			if (entry.intersectionRatio < FULL_VISIBILITY)
			{
				timers.cancel(rowId);

				return;
			}

			timers.restart(rowId);
		});
	}

	function handleVisibilityChange(): void
	{
		if (document.hidden)
		{
			timers.cancelAll();

			return;
		}

		const current = observer;

		if (current === null)
		{
			return;
		}

		watched.forEach((node: Element): void => {
			current.unobserve(node);
			current.observe(node);
		});
	}

	return {
		start(root: Element): void
		{
			observer = createObserver(
				(entries: IntersectionObserverEntry[]): void => handleEntries(entries),
				{ root, threshold: FULL_VISIBILITY },
			);

			// Event.bind of main.core is out of reach: the view layer is built with skip_core.
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			document.addEventListener('visibilitychange', handleVisibilityChange);

			const pending = buffered;

			buffered = [];
			pending.forEach((node: Element): void => observer?.observe(node));
		},
		observe(node: Element, rowId: number): void
		{
			ids.set(node, rowId);
			watched.add(node);

			if (observer === null)
			{
				buffered.push(node);

				return;
			}

			observer.observe(node);
		},
		unobserve(node: Element): void
		{
			const rowId = ids.get(node);

			if (rowId !== undefined)
			{
				timers.cancel(rowId);
			}

			watched.delete(node);
			buffered = buffered.filter((item: Element): boolean => item !== node);
			observer?.unobserve(node);
		},
		destroy(): void
		{
			observer?.disconnect();
			observer = null;

			timers.cancelAll();
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			watched.clear();
			buffered = [];
		},
	};
}
