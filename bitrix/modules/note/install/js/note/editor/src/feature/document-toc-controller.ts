import { Event, Type } from 'main.core';
import { type Node as PMNode, type Schema } from '@tiptap/pm/model';

import {
	areSameNodes,
	areTocItemsEqual,
	buildTocItems,
	collectTocSections,
	findCurrentTocIndex,
	TOC_THRESHOLD_TOLERANCE_PX,
	type MeasuredTocItem,
	type SectionDocument,
	type TocItem,
	type TocSection,
} from '../utils/document-toc.ts';
import { sectionLiveKey, summarizeSection, type TocSectionSummary } from '../utils/document-toc-summary.ts';
import { computeReservedTop, findScrollContainer, watchManualScroll } from '../utils/anchor-scroll-geometry.ts';
import { type HeadingEntry } from '../utils/heading-slug';

export type TocSectionPreview = TocSectionSummary;

// A scroll this close to its end is at the end: scrollTop may stop a fraction short of it.
const TOC_SCROLL_END_TOLERANCE_PX = 1;
// A change of the document that keeps the count of sections is measured once the typing pauses for this long, or
// at the next scroll frame if that comes first.
const TOC_REMEASURE_DELAY_MS = 300;

type CachedPreview = {
	summary: TocSectionSummary,
	nodes: PMNode[],
	live: string,
};

type CachedSections = {
	doc: SectionDocument,
	entries: HeadingEntry[],
	items: TocItem[],
	positions: number[],
	sections: TocSection[],
};

export type TocViewport = {
	top: number,
	height: number,
};

export type DocumentTocControllerOptions = {
	subscribeHeadings: (listener: (entries: HeadingEntry[]) => void) => () => void,
	getEditorRoot: () => HTMLElement | null,
	getEditorState?: () => { doc: SectionDocument, schema: Schema } | null,
	getNodeDom?: (pos: number) => HTMLElement | null,
	onItems: (items: TocItem[]) => void,
	onCurrent: (index: number) => void,
	onViewport: (viewport: TocViewport) => void,
	onFailure: (error: unknown) => void,
	requestFrame?: (callback: () => void) => number,
	cancelFrame?: (handle: number) => void,
	// With no inner scroll area (the mobile browser) the window is followed instead of detaching.
	useViewport?: boolean,
};

// The same list with one heading renamed at most: what typing into a heading gives.
function isAtMostOneRenamed(next: TocItem[], previous: TocItem[]): boolean
{
	if (next.length !== previous.length)
	{
		return false;
	}

	let renamed = 0;
	for (const [index, item] of next.entries())
	{
		if (item.slug !== previous[index].slug || item.level !== previous[index].level)
		{
			renamed++;
			if (renamed > 1)
			{
				return false;
			}
		}
	}

	return true;
}

// Keeps the table of contents in step with the document: the items from the headings, the section
// under the sticky top while the reader scrolls, and a section the reader chose held as current until
// they scroll by hand. Geometry is read only when the document or a size changes; a scroll frame
// compares scrollTop against the cached heading tops and reads nothing else.
// On the last screen of the scroll the line a section is current from slides from the sticky top down
// to the bottom of the view as the rest is scrolled, so that short sections at the end become current
// in turn and the last one does at the very end. A document with no scroll keeps the line at the top.
export class DocumentTocController
{
	#options: DocumentTocControllerOptions;
	#requestFrame: (callback: () => void) => number;
	#cancelFrame: (handle: number) => void;

	#started: boolean = false;
	#destroyed: boolean = false;
	#unsubscribe: (() => void) | null = null;

	#pendingEntries: HeadingEntry[] | null = null;
	#headingEntries: HeadingEntry[] = [];
	#rebuildFrame: number | null = null;
	#measureFrame: number | null = null;
	#scrollFrame: number | null = null;
	#remeasureTimer: number | null = null;
	#stale: boolean = false;

	#items: TocItem[] = [];
	// A card asks for its section by slug, and the pictures of all the cards are loaded ahead.
	#indexBySlug: Map<string, number> = new Map();
	#measured: MeasuredTocItem[] = [];
	#thresholdOffset: number = 0;
	#scrollRange: number = 0;
	#viewHeight: number = 0;
	#current: number = -1;
	#viewport: TocViewport | null = null;

