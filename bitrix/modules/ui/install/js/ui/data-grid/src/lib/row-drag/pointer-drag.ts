import { Dom, Event } from 'main.core';

import { drawDropLine, getSeenBox, type LinePlace } from './drop-line';

import './row-drag.css';

/** A press on the grip moves this far before it turns into a drag: a click stays a click. */
const DRAG_THRESHOLD = 4;

/** A pointer this close to the top or the bottom of the scrolled area scrolls it, as wide as a scroll ear. */
const EDGE_ZONE = 40;

/** The cells of a header of a group this far from its row: they stick while the row has gone up. */
const STUCK_THRESHOLD = 1;

const DRAGGING_CLASS = '--row-dragging';
const DENIED_CLASS = '--row-drop-denied';

export type EdgeScroller = {
	start(container: HTMLElement, direction: 'up' | 'down'): void,
	stop(): void,
};

/**
 * The part of an entry of the body under the pointer: above it, under it or, in a tree, the middle of the row to
 * put the row into; `x` is the pointer on the screen, which picks the level of a place in a tree.
 */
export type RowTarget = {
	entryIndex: number,
	zone: 'before' | 'after' | 'inside',
	x: number,
};

export type RowBox = {
	index: number,
	top: number,
	height: number,
	/** The header of a group stuck at the top over the rows of its group, which scroll under it. */
	isStuck?: boolean,
};

/** The part of the scroller where rows show; a header of a group stuck at its top lies over the first of them. */
export type RowArea = {
	top: number,
	bottom: number,
	isTopCovered?: boolean,
};

export type RowPointerDragOptions = {
	grip: HTMLElement,
	/** The row taken: the ghost shows the text of its first cell. */
	row: HTMLElement,
	/** The text of the ghost instead of the first cell of the row, as the count of a block of rows. */
	label?: string,
	/** The body of the table: its rendered rows are the places to drop at. */
	body: HTMLElement,
	/** The grid: the line and the ghost are drawn over it. */
	root: HTMLElement,
	/** The block that scrolls the rows up and down: the frame of the grid or the page. */
	scroller: HTMLElement,
	edgeScroll: EdgeScroller,
	/** The middle of a row means into it: a tree that lets a row change its parent. */
	hasInside: boolean,
	/** The line of the place to drop at for the part under the pointer, null where the row may not go. */
	resolve: (target: RowTarget | null) => LinePlace | null,
	onStart: () => void,
	/** The release over the grid: the part under the pointer, null where the row may not go. */
	onDrop: (target: RowTarget | null) => void,
	/** Escape, a release outside the grid, a lost pointer or a window left. */
	onCancel: () => void,
};

/**
 * The place under the pointer among the rendered rows: the upper or the lower half of a row, or its thirds
 * when the middle one means into it. A pointer past the rows takes the nearest of them. A header of a group stuck
 * at the top is seen over the rows under it and takes the pointer from them; the headers stuck before it lie
 * hidden under it.
 */
export function getRowTarget(rows: RowBox[], x: number, y: number, hasInside: boolean): RowTarget | null
{
	const stuck = rows.reduce((last: RowBox | null, box: RowBox): RowBox | null => (box.isStuck ? box : last), null);
	const seen = rows.filter((box: RowBox): boolean => box.isStuck !== true || box === stuck);
	if (seen.length === 0)
	{
		return null;
	}

	const contains = (box: RowBox): boolean => y >= box.top && y < box.top + box.height;
	const distance = (box: RowBox): number => Math.max(box.top - y, y - box.top - box.height, 0);
	const row = (stuck && contains(stuck) ? stuck : null)
		?? seen.find((box: RowBox): boolean => contains(box))
		?? seen.reduce((nearest: RowBox, box: RowBox): RowBox => (distance(box) < distance(nearest) ? box : nearest));

	const part = Math.min(Math.max((y - row.top) / row.height, 0), 1);
	if (hasInside)
	{
		if (part < 1 / 3)
		{
			return { entryIndex: row.index, zone: 'before', x };
		}

		return { entryIndex: row.index, zone: part < 2 / 3 ? 'inside' : 'after', x };
	}

	return { entryIndex: row.index, zone: part < 0.5 ? 'before' : 'after', x };
}

