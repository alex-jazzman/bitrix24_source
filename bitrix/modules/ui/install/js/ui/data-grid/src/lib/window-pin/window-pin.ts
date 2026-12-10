import { Dom, Event } from 'main.core';

/**
 * A part of the grid that follows the window: over the scroll offsets from `start` to `end` it moves
 * from `from` to `to`, px, one to one with the scroll, and stays at the nearest end outside of them.
 */
export type PinRange = {
	start: number,
	end: number,
	from: number,
	to: number,
};

/** Positions in the coordinates of the scrolled content, sizes in px. */
export type PinMetrics = {
	windowHeight: number,
	tableTop: number,
	tableHeight: number,
	headerHeight: number,
	panelTop: number,
	panelHeight: number,
	/** Where the tab of an ear rests and how far down its column it may go; null when the ears keep to the grid. */
	earTop: number | null,
	earHeight: number,
	earRoom: number,
};

export type PinRanges = {
	header: PinRange | null,
	panel: PinRange | null,
	ear: PinRange | null,
};

export type PinElements = {
	root: HTMLElement,
	body: HTMLElement,
	viewport: HTMLElement,
	table: HTMLTableElement,
	panel: HTMLElement | null,
	ear: HTMLElement | null,
	/** What each part moves by the script: the header with its plate and shadow, the panel, the tabs of the ears. */
	moved: Record<keyof PinRanges, HTMLElement[]>,
};

const PARTS: (keyof PinRanges)[] = ['header', 'panel', 'ear'];

const SHADOW_VARIABLE = '--ui-data-grid-pin-header-shadow';

// The way the header goes before its shadow is shown in full, px: the same as --ui-data-grid-pin-shadow-way.
const SHADOW_WAY = 8;

export function getPinShift(range: PinRange | null, scroll: number): number
{
	if (!range)
	{
		return 0;
	}

	const length = range.end - range.start;
	const progress = length > 0 ? Math.min(1, Math.max(0, (scroll - range.start) / length)) : Number(scroll >= range.end);

	return range.from + (range.to - range.from) * progress;
}

/**
 * The header comes down with the window until it reaches the last row; the panel of the selection
 * comes up to the bottom of the window until it is back under the rows, but never above the header;
 * the tab of an ear keeps to the middle of the window inside its column.
 */
export function getPinRanges(metrics: PinMetrics): PinRanges
{
	const {
		windowHeight,
		tableTop,
		tableHeight,
		headerHeight,
		panelTop,
		panelHeight,
		earTop,
		earHeight,
		earRoom,
	} = metrics;

	const headerTravel = tableHeight - headerHeight;
	const header = headerTravel > 0
		? { start: tableTop, end: tableTop + headerTravel, from: 0, to: headerTravel }
		: null;

	const panelBottom = panelTop + panelHeight;
	const panelHighest = tableTop + headerHeight + panelHeight;
	const panel = panelHeight > 0 && panelBottom > panelHighest
		? { start: panelHighest - windowHeight, end: panelBottom - windowHeight, from: panelHighest - panelBottom, to: 0 }
		: null;

	let ear = null;
	if (earTop !== null && earRoom > 0)
	{
		const start = earTop + earHeight / 2 - windowHeight / 2;
		ear = { start, end: start + earRoom, from: 0, to: earRoom };
	}

	return { header, panel, ear };
}

/**
 * A scroll timeline starts at the offset 0: a range that begins before it starts where the part
 * already is at that offset.
 */
function clampToTimeline(range: PinRange | null): PinRange
{
	if (!range)
	{
		return { start: 0, end: 1, from: 0, to: 0 };
	}

	if (range.start >= 0)
	{
		return range;
	}

	if (range.end <= 0)
	{
		return { start: 0, end: 1, from: range.to, to: range.to };
	}

	return { start: 0, end: range.end, from: getPinShift(range, 0), to: range.to };
}

