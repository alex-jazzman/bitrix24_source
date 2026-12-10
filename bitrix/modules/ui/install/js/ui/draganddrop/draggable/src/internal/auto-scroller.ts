import { Type } from 'main.core';
import { type AutoScrollOptions } from '../types';

type Axis = {
	start: 'top' | 'left',
	end: 'bottom' | 'right',
	size: 'height' | 'width',
	point: 'clientX' | 'clientY',
	scroll: 'scrollTop' | 'scrollLeft',
	clientSize: 'clientHeight' | 'clientWidth',
	scrollSize: 'scrollHeight' | 'scrollWidth',
	overflow: 'overflowY' | 'overflowX',
};

type Pointer = {
	clientX: number,
	clientY: number,
};

type Engagement = {
	time: number,
	// Fractions of a pixel that are not scrolled yet, so the speed does not depend on the frame rate
	remainders: Map<Axis, number>,
};

type Edges = {
	top: number,
	left: number,
	bottom: number,
	right: number,
	width: number,
	height: number,
};

const VERTICAL: Axis = {
	start: 'top',
	end: 'bottom',
	size: 'height',
	point: 'clientY',
	scroll: 'scrollTop',
	clientSize: 'clientHeight',
	scrollSize: 'scrollHeight',
	overflow: 'overflowY',
};

const HORIZONTAL: Axis = {
	start: 'left',
	end: 'right',
	size: 'width',
	point: 'clientX',
	scroll: 'scrollLeft',
	clientSize: 'clientWidth',
	scrollSize: 'scrollWidth',
	overflow: 'overflowX',
};

// The scrolling zone at an edge takes a quarter of the scroller, but not more than this
const EDGE_ZONE_PERCENTAGE = 0.25;
const EDGE_ZONE_MAX_SIZE = 180;
// The speed is maximal in the outer half of the zone
const MAX_SPEED_PERCENTAGE_OF_ZONE = 0.5;
// The speed grows from zero during this time after the pointer comes into the zone of a scroller
const TIME_DAMPENING_DURATION = 400;
// Pixels per second, 15px per frame at 60fps
export const DEFAULT_MAX_SPEED = 900;
const FRAME_DURATION = 1000 / 60;
// A longer pause between frames (for example, in a background tab) does not make a jump
const MAX_FRAME_DURATION = 100;

const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'overlay']);
const HIDDEN_OVERFLOW = new Set(['hidden', 'clip']);

/**
 * Scrolls the scrollable elements under the pointer and the window when the pointer is near their edges.
 * The innermost element that can scroll in the direction scrolls first, each axis separately.
 * An edge scrolls only after the pointer has moved towards it, so an element taken near an edge
 * does not scroll the list until the user drags it there.
 */
export class AutoScroller
{
	#context: Window;
	#maxSpeed: number;
	#pointer: Pointer | null = null;
	#over: Element | null = null;
	#frameId: number | null = null;
	#lastFrameTime: number | null = null;
	#engagements: Map<Element, Engagement> = new Map();
	#intents: Set<string> = new Set();
	#styleCache: Map<Element, CSSStyleDeclaration> = new Map();

	constructor(context: Window, options: AutoScrollOptions = {})
	{
		this.#context = context;
		this.#maxSpeed = options.maxSpeed && options.maxSpeed > 0 ? options.maxSpeed : DEFAULT_MAX_SPEED;
		this.onFrame = this.onFrame.bind(this);
	}

