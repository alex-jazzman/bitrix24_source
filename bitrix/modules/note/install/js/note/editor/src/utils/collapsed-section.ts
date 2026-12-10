export const COLLAPSED_BLOCK_SELECTOR = '.note-heading-collapsed-block';

export function isInCollapsedSection(element: Element): boolean
{
	return element.closest(COLLAPSED_BLOCK_SELECTOR) !== null;
}
