import { Event } from 'main.core';

export type RootPanGuard = {
	stop: () => void,
};

const SCROLLABLE = new Set(['auto', 'scroll']);

function canScroll(element: HTMLElement, delta: number): boolean
{
	if (delta > 0)
	{
		return element.scrollTop > 0;
	}

	return element.scrollTop + element.clientHeight < element.scrollHeight - 1;
}

// The nearest box of the touch that scrolls vertically on its own, the page itself left out. A fixed box
// does not move with the boxes it lies in, so a drag on it never scrolls them: the search ends at it.
function findScroller(target: EventTarget | null): HTMLElement | null
{
	let element = target instanceof Element ? target : (target instanceof Node ? target.parentElement : null);
	while (element && element !== document.body && element !== document.documentElement)
	{
		const style = getComputedStyle(element);
		if (
			element instanceof HTMLElement
			&& SCROLLABLE.has(style.overflowY)
			&& element.scrollHeight > element.clientHeight
		)
		{
			return element;
		}

		if (style.position === 'fixed')
		{
			return null;
		}
		element = element.parentElement;
	}

	return null;
}

/**
 * Gives the page back the run iOS panned it by, as the article scrolled up comes to its top. A tap low in the text
 * pans the page to show the caret above the keyboard, by as much as the caret was under it, and the article
 * scrolled to its top would leave its head under the header of the app: no drag moves the page. Only a scroll up:
 * the article scrolled down to the caret keeps the pan that shows it.
 */
function createPanReturn(): () => void
{
	const lastTops: WeakMap<Element, number> = new WeakMap();

	const handleScroll = (event: Event): void => {
		const box = event.target;
		const page = document.scrollingElement;
		if (!(box instanceof HTMLElement) || !page || box === page)
		{
			return;
		}

		const top = box.scrollTop;
		const before = lastTops.get(box);
		lastTops.set(box, top);
		if (before !== undefined && top < before && top < page.scrollTop)
		{
			page.scrollTop = top;
		}
	};

	Event.bind(document, 'scroll', handleScroll, { passive: true, capture: true });

	return () => Event.unbind(document, 'scroll', handleScroll, { passive: true, capture: true });
}

/**
 * Keeps a vertical drag from panning the page inside the app. The article scrolls in a box of its own there and the
 * page itself never does, but with the keyboard up the web view of iOS keeps a run of its height under the page to
 * drag it by: a drag on the edit panel, on an article too short to scroll or past the end of the scroll of one would
 * move the whole page. A drag that a box inside the page scrolls is left to it, and so is every sideways one: the
 * ribbon and the tables scroll that way. Two fingers are a drag as well: the page cannot be zoomed in the app.
 */
export function createRootPanGuard(): RootPanGuard
{
	let lastX = 0;
	let lastY = 0;
	let axis = '';
	// The box of the drag is found once: the target of a touch stays the same until it ends.
	let scroller: HTMLElement | null | undefined;

	const handleStart = (event: TouchEvent): void => {
		const touch = event.touches[0];
		lastX = touch?.clientX ?? 0;
		lastY = touch?.clientY ?? 0;
		axis = '';
		scroller = undefined;
	};

	const handleMove = (event: TouchEvent): void => {
		const touch = event.touches[0];
		if (!touch || !event.cancelable)
		{
			return;
		}

		const deltaX = touch.clientX - lastX;
		const deltaY = touch.clientY - lastY;
		lastX = touch.clientX;
		lastY = touch.clientY;
		if (!axis && (deltaX !== 0 || deltaY !== 0))
		{
			axis = Math.abs(deltaX) > Math.abs(deltaY) ? 'x' : 'y';
		}

		if (axis !== 'y' || deltaY === 0)
		{
			return;
		}

		if (scroller === undefined)
		{
			scroller = findScroller(event.target);
		}

		if (!scroller || !canScroll(scroller, deltaY))
		{
			event.preventDefault();
		}
	};

	Event.bind(document, 'touchstart', handleStart, { passive: true, capture: true });
	Event.bind(document, 'touchmove', handleMove, { passive: false, capture: true });
	const stopPanReturn = createPanReturn();

	return {
		stop(): void
		{
			stopPanReturn();
			Event.unbind(document, 'touchstart', handleStart, { passive: true, capture: true });
			Event.unbind(document, 'touchmove', handleMove, { passive: false, capture: true });
		},
	};
}