/** The block of the page that scrolls the element up and down, null for the document. */
export function findScroller(element: HTMLElement): HTMLElement | null
{
	for (let node = element.parentElement; node && node !== document.body; node = node.parentElement)
	{
		const { overflowY } = getComputedStyle(node);
		if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay')
		{
			return node;
		}
	}

	return null;
}

/**
 * Keeps the header, the panel of the selection and the ears of a grid laid out by its content in
 * the window while the page scrolls past it. Sticky positioning cannot do it: any block of the page
 * between the grid and the scroll that clips its overflow, as the work area of the portal does,
 * holds sticky parts in place, and the frame of a wide table scrolls sideways, which holds its
 * header. So the parts are moved by `translate`: under the scroll of the document by animations
 * the scroll itself drives, which run with the scroll and never lag behind it; in a block that
 * scrolls on its own, or where such animations are unknown, by the script after each scroll.
 */
export class WindowPin
{
	#getElements: () => PinElements | null;
	#root: HTMLElement | null = null;
	#scroller: HTMLElement | null = null;
	#isTimeline: boolean = false;
	#ranges: PinRanges | null = null;
	#frame: number | null = null;
	#written: Map<string, string> = new Map();
	/** The elements the script moves and the shifts it has written on each of them. */
	#moved: Map<HTMLElement, Map<string, string>> = new Map();
	#pageObserver: ResizeObserver | null = null;

	constructor(getElements: () => PinElements | null)
	{
		this.#getElements = getElements;
	}

