import { Type } from 'main.core';

import { getHtmlFrameStore } from './html-frame-store';

type FrameTarget = { documentId: number, fileId: number };
type FrameRequester = { request: (documentId: number, fileId: number) => void };

// About a screen of margin above and below the view: the frame is asked for before its block scrolls in.
export const HTML_FRAME_ROOT_MARGIN = '100% 0px';

const SCROLLING = new Set(['auto', 'scroll', 'overlay']);
const EDITOR_CONTENT = '.ProseMirror';

/**
 * The element the block scrolls in: the nearest ancestor that scrolls vertically, or null where the document
 * itself does (the phone, the public page). The margin of an observer stretches its root only - a block clipped
 * by a scrolling ancestor of an implicit root counts as out of view however close it is.
 *
 * The search starts past the content of the editor: a wrapper that scrolls sideways there (that of a table)
 * computes its vertical overflow as auto too, yet grows with its content - taken for the root, it would make every
 * block in it near, however far down the article the table is. Past the content the overflow alone decides, not
 * whether the article is long yet: one that grows later (a section unfolded) keeps the root it was watched in.
 */
export function findScrollRoot(element: Element): ?Element
{
	const start = element.parentElement?.closest(EDITOR_CONTENT) ?? element;
	for (let node = start.parentElement; node; node = node.parentElement)
	{
		if (node === document.body || node === document.documentElement)
		{
			return null;
		}

		if (SCROLLING.has(getComputedStyle(node).overflowY))
		{
			return node;
		}
	}

	return null;
}

// Null where the browser has no IntersectionObserver: the blocks are then asked for at once.
export function createFrameObserver(
	callback: (entries: IntersectionObserverEntry[]) => void,
	Observer: mixed = globalThis.IntersectionObserver,
	root: ?Element = null,
): ?IntersectionObserver
{
	if (!Type.isFunction(Observer))
	{
		return null;
	}

	return new Observer(callback, { root, rootMargin: HTML_FRAME_ROOT_MARGIN });
}

/**
 * Asks for the frame of an HTML block only once the block comes near the view: a long article with dozens of
 * HTML files would otherwise make a mirror of each on the first open. One observer for all blocks of an
 * editor; a block is asked for once and then no longer watched.
 */
export class HtmlFrameViewport
{
	#store: FrameRequester;
	#createObserver: (callback: Function, root: ?Element) => ?IntersectionObserver;
	#findRoot: (element: Element) => ?Element;
	// One per scroller the blocks are in - as a rule the one of the editor; null stands for the view. Let go with
	// its last block, so a scroller taken out of the article is not held.
	#observers: Map<?Element, { observer: ?IntersectionObserver, count: number }> = new Map();
	#targets: Map<Element, FrameTarget & { root: ?Element }> = new Map();
	#pending: Map<Element, number> = new Map();

	constructor({
		store = getHtmlFrameStore(),
		createObserver = (callback, root) => createFrameObserver(callback, undefined, root),
		findRoot = findScrollRoot,
	}: {
		store?: FrameRequester,
		createObserver?: (callback: Function, root: ?Element) => ?IntersectionObserver,
		findRoot?: (element: Element) => ?Element,
	} = {})
	{
		this.#store = store;
		this.#createObserver = createObserver;
		this.#findRoot = findRoot;
	}

	/**
	 * Watches the block of one file; without IntersectionObserver the frame is asked for at once.
	 *
	 * @returns Stops watching - for a block unmounted before it came near the view.
	 */
	observe(element: Element, documentId: number, fileId: number): () => void
	{
		if (!(element instanceof Element))
		{
			this.#store.request(documentId, fileId);

			return () => {};
		}

		this.#forget(element);
		// A node view is drawn before the editor puts it in the page: its scroller is known a frame later.
		if (!element.isConnected && Type.isFunction(globalThis.requestAnimationFrame))
		{
			this.#pending.set(element, requestAnimationFrame(() => {
				this.#pending.delete(element);
				this.#watch(element, documentId, fileId);
			}));

			return () => this.#forget(element);
		}

		this.#watch(element, documentId, fileId);

		return () => this.#forget(element);
	}

	destroy(): void
	{
		this.#pending.forEach((frame) => cancelAnimationFrame(frame));
		this.#pending.clear();
		this.#observers.forEach(({ observer }) => observer?.disconnect());
		this.#observers.clear();
		this.#targets.clear();
	}

	#watch(element: Element, documentId: number, fileId: number): void
	{
		const root = element.isConnected ? this.#findRoot(element) : null;
		if (!this.#observers.has(root))
		{
			this.#observers.set(root, {
				observer: this.#createObserver((entries) => this.#onIntersect(entries), root),
				count: 0,
			});
		}

		const entry = this.#observers.get(root);
		if (!entry.observer)
		{
			this.#observers.delete(root);
			this.#store.request(documentId, fileId);

			return;
		}

		entry.count++;
		this.#targets.set(element, { documentId, fileId, root });
		entry.observer.observe(element);
	}

	#onIntersect(entries: IntersectionObserverEntry[]): void
	{
		for (const entry of entries)
		{
			const target = entry.isIntersecting ? this.#targets.get(entry.target) : null;
			if (target)
			{
				this.#forget(entry.target);
				this.#store.request(target.documentId, target.fileId);
			}
		}
	}

	#forget(element: Element): void
	{
		if (this.#pending.has(element))
		{
			cancelAnimationFrame(this.#pending.get(element));
			this.#pending.delete(element);
		}

		const target = this.#targets.get(element);
		if (!target)
		{
			return;
		}

		this.#targets.delete(element);
		const entry = this.#observers.get(target.root);
		entry.observer.unobserve(element);
		entry.count--;
		if (entry.count === 0)
		{
			entry.observer.disconnect();
			this.#observers.delete(target.root);
		}
	}
}
