// Room around a card for its focus ring: ring width, ring offset and a selected card's thicker border.
const FOCUS_RING_ROOM = 6;

/**
 * Scrolls a horizontal ui.ears carousel so that the focused card and its focus ring are not hidden
 * by the edges of the carousel or by its ears. Does nothing when the carousel does not scroll.
 */
export function revealCarouselItem(container: HTMLElement, item: HTMLElement): void
{
	const viewWidth = container.clientWidth;
	const maxScroll = container.scrollWidth - viewWidth;
	if (maxScroll <= 0)
	{
		return;
	}

	const containerRect = container.getBoundingClientRect();
	const itemRect = item.getBoundingClientRect();
	const left = itemRect.left - containerRect.left - container.clientLeft;
	const right = left + itemRect.width;

	const ear = container.parentElement?.querySelector(':scope > .ui-ear');
	let inset = FOCUS_RING_ROOM + (ear ? ear.offsetWidth : 0);
	if (itemRect.width + 2 * inset > viewWidth)
	{
		inset = FOCUS_RING_ROOM;
	}

	let target = container.scrollLeft;
	if (left < inset)
	{
		target += left - inset;
	}
	else if (right > viewWidth - inset)
	{
		target += right - viewWidth + inset;
	}
	target = Math.min(Math.max(Math.round(target), 0), maxScroll);

	if (target !== container.scrollLeft)
	{
		container.scrollTo({ left: target });
	}
}