	#root: HTMLElement | null = null;
	#headings: Map<string, HTMLElement> = new Map();
	#scroller: HTMLElement | null = null;
	#scrollTarget: EventTarget | null = null;
	#resizeObserver: ResizeObserver | null = null;

	#pinnedSlug: string | null = null;
	#releasePin: (() => void) | null = null;
	#ignoreRoot: HTMLElement | null = null;

	#previewCache: Map<string, CachedPreview> = new Map();
	#sections: CachedSections | null = null;

	constructor(options: DocumentTocControllerOptions)
	{
		this.#options = options;
		this.#requestFrame = options.requestFrame ?? ((callback) => window.requestAnimationFrame(callback));
		this.#cancelFrame = options.cancelFrame ?? ((handle) => window.cancelAnimationFrame(handle));
	}

	start(): void
	{
		if (this.#started || this.#destroyed)
		{
			return;
		}

		this.#started = true;
		this.#guard(() => {
			this.#unsubscribe = this.#options.subscribeHeadings(this.#handleHeadings);
		});
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		const unsubscribe = this.#unsubscribe;
		this.#unsubscribe = null;
		this.#cancelFrames();
		this.#detach();
		this.#stopPinWatch();
		this.#pendingEntries = null;
		unsubscribe?.();
	}

	pin(slug: string): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#guard(() => {
			this.#pinnedSlug = slug;
			this.#watchPin();
			this.#updateCurrent();
		});
	}

	setIgnoreRoot(el: HTMLElement | null): void
	{
		this.#ignoreRoot = el;
	}

	// Built when a section is shown and kept until its blocks or what the editor drew of them change: a section
	// shown again is checked against both before anything is built. A preview that fails is no preview, the table
	// of contents stays.
	previewOf(slug: string): TocSectionPreview | null
	{
		const state = this.#destroyed ? null : this.#options.getEditorState?.();
		const index = this.#indexBySlug.get(slug) ?? -1;
		if (!state?.doc || index === -1)
		{
			return null;
		}

		try
		{
			return this.#buildPreview(state.doc, state.schema, index);
		}
		catch
		{
			return null;
		}
	}

	#buildPreview(doc: SectionDocument, schema: Schema, index: number): TocSectionPreview
	{
		const { positions, sections } = this.#sectionsOf(doc);
		const section = sections[index];
		const nodes = section.nodes as PMNode[];
		const blockPos = section.offsets.map((offset) => positions[index] + offset);
		const resolveDom = (pos: number): HTMLElement | null => this.#options.getNodeDom?.(pos) ?? null;
		// What the editor draws by itself goes into the key: a picture loaded, a mention resolved since.
		const live = sectionLiveKey(nodes, blockPos, resolveDom);
		const slug = this.#items[index].slug;
		const cached = this.#previewCache.get(slug);
		if (cached && cached.live === live && areSameNodes(cached.nodes, nodes))
		{
			return cached.summary;
		}

		const summary = summarizeSection(nodes, blockPos, schema, resolveDom);
		this.#previewCache.set(slug, { summary, nodes, live });

		return summary;
	}

	// The blocks of every section, kept while the document and its headings stay the same.
	#sectionsOf(doc: SectionDocument): CachedSections
	{
		const known = this.#sections;
		if (known?.doc === doc && known.entries === this.#headingEntries && known.items === this.#items)
		{
			return known;
		}

		const positions = this.#itemPositions();
		this.#sections = {
			doc,
			entries: this.#headingEntries,
			items: this.#items,
			positions,
			sections: collectTocSections(doc, positions),
		};

		return this.#sections;
	}

	#handleHeadings = (entries: HeadingEntry[]): void => {
		if (this.#destroyed)
		{
			return;
		}

		this.#pendingEntries = entries;
		this.#headingEntries = entries;
		if (this.#rebuildFrame === null)
		{
			this.#rebuildFrame = this.#requestFrame(() => this.#guard(this.#rebuild));
		}
	};

	#rebuild = (): void => {
		this.#rebuildFrame = null;
		const entries = this.#pendingEntries;
		this.#pendingEntries = null;
		if (entries === null || this.#destroyed)
		{
			return;
		}

		const items = buildTocItems(entries);
		// Typing moves no heading unless a line wraps, and a wrap resizes the editor, which is measured at once: the
		// tops of the same list, at most one heading of it renamed, are kept until the typing pauses.
		const sameCount = this.#measured.length > 0 && isAtMostOneRenamed(items, this.#items);
		if (!areTocItemsEqual(items, this.#items))
		{
			this.#items = items;
			this.#indexBySlug = new Map(items.map((item, index) => [item.slug, index]));
			this.#previewCache.clear();
			this.#options.onItems(items);
			if (!sameCount)
			{
				// The cached tops belong to the old list until the next measure.
				this.#measured = [];
			}

			if (this.#pinnedSlug !== null || this.#current >= items.length)
			{
				this.#updateCurrent();
			}
		}

		if (sameCount)
		{
			this.#measureLater();
		}
		else
		{
			this.#scheduleMeasure();
		}
	};

	#measureLater(): void
	{
		this.#stale = true;
		this.#clearRemeasure();
		this.#remeasureTimer = window.setTimeout(() => this.#guard(() => {
			this.#remeasureTimer = null;
			this.#scheduleMeasure();
		}), TOC_REMEASURE_DELAY_MS);
	}

	#clearRemeasure(): void
	{
		if (this.#remeasureTimer !== null)
		{
			window.clearTimeout(this.#remeasureTimer);
			this.#remeasureTimer = null;
		}
	}

	#itemPositions(): number[]
	{
		const positions: Map<string, number> = new Map();
		this.#headingEntries.forEach((entry) => positions.set(entry.slug, entry.pos));

		return this.#items.map((item) => positions.get(item.slug) ?? Number.MAX_SAFE_INTEGER);
	}

	#scheduleMeasure(): void
	{
		if (this.#measureFrame === null && !this.#destroyed)
		{
			this.#measureFrame = this.#requestFrame(() => this.#guard(this.#measure));
		}
	}

	#measure = (): void => {
		this.#measureFrame = null;
		this.#stale = false;
		this.#clearRemeasure();
		if (this.#destroyed)
		{
			return;
		}

		const root = this.#options.getEditorRoot();
		const inner = root ? findScrollContainer(root) : null;
		const scroller = inner ?? (root && this.#options.useViewport ? this.#viewportScroller() : null);
		if (!root || !scroller)
		{
			this.#detach();

			return;
		}

		const isViewport = scroller !== inner;
		this.#attach(root, scroller, isViewport);

		// The viewport starts at the top of the window, whatever the scroll of the document element.
		const scrollerTop = isViewport ? 0 : scroller.getBoundingClientRect().top;
		const scrollTop = scroller.scrollTop;
		const measured: MeasuredTocItem[] = [];
		const headings: Map<string, HTMLElement> = new Map();
		this.#items.forEach((item, index) => {
			const heading = this.#findHeading(root, item.slug);
			if (!heading)
			{
				return;
			}

			headings.set(item.slug, heading);
			const rect = heading.getBoundingClientRect();
			// A heading inside a collapsed section has no boxes and no place on the scroll axis.
			if (rect.width === 0 && rect.height === 0)
			{
				return;
			}

			measured.push({ index, top: rect.top - scrollerTop + scrollTop });
		});
		this.#headings = headings;
		measured.sort((a, b) => a.top - b.top);
		this.#measured = measured;

		const reserved = computeReservedTop(scroller);
		const containerTop = isViewport ? 0 : reserved.containerTop;
		const reservedTop = reserved.reservedTop;
		this.#thresholdOffset = reservedTop - containerTop + TOC_THRESHOLD_TOLERANCE_PX;
		this.#viewHeight = scroller.clientHeight;
		this.#scrollRange = Math.max(0, scroller.scrollHeight - scroller.clientHeight);

		const viewport = { top: reservedTop - containerTop, height: scroller.clientHeight };
		if (this.#viewport?.top !== viewport.top || this.#viewport?.height !== viewport.height)
		{
			this.#viewport = viewport;
			this.#options.onViewport(viewport);
		}

		this.#updateCurrent();
	};

	// The editor keeps the element of a heading while the heading stays, so it is looked up only when it is new.
	#findHeading(root: HTMLElement, slug: string): HTMLElement | null
	{
		const known = this.#headings.get(slug);
		if (known && known.id === slug && root.contains(known))
		{
			return known;
		}

		const heading = root.querySelector(`#${CSS.escape(slug)}`);

		return heading instanceof HTMLElement ? heading : null;
	}

	#handleScroll = (): void => {
		if (this.#scrollFrame !== null || this.#destroyed)
		{
			return;
		}

		this.#scrollFrame = this.#requestFrame(() => this.#guard(() => {
			this.#scrollFrame = null;
			if (this.#stale)
			{
				this.#measure();
			}
			else
			{
				this.#updateCurrent();
			}
		}));
	};

	#handleResize = (): void => {
		this.#guard(() => this.#scheduleMeasure());
	};

	#updateCurrent(): void
	{
		let index = -1;
		if (this.#pinnedSlug !== null)
		{
			index = this.#items.findIndex((item) => item.slug === this.#pinnedSlug);
			if (index === -1)
			{
				this.#unpin();
			}
		}

		if (this.#pinnedSlug === null && this.#scroller)
		{
			index = findCurrentTocIndex(this.#measured, this.#threshold(this.#scroller.scrollTop));
		}

		if (index !== this.#current)
		{
			this.#current = index;
			this.#options.onCurrent(index);
		}
	}

	#threshold(scrollTop: number): number
	{
		const top = this.#thresholdOffset;
		const zone = Math.min(this.#scrollRange, this.#viewHeight - top);
		if (zone <= 0)
		{
			return scrollTop + top;
		}

		const rest = this.#scrollRange - scrollTop;
		const passed = rest <= TOC_SCROLL_END_TOLERANCE_PX ? 1 : Math.min(Math.max(1 - rest / zone, 0), 1);

		return scrollTop + top + passed * (this.#viewHeight - top);
	}

	#viewportScroller(): HTMLElement | null
	{
		const scroller = document.scrollingElement ?? document.documentElement;

		return scroller instanceof HTMLElement ? scroller : null;
	}

	#attach(root: HTMLElement, scroller: HTMLElement, isViewport: boolean): void
	{
		if (root === this.#root && scroller === this.#scroller)
		{
			return;
		}

		this.#detach();
		this.#root = root;
		this.#scroller = scroller;
		// The document element gets no scroll events of its own: the window does.
		this.#scrollTarget = isViewport ? window : scroller;
		Event.bind(this.#scrollTarget, 'scroll', this.#handleScroll, { passive: true });
		if (isViewport)
		{
			// The height of the window changes without resizing the document element.
			Event.bind(window, 'resize', this.#handleResize);
		}

		if (Type.isFunction(window.ResizeObserver))
		{
			this.#resizeObserver = new ResizeObserver(this.#handleResize);
			this.#resizeObserver.observe(root);
			this.#resizeObserver.observe(scroller);
		}

		if (this.#pinnedSlug !== null)
		{
			this.#watchPin();
		}
	}

	#detach(): void
	{
		if (this.#scrollTarget)
		{
			Event.unbind(this.#scrollTarget, 'scroll', this.#handleScroll);
		}

		Event.unbind(window, 'resize', this.#handleResize);
		this.#scrollTarget = null;

		this.#resizeObserver?.disconnect();
		this.#resizeObserver = null;
		this.#root = null;
		this.#scroller = null;
	}

	#watchPin(): void
	{
		this.#stopPinWatch();
		const scroller = this.#scroller;
		if (scroller)
		{
			this.#releasePin = watchManualScroll(
				scroller,
				() => this.#guard(() => {
					this.#releasePin = null;
					this.#unpin();
					this.#updateCurrent();
				}),
				{ ignoreWithin: this.#ignoreRoot },
			);
		}
	}

	#stopPinWatch(): void
	{
		const release = this.#releasePin;
		this.#releasePin = null;
		release?.();
	}

	#unpin(): void
	{
		this.#pinnedSlug = null;
		this.#stopPinWatch();
	}

	#cancelFrames(): void
	{
		for (const frame of [this.#rebuildFrame, this.#measureFrame, this.#scrollFrame])
		{
			if (frame !== null)
			{
				this.#cancelFrame(frame);
			}
		}
		this.#rebuildFrame = null;
		this.#measureFrame = null;
		this.#scrollFrame = null;
		this.#clearRemeasure();
	}

	// The table of contents is an aid to reading: whatever breaks in it takes it off the page and never
	// reaches the document.
	#guard(action: () => void): void
	{
		if (this.#destroyed)
		{
			return;
		}

		try
		{
			action();
		}
		catch (error)
		{
			this.destroy();
			this.#options.onFailure(error);
		}
	}
}
