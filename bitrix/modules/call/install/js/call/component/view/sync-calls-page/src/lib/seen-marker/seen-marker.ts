import { createSeenQueue, type SeenQueue } from './seen-queue';
import { createSeenWatcher, type IntersectionObserverFactory, type SeenWatcher } from './seen-watcher';

export type SeenMarkerOptions = {
	// takes the circle off the rows named and hands back the ones that really changed
	lowerOnScreen: (rowIds: number[]) => number[];
	sendBatch: (rowIds: number[]) => void;
	dwellMs?: number;
	windowMs?: number;
	createObserver?: IntersectionObserverFactory;
};

export type SeenMarker = {
	start: (root: Element) => void;
	observe: (node: Element, rowId: number) => void;
	unobserve: (node: Element) => void;
	destroy: () => void;
};

/**
 * The entry point of the module: "lower it, gather it, send it" is joined here. The store and the port reach it as
 * callbacks, and nothing here imports Vue. Only what really changed is sent on: a row whose sign was already down
 * never reaches the queue.
 *
 * The marker is built before the rows register themselves, and start(root) is called once the root is reachable;
 * observe() before it goes into the buffer of the watcher. After destroy() any call is a mistake of the caller.
 */
export function createSeenMarker(options: SeenMarkerOptions): SeenMarker
{
	const queue: SeenQueue = createSeenQueue({
		windowMs: options.windowMs,
		flush: options.sendBatch,
	});

	const watcher: SeenWatcher = createSeenWatcher({
		dwellMs: options.dwellMs,
		createObserver: options.createObserver,
		onSettled: (rowId: number): void => {
			options.lowerOnScreen([rowId]).forEach((id: number): void => queue.push(id));
		},
	});

	return {
		start(root: Element): void
		{
			watcher.start(root);
		},
		observe(node: Element, rowId: number): void
		{
			watcher.observe(node, rowId);
		},
		unobserve(node: Element): void
		{
			watcher.unobserve(node);
		},
		// The order is obligatory: the counts that have not run out must raise no new identifier, while what has
		// already been gathered has to leave.
		destroy(): void
		{
			watcher.destroy();
			queue.destroy();
		},
	};
}
