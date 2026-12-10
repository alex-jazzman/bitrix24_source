import { Event } from 'main.core';
import { defineComponent, nextTick } from 'ui.vue3';

import {
	ActionPanelPosition,
	GRID_VIEW_KEY,
	GridDensity,
	GridLayout,
	LoadingState,
	PaginationMode,
	ServiceColumnWidth,
} from '../const/const';
import { getFillHeight } from '../lib/fill-height/fill-height';
import {
	getRevealShift,
	getRowArea,
	getSettledBounds,
	revealFocus,
	type Bounds,
	type Cover,
} from '../lib/focus/reveal-focus';
import { freezePanel, PanelMotion } from '../lib/panel-motion/panel-motion';
import {
	getRowAt,
	getRowTops,
	getRowWindow,
	holdRowWindow,
	isSameWindow,
	readRowLayout,
	type RowWindow,
	type ScrollDirection,
} from '../lib/row-window/row-window';
import { afterScroll } from '../lib/scroll-activity/scroll-activity';
import { findSeenGroup, findStuckGroup, getStuckPush, readGroupHeaders } from '../lib/sticky-group/sticky-group';
import { watchUserBalloons } from '../lib/user-balloon/user-balloon';
import { findScroller, WindowPin, type PinElements } from '../lib/window-pin/window-pin';
import { useGridStore } from '../model/grid/grid';
import { type BodyEntry, type GridView, type GroupReveal, type RowId } from '../model/grid/types';
import { ActionPanel } from '../component/action-panel/action-panel';
import { EmptyState } from '../component/empty-state/empty-state';
import { GridFooter } from '../component/grid-footer/grid-footer';
import { GridTable } from '../component/grid-table/grid-table';
import { InfiniteLoader } from '../component/infinite-loader/infinite-loader';
import { ScrollEar } from '../component/scroll-ear/scroll-ear';
import { ShowMoreRow } from '../component/show-more-row/show-more-row';

import './app.css';

type ViewportMetrics = {
	scrollLeft: number,
	maxScrollLeft: number,
	scrolledY: boolean,
	headerHeight: number,
	scrollbarHeight: number,
	viewportWidth: number,
	viewportHeight: number,
	windowHeight: number,
	fillHeight: number | null,
	rowOffset: number,
	rowAreaHeight: number,
	rowHeight: number,
};

// The room the rows leave for the tab of an ear, px: the tab itself is 80px tall.
const EAR_MIN_ROOM = 160;

const DEFAULT_ROW_HEIGHT = {
	[GridDensity.Large]: 63,
	[GridDensity.Medium]: 53,
};

/**
 * The most rows a table renders all at once: a page of the usual size. A table grown past it by
 * "show more" or by a larger page renders only the rows in sight, as a feed does.
 */
const FULL_RENDER_ROWS = 50;

/** The rows measured right as they render, a frame at most: the rows of a window settle in a pass or two. */
const MAX_RENDER_PASSES = 4;

/** How long the rows glide to the header of a group, ms, eased out as the ears glide the table sideways. */
const GROUP_GLIDE_DURATION = 300;

/** How far the header of a group may stand from its place at rest, px, before it is set right. */
const GROUP_PLACE_TOLERANCE = 1;

