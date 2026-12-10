import { Dom, Event } from 'main.core';

import { EdgeScroll, type EdgeScrollDirection } from '../edge-scroll/edge-scroll';
import { clampDragOffset, getDropPlan, type ColumnSlot } from './drop-plan';

/** A press on a title moves this far before it turns into a drag: a click still sorts. */
const DRAG_THRESHOLD = 4;

/** A pointer this close to an edge of the scrolled part scrolls the table, as wide as a scroll ear. */
const EDGE_ZONE = 40;

const DRAGGING_CLASS = '--column-dragging';
const DRAG_ATTRIBUTE = 'data-column-drag';

let dragCount = 0;

export type ColumnDragOptions = {
	/** The header cell of the column. */
	header: HTMLElement,
	columnId: string,
	/** The columns of its part, pinned or not, in their order: the column moves among them only. */
	partIds: string[],
	/** Pinned cells stay where they are while the columns scroll under them. */
	isPinned: boolean,
	/** A press on the grip takes the column at once: the grip does not sort. */
	isImmediate: boolean,
	/** Puts the column in the place of another one of the part; resolves once the grid has redrawn the columns. */
	onDrop: (targetId: string) => Promise<void>,
};

type DragElements = {
	table: HTMLElement,
	root: HTMLElement,
	viewport: HTMLElement,
};

/**
 * Drags a column by its title. The cells go by the shifts a style of the drag gives their columns (the look of
 * the moving and the taken column is static, grid-table.css), so the rows rendered meanwhile go too and no row
 * is touched; the style changes only when the place the column lands in does. A copy of the title goes with
 * the pointer by a transform of its own, so a move lays nothing out anew. On release the column takes its place
 * in the store and the style goes.
 */
class ColumnDrag
{
	#options: ColumnDragOptions;
	#elements: DragElements;
	#pointerId: number;
	#startX: number;
	#lastX: number;
	#isDragging: boolean = false;
	#slots: ColumnSlot[] = [];
	#index: number = -1;
	#targetIndex: number = -1;
	/** The columns the drag has moved: only they go by a transform, back to their place too. */
	#moved: Set<string> = new Set();
	#startScroll: number = 0;
	#isRtl: boolean = false;
	#dragId: string = '';
	#edge: EdgeScrollDirection | null = null;
	#edgeScroll: EdgeScroll = new EdgeScroll();
	#style: HTMLStyleElement = document.createElement('style');
	#ghost: HTMLElement | null = null;

