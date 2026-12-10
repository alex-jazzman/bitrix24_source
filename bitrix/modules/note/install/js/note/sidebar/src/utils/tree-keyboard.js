// Arrow keys walk the rows of a sidebar tree. The focus moves between the title links and no tabindex is
// written: a roving tabindex would take the titles of all other rows out of the Tab order.

const ROW = '[role="treeitem"]';
const FOCUS = '[data-tree-focus]';
const TOGGLE = '[data-tree-toggle]';

function rowsOf(tree: HTMLElement): Array<HTMLElement>
{
	return [...tree.querySelectorAll(ROW)].filter((row) => row.querySelector(FOCUS) !== null);
}

function levelOf(row: HTMLElement): number
{
	const level = Number.parseInt(row.getAttribute('aria-level') ?? '', 10);

	return Number.isInteger(level) ? level : 1;
}

function expandedOf(row: HTMLElement): boolean | null
{
	const expanded = row.getAttribute('aria-expanded');

	return expanded === null ? null : expanded === 'true';
}

// The area that really scrolls: a section of the web layout scrolls by itself, the phone layout scrolls the
// whole panel and leaves the section as tall as its list.
function scrollerOf(tree: HTMLElement): ?HTMLElement
{
	for (let node = tree.parentElement; node; node = node.parentElement)
	{
		const overflow = getComputedStyle(node).overflowY;
		if ((overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay')
			&& node.scrollHeight > node.clientHeight)
		{
			return node;
		}
	}

	return tree.closest('.tree-scroll') ?? tree.parentElement;
}

// Only the vertical position is adjusted: the browser's own scrolling on focus would also move the tree sideways.
function revealRow(tree: HTMLElement, row: HTMLElement): void
{
	const scroller = scrollerOf(tree);
	if (!scroller)
	{
		return;
	}

	const box = row.getBoundingClientRect();
	const view = scroller.getBoundingClientRect();
	if (box.top < view.top)
	{
		scroller.scrollTop -= view.top - box.top;
	}
	else if (box.bottom > view.bottom)
	{
		scroller.scrollTop += Math.min(box.bottom - view.bottom, box.top - view.top);
	}
}

function focusRow(tree: HTMLElement, row: ?HTMLElement): void
{
	const target = row?.querySelector(FOCUS);
	if (!target)
	{
		return;
	}

	target.focus({ preventScroll: true });
	revealRow(tree, row);
}

function parentRow(rows: Array<HTMLElement>, index: number): ?HTMLElement
{
	const level = levelOf(rows[index]);
	for (let position = index - 1; position >= 0; position--)
	{
		if (levelOf(rows[position]) === level - 1)
		{
			return rows[position];
		}
	}

	return null;
}

function expandOrEnter(tree: HTMLElement, rows: Array<HTMLElement>, index: number): void
{
	const row = rows[index];
	const expanded = expandedOf(row);
	if (expanded === false)
	{
		row.querySelector(TOGGLE)?.click();

		return;
	}

	const next = rows[index + 1] ?? null;
	if (expanded === true && next && levelOf(next) === levelOf(row) + 1)
	{
		focusRow(tree, next);
	}
}

function collapseOrLeave(tree: HTMLElement, rows: Array<HTMLElement>, index: number): void
{
	const row = rows[index];
	if (expandedOf(row) === true)
	{
		row.querySelector(TOGGLE)?.click();

		return;
	}

	focusRow(tree, parentRow(rows, index));
}

export function moveTreeFocus(tree: HTMLElement, event: KeyboardEvent): boolean
{
	if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey)
	{
		return false;
	}

	const target = event.target;
	if (!(target instanceof HTMLElement) || !target.matches(FOCUS) || !tree.contains(target))
	{
		return false;
	}

	const rows = rowsOf(tree);
	const index = rows.findIndex((row) => row.contains(target));
	if (index === -1)
	{
		return false;
	}

	switch (event.key)
	{
		case 'ArrowDown':
			focusRow(tree, rows[index + 1]);

			return true;
		case 'ArrowUp':
			focusRow(tree, rows[index - 1]);

			return true;
		case 'ArrowRight':
			expandOrEnter(tree, rows, index);

			return true;
		case 'ArrowLeft':
			collapseOrLeave(tree, rows, index);

			return true;
		case 'Home':
			focusRow(tree, rows[0]);

			return true;
		case 'End':
			focusRow(tree, rows[rows.length - 1]);

			return true;
		default:
			return false;
	}
}
