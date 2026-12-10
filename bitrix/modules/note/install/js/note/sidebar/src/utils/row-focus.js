import { Event, Type } from 'main.core';

// A row moved from the keyboard is rebuilt where it landed - and not once: the request, the local
// patch and the reload of the two branches each throw the element away and draw it anew. Every time
// the focus falls to the body, and the focus monitor of the platform puts it back where it was
// before the move, which is not where the row is now. So the row is taken back for as long as it is
// still being rebuilt, and the first thing the reader does themselves ends that.
const HOLD_MS = 2500;

export function restoreRowFocus(selector: string): void
{
	holdFocus(() => document.querySelector(selector));
}

// What a row of the panel is drawn as, and the control of it the focus lands on: a row of a tree, a row
// of the favorites block, the row of a knowledge base.
const ROW_ITEM = 'li, .favorite-item, .collection-item';
const ROW_FOCUS = [
	':scope > .tree-row .tree-title-link',
	':scope > .favorite-row .favorite-row__title',
	':scope > .collection-row .collection-title-link',
].join(', ');

// A row its transition group takes out of the list stays in the page until the leave is over: a couple of
// frames for a row of the tree, the fade of a row of the favorites block. It is no place for the focus.
const LEAVING = '[class*="-leave-active"]';

function isLeaving(element: Element): boolean
{
	return element.closest(LEAVING) !== null;
}

// The row of the control is out of its list: taken out of the page, or on its way out.
export function isRowGone(element: mixed): boolean
{
	return !(element instanceof HTMLElement) || !element.isConnected || isLeaving(element);
}

export function isFocusLost(): boolean
{
	const active = document.activeElement;

	return !active || active === document.body || !active.isConnected || isLeaving(active);
}

function isOnScreen(element: mixed): boolean
{
	return element instanceof HTMLElement
		&& element.isConnected
		&& !isLeaving(element)
		&& element.getClientRects().length > 0
	;
}

function focusTargetOf(holder: Element | null): HTMLElement | null
{
	return holder?.querySelector(ROW_FOCUS) ?? null;
}

function siblingTarget(item: Element, step: 'nextElementSibling' | 'previousElementSibling'): HTMLElement | null
{
	for (let sibling = item[step]; sibling; sibling = sibling[step])
	{
		const target = sibling.matches(ROW_ITEM) ? focusTargetOf(sibling) : null;
		if (target)
		{
			return target;
		}
	}

	return null;
}

// The row the item is nested in, or the knowledge base it lies at the root of.
function parentHolder(item: Element): Element | null
{
	for (let holder = item.parentElement; holder && holder !== document.body; holder = holder.parentElement)
	{
		if (focusTargetOf(holder))
		{
			return holder;
		}
	}

	return null;
}

function parentTarget(item: Element): HTMLElement | null
{
	return focusTargetOf(parentHolder(item));
}

// The header of the section the row stands in: the last one before it on the page.
function sectionTarget(item: Element): HTMLElement | null
{
	const panel = item.closest('[data-testid="note-sidebar-root"]') ?? document;
	const headers = [...panel.querySelectorAll('.sidebar-section-header')].filter((header) => {
		return Boolean(header.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING);
	});
	const header = headers[headers.length - 1] ?? null;

	return header?.matches('button') ? header : (header?.querySelector('button') ?? null);
}

// What tells a row from the other rows of its list: the article of a row of a tree (the selector finds the
// line of the row), the object of a row of the favorites block (the row itself).
function rowKeyOf(item: Element): string | null
{
	const docId = item.querySelector(':scope > .tree-row[data-doc-id]')?.dataset.docId ?? '';
	if (docId !== '')
	{
		return `.tree-row[data-doc-id="${CSS.escape(docId)}"]`;
	}

	const favoriteKey = item.matches('.favorite-item') ? (item.dataset.favoriteKey ?? '') : '';

	return favoriteKey === '' ? null : `.favorite-item[data-favorite-key="${CSS.escape(favoriteKey)}"]`;
}

// A row of a list, looked for by its key at the time of the focus in what holds the list: a branch read
// anew (an article taken away without its nested ones) draws all of its rows anew.
function foundAgain(target: HTMLElement): HTMLElement | (() => HTMLElement | null)
{
	const item = target.closest(ROW_ITEM);
	const key = item ? rowKeyOf(item) : null;
	if (key === null)
	{
		return target;
	}

	const scope = parentHolder(item) ?? item.closest('[data-testid="note-sidebar-root"]') ?? document.body;

	return () => {
		return [...scope.querySelectorAll(key)]
			.map((one) => focusTargetOf(one.closest(ROW_ITEM)))
			.find((one) => isOnScreen(one)) ?? null
		;
	};
}

