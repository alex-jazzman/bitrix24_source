import { computed, reactive } from 'ui.vue3';

import { branchHeight, ROW_HEIGHT, walkArea } from './branch-geometry';
import type { BranchPlace, BranchSource, TopRow } from './branch-geometry';
import type { SidebarDocument } from '../type';

// One scrolling tree of the panel: what it is drawn from, its top level, and the row the panel keeps in place
// when a batch of branches is laid in above it (null where nothing is kept in place).
export type BranchArea = {
	source: BranchSource,
	rows: () => TopRow[],
	selectedDocId: () => number | null,
};

// What the panel tells the window of its DOM: the scrolling box of a tree, the top of its first row in the
// coordinates of the box's content (null while the tree draws no rows), and a way to have the rows about to be
// drawn or let go come and leave at once, without the motion of a row group.
export type BranchWindowHost = {
	scrollerOf: (namespace: string) => HTMLElement | null,
	originOf: (namespace: string, scroller: HTMLElement) => number | null,
	holdMotion?: () => void,
};

type Stub = { height: number, measured: number | null };
type Sight = { top: number, bottom: number };
type Range = { from: number, to: number };
type Place = {
	key: string,
	namespace: string,
	collectionId: number,
	parentId: number | null,
	scroller: HTMLElement,
	spacer: boolean,
};

// The rows of a list to draw, the room the rows left out take above and below them, and between them: a
// pinned row far from the rows in sight is drawn alone, with the room of the rows skipped before it.
export type BranchRows = {
	rows: SidebarDocument[],
	head: number,
	tail: number,
	gaps: { [docId: number]: number },
};

function pathKey(collectionId: number, parentId: number | null): string
{
	return `${collectionId}:${parentId === null ? 'root' : parentId}`;
}

// The records of one call come in the order they were taken, and a busy page takes a few before the call is
// made: a list in a section still opening is out of the box, then in. Only the last one tells where it stands.
function latestRecords(records: IntersectionObserverEntry[]): IntersectionObserverEntry[]
{
	const latest = new Map();
	records.forEach((record) => latest.set(record.target, record));

	return [...latest.values()];
}

// Keeps the rows of a branch out of the DOM while the branch is out of sight: the list of children of an open
// node is either its rows or one stub exactly as tall as they are. A long list seen in part draws only the
// rows in sight, between two spacers as tall as the rows left out. The number of rows mounted follows the
// height of the panel, not the number of open branches or the length of a list.
//
// Rows or stub is decided by the geometry of the store whenever a batch of branches is laid in, in the same
// block, so that nothing is mounted only to be folded away and nothing visible starts as a stub. Scrolling
// is left to two observers per tree: a stub or a spacer coming within a screen of sight is mounted, a branch
// more than two screens away is folded back. A branch that holds the selected row, the row in focus or the row
// being renamed is never folded, and those rows are always drawn.
export class BranchWindow
{
	#areas: { [namespace: string]: BranchArea };
	#pathOf: (docId: number) => string[];
	#pinnedDocIds: () => Array<number | null>;
	#isDragging: () => boolean;
	#rowHeightOf: () => number;
	#stubs: { [key: string]: Stub } = reactive({});
	#ranges: { [key: string]: Range } = reactive({});
	#focus = reactive({ keys: [], docId: null });
	#pinned;
	#pinnedRows;
	#host: BranchWindowHost | null = null;
	#elements: Map<string, HTMLElement> = new Map();
	#spacers: Map<string, HTMLElement> = new Map();
	// Lists and spacers handed over before they are in the document, by their slot.
	#pending: Map<string, HTMLElement> = new Map();
	#places: WeakMap<HTMLElement, Place> = new WeakMap();
	#observers: Map<HTMLElement, Object> = new Map();
	// The box the panel named for each tree at the last layout: see #rebind().
	#hostScrollers: Map<string, HTMLElement> = new Map();