/**
 * The way to scroll for a pointer at the top or the bottom edge of the area, or none away from them. A header of a
 * group stuck at the top is a place to drop at, not an edge: the rows scroll up from the header of the table above.
 */
export function getEdgeDirection(y: number, area: RowArea): 'up' | 'down' | null
{
	if (y < area.top + (area.isTopCovered ? 0 : EDGE_ZONE))
	{
		return 'up';
	}

	if (y > area.bottom - EDGE_ZONE)
	{
		return 'down';
	}

	return null;
}

/**
 * Drags a row by its grip. The place to drop at is found among the rows rendered under the pointer, so the
 * window of rows, scrolled at an edge, draws more of them on the way. The line and a copy of the row stand
 * over the grid and let the pointer through; the rows themselves do not move until the drop. Out of the grid
 * the row may go nowhere, and a release there cancels the drag. Each move reads the geometry first and only
 * then writes the styles, so it lays the page out once.
 */
class RowPointerDrag
{
	#options: RowPointerDragOptions;
	#pointerId: number;
	#startX: number;
	#startY: number;
	#lastX: number;
	#lastY: number;
	#isDragging: boolean = false;
	/** The drag was cancelled with the pointer pressed: the release that follows only swallows its click. */
	#isCancelled: boolean = false;
	#grabOffset: number = 0;
	#ghostHeight: number = 0;
	#target: RowTarget | null = null;
	#edge: 'up' | 'down' | null = null;
	#line: HTMLElement | null = null;
	#ghost: HTMLElement | null = null;