	start(): void
	{
		const elements = this.#getElements();
		if (!elements || this.#root)
		{
			return;
		}

		this.#root = elements.root;
		this.#scroller = findScroller(elements.root);
		this.#isTimeline = this.#scroller === null && CSS.supports('animation-timeline', 'scroll()');
		Dom.addClass(this.#root, this.#isTimeline ? '--pin-timeline' : '--pin-script');
		if (this.#isTimeline)
		{
			// The scroll itself moves the parts, and their ranges lie in the coordinates of the page,
			// which the scroll does not change: they are measured again when the page changes its
			// height or, to be safe, when a scroll ends - never on every frame of it.
			Event.bind(window, 'scrollend', this.#handleScroll, { passive: true });
			this.#pageObserver = new ResizeObserver(this.#handleScroll);
			this.#pageObserver.observe(document.body);
		}
		else
		{
			Event.bind(this.#scroller ?? window, 'scroll', this.#handleScroll, { passive: true });
		}

		this.update();
	}

	stop(): void
	{
		if (!this.#root)
		{
			return;
		}

		Event.unbind(this.#scroller ?? window, 'scroll', this.#handleScroll, { passive: true });
		Event.unbind(window, 'scrollend', this.#handleScroll, { passive: true });
		this.#pageObserver?.disconnect();
		this.#pageObserver = null;
		if (this.#frame !== null)
		{
			cancelAnimationFrame(this.#frame);
			this.#frame = null;
		}

		Dom.removeClass(this.#root, ['--pin-timeline', '--pin-script']);
		const root = this.#root;
		this.#written.forEach((value: string, name: string): void => {
			Dom.style(root, name, null);
		});
		this.#written.clear();
		this.#moved.forEach((shifts: Map<string, string>, element: HTMLElement): void => {
			shifts.forEach((value: string, name: string): void => {
				Dom.style(element, name, null);
			});
		});
		this.#moved.clear();
		this.#root = null;
		this.#scroller = null;
		this.#ranges = null;
	}

	/** Measures the grid again: rows, the panel and the page around the grid move what follows the window. */
	update(): void
	{
		const elements = this.#getElements();
		if (!this.#root || !elements)
		{
			return;
		}

		const ranges = getPinRanges(this.#measure(elements));
		this.#ranges = ranges;
		if (this.#isTimeline)
		{
			PARTS.forEach((part: keyof PinRanges): void => {
				const range = clampToTimeline(ranges[part]);
				this.#write(`--ui-data-grid-pin-${part}-start`, range.start);
				this.#write(`--ui-data-grid-pin-${part}-end`, Math.max(range.end, range.start + 1));
				this.#write(`--ui-data-grid-pin-${part}-from`, range.from);
				this.#write(`--ui-data-grid-pin-${part}-to`, range.to);
			});

			return;
		}

		const scroll = this.#getScroll();
		// Elements gone from the grid are let go: the panel comes and goes with the selection.
		const current = new Set(Object.values(elements.moved).flat());
		this.#moved.forEach((shifts: Map<string, string>, element: HTMLElement): void => {
			if (!current.has(element))
			{
				this.#moved.delete(element);
			}
		});
		PARTS.forEach((part: keyof PinRanges): void => {
			this.#move(elements.moved[part], `--ui-data-grid-pin-${part}`, getPinShift(ranges[part], scroll));
		});

		const shift = getPinShift(ranges.header, scroll);
		this.#move(elements.moved.header, SHADOW_VARIABLE, Math.min(1, shift / SHADOW_WAY), '');
	}

	/** How far a part stands from its own place at the scroll of the moment, px, as of the last measure. */
	getShift(part: keyof PinRanges): number
	{
		return this.#root ? getPinShift(this.#ranges?.[part] ?? null, this.#getScroll()) : 0;
	}

	#getScroll(): number
	{
		return this.#scroller ? this.#scroller.scrollTop : window.scrollY;
	}

	#measure(elements: PinElements): PinMetrics
	{
		const scroller = this.#scroller;
		const originTop = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
		const scroll = this.#getScroll();
		const toContent = (top: number): number => top - originTop + scroll;

		// Only parts that never move themselves are read, so a moved header or panel does not shift the next measure.
		const viewportTop = toContent(elements.viewport.getBoundingClientRect().top);
		const bodyBottom = toContent(elements.body.getBoundingClientRect().bottom);
		const ear = elements.ear;
		const earTab = ear?.firstElementChild as HTMLElement | null;
		let earTop = null;
		let earRoom = 0;
		if (ear && earTab)
		{
			const earBox = ear.getBoundingClientRect();
			const tabOffset = parseFloat(getComputedStyle(earTab).marginTop) || 0;
			earTop = toContent(earBox.top) + tabOffset;
			earRoom = earBox.height - tabOffset * 2 - earTab.offsetHeight;
		}

		return {
			windowHeight: scroller ? scroller.clientHeight : document.documentElement.clientHeight,
			tableTop: viewportTop,
			tableHeight: elements.table.offsetHeight,
			headerHeight: elements.table.tHead?.offsetHeight ?? 0,
			panelTop: bodyBottom,
			panelHeight: elements.panel?.offsetHeight ?? 0,
			earTop,
			earHeight: earTab?.offsetHeight ?? 0,
			earRoom,
		};
	}

	/** Writes a variable only when it changes, so that a scroll of the document restyles nothing. */
	#write(name: string, value: number, unit: string = 'px'): void
	{
		const text = `${Math.round(value * 100) / 100}${unit}`;
		if (this.#written.get(name) !== text)
		{
			this.#written.set(name, text);
			Dom.style(this.#root as HTMLElement, name, text);
		}
	}

	/**
	 * The script writes the shift of every frame of a scroll on the elements it moves: a variable of the root
	 * would be inherited by every row and cell, and the whole grid would be restyled each frame.
	 */
	#move(elements: HTMLElement[], name: string, value: number, unit: string = 'px'): void
	{
		const text = `${Math.round(value * 100) / 100}${unit}`;
		elements.forEach((element: HTMLElement): void => {
			const shifts = this.#moved.get(element) ?? new Map();
			this.#moved.set(element, shifts);
			if (shifts.get(name) !== text)
			{
				shifts.set(name, text);
				Dom.style(element, name, text);
			}
		});
	}

	#handleScroll = (): void => {
		if (this.#frame !== null)
		{
			return;
		}

		this.#frame = requestAnimationFrame((): void => {
			this.#frame = null;
			this.update();
		});
	};
}
