import { Event } from 'main.core';
import { isMobileApp } from '../../utils/open-link';

// The frame is the carrier everywhere it works: its document renders <foreignObject>, so the engine
// keeps its own HTML labels and the diagram gets the geometry it was laid out for. The app's webview is
// the one exception - it never loads a document from srcdoc, the load event does not arrive there under
// any sandbox or CSP, so the diagram is delivered as an image instead. Both the engine configuration
// and the carrier read this single answer: an image drawn from HTML labels is a set of empty plates.
export function usesFrameDelivery(): boolean
{
	return !isMobileApp();
}

// Worn by whichever carrier the diagram arrived in, so the viewport and its stylesheet never have to
// know which one that was.
export const DIAGRAM_MEDIA_CLASS = 'note-editor-diagram-media';

export const DIAGRAM_IMAGE_CLASS = 'note-editor-diagram-image';

let visibilityObserver = null;
// Iterable, not weak: drawing ahead of visibility has to find every block that is still waiting.
const visibilityWaiters: Map<Element, Function> = new Map();
// Promises of the draws under way: visibility callbacks that returned one, and tracked deferred redraws.
const drawsInProgress: Set<Promise<void>> = new Set();
// Forced drawing sessions with the filter of each. A session with a signal lasts until the signal aborts.
const forcedSessions: Map<Object, (element: Element) => boolean> = new Map();

/**
 * Counts the draw as one in progress until it settles, whichever way it settles.
 */
export function trackDiagramDraw(draw: Promise<mixed>): void
{
	const tracked = Promise.resolve(draw).then(() => {}, () => {});
	drawsInProgress.add(tracked);
	void tracked.then(() => drawsInProgress.delete(tracked));
}

function startDraw(callback: Function): void
{
	const draw = callback();
	if (draw instanceof Promise)
	{
		trackDiagramDraw(draw);
	}
}

function isForcedToDraw(element: Element): boolean
{
	return [...forcedSessions.values()].some((isDrawable: Function) => isDrawable(element));
}

// One shared observer for every diagram block in the document.
function getVisibilityObserver(): ?Object
{
	if (visibilityObserver === null && typeof IntersectionObserver === 'function')
	{
		visibilityObserver = new IntersectionObserver((entries: Array<Object>) => {
			entries.forEach((entry: Object) => {
				if (!entry.isIntersecting)
				{
					return;
				}

				const waiter = visibilityWaiters.get(entry.target);
				visibilityWaiters.delete(entry.target);
				visibilityObserver.unobserve(entry.target);
				if (waiter)
				{
					startDraw(waiter);
				}
			});
		}, { rootMargin: '300px' });
	}

	return visibilityObserver;
}

/**
 * Calls back once the element is on screen (or close to it), and returns a cancel function.
 *
 * A document can hold many diagrams, and drawing the ones nobody has scrolled to yet costs the same
 * blocking layout as the visible ones. The callback also lands after the current frame, which is
 * what keeps a mode switch from waiting on any rendering at all. A callback may return the promise of
 * its draw: drawPendingDiagrams waits for it.
 */
export function whenVisible(element: HTMLElement, callback: Function): Function
{
	if (isForcedToDraw(element))
	{
		let isCancelled = false;
		trackDiagramDraw(new Promise((resolve: Function) => {
			queueMicrotask(() => resolve(isCancelled ? null : callback()));
		}));

		return () => {
			isCancelled = true;
		};
	}

	const observer = getVisibilityObserver();
	if (!observer)
	{
		// No observer support: keep the ordering guarantee (never render inside the caller's frame)
		// and just draw everything.
		const timer = setTimeout(() => startDraw(callback), 0);

		return () => clearTimeout(timer);
	}

	visibilityWaiters.set(element, callback);
	observer.observe(element);

	return () => {
		visibilityWaiters.delete(element);
		observer.unobserve(element);
	};
}

function openForcedSession(signal: ?AbortSignal, isDrawable: (element: Element) => boolean): () => void
{
	if (!signal)
	{
		const session = {};
		forcedSessions.set(session, isDrawable);

		return () => forcedSessions.delete(session);
	}

	if (!forcedSessions.has(signal))
	{
		Event.bind(signal, 'abort', () => forcedSessions.delete(signal), { once: true });
	}

	// A later call of the same session brings its own filter: a section may have been expanded since.
	forcedSessions.set(signal, isDrawable);

	return () => {};
}

/**
 * Draws the diagrams still waiting for visibility, and resolves once no draw is in progress.
 *
 * Printing needs the diagrams the reader has not scrolled to. Waiting blocks the filter accepts are drawn
 * now; the rest keep waiting for visibility, and another call checks them again. While the session lasts
 * (until the signal aborts, or until the call resolves without a signal) a block that starts waiting is
 * drawn at once if the filter accepts it. An abort stops forcing and resolves at once: draws already
 * started finish in the background, as they do on scroll. Never rejects.
 */
export async function drawPendingDiagrams(
	options: { signal?: AbortSignal, isDrawable?: (element: Element) => boolean } = {},
): Promise<void>
{
	const { signal = null, isDrawable = () => true } = options;
	if (signal?.aborted)
	{
		return;
	}

	const closeSession = openForcedSession(signal, isDrawable);
	let onAbort = () => {};
	const aborted = new Promise((resolve: Function) => {
		onAbort = resolve;
		if (signal)
		{
			Event.bind(signal, 'abort', onAbort, { once: true });
		}
	});

	try
	{
		[...visibilityWaiters].forEach(([element, callback]: [Element, Function]) => {
			if (!isDrawable(element))
			{
				return;
			}

			visibilityWaiters.delete(element);
			visibilityObserver?.unobserve(element);
			startDraw(callback);
		});

		while (drawsInProgress.size > 0 && !signal?.aborted)
		{
			// eslint-disable-next-line no-await-in-loop
			await Promise.race([Promise.all(drawsInProgress), aborted]);
		}
	}
	finally
	{
		if (signal)
		{
			Event.unbind(signal, 'abort', onAbort);
		}

		closeSession();
	}
}