export const App = defineComponent({
	name: 'UiDataGridApp',
	components: {
		ActionPanel,
		EmptyState,
		GridFooter,
		GridTable,
		InfiniteLoader,
		ScrollEar,
		ShowMoreRow,
	},
	provide(): { [key: string]: GridView }
	{
		return {
			[GRID_VIEW_KEY]: { getSeenGroupKey: (): string | null => this.getSeenGroupKey() },
		};
	},
	setup()
	{
		return {
			grid: useGridStore(),
			motion: new PanelMotion(),
			watcher: {
				frame: null as number | null,
				measureFrame: null as number | null,
				rowsFrame: null as number | null,
				/** The rows measured in the next frame are measured anew, the grid has changed its width. */
				rowsResized: false,
				revealFrame: null as number | null,
				/** The frame of the glide to the header of a group, and the count of the requests: a new one stops it. */
				groupRevealFrame: null as number | null,
				groupRevealCount: 0,
				/** The frame reads the scroll of the grid too, not only the rows the window shows. */
				readsScroll: false,
				resizeObserver: null as ResizeObserver | null,
				pin: null as WindowPin | null,
				/** The bulk panel on screen, the leaving one too: it follows the window till it is gone. */
				panel: null as HTMLElement | null,
				/** The block of the page an inline grid scrolls in, when not the document: its rows are seen through it. */
				scroller: null as HTMLElement | null,
				stopBalloons: null as (() => void) | null,
				/**
				 * The heights of the rows measured on screen, by their ids: a row of a wrapped column is as
				 * tall as its text. Out of the reactive state, a change of them counts by `rowHeightsVersion`.
				 */
				rowHeights: new Map<RowId, number>(),
				/** Where the rows were from the top of the body when they were last measured, by their ids. */
				rowPositions: new Map<RowId, number>(),
				/** In a callback of the resize observer: rows measured there would resize what it observes. */
				isResizing: false,
				/** The measures of the rows rendered in this frame, which stop at a few however the rows go on. */
				renderPasses: 0,
			},
		};
	},
	data(): ViewportMetrics & {
		viewport: HTMLElement | null,
		isPrinting: boolean,
		rowWindow: RowWindow | null,
		scrollDirection: ScrollDirection,
		rowHeightsVersion: number,
		rowEstimate: number,
		stuckGroupKey: string | null,
		groupPush: { key: string, push: number } | null,
		isHeaderCovered: boolean,
	}
	{
		return {
			viewport: null,
			isPrinting: false,
			/** Taken from the window in sight only when it changes: a scroll within the same rows renders nothing. */
			rowWindow: null,
			/** Where the rows go while they are scrolled: the window keeps its margin ahead of them. */
			scrollDirection: 0,
			rowHeightsVersion: 0,
			/**
			 * The height a row not yet seen counts by: the mean of the first rows measured, kept till the rows are
			 * measured anew. The mean of the rows on screen moves with every scroll, and with it every row left
			 * out above them, which would move the rows seen.
			 */
			rowEstimate: 0,
			/** The panel over the header has come in whole: the titles under it are hidden only then. */
			isHeaderCovered: false,
			/** The group whose header is seen stuck under the header of the table over its rows, the group open. */
			stuckGroupKey: null,
			/** The stuck header the next one pushes up, and by how much, px. */
			groupPush: null,
			scrollLeft: 0,
			maxScrollLeft: 0,
			scrolledY: false,
			headerHeight: 0,
			scrollbarHeight: 0,
			viewportWidth: 0,
			viewportHeight: 0,
			windowHeight: 0,
			fillHeight: null,
			rowOffset: 0,
			rowAreaHeight: 0,
			rowHeight: 0,
		};
	},
	computed: {
		isViewportLayout(): boolean
		{
			return this.grid.layout === GridLayout.Viewport;
		},
		hasPanel(): boolean
		{
			return this.grid.selectedCount > 0 || Boolean(this.grid.groupProgress);
		},
		isTopPanel(): boolean
		{
			return this.grid.actionPanelPosition === ActionPanelPosition.Top;
		},
		isInfinite(): boolean
		{
			return this.grid.paginationMode === PaginationMode.Infinite;
		},
		/**
		 * A feed and a table grown past a page render the rows in sight only; print takes them all. The rows count,
		 * not the headers of the groups and the lines of the tree: a page grouped is still the page. The placeholders
		 * count as the rows they stand for: groups open on rows not yet loaded are a long list as well, and the first
		 * placeholder of each asks for its rows as it is rendered.
		 */
		isWindowed(): boolean
		{
			return !this.isPrinting && (this.isInfinite || this.grid.rowEntryCount > FULL_RENDER_ROWS);
		},
		visibleWindow(): RowWindow | null
		{
			if (!this.isWindowed)
			{
				return null;
			}

			return getRowWindow(this.rowOffset, this.rowAreaHeight, this.rowTops, this.scrollDirection);
		},
		/** Each row counts by the height it was measured on screen, or by the estimate until it has been. */
		rowTops(): number[]
		{
			if (!this.isWindowed)
			{
				return [];
			}

			void this.rowHeightsVersion;
			const entries = this.grid.bodyEntries;
			const heights = this.watcher.rowHeights;
			const mean = this.rowEstimate || this.effectiveRowHeight;

			return getRowTops(entries.length, (index: number): number => heights.get(entries[index].key) ?? mean);
		},
		effectiveRowHeight(): number
		{
			return this.rowHeight || DEFAULT_ROW_HEIGHT[this.grid.density];
		},
		isEmpty(): boolean
		{
			return !this.grid.isLoading && this.grid.bodyEntries.length === 0;
		},
		hasShowMore(): boolean
		{
			return this.grid.features.footer && !this.isInfinite && this.grid.grouping === null
				&& this.grid.hasMorePages && !this.isEmpty;
		},
		/**
		 * The ears need room for their tab: a table of a few rows, as in a chat or a text, scrolls
		 * sideways by its scrollbar and the touchpad instead.
		 */
		hasEars(): boolean
		{
			return this.grid.features.scrollEars
				&& this.viewportHeight - this.headerHeight - this.scrollbarHeight >= EAR_MIN_ROOM;
		},
		/** A grid taller than the window keeps the tabs in the middle of the window, a shorter one in its own. */
		earsFollowWindow(): boolean
		{
			return !this.isViewportLayout && this.viewportHeight > this.windowHeight;
		},
		canScrollLeft(): boolean
		{
			return this.scrollLeft > 1;
		},
		canScrollRight(): boolean
		{
			return this.scrollLeft < this.maxScrollLeft - 1;
		},
		rootStyle(): { [property: string]: string } | null
		{
			if (!this.isViewportLayout)
			{
				return null;
			}

			if (this.grid.height !== null)
			{
				return { height: `${this.grid.height}px` };
			}

			return this.fillHeight === null ? null : { height: `${this.fillHeight}px` };
		},
		bodyStyle(): { [property: string]: string }
		{
			// The bulk panel leaves the grips and the checkbox of the page in sight.
			const panelLeft = (this.grid.hasDragColumn ? ServiceColumnWidth.Drag : 0)
				+ (this.grid.hasCheckboxColumn ? ServiceColumnWidth.Checkbox : 0);

			return {
				'--ui-data-grid-header-height': `${this.headerHeight}px`,
				'--ui-data-grid-scrollbar-height': `${this.scrollbarHeight}px`,
				'--ui-data-grid-pinned-width': `${this.grid.pinnedWidth}px`,
				'--ui-data-grid-viewport-width': `${this.viewportWidth}px`,
				'--ui-data-grid-row-height': `${this.effectiveRowHeight}px`,
				'--ui-data-grid-top-panel-left': `${panelLeft}px`,
			};
		},
	},
	watch: {
		'grid.layout': function(): void
		{
			void nextTick((): void => {
				this.togglePin();
				this.measure(true);
			});
		},
		'grid.selectedCount': function(count: number, previous: number): void
		{
			this.scheduleMeasure();
			// The bulk panel comes over the rows following the window or narrows the frame: the focus stays seen.
			if (count > 0 && previous === 0)
			{
				void nextTick((): void => this.scheduleReveal());
			}
		},
		earsFollowWindow: 'scheduleMeasure',
		'grid.bodyEntries': function(): void
		{
			this.pruneRowHeights();
			this.scheduleMeasure();
		},
		'grid.revealRowId': function(rowId: RowId | null): void
		{
			if (rowId !== null)
			{
				void nextTick((): void => this.revealRow(rowId));
			}
		},
		'grid.groupReveal': function(reveal: GroupReveal | null): void
		{
			if (reveal !== null)
			{
				void nextTick((): void => this.revealGroup(reveal));
			}
		},
		'grid.tableWidth': 'forgetRowHeights',
		'grid.density': 'forgetRowHeights',
		'grid.columns': 'forgetRowHeights',
		'grid.hiddenColumnIds': 'forgetRowHeights',
		'grid.loading': function(loading: string): void
		{
			if (loading === LoadingState.Replace && this.isViewportLayout)
			{
				this.getViewport().scrollTop = 0;
			}
		},
		visibleWindow: {
			immediate: true,
			handler(visibleWindow: RowWindow | null): void
			{
				const rowWindow = visibleWindow && holdRowWindow(
					this.rowWindow,
					this.rowOffset,
					this.rowAreaHeight,
					this.rowTops,
					this.scrollDirection,
				);
				if (!isSameWindow(rowWindow, this.rowWindow))
				{
					this.rowWindow = rowWindow;
				}
			},
		},
		// Read off the rows still on screen before the window first renders: "show more" is pressed at the end
		// of the rows, and a window at their start would blank the screen for a frame.
		isWindowed: {
			flush: 'pre',
			handler(isWindowed: boolean): void
			{
				if (isWindowed && this.$el)
				{
					this.readRowOffset();
				}
			},
		},
	},
	mounted(): void
	{
		Event.bind(window, 'scroll', this.handleWindowScroll, { passive: true });
		this.viewport = this.getViewport();
		this.watcher.resizeObserver = new ResizeObserver((): void => {
			this.watcher.isResizing = true;
			this.measure(true);
			requestAnimationFrame((): void => {
				this.watcher.isResizing = false;
			});
		});
		this.watcher.resizeObserver.observe(this.getViewport());
		this.watcher.resizeObserver.observe(this.getTable());
		Event.bind(window, 'resize', this.handleWindowResize);
		Event.bind(window, 'beforeprint', this.handleBeforePrint);
		Event.bind(window, 'afterprint', this.handleAfterPrint);
		this.watcher.pin = new WindowPin((): PinElements | null => this.getPinElements());
		this.watcher.stopBalloons = watchUserBalloons(this.$el as HTMLElement);
		this.togglePin();
		this.measure(true);
	},
	beforeUnmount(): void
	{
		this.viewport = null;
		this.watcher.resizeObserver?.disconnect();
		this.watcher.pin?.stop();
		this.motion.stop();
		this.unbindScroller();
		this.watcher.stopBalloons?.();
		Event.unbind(window, 'resize', this.handleWindowResize);
		Event.unbind(window, 'beforeprint', this.handleBeforePrint);
		Event.unbind(window, 'afterprint', this.handleAfterPrint);
		Event.unbind(window, 'scroll', this.handleWindowScroll, { passive: true });
		if (this.watcher.frame !== null)
		{
			cancelAnimationFrame(this.watcher.frame);
		}

		if (this.watcher.measureFrame !== null)
		{
			cancelAnimationFrame(this.watcher.measureFrame);
		}

		if (this.watcher.rowsFrame !== null)
		{
			cancelAnimationFrame(this.watcher.rowsFrame);
		}

		if (this.watcher.revealFrame !== null)
		{
			cancelAnimationFrame(this.watcher.revealFrame);
		}

		this.stopGroupReveal();
	},
	methods: {
		/**
		 * Measures in the frame that lays out the change anyway: read right after the render, the sizes
		 * would force a layout of the new rows in the task that rendered them.
		 */
		scheduleMeasure(): void
		{
			if (this.watcher.measureFrame !== null)
			{
				return;
			}

			this.watcher.measureFrame = requestAnimationFrame((): void => {
				this.watcher.measureFrame = null;
				this.measure();
			});
		},
		/**
		 * The rows alone, in a frame of their own: the window moves while the rows are scrolled and the rest of
		 * the grid stays as it was. Measured right in a callback of the resize observer, new heights would move
		 * the rows it observes in the same frame again.
		 */
		scheduleRowsMeasure(isResized: boolean = false): void
		{
			this.watcher.rowsResized ||= isResized;
			if (this.watcher.rowsFrame !== null)
			{
				return;
			}

			this.watcher.rowsFrame = requestAnimationFrame((): void => {
				this.watcher.rowsFrame = null;
				const resized = this.watcher.rowsResized;
				this.watcher.rowsResized = false;
				this.measureRows(resized);
			});
		},
		getViewport(): HTMLElement
		{
			return this.$refs.viewport as HTMLElement;
		},
		getTable(): HTMLTableElement
		{
			return (this.$refs.table as { $el: HTMLTableElement }).$el;
		},
		getPinElements(): PinElements | null
		{
			const root = this.$el as HTMLElement | null;
			if (!root)
			{
				return null;
			}

			return {
				root,
				body: this.$refs.body as HTMLElement,
				viewport: this.getViewport(),
				table: this.getTable(),
				panel: this.watcher.panel,
				ear: this.earsFollowWindow ? (this.$refs.ear as { $el: HTMLElement } | undefined)?.$el ?? null : null,
				moved: {
					header: [this.getTable().tHead, this.$refs.plate, this.$refs.headerShadow, this.$refs.topPanel]
						.filter(Boolean) as HTMLElement[],
					panel: this.watcher.panel ? [this.watcher.panel] : [],
					ear: [...root.querySelectorAll<HTMLElement>('.ui-data-grid-scroll-ear.--follow-window > .ui-data-grid-scroll-ear__tab')],
				},
			};
		},
		/** The viewport layout scrolls in its own frame; the inline one goes with the page and follows the window. */
		togglePin(): void
		{
			this.unbindScroller();
			if (this.isViewportLayout)
			{
				this.watcher.pin?.stop();
			}
			else
			{
				this.watcher.pin?.start();
				this.bindScroller();
			}
		},
		/** A block scrolling on its own scrolls the rows of an inline grid as the page does; its scroll does not bubble. */
		bindScroller(): void
		{
			this.watcher.scroller = findScroller(this.$el as HTMLElement);
			if (this.watcher.scroller)
			{
				Event.bind(this.watcher.scroller, 'scroll', this.handleWindowScroll, { passive: true });
			}
		},
		unbindScroller(): void
		{
			if (this.watcher.scroller)
			{
				Event.unbind(this.watcher.scroller, 'scroll', this.handleWindowScroll, { passive: true });
				this.watcher.scroller = null;
			}
		},
		/**
		 * Reads the sizes the grid lays itself out by. The height down to the bottom of the window
		 * depends on the page and the window only, so new rows do not measure it again.
		 */
		measure(withFillHeight: boolean = false): void
		{
			const viewport = this.getViewport();
			const header = this.getTable().tHead;

			if (withFillHeight && this.grid.height === null)
			{
				this.fillHeight = this.isViewportLayout ? getFillHeight(this.$el as HTMLElement) : null;
			}

			this.headerHeight = header?.offsetHeight ?? 0;
			this.scrollbarHeight = viewport.offsetHeight - viewport.clientHeight;
			this.viewportHeight = viewport.clientHeight;
			this.windowHeight = document.documentElement.clientHeight;
			this.scheduleRowsMeasure(viewport.clientWidth !== this.viewportWidth);
			this.viewportWidth = viewport.clientWidth;
			this.readScroll();
			this.watcher.pin?.update();
		},
		/**
		 * The rows of the window are measured as soon as they are rendered, before they are painted: a row that
		 * came out taller or shorter than it was counted moves the rows under it, and the scroll is made up for
		 * it in the same frame.
		 */
		handleRowsRendered(): void
		{
			// A group collapsed or expanded, or rows come, move the headers: which one is stuck is read anew.
			if (this.grid.grouping !== null)
			{
				this.scheduleRead(true);
			}

			if (!this.isWindowed)
			{
				return;
			}

			if (this.watcher.isResizing || this.watcher.renderPasses >= MAX_RENDER_PASSES)
			{
				this.scheduleRowsMeasure();

				return;
			}

			if (this.watcher.renderPasses === 0)
			{
				requestAnimationFrame((): void => {
					this.watcher.renderPasses = 0;
				});
			}

			this.watcher.renderPasses++;
			this.measureRows();
		},
		/**
		 * The heights of the rows on screen and their mean. A row that is gone keeps its height for the
		 * window to count by; a change of the width of the grid takes all the heights back, the texts wrap
		 * anew in it.
		 *
		 * The rows of a window are counted by the mean height until they have been on screen, so the rows a
		 * scroll brings may move the ones seen: the first row seen keeps its place on screen, the scroll goes
		 * by as much as the rows above it have moved since they were measured.
		 */
		measureRows(isResized: boolean = false): void
		{
			const heights = this.watcher.rowHeights;
			let changed = isResized && heights.size > 0;
			if (changed)
			{
				heights.clear();
				this.rowEstimate = 0;
			}

			const entries = this.grid.bodyEntries;
			const layout = readRowLayout(
				this.getTable().tBodies[0],
				(element: HTMLElement): RowId | null => {
					return entries[Number(element.getAttribute('aria-rowindex')) - 2]?.key ?? null;
				},
				this.rowOffset,
				this.watcher.rowPositions,
			);
			for (const [id, height] of layout.heights)
			{
				if (Math.abs((heights.get(id) ?? -1) - height) > 0.5)
				{
					heights.set(id, height);
					changed = true;
				}
			}

			this.watcher.rowPositions = layout.positions;
			// At the top of the rows the new ones above come into sight rather than push the seen ones away.
			const shift = layout.shift ?? 0;
			if (this.isWindowed && Math.abs(shift) >= 1 && this.rowOffset > 0)
			{
				this.scrollRowsBy(shift);
			}

			this.rowHeight = layout.mean;
			if (this.rowEstimate === 0 && layout.mean > 0)
			{
				this.rowEstimate = this.rowHeight;
			}

			if (changed)
			{
				this.rowHeightsVersion++;
			}
		},
		/**
		 * Brings a row into sight, as one just added: a row on screen stays where it is, one out of sight comes to the
		 * middle of the area the rows are seen in, one out of the window of rows comes there by its place in the list.
		 */
		revealRow(rowId: RowId): void
		{
			this.grid.reveal(null);
			const index = this.grid.entryIndexes.get(String(rowId));
			if (index === undefined)
			{
				return;
			}

			const element = this.getTable().tBodies[0]?.querySelector<HTMLElement>(
				`[data-testid="ui-data-grid-row-${CSS.escape(String(rowId))}"]`,
			);
			if (!element)
			{
				this.scrollRowsBy((this.rowTops[index] ?? 0) - this.rowOffset - this.rowAreaHeight / 2);

				return;
			}

			const bounds = element.getBoundingClientRect();
			const area = this.isViewportLayout
				? this.getViewport().getBoundingClientRect()
				: { top: 0, bottom: document.documentElement.clientHeight };
			const top = area.top + (this.isViewportLayout ? this.headerHeight : 0);
			if (bounds.top < top || bounds.bottom > area.bottom)
			{
				this.scrollRowsBy(bounds.top - top - (area.bottom - top - bounds.height) / 2);
			}
		},
		/**
		 * Brings the header of a group to the top of the rows seen, or only into sight, at once or gliding a few
		 * frames; there it flashes and takes the focus, as asked. The window of rows renders and measures rows on the
		 * way, which moves them, so the place of the header is read anew in every frame, and a long way is gone at
		 * once but for its last screen, so the window does not render every row on it. At rest the header is set
		 * right once more: the rows of the group opened have come, those above have their own heights by then. A new
		 * request stops the one under way.
		 */
		revealGroup(reveal: GroupReveal): void
		{
			this.grid.forgetGroupReveal();
			this.stopGroupReveal();
			const count = this.watcher.groupRevealCount;
			const distance = this.getGroupDistance(reveal);
			if (distance === null)
			{
				return;
			}

			if (!reveal.smooth)
			{
				// The keyboard does not wait for the rest: a held key goes from group to group.
				this.scrollRowsWithin(distance);
				void nextTick((): void => this.arriveAtGroup(reveal, count));

				return;
			}

			if (Math.abs(distance) <= GROUP_PLACE_TOLERANCE || matchMedia('(prefers-reduced-motion: reduce)').matches)
			{
				this.scrollRowsWithin(distance);
				this.settleAtGroup(reveal, count);

				return;
			}

			const area = getRowArea(this.getViewport());
			const screen = Math.max(0, area.bottom - area.top);
			if (Math.abs(distance) > 2 * screen)
			{
				this.scrollRowsWithin(distance - Math.sign(distance) * screen);
			}

			const start = performance.now();
			let eased = 0;
			const glide = (time: number): void => {
				this.watcher.groupRevealFrame = null;
				const rest = this.getGroupDistance(reveal);
				if (count !== this.watcher.groupRevealCount || rest === null)
				{
					return;
				}

				const progress = Math.min(1, Math.max(0, (time - start) / GROUP_GLIDE_DURATION));
				const next = 1 - (1 - progress) ** 3;
				// The frame goes the share of the rest that the easing goes of what was left of the way.
				const step = progress < 1 ? rest * (next - eased) / (1 - eased) : rest;
				eased = next;
				const moved = this.scrollRowsWithin(step);
				// At an end of the list the rows go no farther, and the glide ends there.
				if (progress < 1 && (Math.abs(step) < 1 || Math.abs(moved) >= 0.5))
				{
					this.watcher.groupRevealFrame = requestAnimationFrame(glide);

					return;
				}

				this.settleAtGroup(reveal, count);
			};
			this.watcher.groupRevealFrame = requestAnimationFrame(glide);
		},
		/** At rest the header of a group is set right once more if it has moved, then flashed and focused. */
		settleAtGroup(reveal: GroupReveal, count: number): void
		{
			afterScroll((): void => {
				if (count !== this.watcher.groupRevealCount)
				{
					return;
				}

				const distance = this.getGroupDistance(reveal);
				if (distance !== null && Math.abs(distance) > GROUP_PLACE_TOLERANCE)
				{
					this.scrollRowsWithin(distance);
				}

				void nextTick((): void => this.arriveAtGroup(reveal, count));
			});
		},
		/** The header of a group brought into sight flashes and takes the focus, rendered by then or a frame later. */
		arriveAtGroup(reveal: GroupReveal, count: number, isRetry: boolean = false): void
		{
			if (count !== this.watcher.groupRevealCount)
			{
				return;
			}

			const element = this.getGroupElement(this.getGroupIndex(reveal.key));
			if (!element && !isRetry)
			{
				this.watcher.groupRevealFrame = requestAnimationFrame((): void => {
					this.watcher.groupRevealFrame = null;
					this.arriveAtGroup(reveal, count, true);
				});

				return;
			}

			if (reveal.highlight)
			{
				this.grid.highlightGroup(reveal.key);
			}

			if (reveal.focus)
			{
				element?.focus({ preventScroll: true });
			}
		},
		stopGroupReveal(): void
		{
			this.watcher.groupRevealCount++;
			if (this.watcher.groupRevealFrame !== null)
			{
				cancelAnimationFrame(this.watcher.groupRevealFrame);
				this.watcher.groupRevealFrame = null;
			}
		},
		getGroupIndex(groupKey: string): number
		{
			return this.grid.bodyEntries.findIndex((entry: BodyEntry): boolean => {
				return entry.kind === 'group' && entry.group.key === groupKey;
			});
		},
		getGroupElement(index: number): HTMLElement | null
		{
			if (index === -1)
			{
				return null;
			}

			return this.getTable().tBodies[0]?.querySelector<HTMLElement>(
				`:scope > tr.ui-data-grid-group-row[aria-rowindex="${index + 2}"]`,
			) ?? null;
		},
		/**
		 * Where the header of a group stands on the screen: its row as rendered (the row, not its cells, which stick
		 * to the top of the frame), or else the place the window of rows counts for it.
		 */
		getGroupPlace(groupKey: string): { top: number, bottom: number } | null
		{
			const index = this.getGroupIndex(groupKey);
			const body = this.getTable().tBodies[0];
			if (index === -1 || !body)
			{
				return null;
			}

			const element = this.getGroupElement(index);
			if (element)
			{
				const { top, bottom } = element.getBoundingClientRect();

				return { top, bottom };
			}

			if (!this.isWindowed || index + 1 >= this.rowTops.length)
			{
				return null;
			}

			const bodyTop = body.getBoundingClientRect().top;

			return { top: bodyTop + this.rowTops[index], bottom: bodyTop + this.rowTops[index + 1] };
		},
		/** How far the rows are to scroll for the header of a group to stand where it is asked to; null for no header. */
		getGroupDistance(reveal: GroupReveal): number | null
		{
			const place = this.getGroupPlace(reveal.key);
			if (place === null)
			{
				return null;
			}

			const area = getRowArea(this.getViewport());

			return reveal.align === 'top'
				? place.top - area.top
				: getRevealShift(place.top, place.bottom, area.top, area.bottom);
		},
		/**
		 * Scrolls the rows as scrollRowsBy does and reads where they are then: the scroll stops at the ends of the
		 * list, and the window would go on past them. Tells how far the rows went.
		 */
		scrollRowsWithin(distance: number): number
		{
			const before = this.getRowScroll();
			this.scrollRowsBy(distance);
			const moved = this.getRowScroll() - before;
			if (this.isWindowed)
			{
				this.readRowOffset();
			}

			return moved;
		},
		getRowScroll(): number
		{
			if (this.isViewportLayout)
			{
				return this.getViewport().scrollTop;
			}

			return this.watcher.scroller ? this.watcher.scroller.scrollTop : window.scrollY;
		},
		/** Scrolls the rows where they scroll: the frame of the viewport layout, or the page or block of the inline one. */
		scrollRowsBy(distance: number): void
		{
			if (this.isViewportLayout)
			{
				this.getViewport().scrollTop += distance;
			}
			else if (this.watcher.scroller)
			{
				this.watcher.scroller.scrollTop += distance;
			}
			else
			{
				window.scrollBy(0, distance);
			}

			this.rowOffset += distance;
		},
		/** The rows of another layout of the columns or another density are measured again. */
		forgetRowHeights(): void
		{
			this.watcher.rowHeights.clear();
			this.rowEstimate = 0;
			this.rowHeightsVersion++;
			this.scheduleMeasure();
		},
		/** The heights of the rows no longer in the list are let go. */
		pruneRowHeights(): void
		{
			const heights = this.watcher.rowHeights;
			const entries = this.grid.bodyEntries;
			if (heights.size <= entries.length)
			{
				return;
			}

			const ids = new Set<RowId>(entries.map((entry: BodyEntry): RowId => entry.key));
			for (const id of heights.keys())
			{
				if (!ids.has(id))
				{
					heights.delete(id);
				}
			}
		},
		readScroll(): void
		{
			const viewport = this.getViewport();

			this.scrollLeft = Math.abs(viewport.scrollLeft);
			this.maxScrollLeft = viewport.scrollWidth - viewport.clientWidth;
			this.scrolledY = viewport.scrollTop > 0;
			if (this.isWindowed)
			{
				this.readRowOffset();
			}

			this.readStuckGroup();
		},
		/** The header of a group sticks only in the frame of the grid: the inline layout has the window to scroll. */
		/** The group of the first row seen under the header of the table, read when asked. */
		getSeenGroupKey(): string | null
		{
			const body = this.getTable().tBodies[0];
			if (this.grid.grouping === null || !body)
			{
				return null;
			}

			const seen = findSeenGroup(readGroupHeaders(body), getRowArea(this.getViewport()).top);
			const entry = seen === null ? null : this.grid.bodyEntries[seen.index];

			return entry?.kind === 'group' ? entry.group.key : null;
		},
		readStuckGroup(): void
		{
			const { key, groupPush } = this.readStuckHeaders();
			if (key !== this.stuckGroupKey)
			{
				this.stuckGroupKey = key;
			}

			if (groupPush?.key !== this.groupPush?.key || groupPush?.push !== this.groupPush?.push)
			{
				this.groupPush = groupPush;
			}
		},
		/**
		 * The header seen stuck over the rows of its open group, and the stuck header the next one pushes up: the
		 * headers stick only in the frame of the grid.
		 */
		readStuckHeaders(): { key: string | null, groupPush: { key: string, push: number } | null }
		{
			const body = this.getTable().tBodies[0];
			if (!this.isViewportLayout || this.grid.grouping === null || !body)
			{
				return { key: null, groupPush: null };
			}

			const line = this.getViewport().getBoundingClientRect().top + this.headerHeight;
			const headers = readGroupHeaders(body);
			const pushed = getStuckPush(headers, line);
			const pushedKey = pushed ? this.getGroupKeyAt(pushed.index) : null;

			return {
				key: this.getGroupKeyAt(findStuckGroup(headers, line)?.index ?? -1),
				groupPush: pushed && pushedKey !== null ? { key: pushedKey, push: Math.round(pushed.push) } : null,
			};
		},
		getGroupKeyAt(index: number): string | null
		{
			const entry = this.grid.bodyEntries[index];

			return entry?.kind === 'group' ? entry.group.key : null;
		},
		/**
		 * How far the visible area has gone past the first row, and how tall it is: in the
		 * viewport layout the grid scrolls itself, in the inline one the page does, or the block
		 * of the page it scrolls in, seen through the window.
		 */
		readRowOffset(): void
		{
			if (this.isViewportLayout)
			{
				const viewport = this.getViewport();
				this.rowOffset = viewport.scrollTop;
				this.rowAreaHeight = viewport.clientHeight - this.headerHeight;
			}
			else
			{
				const windowHeight = document.documentElement.clientHeight;
				let top = 0;
				let bottom = windowHeight;
				const scroller = this.watcher.scroller;
				if (scroller)
				{
					const scrollerTop = scroller.getBoundingClientRect().top + scroller.clientTop;
					top = Math.min(windowHeight, Math.max(0, scrollerTop));
					bottom = Math.max(top, Math.min(windowHeight, scrollerTop + scroller.clientHeight));
				}

				const body = this.getTable().tBodies[0];
				this.rowOffset = Math.max(0, top - (body?.getBoundingClientRect().top ?? 0));
				this.rowAreaHeight = bottom - top;
			}

			if (this.isInfinite)
			{
				const firstVisibleRow = getRowAt(this.rowTops, this.rowOffset);
				const page = Math.floor(firstVisibleRow / this.grid.pageSize) + 1;
				this.grid.setVisiblePage(Math.min(this.grid.lastLoadedPage, page));
			}
		},
		/** The frame of the grid scrolled: its edges, the shadows and the rows to render. */
		handleScroll(): void
		{
			this.scheduleRead(true);
		},
		/**
		 * The page or the block the grid scrolls in scrolled: only a table of a window of rows laid out by its
		 * content has something to read, the rows the window shows. Anything else would read the frame on every
		 * frame for nothing, and a read of its scroll right after the scroll restyles the page ahead of time.
		 */
		handleWindowScroll(): void
		{
			if (!this.isViewportLayout && this.isWindowed)
			{
				this.scheduleRead(false);
			}
		},
		/** One read a frame, of the scroll of the grid when it scrolled, else of the rows only. */
		scheduleRead(withScroll: boolean): void
		{
			// A scroll may come after the grid is taken down, its frame with it: there is nothing to read.
			if (this.viewport === null)
			{
				return;
			}

			this.watcher.readsScroll ||= withScroll;
			if (this.watcher.frame !== null)
			{
				return;
			}

			this.watcher.frame = requestAnimationFrame((): void => {
				this.watcher.frame = null;
				const rowOffset = this.rowOffset;
				if (this.watcher.readsScroll)
				{
					this.watcher.readsScroll = false;
					this.readScroll();
				}
				else
				{
					this.readRowOffset();
				}

				if (this.isWindowed && this.rowOffset !== rowOffset)
				{
					this.scrollDirection = this.rowOffset > rowOffset ? 1 : -1;
					afterScroll(this.handleScrollRest);
				}
			});
		},
		/** At rest the window gets its margin on both sides back, ready for a scroll either way. */
		handleScrollRest(): void
		{
			this.scrollDirection = 0;
		},
		handleWindowResize(): void
		{
			this.measure(true);
		},
		/** Vue renders in a microtask, which runs before the page is laid out for print. */
		handleBeforePrint(): void
		{
			this.isPrinting = true;
		},
		handleAfterPrint(): void
		{
			this.isPrinting = false;
		},
		handleFocusIn(event: FocusEvent): void
		{
			if ((event.target as HTMLElement).matches(':focus-visible'))
			{
				this.scheduleReveal();
			}
		},
		/** In the next frame: the browser scrolls to the focus itself after the event, as it sees fit. */
		scheduleReveal(): void
		{
			if (this.watcher.revealFrame !== null)
			{
				return;
			}

			this.watcher.revealFrame = requestAnimationFrame((): void => {
				this.watcher.revealFrame = null;
				this.revealActive();
			});
		},
		/** The control the keyboard is on is brought out from under what stands over the rows. */
		revealActive(): void
		{
			const target = document.activeElement as HTMLElement | null;
			const viewport = this.getViewport();
			if (!target || !viewport.contains(target) || !target.matches(':focus-visible'))
			{
				return;
			}

			// The parts following the window by the script stand where the scroll has just taken them.
			this.watcher.pin?.update();
			const covers: Cover[] = [];
			const panel = this.$refs.panel as HTMLElement | undefined;
			if (panel)
			{
				covers.push({ side: 'bottom', bounds: this.getPanelBounds(panel) });
			}

			const root = this.$el as HTMLElement;
			for (const side of ['left', 'right'] as const)
			{
				const tab = root.querySelector<HTMLElement>(`.ui-data-grid-scroll-ear.--${side}.--shown > .ui-data-grid-scroll-ear__tab`);
				if (tab)
				{
					covers.push({ side, bounds: getSettledBounds(tab) });
				}
			}

			revealFocus(target, { viewport, pinnedWidth: this.grid.pinnedWidth, covers });
		},
		/**
		 * Where the bulk panel stands once in its place. In the viewport layout it stands under the frame of the
		 * rows, which its slot narrows as it opens: by the end the panel stands over what is under it now.
		 */
		getPanelBounds(panel: HTMLElement): Bounds
		{
			const bounds = getSettledBounds(panel);
			if (!this.isViewportLayout)
			{
				return bounds;
			}

			const rest = panel.offsetHeight - (this.$refs.panelSlot as HTMLElement).getBoundingClientRect().height;

			return { ...bounds, top: bounds.top - rest, bottom: bounds.bottom - rest };
		},
		/** How far the panel following the window stands from its own place, measured with the panel just come. */
		getPanelShift(): number
		{
			this.watcher.pin?.update();

			return this.watcher.pin?.getShift('panel') ?? 0;
		},
		handlePanelBeforeEnter(panel: HTMLElement): void
		{
			this.watcher.panel = panel;
			// A panel changing its height, as from the actions to the progress, is followed before it is painted.
			this.watcher.resizeObserver?.observe(panel);
		},
		async handlePanelEnter(panel: HTMLElement, done: () => void): Promise<void>
		{
			if (await this.motion.slide(this.$refs.panelSlot as HTMLElement, panel, 1, this.getPanelShift()))
			{
				this.motion.stop();
				done();
			}
		},
		handlePanelBeforeLeave(panel: HTMLElement): void
		{
			freezePanel(panel);
		},
		async handlePanelLeave(panel: HTMLElement, done: () => void): Promise<void>
		{
			if (await this.motion.slide(this.$refs.panelSlot as HTMLElement, panel, 0, this.getPanelShift()))
			{
				done();
				this.motion.stop();
			}
		},
		/** The panel over the header follows the window with it from the first frame it is seen. */
		handleTopPanelEnter(): void
		{
			this.watcher.pin?.update();
		},
		/** The titles come back at once, and the leaving panel goes off over them. */
		handleTopPanelBeforeLeave(panel: HTMLElement): void
		{
			this.isHeaderCovered = false;
			freezePanel(panel);
		},
		handlePanelAfterLeave(panel: HTMLElement): void
		{
			this.watcher.resizeObserver?.unobserve(panel);
			if (this.watcher.panel === panel)
			{
				this.watcher.panel = null;
			}
		},
	},
	template: `
		<div
			class="ui-data-grid"
			:class="['--layout-' + grid.layout, {
				'--windowed': isWindowed,
				'--top-panel-shown': isTopPanel && hasPanel,
				'--header-covered': isHeaderCovered,
			}]"
			data-testid="ui-data-grid"
			:style="rootStyle"
		>
			<div ref="body" class="ui-data-grid__body" :class="{ '--can-scroll-left': canScrollLeft }" :style="bodyStyle">
				<div ref="plate" class="ui-data-grid__header-plate"/>
				<Transition
					name="ui-data-grid-top-panel"
					@enter="handleTopPanelEnter"
					@after-enter="isHeaderCovered = true"
					@before-leave="handleTopPanelBeforeLeave"
				>
					<div
						v-if="isTopPanel && hasPanel"
						ref="topPanel"
						class="ui-data-grid__top-panel"
						data-testid="ui-data-grid-action-panel"
					>
						<ActionPanel v-if="grid.features.selectable" :position="grid.actionPanelPosition"/>
					</div>
				</Transition>
				<div
					ref="viewport"
					class="ui-data-grid__viewport"
					data-testid="ui-data-grid-viewport"
					@scroll.passive="handleScroll"
					@focusin="handleFocusIn"
				>
					<GridTable
						ref="table"
						:class="{ '--before-show-more': hasShowMore }"
						:rowWindow="rowWindow"
						:rowHeight="effectiveRowHeight"
						:rowTops="rowTops"
						:stuckGroupKey="stuckGroupKey"
						:groupPush="groupPush"
						@rendered="handleRowsRendered"
					/>
					<EmptyState v-if="isEmpty"/>
					<ShowMoreRow v-if="hasShowMore"/>
					<InfiniteLoader v-if="isInfinite && !isEmpty" :root="isViewportLayout ? viewport : null"/>
				</div>
				<template v-if="hasEars">
					<ScrollEar
						direction="left"
						:shown="canScrollLeft"
						:scrollContainer="viewport"
						:followWindow="earsFollowWindow"
					/>
					<ScrollEar
						ref="ear"
						direction="right"
						:shown="canScrollRight"
						:scrollContainer="viewport"
						:followWindow="earsFollowWindow"
					/>
				</template>
				<div v-if="canScrollLeft" class="ui-data-grid__edge-shadow --pinned"/>
				<div v-if="canScrollRight" class="ui-data-grid__edge-shadow --end"/>
				<div v-if="isViewportLayout && scrolledY" class="ui-data-grid__edge-shadow --header"/>
				<div
					v-if="!isViewportLayout"
					ref="headerShadow"
					class="ui-data-grid__edge-shadow --header --follow"
					data-testid="ui-data-grid-header-shadow"
				/>
			</div>
			<div ref="panelSlot" class="ui-data-grid__panel-slot">
				<Transition
					:css="false"
					@before-enter="handlePanelBeforeEnter"
					@enter="handlePanelEnter"
					@before-leave="handlePanelBeforeLeave"
					@leave="handlePanelLeave"
					@after-leave="handlePanelAfterLeave"
				>
					<div
						v-if="!isTopPanel && hasPanel"
						ref="panel"
						class="ui-data-grid__action-panel"
						data-testid="ui-data-grid-action-panel"
					>
						<ActionPanel v-if="grid.features.selectable"/>
					</div>
				</Transition>
			</div>
			<GridFooter v-if="grid.features.footer"/>
		</div>
	`,
});
