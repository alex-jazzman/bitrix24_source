// The area of the panel a drag scrolls at its edge. A drag that never leaves the favorites block scrolls the list
// of the block wherever the pointer is: past its bottom edge lie the knowledge bases, which it cannot drop on.
// Any other drag scrolls the area under the pointer, and past the edge of every area - over "Archive", say - the
// knowledge bases tree it is heading out of.
export function resolveDragScrollArea(
	root: HTMLElement,
	{ blockBound, under }: { blockBound: boolean, under: Element | null },
): HTMLElement | null
{
	if (blockBound)
	{
		const list = root.querySelector('.tree-scroll--favorites');

		return list instanceof HTMLElement ? list : null;
	}

	const area = under instanceof Element ? under.closest('.tree-scroll') : null;
	if (area instanceof HTMLElement && root.contains(area))
	{
		return area;
	}

	const collections = root.querySelector('.tree-scroll--collections');

	return collections instanceof HTMLElement ? collections : null;
}
