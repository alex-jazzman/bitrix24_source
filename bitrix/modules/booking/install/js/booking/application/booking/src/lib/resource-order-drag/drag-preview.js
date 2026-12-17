import { Dom, Runtime, Tag } from 'main.core';

import './drag-preview.css';

const PreviewClass = 'booking-booking-resource-drag-preview';
const GhostClass = '--booking-resource-drag-preview';
const VerticalClass = '--vertical';
const SlotClass = '--resource-drop-slot';

/**
 * Day mode carries a column and keeps the bookings in a layer of its own; week mode carries a row
 * and keeps them right in the scrolled box, next to the rows.
 */
const GridSelector = Object.freeze({
	day: {
		viewport: '.booking-booking-grid-inner',
		content: '.booking-booking-grid-columns',
		element: '.booking-booking-grid-column',
		bookingsLayer: '.booking-booking-bookings',
	},
	week: {
		viewport: '.booking-booking__week-grid-table',
		content: '.booking-booking__week-grid-table',
		element: '.booking-booking__booking__week-grid_row',
		bookingsLayer: null,
	},
});

export type PreviewRect = {
	left: number,
	top: number,
	width: number,
	height: number,
};

export type PreviewBox = {
	left: number,
	top: number,
	width: number,
	height: number,
};

export type PreviewPoint = {
	left: number,
	top: number,
};

export type PreviewPointer = {
	clientX: number,
	clientY: number,
	pointerOffsetX: number,
	pointerOffsetY: number,
};

export type PreviewLayout = {
	source: PreviewRect,
	element: PreviewRect,
	viewport: PreviewRect,
	content: PreviewRect,
	scroll: PreviewPoint,
};

export type PreviewGeometry = {
	band: PreviewBox,
	gap: number,
	content: PreviewPoint,
	element: PreviewPoint,
};

export type ResourcePreviewTarget = {
	element: HTMLElement,
	viewport: HTMLElement,
	content: HTMLElement,
	layers: HTMLElement[],
	hiddenElements: HTMLElement[],
};

export type ResourceDragPreviewParams = ResourcePreviewTarget & {
	ghost: HTMLElement,
	host: HTMLElement,
	source: HTMLElement,
	pointer: PreviewPointer,
	isVertical: boolean,
};

// a booking card carries the resource it belongs to, a busy slot the id of the resource alone
const getResourceNodeSelectors = (resourceId: number): string[] => [
	`[data-resource-id="${resourceId}"]`,
	`[data-element="ui-booking-busy-slot"][data-id="${resourceId}"]`,
];

const queryOwnNodes = (container: HTMLElement, resourceId: number): HTMLElement[] => {
	const selector = getResourceNodeSelectors(resourceId)
		.map((part: string) => `:scope > ${part}`)
		.join(', ')
	;

	return [...container.querySelectorAll(selector)];
};

const queryNodesInside = (container: HTMLElement, resourceId: number): HTMLElement[] => {
	return [...container.querySelectorAll(getResourceNodeSelectors(resourceId).join(', '))];
};

/**
 * The floating element of the library keeps its top left corner on the header, so everything is
 * measured from the header. Along the drag axis the copy takes the size of the column (row); across
 * it, the slice of the grid the viewport shows plus the row the component keeps between the panel
 * and the grid - the copy covers that row with its own surface instead of letting the page show
 * through it, and `gap` says how far into the copy the window of the grid begins. The content box
 * repeats the box the grid places the column and the bookings in, shifted so that the dragged column
 * lands on the near edge of the copy and keeps the offset the grid is scrolled to.
 */
export const calculatePreviewGeometry = (layout: PreviewLayout, isVertical: boolean): PreviewGeometry => {
	const { source, element, viewport, content, scroll } = layout;
	const contentLeft = content.left - scroll.left;
	const contentTop = content.top - scroll.top;
	const elementLeft = element.left - contentLeft;
	const elementTop = element.top - contentTop;
	// the component keeps a row of its own between the panel of headers and the grid: the band
	// starts right under the header and covers that row with its own background, while the window
	// the grid is drawn in begins past it, so the copy keeps the place the page gives the column
	const gap = Math.max(0, isVertical
		? viewport.left - source.left - source.width
		: viewport.top - source.top - source.height);

	return {
		band: isVertical
			? {
				left: source.width,
				top: element.top - source.top,
				width: viewport.width + gap,
				height: element.height,
			}
			: {
				left: element.left - source.left,
				top: source.height,
				width: element.width,
				height: viewport.height + gap,
			},
		gap,
		content: isVertical
			? { left: contentLeft - viewport.left, top: -elementTop }
			: { left: -elementLeft, top: contentTop - viewport.top },
		element: { left: elementLeft, top: elementTop },
	};
};

/**
 * The parts of the grid the copy is built from. Returns null while the grid is not on the page:
 * the gesture then carries the header alone, the way it did before the copy existed.
 */
export const findResourcePreviewTarget = (
	root: HTMLElement,
	resourceId: number,
	isVertical: boolean,
): ?ResourcePreviewTarget => {
	const selector = isVertical ? GridSelector.week : GridSelector.day;
	const element = root.querySelector(`${selector.element}[data-id="${resourceId}"]`);
	const viewport = root.querySelector(selector.viewport);
	const content = root.querySelector(selector.content);

	if (element === null || viewport === null || content === null)
	{
		return null;
	}

	if (selector.bookingsLayer === null)
	{
		const ownNodes = queryOwnNodes(content, resourceId);

		return {
			element,
			viewport,
			content,
			layers: ownNodes,
			hiddenElements: ownNodes,
		};
	}

	const layers = [...content.querySelectorAll(selector.bookingsLayer)];

	return {
		element,
		viewport,
		content,
		layers,
		hiddenElements: layers.flatMap((layer: HTMLElement) => queryNodesInside(layer, resourceId)),
	};
};