	update(clientX: number, clientY: number, over: Element | null): void
	{
		if (this.#pointer !== null)
		{
			this.#addIntent(HORIZONTAL, clientX - this.#pointer.clientX);
			this.#addIntent(VERTICAL, clientY - this.#pointer.clientY);
		}

		this.#pointer = { clientX, clientY };
		this.#over = over;

		if (this.#frameId === null)
		{
			this.#frameId = this.#context.requestAnimationFrame(this.onFrame);
		}
	}

	stop(): void
	{
		if (this.#frameId !== null)
		{
			this.#context.cancelAnimationFrame(this.#frameId);
		}

		this.#frameId = null;
		this.#lastFrameTime = null;
		this.#pointer = null;
		this.#over = null;
		this.#engagements.clear();
		this.#intents.clear();
		this.#styleCache.clear();
	}

	#addIntent(axis: Axis, delta: number): void
	{
		if (delta < 0)
		{
			this.#intents.add(axis.start);
		}
		else if (delta > 0)
		{
			this.#intents.add(axis.end);
		}
	}

	onFrame(time: number): void
	{
		this.#frameId = null;

		const pointer = this.#pointer;
		if (pointer === null)
		{
			return;
		}

		const elapsed = this.#lastFrameTime === null
			? FRAME_DURATION
			: Math.min(Math.max(time - this.#lastFrameTime, 0), MAX_FRAME_DURATION);
		this.#lastFrameTime = time;

		const maxDistance = (this.#maxSpeed / 1000) * elapsed;
		const engaged: Set<Element> = new Set();
		const claimedAxes: Set<Axis> = new Set();

		this.#getScrollers().forEach((scroller: Element) => {
			const edges = this.#getEdges(scroller);
			if (!isInside(pointer, edges))
			{
				return;
			}

			const speeds: Array<[Axis, number]> = [VERTICAL, HORIZONTAL]
				.filter((axis: Axis) => !claimedAxes.has(axis) && this.#canScrollAxis(scroller, axis))
				.map((axis: Axis): [Axis, number] => [axis, this.#getSpeed(scroller, edges, pointer, axis)])
				.filter(([, speed]) => speed !== 0);

			if (speeds.length === 0)
			{
				return;
			}

			engaged.add(scroller);
			if (!this.#engagements.has(scroller))
			{
				this.#engagements.set(scroller, { time, remainders: new Map() });
			}

			const engagement = this.#engagements.get(scroller) as Engagement;
			const timeDampening = Math.min((time - engagement.time) / TIME_DAMPENING_DURATION, 1);

			speeds.forEach(([axis, speed]) => {
				// The innermost scroller takes the axis even while it accumulates a fraction of a pixel
				claimedAxes.add(axis);

				const distance = (engagement.remainders.get(axis) ?? 0) + (speed * timeDampening * maxDistance);
				const step = Math.trunc(distance);
				engagement.remainders.set(axis, distance - step);

				if (step !== 0)
				{
					// eslint-disable-next-line no-param-reassign
					scroller[axis.scroll] += step;
				}
			});
		});

		[...this.#engagements.keys()].forEach((scroller: Element) => {
			if (!engaged.has(scroller))
			{
				this.#engagements.delete(scroller);
			}
		});

		// A still pointer keeps scrolling while there is a place to scroll, a move of the pointer starts it again
		if (engaged.size > 0)
		{
			this.#frameId = this.#context.requestAnimationFrame(this.onFrame);
		}
		else
		{
			this.#lastFrameTime = null;
		}
	}

	/**
	 * The scrollable ancestors of the element under the pointer, from the innermost, and the root scroller last.
	 */
	#getScrollers(): Array<Element>
	{
		const document = this.#context.document;
		const root = document.scrollingElement ?? document.documentElement;
		const scrollers: Array<Element> = [];

		let element = Type.isElementNode(this.#over) ? this.#over : null;
		while (element && element !== root && element !== document.body)
		{
			if (this.#isScrollable(element, VERTICAL) || this.#isScrollable(element, HORIZONTAL))
			{
				scrollers.push(element);
			}

			element = element.parentElement;
		}

		scrollers.push(root);

		return scrollers;
	}

	#getStyle(element: Element): CSSStyleDeclaration
	{
		let style = this.#styleCache.get(element);
		if (!style)
		{
			style = this.#context.getComputedStyle(element);
			this.#styleCache.set(element, style);
		}

		return style;
	}

	#isRoot(element: Element): boolean
	{
		const document = this.#context.document;

		return element === (document.scrollingElement ?? document.documentElement);
	}

	#isScrollable(element: Element, axis: Axis): boolean
	{
		return (
			SCROLLABLE_OVERFLOW.has(this.#getStyle(element)[axis.overflow])
			&& element[axis.scrollSize] > element[axis.clientSize]
		);
	}

	#canScrollAxis(scroller: Element, axis: Axis): boolean
	{
		if (!this.#isRoot(scroller))
		{
			return this.#isScrollable(scroller, axis);
		}

		// The overflow of the body is used for the viewport when the root element does not set it
		const document = this.#context.document;
		const rootOverflow = this.#getStyle(document.documentElement)[axis.overflow];
		const overflow = rootOverflow === 'visible' && document.body
			? this.#getStyle(document.body)[axis.overflow]
			: rootOverflow;

		return !HIDDEN_OVERFLOW.has(overflow) && scroller[axis.scrollSize] > scroller[axis.clientSize];
	}

	#getEdges(scroller: Element): Edges
	{
		if (this.#isRoot(scroller))
		{
			const width = this.#context.innerWidth;
			const height = this.#context.innerHeight;

			return { top: 0, left: 0, bottom: height, right: width, width, height };
		}

		return scroller.getBoundingClientRect();
	}

	/**
	 * Returns the share of the maximum speed: negative to the start, positive to the end, zero out of the zones.
	 */
	#getSpeed(scroller: Element, edges: Edges, pointer: Pointer, axis: Axis): number
	{
		const zone = Math.min(edges[axis.size] * EDGE_ZONE_PERCENTAGE, EDGE_ZONE_MAX_SIZE);
		const fullSpeedZone = zone * MAX_SPEED_PERCENTAGE_OF_ZONE;
		const position = pointer[axis.point];
		const toStart = position - edges[axis.start];
		const toEnd = edges[axis.end] - position;
		const getShare = (distance: number): number => {
			return Math.min((zone - distance) / (zone - fullSpeedZone), 1);
		};

		if (toStart < zone && this.#intents.has(axis.start) && scroller[axis.scroll] > 0)
		{
			return -getShare(toStart);
		}

		const maxScrollPosition = scroller[axis.scrollSize] - scroller[axis.clientSize];
		if (toEnd < zone && this.#intents.has(axis.end) && scroller[axis.scroll] < maxScrollPosition - 1)
		{
			return getShare(toEnd);
		}

		return 0;
	}
}

function isInside(pointer: Pointer, edges: Edges): boolean
{
	return (
		pointer.clientX >= edges.left
		&& pointer.clientX <= edges.right
		&& pointer.clientY >= edges.top
		&& pointer.clientY <= edges.bottom
	);
}