// Where the focus may go: a selector, an element, or the way to find a row drawn anew.
type FocusCandidate = string | HTMLElement | (() => HTMLElement | null) | null;

/**
 * Where the focus goes when the row of `trigger` leaves the screen, in order: the next row of its list,
 * the previous one, the row it is nested in, the header of its section. Taken while the row is still
 * there, the rows found again by their keys when the focus is put; branches that are closed are not
 * opened for it.
 */
export function rowFallbacks(trigger: mixed): FocusCandidate[]
{
	const item = trigger instanceof HTMLElement ? trigger.closest(ROW_ITEM) : null;
	if (!item)
	{
		return [];
	}

	return [
		siblingTarget(item, 'nextElementSibling'),
		siblingTarget(item, 'previousElementSibling'),
		parentTarget(item),
		sectionTarget(item),
	]
		.filter((target, index, all) => target !== null && all.indexOf(target) === index)
		.map((target) => foundAgain(target))
	;
}

function elementsOf(candidate: FocusCandidate): Array<mixed>
{
	if (Type.isString(candidate))
	{
		return [...document.querySelectorAll(candidate)];
	}

	return [Type.isFunction(candidate) ? candidate() : candidate];
}

function firstOnScreen(candidates: FocusCandidate[]): HTMLElement | null
{
	for (const candidate of candidates)
	{
		const element = elementsOf(candidate).find((one) => isOnScreen(one));
		if (element)
		{
			return element;
		}
	}

	return null;
}

/**
 * Puts the lost focus on the first of the candidates that is on screen - a selector, an element or a row to
 * be found again - and keeps it there while the rows are rebuilt; a candidate that leaves meanwhile hands
 * it on to the next one.
 * A focus the reader has put somewhere is left alone, unless `force`: the focus was taken from the reader
 * and put back by someone else (the focus trap of a window, the focus monitor of the platform).
 */
export function focusFirstOnScreen(
	candidates: FocusCandidate[],
	{ force = false }: { force?: boolean } = {},
): boolean
{
	if ((!force && !isFocusLost()) || firstOnScreen(candidates) === null)
	{
		return false;
	}

	holdFocus(() => firstOnScreen(candidates));

	return true;
}

// What the reader moves the focus with: a focus moved in the same task is theirs.
const READER_INPUT = ['keydown', 'pointerdown', 'mousedown'];

/**
 * Follows the focus while the row waits for its answer. A row taken out of the page before the answer
 * drops the focus, and the focus monitor of the platform puts it back by its history (where the portal
 * turns that on) - a place the reader did not choose, and one the focus is to be taken from.
 */
export function watchFocusMoves(): { isPutByReader: () => boolean, stop: () => void }
{
	let isReaderTask = false;
	let lastMove: { target: EventTarget, byReader: boolean } | null = null;

	const onInput = () => {
		if (!isReaderTask)
		{
			isReaderTask = true;
			setTimeout(() => {
				isReaderTask = false;
			});
		}
	};

	const onFocusIn = (event: FocusEvent) => {
		lastMove = { target: event.target, byReader: isReaderTask };
	};

	READER_INPUT.forEach((type) => Event.bind(document, type, onInput, true));
	Event.bind(document, 'focusin', onFocusIn, true);

	return {
		isPutByReader: () => lastMove === null || lastMove.byReader || document.activeElement !== lastMove.target,
		stop: () => {
			READER_INPUT.forEach((type) => Event.unbind(document, type, onInput, true));
			Event.unbind(document, 'focusin', onFocusIn, true);
		},
	};
}

function holdFocus(find: () => HTMLElement | null): void
{
	const deadline = performance.now() + HOLD_MS;
	let stopped = false;

	const stop = () => {
		stopped = true;
		Event.unbind(document, 'keydown', stop, true);
		Event.unbind(document, 'pointerdown', stop, true);
	};

	Event.bind(document, 'keydown', stop, true);
	Event.bind(document, 'pointerdown', stop, true);

	const seek = () => {
		if (stopped)
		{
			return;
		}

		const link = find();
		if (link && document.activeElement !== link)
		{
			link.focus();
		}

		if (performance.now() >= deadline)
		{
			stop();

			return;
		}

		requestAnimationFrame(seek);
	};

	seek();
}
