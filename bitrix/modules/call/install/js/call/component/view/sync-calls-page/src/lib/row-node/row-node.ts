// The mark a row of the list is found by. The row writes it on its item, and the spec of the page reads
// it there together with the place of the row: the shape is spelled out once, so a rename cannot part
// the writer from its readers.
const ROW_TEST_ID_PREFIX = 'call-sync-calls-row-';

// The root both columns stand in. It bounds the search: two pages on one document each draw a list of
// their own, and a search over the whole document would hand the focus to a row of a stranger.
const LAYOUT_TEST_ID = 'call-sync-calls-layout';

// The scrolling area of the list: the stop of the list that stays in the document while rows come and go
// with the window.
const LIST_AREA_TEST_ID = 'call-sync-calls-list';

// The button of the row is the first child of the item. The stack of participants is a button of the
// item as well, but never the first child.
const ROW_BUTTON_SELECTOR = ':scope > button:first-child';

export function rowTestId(rowId: number): string
{
	return `${ROW_TEST_ID_PREFIX}${rowId}`;
}

export function rowButtonOf(item: Element | null): HTMLButtonElement | null
{
	return item?.querySelector<HTMLButtonElement>(ROW_BUTTON_SELECTOR) ?? null;
}

// Null when the row is not in the window of the list -- scrolled away, filtered out, not drawn yet --
// and when the node stands in no page of ours at all.
export function findRowButton(node: Element, rowId: number): HTMLButtonElement | null
{
	const item = layoutOf(node)?.querySelector(`[data-testid="${rowTestId(rowId)}"]`) ?? null;

	return rowButtonOf(item);
}

// Null when the node stands in no page of ours, or the list has not been drawn yet.
export function findListArea(node: Element): HTMLElement | null
{
	return layoutOf(node)?.querySelector<HTMLElement>(`[data-testid="${LIST_AREA_TEST_ID}"]`) ?? null;
}

function layoutOf(node: Element): Element | null
{
	return node.closest(`[data-testid="${LAYOUT_TEST_ID}"]`);
}