	constructor(event: PointerEvent, options: ColumnDragOptions, elements: DragElements)
	{
		this.#options = options;
		this.#elements = elements;
		this.#pointerId = event.pointerId;
		this.#startX = event.clientX;
		this.#lastX = event.clientX;

		Event.bind(document, 'pointermove', this.#handleMove);
		Event.bind(document, 'pointerup', this.#handleUp);
		Event.bind(document, 'pointercancel', this.#handleCancel);

		if (options.isImmediate)
		{
			event.preventDefault();
			this.#begin();
			this.#render();
		}
	}

	#begin(): void
	{
		const { header, columnId, partIds } = this.#options;
		const { table, root, viewport } = this.#elements;
		this.#isDragging = true;
		this.#slots = partIds.map((id: string): ColumnSlot => {
			const rect = table.querySelector(`thead [data-column-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();

			return { id, left: rect?.left ?? 0, width: rect?.width ?? 0 };
		});
		this.#index = partIds.indexOf(columnId);
		this.#startScroll = viewport.scrollLeft;
		this.#isRtl = getComputedStyle(table).direction === 'rtl';
		dragCount += 1;
		this.#dragId = String(dragCount);
		table.setAttribute(DRAG_ATTRIBUTE, this.#dragId);
		Dom.addClass(table, DRAGGING_CLASS);
		Dom.append(this.#style, root);
		this.#ghost = this.#createGhost();
		header.setPointerCapture(this.#pointerId);
		// The table scrolled by the edge or by the wheel, or the page under an inline grid.
		Event.bind(document, 'scroll', this.#handleScroll, { capture: true, passive: true });
	}

	/** The copy of the title that goes with the pointer: its grip and its text on a plate of its size. */
	#createGhost(): HTMLElement
	{
		const { header } = this.#options;
		const node = document.createElement('div');
		Dom.addClass(node, 'ui-data-grid-column-ghost');
		['--numeric', '--sorted'].forEach((modifier: string): void => {
			if (Dom.hasClass(header, modifier))
			{
				Dom.addClass(node, modifier);
			}
		});

		node.setAttribute('aria-hidden', 'true');
		Dom.style(node, '--ui-data-grid-cell-padding-lr', getComputedStyle(header).paddingLeft);
		// Its size is the one of the title: only its place changes on the way.
		Dom.style(node, {
			width: `${this.#slots[this.#index].width}px`,
			height: `${header.getBoundingClientRect().height}px`,
		});
		['.ui-data-grid-header-cell__drag', '.ui-data-grid-header-cell__title'].forEach((selector: string): void => {
			const part = header.querySelector(selector);
			if (part)
			{
				node.append(part.cloneNode(true));
			}
		});
		Dom.append(node, this.#elements.root);

		return node;
	}

	/** Pinned cells do not scroll: the way of the pointer is the way of the column. */
	#scrolledBy(): number
	{
		return this.#options.isPinned ? 0 : this.#elements.viewport.scrollLeft - this.#startScroll;
	}

	#render(): void
	{
		const taken = this.#slots[this.#index];
		const offset = clampDragOffset(this.#slots, this.#index, this.#lastX - this.#startX + this.#scrolledBy());
		const plan = getDropPlan(this.#slots, this.#index, offset, this.#isRtl);
		if (plan.targetIndex !== this.#targetIndex)
		{
			this.#targetIndex = plan.targetIndex;
			this.#writeShifts(plan.shifts);
		}

		// The header stays at the top of the grid or follows the window: the copy is put by its box each time. It
		// stays within the scrolled part in sight, so at an edge that scrolls the table it does not go past it.
		const rootRect = this.#elements.root.getBoundingClientRect();
		const headerRect = this.#options.header.getBoundingClientRect();
		let left = taken.left + offset - this.#scrolledBy();
		if (!this.#options.isPinned)
		{
			const area = this.#getScrolledArea();
			left = Math.min(Math.max(left, area.left), area.right - taken.width);
		}

		const top = headerRect.top - rootRect.top;
		Dom.style(this.#ghost as HTMLElement, 'transform', `translate(${left - rootRect.left}px, ${top}px)`);
	}

	/**
	 * The shifts of the columns, by a rule per column, so every row of the part goes with them. A column is
	 * moved by a transform from its first shift on: a transform on every cell of the table would make each of
	 * them a layer of its own to composite on every frame of the drag.
	 */
	#writeShifts(shifts: number[]): void
	{
		const scope = `.ui-data-grid-table[${DRAG_ATTRIBUTE}="${this.#dragId}"]`;
		this.#style.textContent = this.#slots.map((slot: ColumnSlot, slotIndex: number): string => {
			if (shifts[slotIndex] !== 0)
			{
				this.#moved.add(slot.id);
			}

			const taken = slotIndex === this.#index ? ' --ui-data-grid-column-taken: 1;' : '';
			const move = this.#moved.has(slot.id) ? ` --ui-data-grid-column-move: translateX(${shifts[slotIndex]}px);` : '';

			return move || taken ? `${scope} [data-column-id="${CSS.escape(slot.id)}"] {${move}${taken} }` : '';
		}).filter(Boolean).join('\n');
	}

	/** The edges of the scrolled part on the screen: the pinned and the service cells stand over it. */
	#getScrolledArea(): { left: number, right: number }
	{
		const area = this.#elements.viewport.getBoundingClientRect();
		let { left, right } = area;
		this.#elements.table.querySelectorAll('thead > tr > :is(.--pinned, .--service)').forEach((cell: Element): void => {
			const rect = cell.getBoundingClientRect();
			if (rect.left - area.left < area.right - rect.right)
			{
				left = Math.max(left, rect.right);
			}
			else
			{
				right = Math.min(right, rect.left);
			}
		});

		return { left, right };
	}

	#scrollNearEdge(): void
	{
		let direction: EdgeScrollDirection | null = null;
		if (!this.#options.isPinned)
		{
			const area = this.#getScrolledArea();
			if (this.#lastX < area.left + EDGE_ZONE)
			{
				direction = 'left';
			}
			else if (this.#lastX > area.right - EDGE_ZONE)
			{
				direction = 'right';
			}
		}

		if (direction === this.#edge)
		{
			return;
		}

		this.#edge = direction;
		if (direction === null)
		{
			this.#edgeScroll.stop();
		}
		else
		{
			this.#edgeScroll.start(this.#elements.viewport, direction);
		}
	}

	#handleMove = (event: PointerEvent): void => {
		if (event.pointerId !== this.#pointerId)
		{
			return;
		}

		this.#lastX = event.clientX;
		if (!this.#isDragging)
		{
			if (Math.abs(this.#lastX - this.#startX) < DRAG_THRESHOLD)
			{
				return;
			}

			this.#begin();
		}

		event.preventDefault();
		this.#scrollNearEdge();
		this.#render();
	};

	#handleScroll = (): void => {
		this.#render();
	};

	#handleUp = (event: PointerEvent): void => {
		if (event.pointerId === this.#pointerId)
		{
			this.#finish(true);
		}
	};

	#handleCancel = (event: PointerEvent): void => {
		if (event.pointerId === this.#pointerId)
		{
			this.#finish(false);
		}
	};

	#finish(isDropped: boolean): void
	{
		Event.unbind(document, 'pointermove', this.#handleMove);
		Event.unbind(document, 'pointerup', this.#handleUp);
		Event.unbind(document, 'pointercancel', this.#handleCancel);
		if (!this.#isDragging)
		{
			return;
		}

		const { header, onDrop } = this.#options;
		this.#edgeScroll.stop();
		Event.unbind(document, 'scroll', this.#handleScroll, { capture: true });

		// The click that ends a drag does not sort the column.
		const swallowClick = (event: MouseEvent): void => {
			event.stopPropagation();
			event.preventDefault();
		};
		Event.bind(header, 'click', swallowClick, { capture: true, once: true });
		setTimeout((): void => Event.unbind(header, 'click', swallowClick, { capture: true }), 0);

		if (header.hasPointerCapture(this.#pointerId))
		{
			header.releasePointerCapture(this.#pointerId);
		}

		Dom.remove(this.#ghost as HTMLElement);
		if (isDropped && this.#targetIndex !== this.#index)
		{
			// The column stands in its place already: the shifts go once the grid has put it there, or it would
			// flash back for a frame.
			void onDrop(this.#slots[this.#targetIndex].id).finally((): void => this.#cleanUp());

			return;
		}

		this.#cleanUp();
	}

	#cleanUp(): void
	{
		const { table } = this.#elements;
		Dom.remove(this.#style);
		table.removeAttribute(DRAG_ATTRIBUTE);
		Dom.removeClass(table, DRAGGING_CLASS);
	}
}

/** Follows a press on a header cell, which turns into a drag of its column at once or after a step. */
export function trackColumnDrag(event: PointerEvent, options: ColumnDragOptions): void
{
	const { header, partIds } = options;
	const table = header.closest('table');
	const root = header.closest('.ui-data-grid');
	const viewport = header.closest('.ui-data-grid__viewport');
	if (table && root && viewport && partIds.length > 1)
	{
		// eslint-disable-next-line no-new
		new ColumnDrag(event, options, {
			table,
			root: root as HTMLElement,
			viewport: viewport as HTMLElement,
		});
	}
}
