const MIN_HEIGHT = 360;
const BOTTOM_GAP = 16;

/** A popup or a slider holds its content in place: the scroll of the page does not move it. */
function isInFixedContainer(element: HTMLElement): boolean
{
	for (let node: HTMLElement | null = element; node && node !== document.body; node = node.parentElement)
	{
		if (getComputedStyle(node).position === 'fixed')
		{
			return true;
		}
	}

	return false;
}

/**
 * Height that takes an element from its place on the page down to the bottom of the window.
 * The offset is taken from the top of the document, so a page scrolled at the moment of
 * measuring gets the same answer as an unscrolled one; in a fixed container the scroll of the
 * page is none of its business.
 */
export function getFillHeight(element: HTMLElement): number
{
	const top = element.getBoundingClientRect().top + (isInFixedContainer(element) ? 0 : window.scrollY);

	return Math.max(MIN_HEIGHT, document.documentElement.clientHeight - top - BOTTOM_GAP);
}