	constructor({ areas, pathOf, pinnedDocIds, isDragging = () => false, rowHeight = () => ROW_HEIGHT }: {
		areas: { [namespace: string]: BranchArea },
		pathOf: (docId: number) => string[],
		pinnedDocIds: () => Array<number | null>,
		isDragging?: () => boolean,
		rowHeight?: () => number,
	})
	{
		this.#areas = areas;
		this.#pathOf = pathOf;
		this.#pinnedDocIds = pinnedDocIds;
		this.#isDragging = isDragging;
		this.#rowHeightOf = rowHeight;
		this.#pinned = computed(() => {
			const keys = new Set(this.#focus.keys);
			for (const docId of pinnedDocIds())
			{
				const id = Number(docId);
				if (Number.isInteger(id) && id > 0)
				{
					this.#pathOf(id).forEach((key) => keys.add(key));
				}
			}

			return keys;
		});
		// The selected, the renamed and the focused rows and every row on the way down to them.
		this.#pinnedRows = computed(() => {
			const rows = new Set();
			if (this.#focus.docId !== null)
			{
				rows.add(this.#focus.docId);
				this.#focus.keys.forEach((key) => rows.add(Number(key.split(':')[1])));
			}
			for (const docId of pinnedDocIds())
			{
				const id = Number(docId);
				if (Number.isInteger(id) && id > 0)
				{
					rows.add(id);
					this.#pathOf(id).forEach((key) => rows.add(Number(key.split(':')[1])));
				}
			}

			return rows;
		});
	}

	setHost(host: BranchWindowHost | null): void
	{
		this.#host = host;
	}

	isStubbed(namespace: string, collectionId: number, parentId: number | null): boolean
	{
		if (this.#stubs[this.#key(namespace, collectionId, parentId)] === undefined)
		{
			return false;
		}

		return !this.#pinned.value.has(pathKey(collectionId, parentId));
	}

	// The height a branch had when it was folded, while its rows stay as they were; otherwise the one its rows
	// add up to.
	stubHeight(namespace: string, collectionId: number, parentId: number | null): number
	{
		const area = this.#areas[namespace];
		const height = area ? branchHeight(area.source, collectionId, parentId, new Map(), this.#rowHeightOf()) : 0;
		const stub = this.#stubs[this.#key(namespace, collectionId, parentId)];

		return stub?.measured !== null && stub?.measured !== undefined && stub.height === height
			? stub.measured
			: height
		;
	}

	rowsOf(namespace: string, collectionId: number, parentId: number | null, children: SidebarDocument[]): BranchRows
	{
		const range = this.#ranges[this.#key(namespace, collectionId, parentId)];
		const area = this.#areas[namespace];
		if (!range || !area)
		{
			return { rows: children, head: 0, tail: 0, gaps: {} };
		}

		const memo = new Map();
		const pinned = this.#pinnedRows.value;
		const rows = [];
		const gaps = {};
		let head = null;
		let room = 0;
		children.forEach((child, index) => {
			if (!this.#isDrawn(child, index, range, pinned))
			{
				room += this.#rowHeight(area.source, collectionId, child, memo);

				return;
			}

			if (head === null)
			{
				head = room;
			}
			else if (room > 0)
			{
				gaps[Number(child.id)] = room;
			}
			room = 0;
			rows.push(child);
		});

		return { rows, head: head ?? 0, tail: head === null ? 0 : room, gaps };
	}

	// The list of children of an open node, drawn (element) or gone (null).
	register(namespace: string, collectionId: number, parentId: number | null, element: HTMLElement | null): void
	{
		const key = this.#key(namespace, collectionId, parentId);
		const current = this.#elements.get(key) ?? this.#pending.get(key) ?? null;
		if (current === element)
		{
			return;
		}

		this.#pending.delete(key);
		if (current !== null)
		{
			this.#unobserve(current);
			this.#elements.delete(key);
		}

		if (element === null)
		{
			delete this.#stubs[key];
			delete this.#ranges[key];

			return;
		}

		this.#whenInDocument(key, element, () => {
			const scroller = this.#scrollerOf(namespace, element);
			if (!(scroller instanceof HTMLElement))
			{
				return;
			}

			this.#elements.set(key, element);
			this.#places.set(element, { key, namespace, collectionId, parentId, scroller, spacer: false });
			this.#observe(scroller, element);
		});
	}

	// The room above (head) or below (tail) the rows a list draws, drawn (element) or gone (null).
	registerSpacer(
		namespace: string,
		collectionId: number,
		parentId: number | null,
		edge: string,
		element: HTMLElement | null,
	): void
	{
		const key = this.#key(namespace, collectionId, parentId);
		const slot = `${key}|${edge}`;
		const current = this.#spacers.get(slot) ?? this.#pending.get(slot) ?? null;
		if (current === element)
		{
			return;
		}

		this.#pending.delete(slot);
		if (current !== null)
		{
			this.#unobserve(current);
			this.#spacers.delete(slot);
		}

		if (element === null)
		{
			return;
		}

		this.#whenInDocument(slot, element, () => {
			const scroller = this.#scrollerOf(namespace, element);
			if (!(scroller instanceof HTMLElement))
			{
				return;
			}

			this.#spacers.set(slot, element);
			this.#places.set(element, { key, namespace, collectionId, parentId, scroller, spacer: true });
			this.#observe(scroller, element);
		});
	}

	// Rows or stub for every open branch, by the store as it stands now and the part of each tree that will be
	// in sight once the panel has kept the selected row in place. A tree with no box to be seen in (the panel
	// hidden) is left as it is: there is no sight to decide by, and the first layout once it shows decides it.
	layout(): void
	{
		if (this.#host === null)
		{
			return;
		}

		const rowHeight = this.#rowHeightOf();
		const before = this.#shape();
		for (const [namespace, area] of Object.entries(this.#areas))
		{
			const scroller = this.#host.scrollerOf(namespace);
			if (scroller !== null && this.#hostScrollers.get(namespace) !== scroller)
			{
				this.#hostScrollers.set(namespace, scroller);
				this.#rebind(namespace);
			}

			if (scroller === null || !this.#hasGeometry(scroller))
			{
				continue;
			}

			const origin = this.#host.originOf(namespace, scroller);
			if (origin === null)
			{
				continue;
			}

			// Only what will be in sight: the screen of reserve around it is mounted by the observer right
			// after, as a task of its own, out of sight - one long task split in two.
			const rows = area.rows();
			const top = this.#keptTop(area, rows, scroller, origin, rowHeight);
			const sight = this.#sightOf(scroller, top, 0);
			const keep = this.#sightOf(scroller, top, 2);
			walkArea(
				area.source,
				rows,
				(place) => {
					this.#decide(namespace, { ...place, top: origin + place.top }, sight, keep);

					return false;
				},
				null,
				rowHeight,
			);
		}

		// Rows let go leave at once, the same as when the observers move the window: drawn for two more frames
		// beside the spacer that took their place, they pushed down the rows below, and the knowledge bases
		// after them flew across the panel to their place.
		if (this.#shape() !== before)
		{
			this.#host?.holdMotion?.();
		}
	}

	// What every list draws, whatever the order its entry was written in.
	#shape(): string
	{
		const sorted = (entries) => Object.keys(entries).sort().map((key) => [key, entries[key]]);

		return JSON.stringify([sorted(this.#ranges), sorted(this.#stubs)]);
	}

	destroy(): void
	{
		for (const [scroller, observer] of this.#observers)
		{
			observer.near.disconnect();
			observer.far.disconnect();
			observer.resize?.disconnect();
			scroller.removeEventListener('focusin', observer.onFocus);
			scroller.removeEventListener('focusout', observer.onFocus);
		}
		this.#observers.clear();
		this.#elements.clear();
		this.#spacers.clear();
		this.#pending.clear();
		this.#hostScrollers.clear();
		this.#host = null;
	}

	// The layout of the panel changes the box a tree scrolls in (the whole panel on the phone, its own area on
	// the wide layout), while the lists stay mounted: their observers move over to the new box, otherwise they
	// would keep judging by one that no longer scrolls.
	#rebind(namespace: string): void
	{
		for (const element of [...this.#elements.values(), ...this.#spacers.values()])
		{
			const place = this.#places.get(element);
			if (!place || place.namespace !== namespace)
			{
				continue;
			}

			const scroller = this.#scrollerOf(namespace, element);
			if (!(scroller instanceof HTMLElement) || scroller === place.scroller)
			{
				continue;
			}

			this.#unobserve(element);
			this.#places.set(element, { ...place, scroller });
			this.#observe(scroller, element);
		}
	}

	// A list mounted together with the row it hangs from is handed over before that row is in the document
	// (a batch of branches draws a whole chain in one patch): its box is looked up once the patch is done.
	#whenInDocument(slot: string, element: HTMLElement, attach: () => void): void
	{
		if (element.isConnected)
		{
			attach();

			return;
		}

		this.#pending.set(slot, element);
		queueMicrotask(() => {
			if (this.#pending.get(slot) !== element)
			{
				return;
			}

			this.#pending.delete(slot);
			if (element.isConnected)
			{
				attach();
			}
		});
	}

	// The box the panel scrolls a tree in, or the tree area the list is drawn in while the panel has not said.
	#scrollerOf(namespace: string, element: HTMLElement): HTMLElement | null
	{
		const scroller = this.#host?.scrollerOf(namespace) ?? null;

		return scroller?.contains(element) ? scroller : element.closest('.tree-scroll');
	}

	#key(namespace: string, collectionId: number, parentId: number | null): string
	{
		return `${namespace}|${pathKey(collectionId, parentId)}`;
	}

	// Where the top of the box will stand: the panel scrolls by as much as the rows above the selected row grow,
	// so the selected row keeps its place in sight.
	#keptTop(area: BranchArea, rows: TopRow[], scroller: HTMLElement, origin: number, rowHeight: number): number
	{
		const selected = area.selectedDocId();
		const node = selected ? scroller.querySelector(`.collection-tree [data-doc-id="${selected}"]`) : null;
		if (node === null)
		{
			return scroller.scrollTop;
		}

		let selectedTop = null;
		walkArea(
			area.source,
			rows,
			() => true,
			(docId, top) => {
				if (docId === selected)
				{
					selectedTop = top;
				}
			},
			rowHeight,
		);
		if (selectedTop === null)
		{
			return scroller.scrollTop;
		}

		return origin + selectedTop - (node.getBoundingClientRect().top - scroller.getBoundingClientRect().top);
	}

	// display: none on the panel or on a box above it leaves the box without a height.
	#hasGeometry(scroller: HTMLElement): boolean
	{
		return scroller.clientHeight > 0;
	}

	#sightOf(scroller: HTMLElement, top: number, reserve: number = 1): Sight
	{
		const screen = scroller.clientHeight;

		return { top: top - screen * reserve, bottom: top + screen * (1 + reserve) };
	}

	#isDrawn(child: SidebarDocument, index: number, range: Range, pinned: Set<number>): boolean
	{
		return (index >= range.from && index < range.to) || pinned.has(Number(child.id));
	}

	#rowHeight(source: BranchSource, collectionId: number, child: SidebarDocument, memo: Map<string, number>): number
	{
		const id = Number(child.id);

		const rowHeight = this.#rowHeightOf();

		return rowHeight + (source.isExpanded(id) ? branchHeight(source, collectionId, id, memo, rowHeight) : 0);
	}

	// A list already drawn out of sight is left to the far observer, so that the two screens of hysteresis hold.
	#decide(namespace: string, place: BranchPlace, sight: Sight, keep: Sight): void
	{
		const key = this.#key(namespace, place.collectionId, place.parentId);
		const inSight = place.top < sight.bottom && place.top + place.height > sight.top;
		if (inSight || this.#pinned.value.has(pathKey(place.collectionId, place.parentId)))
		{
			this.#draw(namespace, place, sight, keep);

			return;
		}

		if (this.#elements.has(key) && this.#stubs[key] === undefined)
		{
			return;
		}

		delete this.#ranges[key];
		this.#stubs[key] = { height: place.height, measured: null };
	}

	// The rows of a drawn list in sight, added to those it already draws within `keep`, and the open branches
	// under them. Rows it drew beyond `keep` go back into the spacers.
	#draw(namespace: string, place: BranchPlace, sight: Sight, keep: Sight): void
	{
		const { collectionId, parentId } = place;
		const key = this.#key(namespace, collectionId, parentId);
		const source = this.#areas[namespace].source;
		const children = source.children(collectionId, parentId);
		const memo = new Map();
		const tops = [];
		const heights = [];
		let from = children.length;
		let to = 0;
		let keptFrom = children.length;
		let keptTo = 0;
		let offset = place.top;
		children.forEach((child, index) => {
			const height = this.#rowHeight(source, collectionId, child, memo);
			if (offset < sight.bottom && offset + height > sight.top)
			{
				from = Math.min(from, index);
				to = index + 1;
			}
			if (offset < keep.bottom && offset + height > keep.top)
			{
				keptFrom = Math.min(keptFrom, index);
				keptTo = index + 1;
			}
			tops.push(offset);
			heights.push(height);
			offset += height;
		});

		// A list in the document with no range draws all its rows: those within `keep` stay drawn as well.
		const whole = this.#elements.has(key) ? { from: 0, to: children.length } : undefined;
		const drawn = this.#stubs[key] === undefined ? (this.#ranges[key] ?? whole) : undefined;
		const drawnFrom = drawn ? Math.max(drawn.from, keptFrom) : children.length;
		const drawnTo = drawn ? Math.min(drawn.to, keptTo) : 0;
		if (drawnFrom < drawnTo)
		{
			from = Math.min(from, drawnFrom);
			to = Math.max(to, drawnTo);
		}
		from = Math.min(from, to);

		delete this.#stubs[key];
		if (from === 0 && to >= children.length)
		{
			delete this.#ranges[key];
		}
		else if (drawn?.from !== from || drawn?.to !== to)
		{
			this.#ranges[key] = { from, to };
		}

		const pinned = this.#pinnedRows.value;
		children.forEach((child, index) => {
			const id = Number(child.id);
			if (this.#isDrawn(child, index, { from, to }, pinned) && source.isExpanded(id))
			{
				const rowHeight = this.#rowHeightOf();
				const branch = { collectionId, parentId: id, top: tops[index] + rowHeight };
				this.#decide(namespace, { ...branch, height: heights[index] - rowHeight }, sight, keep);
			}
		});
	}

	#observe(scroller: HTMLElement, element: HTMLElement): void
	{
		let observer = this.#observers.get(scroller);
		if (!observer)
		{
			// In shares of the box: the panel may be laid out collapsed and grow later.
			observer = {
				near: new IntersectionObserver(
					(records) => this.#onNear(scroller, records),
					{ root: scroller, rootMargin: '100% 0px' },
				),
				far: new IntersectionObserver(
					(records) => this.#onFar(scroller, records),
					{ root: scroller, rootMargin: '200% 0px' },
				),
				onFocus: (event: FocusEvent) => this.#onFocus(scroller, event),
				resize: typeof ResizeObserver === 'function'
					? new ResizeObserver(() => this.#onResize(scroller))
					: null,
				height: scroller.clientHeight,
				count: 0,
			};
			scroller.addEventListener('focusin', observer.onFocus);
			scroller.addEventListener('focusout', observer.onFocus);
			observer.resize?.observe(scroller);
			this.#observers.set(scroller, observer);
		}

		observer.near.observe(element);
		observer.far.observe(element);
		observer.count++;
	}

	// A box that grows - a section opening, a taller window - brings near the lists the observer already told
	// about while it was small, and drawn for that small sight: the observer would not tell again, so it is asked.
	#onResize(scroller: HTMLElement): void
	{
		const observer = this.#observers.get(scroller);
		if (!observer)
		{
			return;
		}

		const height = scroller.clientHeight;
		const grown = height > observer.height;
		observer.height = height;
		if (!grown)
		{
			return;
		}

		for (const element of [...this.#elements.values(), ...this.#spacers.values()])
		{
			if (this.#places.get(element)?.scroller === scroller)
			{
				observer.near.unobserve(element);
				observer.near.observe(element);
			}
		}
	}

	#unobserve(element: HTMLElement): void
	{
		const place = this.#places.get(element);
		const observer = place ? this.#observers.get(place.scroller) : null;
		if (!observer)
		{
			return;
		}

		observer.near.unobserve(element);
		observer.far.unobserve(element);
		observer.count--;
		if (observer.count === 0)
		{
			observer.near.disconnect();
			observer.far.disconnect();
			observer.resize?.disconnect();
			place.scroller.removeEventListener('focusin', observer.onFocus);
			place.scroller.removeEventListener('focusout', observer.onFocus);
			this.#observers.delete(place.scroller);
		}
	}

	// A stub or a spacer coming near draws the rows of its list in sight and decides the open branches under
	// them at once, from where the list stands: otherwise they would follow as stubs, a frame per level. Half a
	// screen more than the observer looks at: a spacer drawn up to its edge would stay "near" and not be told
	// again.
	#onNear(scroller: HTMLElement, records: IntersectionObserverEntry[]): void
	{
		if (!this.#hasGeometry(scroller))
		{
			return;
		}

		const view = scroller.getBoundingClientRect();
		const sight = this.#sightOf(scroller, scroller.scrollTop, 1.5);
		const keep = this.#sightOf(scroller, scroller.scrollTop, 2);
		let drawn = false;
		for (const record of latestRecords(records))
		{
			const place = record.isIntersecting ? this.#places.get(record.target) : null;
			const list = place ? this.#elements.get(place.key) : null;
			if (!list || (!place.spacer && this.#stubs[place.key] === undefined))
			{
				continue;
			}

			const { namespace, collectionId, parentId } = place;
			const top = list.getBoundingClientRect().top - view.top + scroller.scrollTop;
			const height = branchHeight(
				this.#areas[namespace].source,
				collectionId,
				parentId,
				new Map(),
				this.#rowHeightOf(),
			);
			this.#draw(namespace, { collectionId, parentId, top, height }, sight, keep);
			drawn = true;
		}

		// After the rows are asked for: the panel lets motion back once they are patched.
		if (drawn)
		{
			this.#host?.holdMotion?.();
		}
	}

	// A drag scrolls the panel under the pointer and drops into rows: nothing is folded away while it lasts.
	// A hidden box tells every list it is out of sight: nothing is folded for that either.
	#onFar(scroller: HTMLElement, records: IntersectionObserverEntry[]): void
	{
		if (this.#isDragging() || !this.#hasGeometry(scroller))
		{
			return;
		}

		let folded = false;
		for (const record of latestRecords(records))
		{
			const place = record.isIntersecting ? null : this.#places.get(record.target);
			if (
				!place
				|| place.spacer
				|| this.#stubs[place.key] !== undefined
				|| this.#pinned.value.has(pathKey(place.collectionId, place.parentId))
				|| this.#holdsPinnedRow(record.target)
			)
			{
				continue;
			}

			delete this.#ranges[place.key];
			this.#stubs[place.key] = {
				height: branchHeight(
					this.#areas[place.namespace].source,
					place.collectionId,
					place.parentId,
					new Map(),
					this.#rowHeightOf(),
				),
				measured: record.boundingClientRect.height,
			};
			folded = true;
		}

		if (folded)
		{
			this.#host?.holdMotion?.();
		}
	}

	// The way up from a row of "Shared with me" is not in the store the paths are read from: the rows drawn in
	// the list tell instead.
	#holdsPinnedRow(list: Element): boolean
	{
		return this.#pinnedDocIds().some((docId) => {
			const id = Number(docId);

			return Number.isInteger(id) && id > 0 && list.querySelector(`.tree-row[data-doc-id="${id}"]`) !== null;
		});
	}

	#onFocus(scroller: HTMLElement, event: FocusEvent): void
	{
		if (event.type === 'focusout' && scroller.contains(event.relatedTarget))
		{
			return;
		}

		// Read off the lists the row is drawn in rather than the store: a row of "Shared with me" knows its
		// parent but not the rest of the way up.
		const keys = [];
		let list = event.type === 'focusin' ? event.target?.closest?.('ul') : null;
		while (list instanceof HTMLElement && scroller.contains(list))
		{
			const place = this.#places.get(list);
			if (place)
			{
				keys.push(pathKey(place.collectionId, place.parentId));
			}
			list = list.parentElement?.closest('ul') ?? null;
		}
		if (keys.join() !== this.#focus.keys.join())
		{
			this.#focus.keys = keys;
		}

		const row = event.type === 'focusin' ? event.target?.closest?.('[data-doc-id]') : null;
		const docId = row ? Number(row.dataset.docId) : null;
		const focused = Number.isInteger(docId) && docId > 0 ? docId : null;
		if (focused !== this.#focus.docId)
		{
			this.#focus.docId = focused;
		}
	}
}
