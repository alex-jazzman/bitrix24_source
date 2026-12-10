import { Event } from 'main.core';
import { resolveShellRowBottom } from './shell-header-row';

export type ReservedTop = {
	containerTop: number,
	reservedTop: number,
};

export type WatchManualScrollOptions = {
	ignoreWithin?: HTMLElement | null,
};

export function findScrollContainer(el: HTMLElement): HTMLElement | null
{
	let parent = el.parentElement;
	while (parent)
	{
		const style = getComputedStyle(parent);
		const overflowY = style.overflowY;
		// Don't gate on current overflow: a short document hasn't overflowed
		// yet, but it may grow later. The scrollable ancestor is defined
		// by its overflow style, not by whether it happens to overflow now.
		if (overflowY === 'auto' || overflowY === 'scroll')
		{
			// On mobile the height chain is `height:auto` and the page scrolls the native
			// viewport, yet <body> still computes overflow-y:auto (mobile.css's overflow-x:hidden
			// coerces overflow-y to auto). Such a match isn't a real inner scrollport -
			// body.scrollTo() is a no-op - so treat it as "use the window" (return null; the
			// caller falls back to the viewport scroller).
			if (parent === document.body || parent === document.documentElement)
			{
				return null;
			}

			return parent;
		}
		parent = parent.parentElement;
	}

	return null;
}

export function computeReservedTop(scroller: HTMLElement): ReservedTop
{
	const containerRect = scroller.getBoundingClientRect();

	const stickyBar = scroller.querySelector('.note-page-document-actions');
	const stickyOffset = stickyBar instanceof HTMLElement
		? stickyBar.getBoundingClientRect().height
		: 0;

	const pageHeader = document.querySelector('.note-page-header');
	const headerOverlayOffset = pageHeader instanceof HTMLElement
		&& getComputedStyle(pageHeader).position === 'fixed'
		? pageHeader.getBoundingClientRect().height
		: 0;

	return {
		containerTop: containerRect.top,
		reservedTop: Math.max(containerRect.top + stickyOffset, headerOverlayOffset, resolveShellRowBottom()),
	};
}

// Input events tell the user's own scrolling apart from programmatic scrolls and from the scroll
// anchoring browsers apply by themselves. `ignoreWithin` lets a control that scrolls the page on
// purpose (its keys, its clicks) stay out of the count.
export function watchManualScroll(
	scroller: HTMLElement,
	onManual: () => void,
	options: WatchManualScrollOptions = {},
): () => void
{
	let active = true;

	const dispose = (): void => {
		if (!active)
		{
			return;
		}
		active = false;
		Event.unbind(scroller, 'wheel', handleSignal);
		Event.unbind(scroller, 'touchstart', handleSignal);
		Event.unbind(scroller, 'pointerdown', handleSignal);
		Event.unbind(document, 'keydown', handleSignal);
	};

	const handleSignal = (event: UIEvent): void => {
		const ignoreWithin = options.ignoreWithin ?? null;
		if (ignoreWithin && event.target instanceof Node && ignoreWithin.contains(event.target))
		{
			return;
		}

		dispose();
		onManual();
	};

	Event.bind(scroller, 'wheel', handleSignal, { passive: true });
	Event.bind(scroller, 'touchstart', handleSignal, { passive: true });
	Event.bind(scroller, 'pointerdown', handleSignal, { passive: true });
	Event.bind(document, 'keydown', handleSignal, { passive: true });

	return dispose;
}