/**
 * A copy of the whole column (row) the gesture holds: its cells and its bookings, riding beside the
 * floating header of the library. The place the column has left is marked as the slot the resource
 * will drop into - the order is rearranged while the gesture runs, so that place IS the target -
 * and the bookings of the column go with the copy, so the grid never shows the column twice.
 *
 * The copy deliberately stays OUT of the floating element of the library: the module dresses that
 * element as a booking card being dragged - `.ui-draggable--draggable .booking-booking-booking`
 * stretches every card inside it over the whole element - and a column parked there would lose the
 * times of all its bookings. It hangs on the component root instead, because the grid draws itself
 * from CSS variables the root holds, and a copy outside of it would lose the hours of the day.
 */
export class ResourceDragPreview
{
	#band: ?HTMLElement = null;
	#ghost: HTMLElement;
	#offset: PreviewPoint = { left: 0, top: 0 };
	#slotElements: HTMLElement[] = [];
	#hiddenElements: HTMLElement[] = [];

	constructor(params: ResourceDragPreviewParams)
	{
		this.#ghost = params.ghost;
		this.#band = this.#render(params);

		params.host.append(this.#band);

		Dom.addClass(this.#ghost, GhostClass);
		if (params.isVertical)
		{
			Dom.addClass(this.#ghost, VerticalClass);
			Dom.addClass(this.#band, VerticalClass);
		}

		// the header and the column tilt as one, so both turn around the very point the pointer holds
		Dom.style(this.#ghost, 'transform-origin', `${params.pointer.pointerOffsetX}px ${params.pointer.pointerOffsetY}px`);
		Dom.style(this.#band, 'transform-origin', `${params.pointer.pointerOffsetX - this.#offset.left}px ${params.pointer.pointerOffsetY - this.#offset.top}px`);

		this.follow(params.pointer);

		// the copy is taken before the originals are touched, so it inherits neither the mark of the
		// slot nor the hidden state of the bookings
		this.#slotElements = [params.element, params.source];
		this.#slotElements.forEach((element: HTMLElement) => Dom.addClass(element, SlotClass));

		this.#hiddenElements = params.hiddenElements;
		this.#hiddenElements.forEach((element: HTMLElement) => Dom.style(element, 'visibility', 'hidden'));
	}

	/**
	 * The library keeps its floating element under the pointer by the offset the gesture started
	 * with; the copy repeats that and holds its own place beside it.
	 */
	follow(pointer: PreviewPointer): void
	{
		if (this.#band === null)
		{
			return;
		}

		Dom.style(this.#band, {
			left: `${pointer.clientX - pointer.pointerOffsetX + this.#offset.left}px`,
			top: `${pointer.clientY - pointer.pointerOffsetY + this.#offset.top}px`,
		});
	}

	destroy(): void
	{
		this.#slotElements.forEach((element: HTMLElement) => Dom.removeClass(element, SlotClass));
		this.#slotElements = [];

		this.#hiddenElements.forEach((element: HTMLElement) => Dom.style(element, 'visibility', ''));
		this.#hiddenElements = [];

		Dom.removeClass(this.#ghost, GhostClass);
		Dom.removeClass(this.#ghost, VerticalClass);
		Dom.style(this.#ghost, 'transform-origin', '');

		if (this.#band !== null)
		{
			Dom.remove(this.#band);
			this.#band = null;
		}
	}

	#render(params: ResourceDragPreviewParams): HTMLElement
	{
		const geometry = calculatePreviewGeometry({
			source: params.source.getBoundingClientRect(),
			element: params.element.getBoundingClientRect(),
			viewport: params.viewport.getBoundingClientRect(),
			content: params.content.getBoundingClientRect(),
			scroll: {
				left: params.content.scrollLeft,
				top: params.content.scrollTop,
			},
		}, params.isVertical);

		this.#offset = geometry.band;

		const content = Tag.render`<div class="${PreviewClass}__content"></div>`;
		// the grid is drawn in a window of its own: the scrolled grid starts above the top of the
		// copy, and only clipping keeps its cells out of the row the band covers under the header
		const window = Tag.render`<div class="${PreviewClass}__window">${content}</div>`;
		Dom.style(window, params.isVertical ? { left: `${geometry.gap}px` } : { top: `${geometry.gap}px` });

		// the grid keeps the height of the column padding in a variable on its own container, which
		// the copy sits outside of
		Dom.style(content, '--padding-top', Dom.style(params.content, '--padding-top'));

		Dom.style(content, {
			left: `${geometry.content.left}px`,
			top: `${geometry.content.top}px`,
			// the bookings are placed against the box the grid scrolls, not against its content
			width: `${params.content.clientWidth}px`,
			height: `${params.content.clientHeight}px`,
		});

		const element = Runtime.clone(params.element);
		Dom.style(element, {
			position: 'absolute',
			left: `${geometry.element.left}px`,
			top: `${geometry.element.top}px`,
			margin: 0,
		});

		content.append(element);
		params.layers.forEach((layer: HTMLElement) => content.append(Runtime.clone(layer)));

		const band = Tag.render`<div class="${PreviewClass}">${window}</div>`;
		Dom.style(band, {
			width: `${geometry.band.width}px`,
			height: `${geometry.band.height}px`,
		});

		return band;
	}
}