	constructor(event: PointerEvent, options: RowPointerDragOptions)
	{
		this.#options = options;
		this.#pointerId = event.pointerId;
		this.#startX = event.clientX;
		this.#startY = event.clientY;
		this.#lastX = event.clientX;
		this.#lastY = event.clientY;

		Event.bind(document, 'pointermove', this.#handleMove);
		Event.bind(document, 'pointerup', this.#handleUp);
		Event.bind(document, 'pointercancel', this.#handleCancel);
	}

	#begin(): void
	{
		const { grip, row, root, onStart } = this.#options;
		// The header of a group may be seen stuck at the top, far from its row: the ghost is taken where it is seen.
		const rect = getSeenBox(row);
		this.#isDragging = true;
		this.#grabOffset = this.#startY - rect.top;
		this.#ghostHeight = rect.height;
		this.#line = this.#createLayer('ui-data-grid-row-drop-line');
		this.#line.hidden = true;
		this.#ghost = this.#createGhost();
		Dom.addClass(root, DRAGGING_CLASS);
		try
		{
			grip.setPointerCapture(this.#pointerId);
		}
		catch
		{
			// A pointer the browser no longer tracks, as one already lifted, has nothing to capture.
		}

		Event.bind(document, 'scroll', this.#handleScroll, { capture: true, passive: true });
		Event.bind(document, 'keydown', this.#handleKeyDown, { capture: true });
		Event.bind(grip, 'lostpointercapture', this.#handleLostCapture);
		Event.bind(window, 'blur', this.#handleBlur);
		onStart();
	}

	#createLayer(className: string): HTMLElement
	{
		const node = document.createElement('div');
		Dom.addClass(node, className);
		node.setAttribute('aria-hidden', 'true');
		Dom.append(node, this.#options.root);

		return node;
	}

	/** The copy of the row that goes with the pointer, at its height: the label or the text of its first cell. */
	#createGhost(): HTMLElement
	{
		const { row, label } = this.#options;
		const node = this.#createLayer('ui-data-grid-row-ghost');
		const text = document.createElement('span');
		Dom.addClass(text, 'ui-data-grid-row-ghost__text');
		text.textContent = label ?? this.#getFirstCellText(row);
		Dom.append(text, node);
		Dom.style(node, 'height', `${this.#ghostHeight}px`);

		return node;
	}

	#getFirstCellText(row: HTMLElement): string
	{
		const cell = [...row.querySelectorAll<HTMLElement>(':scope > td:not(.--service)')].find(
			(element: HTMLElement): boolean => element.innerText.trim() !== '',
		);

		return cell?.innerText.trim().split('\n')[0] ?? '';
	}

	/**
	 * The part of the scroller where rows show: under a header stuck at its top and within the window. The cells
	 * of the header are read, not the header: in the frame of the grid they stick while it scrolls away.
	 */
	#getArea(): RowArea
	{
		const { scroller, body } = this.#options;
		const isPage = scroller === document.scrollingElement || scroller === document.body;
		const rect = isPage ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
		const headerCell = (body.parentElement as HTMLTableElement | null)?.tHead?.querySelector('th');
		const headerBottom = headerCell ? headerCell.getBoundingClientRect().bottom : rect.top;
		const isTopCovered = [...body.querySelectorAll<HTMLElement>(':scope > tr.ui-data-grid-group-row')].some(
			(element: HTMLElement): boolean => RowPointerDrag.#readBox(element).isStuck === true,
		);

		return {
			top: Math.max(rect.top, headerBottom, 0),
			bottom: Math.min(rect.bottom, window.innerHeight),
			isTopCovered,
		};
	}

	/** A row where it is seen; a header of a group seen apart from its row is stuck at the top, its row gone up. */
	static #readBox(row: HTMLElement): RowBox
	{
		const { top, height } = getSeenBox(row);
		const isStuck = Math.abs(top - row.getBoundingClientRect().top) > STUCK_THRESHOLD;

		return { index: Number(row.getAttribute('aria-rowindex')) - 2, top, height, isStuck };
	}

	static #isWithin(rect: DOMRect, x: number, y: number): boolean
	{
		return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
	}

	/** Reads the geometry of the move, finds the place, then writes: the line, the denial and the ghost. */
	#render(area: RowArea): void
	{
		const { body, root, row, hasInside, resolve } = this.#options;
		const rows = [...body.querySelectorAll<HTMLElement>(':scope > tr[aria-rowindex]')].map(
			(element: HTMLElement): RowBox => RowPointerDrag.#readBox(element),
		);
		const rootRect = root.getBoundingClientRect();
		const rowLeft = row.getBoundingClientRect().left;

		const isOutside = !RowPointerDrag.#isWithin(rootRect, this.#lastX, this.#lastY);
		this.#target = isOutside ? null : getRowTarget(rows, this.#lastX, this.#lastY, hasInside);
		const place = isOutside ? null : resolve(this.#target);
		if (place === null)
		{
			this.#target = null;
		}

		// The line reads the box of its row too: nothing has been written yet, so the layout is still the one read.
		drawDropLine(this.#line as HTMLElement, root, body, place);
		Dom.toggleClass(root, DENIED_CLASS, place === null);
		const top = Math.min(Math.max(this.#lastY - this.#grabOffset, area.top), area.bottom - this.#ghostHeight);
		const left = Math.max(rowLeft, rootRect.left);
		Dom.style(this.#ghost as HTMLElement, 'transform', `translate(${left - rootRect.left}px, ${top - rootRect.top}px)`);
	}

	#scrollNearEdge(area: RowArea): void
	{
		const direction = getEdgeDirection(this.#lastY, area);
		if (direction === this.#edge)
		{
			return;
		}

		this.#edge = direction;
		if (direction === null)
		{
			this.#options.edgeScroll.stop();
		}
		else
		{
			this.#options.edgeScroll.start(this.#options.scroller, direction);
		}
	}

	#handleMove = (event: PointerEvent): void => {
		if (event.pointerId !== this.#pointerId || this.#isCancelled)
		{
			return;
		}

		this.#lastX = event.clientX;
		this.#lastY = event.clientY;
		if (!this.#isDragging)
		{
			if (Math.hypot(this.#lastX - this.#startX, this.#lastY - this.#startY) < DRAG_THRESHOLD)
			{
				return;
			}

			this.#begin();
		}

		event.preventDefault();
		const area = this.#getArea();
		this.#render(area);
		this.#scrollNearEdge(area);
	};

	/** The rows moved under a still pointer: the place under it is another one. */
	#handleScroll = (): void => {
		this.#render(this.#getArea());
	};

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape')
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		this.#cancel();
	};

	/** The grip lost the pointer, as when the browser took it for a gesture of its own. */
	#handleLostCapture = (event: PointerEvent): void => {
		if (event.pointerId === this.#pointerId)
		{
			this.#cancel();
		}
	};

	/** The window lost the focus, as for another application: the release may never come. */
	#handleBlur = (): void => {
		this.#cancel();
	};

	/** Ends the drag while the pointer may still be pressed: its release then only swallows its click. */
	#cancel(): void
	{
		this.#isCancelled = true;
		this.#end();
		this.#options.onCancel();
	}

	#handleUp = (event: PointerEvent): void => {
		if (event.pointerId !== this.#pointerId)
		{
			return;
		}

		this.#unbindPointer();
		if (this.#isCancelled)
		{
			this.#swallowClick();

			return;
		}

		if (!this.#isDragging)
		{
			return;
		}

		this.#swallowClick();
		const rootRect = this.#options.root.getBoundingClientRect();
		const isOutside = !RowPointerDrag.#isWithin(rootRect, event.clientX, event.clientY);
		const target = this.#target;
		this.#end();
		if (isOutside)
		{
			this.#options.onCancel();
		}
		else
		{
			this.#options.onDrop(target);
		}
	};

	#handleCancel = (event: PointerEvent): void => {
		if (event.pointerId !== this.#pointerId)
		{
			return;
		}

		this.#unbindPointer();
		if (this.#isDragging && !this.#isCancelled)
		{
			this.#end();
			this.#options.onCancel();
		}
	};

	/** The click that ends a drag does not reach the grip or the row. */
	#swallowClick(): void
	{
		const swallow = (event: MouseEvent): void => {
			event.stopPropagation();
			event.preventDefault();
		};
		Event.bind(document, 'click', swallow, { capture: true, once: true });
		setTimeout((): void => Event.unbind(document, 'click', swallow, { capture: true }), 0);
	}

	#unbindPointer(): void
	{
		Event.unbind(document, 'pointermove', this.#handleMove);
		Event.unbind(document, 'pointerup', this.#handleUp);
		Event.unbind(document, 'pointercancel', this.#handleCancel);
	}

	/** Takes down what the drag has drawn; the pointer may still be pressed after Escape. */
	#end(): void
	{
		const { grip, root, edgeScroll } = this.#options;
		this.#isDragging = false;
		this.#edge = null;
		edgeScroll.stop();
		Event.unbind(document, 'scroll', this.#handleScroll, { capture: true });
		Event.unbind(document, 'keydown', this.#handleKeyDown, { capture: true });
		// Unbound before the release below, which makes the grip lose the pointer too.
		Event.unbind(grip, 'lostpointercapture', this.#handleLostCapture);
		Event.unbind(window, 'blur', this.#handleBlur);
		if (grip.hasPointerCapture(this.#pointerId))
		{
			grip.releasePointerCapture(this.#pointerId);
		}

		Dom.remove(this.#line as HTMLElement);
		Dom.remove(this.#ghost as HTMLElement);
		this.#line = null;
		this.#ghost = null;
		Dom.removeClass(root, DRAGGING_CLASS);
		Dom.removeClass(root, DENIED_CLASS);
	}
}

/** Follows a press on the grip of a row, which turns into a drag of the row after a step. */
export function trackRowDrag(event: PointerEvent, options: RowPointerDragOptions): void
{
	if (event.button === 0)
	{
		// eslint-disable-next-line no-new
		new RowPointerDrag(event, options);
	}
}
