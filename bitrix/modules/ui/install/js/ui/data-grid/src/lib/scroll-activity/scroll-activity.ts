import { Event } from 'main.core';

// How long the page has to rest after a wheel or a scroll before it counts as still, ms.
const SCROLL_IDLE_DELAY = 150;

let lastScrollAt = -Infinity;
let isWatching = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
const idleCallbacks: Set<() => void> = new Set();

const markScroll = (): void => {
	lastScrollAt = performance.now();
};

const watch = (): void => {
	if (!isWatching)
	{
		isWatching = true;
		Event.bind(document, 'wheel', markScroll, { capture: true, passive: true });
		Event.bind(document, 'scroll', markScroll, { capture: true, passive: true });
	}
};

// One timer for all the callbacks, started only while there are some: a scroll event itself
// does nothing but keep its time.
const checkIdle = (): void => {
	idleTimer = null;
	const rest = SCROLL_IDLE_DELAY - (performance.now() - lastScrollAt);
	if (rest > 0)
	{
		idleTimer = setTimeout(checkIdle, rest);

		return;
	}

	const callbacks = [...idleCallbacks];
	idleCallbacks.clear();
	callbacks.forEach((callback: () => void): void => callback());
};

/**
 * Whether the page or a frame in it is being scrolled right now. The rows passing under a resting
 * cursor do not take the hover while it runs: each of them would render its tools on the main
 * thread in the very frames the scroll needs it. Nothing is restyled for it, only the time of the
 * last scroll is kept.
 */
export function isScrolling(): boolean
{
	watch();

	return performance.now() - lastScrollAt < SCROLL_IDLE_DELAY;
}

/** Runs the callback once the scroll has rested, one call however many times it was asked for. */
export function afterScroll(callback: () => void): void
{
	watch();
	idleCallbacks.add(callback);
	idleTimer ??= setTimeout(checkIdle, SCROLL_IDLE_DELAY);
}
