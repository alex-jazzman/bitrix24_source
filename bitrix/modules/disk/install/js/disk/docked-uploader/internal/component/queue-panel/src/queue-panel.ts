import { defineComponent, type PropType } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';

import { Loc } from 'main.core';

import {
	needsBizProcParams,
	queueCaptionAt,
	useQueueStore,
	type ItemView,
	type QueueView,
} from 'disk.docked-uploader.internal.model';
import { QueueRow } from 'disk.docked-uploader.internal.component.queue-row';
import { QueueToolbar } from 'disk.docked-uploader.internal.component.queue-toolbar';

import './queue-panel.css';

// One rendered block of the panel: the rows of a single queue with its own action
// strip above them. `queue` is null for the trailing group of folders being
// traversed, which has no queue behind it yet (AC-013).
type RowGroup = {
	key: string;
	queue: QueueView | null;
	// Caption of the section, told apart from the sections going to the same place; empty for
	// the pending group.
	caption: string;
	// Whether the rows of the queue are folded under its header; null for the pending group.
	collapsed: boolean | null;
	rows: ItemView[];
	startIndex: number;
	// Position within the queue of the first rendered row: above it the rows are released.
	firstRow: number;
	// Height standing in for the released leading rows of this group, 0 when it has none.
	releasedHeight: number;
	// How many rows the queue holds in all - not how many are rendered. The render window
	// below hands the group a slice, and only this number tells a screen reader that the
	// three rows it can see are three of nine hundred.
	size: number;
};

// One step of rows released above the visible area, and what stands in for everything
// released up to it. Heights are measured off the rendered rows just before they go, never
// predicted: a row changes its height with its status.
type ReleaseLevel = {
	// Index of the first kept row in the flat row order.
	start: number;
	// Whole groups released above, toolbars included - the spacer that opens the list.
	groupsHeight: number;
	// Leading rows released inside the group the first kept row belongs to.
	rowsHeight: number;
	// Where the first kept row stood in the scrolled content when the step was released.
	offset: number;
	// The item of that row: when the rows above change, the step follows it to its new index.
	itemId: string;
};

// A queue can hold up to ~1000 top-level rows; each QueueRow is a live component with a
// progress track, so rendering them all makes a heavy first paint. Only the first
// INITIAL_WINDOW rows across the whole panel are rendered up front (well past the visible
// area of the scroll container); scrolling near the bottom pulls the next WINDOW_STEP. Rows
// past the window are not rendered at all - the panel's aggregates (overall progress,
// header) come from the store, not the rows, so they are unaffected.
const INITIAL_WINDOW = 80;
const WINDOW_STEP = 80;
const LOAD_MORE_THRESHOLD = 200;
// The window is bounded from both ends, so the rows alive stay few however long the queue
// and however many times it is scrolled through. Rows scrolled more than this many pixels
// above the visible area are released WINDOW_STEP at a time and replaced with a spacer of
// their measured height; they come back once the visible area is within half of it. Rows
// that far below the visible area plus LOAD_MORE_THRESHOLD are released the same way when
// scrolling up, without a spacer, down to INITIAL_WINDOW - the window grows back as before.
const RELEASE_THRESHOLD = 400;
// A row holding the keyboard focus is not released while the list stays within this many rows
// of it, so a keyboard user scrolling a little comes back to the same control. Scrolled
// further, the focus moves to the list itself and the row goes like any other: the window
// stays bounded, and the focus stays in the widget instead of falling to the page.
const FOCUS_HOLD_ROWS = 3 * WINDOW_STEP;

const GROUP_SELECTOR = '.disk-docked-uploader-queue-group';
const ROW_SELECTOR = '[data-row]';
const ROWS_SELECTOR = '.disk-docked-uploader-queue-rows';

/**
 * Scrollable list of top-level queue rows (folder-items roll their sub-tree up),
 * grouped by queue. Each group opens with the action strip of ITS queue (AC-075).
 * Row actions bubble up through `action`, the cancel of one queue through `cancelQueue`.
 *
 * The attention blocks of a queue (a stop for space, a retriable failure, the process
 * parameters) are NOT rendered here: they are collected into the single stack above the
 * list (MD-07). What stays is the state of the queue in its header - the section says the
 * queue is waiting for parameters, the stack is where that wait is acted on.
 */
export const QueuePanel = defineComponent({
	name: 'DiskDockedUploaderQueuePanel',
	components: { QueueRow, QueueToolbar },
	props: {
		queues: {
			type: Array as PropType<QueueView[]>,
			default: () => [],
		},
	},
	emits: ['action', 'cancelQueue', 'cancelPending'],
	data(): { visibleCount: number, released: ReleaseLevel[], collapsedQueueIds: string[] }
	{
		return {
			visibleCount: INITIAL_WINDOW,
			released: [],
			// Queues whose rows the user folded away, leaving the header and its bar.
			collapsedQueueIds: [],
		};
	},
	computed: {
		...mapState(useQueueStore, [
			'getTopLevelItems',
			'analyzingRows',
			'queuesNeedingBizProcParams',
			'queuesWaitingForBizProcParams',
		]),
		groups(): RowGroup[]
		{
			const groups: RowGroup[] = [];
			// Row indexes run through the whole panel: they key the row test ids, so a
			// per-group counter would repeat them from queue to queue.
			let startIndex = 0;
			this.queues.forEach((queue: QueueView, position: number) => {
				// A folded queue takes no rows into the window: the rows past it come up to fill it.
				const collapsed = this.collapsedQueueIds.includes(queue.queueId);
				const rows = collapsed ? [] : this.getTopLevelItems(queue.queueId);
				groups.push({
					key: queue.queueId,
					queue,
					// Every section is captioned, the lone queue included: the caption names
					// where the files are going, which the widget states nowhere else. The
					// position is only fallen back on when the destination is unknown.
					caption: queueCaptionAt(this.queues, position),
					collapsed,
					rows,
					startIndex,
					firstRow: 0,
					releasedHeight: 0,
					size: rows.length,
				});
				startIndex += rows.length;
			});

			// Folders still being traversed come last: that is where their real rows will
			// appear once the queue is created, so nothing moves when they take over.
			const analyzing = this.analyzingRows;
			if (analyzing.length > 0)
			{
				groups.push({
					key: 'analyzing',
					queue: null,
					caption: '',
					collapsed: null,
					rows: analyzing,
					startIndex,
					firstRow: 0,
					releasedHeight: 0,
					size: analyzing.length,
				});
			}

			return groups;
		},
		totalRows(): number
		{
			return this.groups.reduce((count: number, group: RowGroup) => count + group.rows.length, 0);
		},
		canLoadMore(): boolean
		{
			return this.visibleCount < this.totalRows;
		},
		releasedCount(): number
		{
			return this.releasedLevel?.start ?? 0;
		},
		releasedLevel(): ReleaseLevel | null
		{
			return this.released.length > 0 ? this.released[this.released.length - 1] : null;
		},
		// The item of the first kept row as the rows stand now - null while nothing is released.
		firstKeptItemId(): string | null
		{
			return this.releasedLevel === null ? null : this.itemIdAt(this.releasedCount);
		},
		// The groups actually rendered: the render window applied over the flat row order.
		// The window never cuts a group in the middle of the panel - a group whose first row
		// falls past its end is dropped whole, and so is a group whose rows all went above
		// its start, toolbar and all. Each row keeps its global startIndex (and its test id)
		// whether the rows around it are rendered or released.
		visibleGroups(): RowGroup[]
		{
			const first = this.releasedCount;
			const last = this.visibleCount;
			const visible: RowGroup[] = [];
			for (const group of this.groups)
			{
				// A folded section holds no rows, so the header of one standing right at the end
				// of the window is still shown.
				if (group.startIndex > last || (group.startIndex === last && group.rows.length > 0))
				{
					break;
				}

				const end = group.startIndex + group.rows.length;
				if (first > 0 && end <= first)
				{
					continue;
				}

				const firstRow = Math.max(0, first - group.startIndex);
				const holdsFirst = group.startIndex <= first && first < end;
				visible.push({
					...group,
					rows: group.rows.slice(firstRow, last - group.startIndex),
					firstRow,
					releasedHeight: holdsFirst ? (this.releasedLevel?.rowsHeight ?? 0) : 0,
				});
			}

			return visible;
		},
	},
	watch: {
		// The rows above the released ones changed (a queue left): the steps follow their rows.
		firstKeptItemId(itemId: string | null): void
		{
			if (itemId !== null && itemId !== this.releasedLevel?.itemId)
			{
				this.rebaseReleased();
			}
		},
	},
	methods: {
		// The block of one queue, named the way its header is so a test can scope to a section
		// instead of filtering the class list.
		groupTestId(group: RowGroup): string
		{
			return group.queue === null
				? 'disk-docked-uploader-pending-group'
				: `disk-docked-uploader-queue-group-${group.queue.queueId}`;
		},
		// Whether the header says the queue is waiting for the process parameters (AC-051/096).
		// Membership in cached store sets, so this render-time predicate does not re-scan every
		// itemId of the group on each reactive tick; the stack judges the very same way.
		awaitsBizProcParams(queue: QueueView): boolean
		{
			return needsBizProcParams(
				queue.queueId,
				this.queuesNeedingBizProcParams,
				this.queuesWaitingForBizProcParams,
			);
		},
		// Name of the list of one section. The rows of several queues stand one under another
		// with nothing but a caption between them, so an unnamed list leaves the reader unable
		// to tell whose files these are. The pending group has no destination yet and stays
		// unnamed - `null` drops the attribute instead of writing an empty name.
		listLabel(group: RowGroup): string | null
		{
			if (group.caption === '')
			{
				return null;
			}

			return Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_QUEUE_ROWS', { '#QUEUE#': group.caption }) ?? null;
		},
		toggleRows(queueId: string): void
		{
			this.collapsedQueueIds = this.collapsedQueueIds.includes(queueId)
				? this.collapsedQueueIds.filter((id: string) => id !== queueId)
				: [...this.collapsedQueueIds, queueId];
		},
		// Moves every released step to where its first row stands now. The spacer is kept as it
		// is, so the rows on screen do not move and nothing is rendered back; it stands for rows
		// that are no longer all there, and the correction on the way back up absorbs that. A
		// step whose row is gone is dropped, and its rows come back with the step below.
		rebaseReleased(): void
		{
			const indexes = new Map<string, number>();
			this.groups.forEach((group: RowGroup) => {
				group.rows.forEach((row: ItemView, offset: number) => indexes.set(row.itemId, group.startIndex + offset));
			});

			const levels: ReleaseLevel[] = [];
			for (const level of this.released)
			{
				const start = indexes.get(level.itemId);
				if (start !== undefined && start > (levels.length > 0 ? levels[levels.length - 1].start : 0))
				{
					levels.push({ ...level, start });
				}
			}

			// The DOM still shows the rows as they were, the old first kept row included.
			this.changeReleased(levels, this.rowElement(this.releasedCount));
			void this.$nextTick(() => this.handleScroll());
		},
		// The rows a release must not take away: the one holding the keyboard focus, or the
		// group whose toolbar holds it. `first` is the last index the window may start at,
		// `last` the last index it must still reach. Null when the focus is outside the list.
		focusedSpan(): { first: number, last: number } | null
		{
			const container = this.$refs.container as HTMLElement;
			const active = document.activeElement;
			if (!active || !container.contains(active))
			{
				return null;
			}

			const row = active.closest<HTMLElement>(ROW_SELECTOR);
			if (row)
			{
				const index = Number(row.dataset.row);

				return { first: index, last: index };
			}

			const group = active.closest<HTMLElement>(GROUP_SELECTOR);
			if (group)
			{
				// A group stays rendered while it holds the first kept row or starts before the end.
				return { first: Number(group.dataset.end) - 1, last: Number(group.dataset.start) };
			}

			return null;
		},
		// The last index the window may start at so as not to take the focus away: the focused
		// row while the list is near it, no bound once the list is FOCUS_HOLD_ROWS past it.
		focusBoundAbove(limit: number): number
		{
			const focus = this.focusedSpan();
			if (focus === null)
			{
				return Infinity;
			}

			const near = this.rowElement(focus.first + FOCUS_HOLD_ROWS);

			return !near || this.contentOffset(near) >= limit ? focus.first : Infinity;
		},
		// The last index the window must still reach so as not to take the focus away.
		focusBoundBelow(limit: number): number
		{
			const focus = this.focusedSpan();
			if (focus === null)
			{
				return -Infinity;
			}

			const near = this.stepOffset(Math.max(0, focus.last - FOCUS_HOLD_ROWS));

			return near === null || near <= limit ? focus.last : -Infinity;
		},
		// The window is about to become [first, last) and the rows outside it are released. If
		// the focus is on one of them, it goes to the list, where the next Tab picks up from,
		// instead of falling to the page with the row.
		letFocusGo(container: HTMLElement, first: number, last: number): void
		{
			const focus = this.focusedSpan();
			if (focus !== null && (focus.first < first || focus.last >= last))
			{
				container.focus({ preventScroll: true });
			}
		},
		itemIdAt(index: number): string
		{
			const group = this.groups.find(
				(candidate: RowGroup) => index >= candidate.startIndex
					&& index < candidate.startIndex + candidate.rows.length,
			);

			return group ? group.rows[index - group.startIndex].itemId : '';
		},
		rowElement(index: number): HTMLElement | null
		{
			const container = this.$refs.container as HTMLElement;

			return container.querySelector(`[data-row="${index}"]`);
		},
		// Position of an element within the scrolled content, whatever the scroll.
		contentOffset(element: Element): number
		{
			const container = this.$refs.container as HTMLElement;

			return element.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
		},
		// Applies a change of the released rows holding a row that stays rendered where it is
		// on screen. A spacer stands in with the measured height, so the shift is expected to
		// be zero; a row that changed its height while released is what the correction is
		// for. Scroll anchoring of the browser, where there is one, leaves it nothing to do -
		// the shift is read on screen, not in the content.
		changeReleased(released: ReleaseLevel[], anchor: HTMLElement | null): void
		{
			const before = anchor?.getBoundingClientRect().top ?? 0;
			this.released = released;
			if (anchor === null)
			{
				return;
			}

			// Waited for after the change, so it runs after the render the change queued.
			void this.$nextTick(() => {
				const container = this.$refs.container as HTMLElement | undefined;
				if (!container || !anchor.isConnected)
				{
					return;
				}

				const shift = anchor.getBoundingClientRect().top - before;
				if (Math.abs(shift) >= 1)
				{
					container.scrollTop += shift;
				}
			});
		},
		releaseAbove(container: HTMLElement): void
		{
			const contentStart = container.firstElementChild;
			if (!contentStart)
			{
				return;
			}

			const limit = container.scrollTop - RELEASE_THRESHOLD;
			const start = this.contentOffset(contentStart);
			const currentGroup = this.rowElement(this.releasedCount)?.closest(GROUP_SELECTOR) ?? null;
			const bound = this.focusBoundAbove(limit);
			const levels: ReleaseLevel[] = [];
			let anchor: HTMLElement | null = null;
			for (let next = this.releasedCount + WINDOW_STEP; next < this.visibleCount; next += WINDOW_STEP)
			{
				const row = this.rowElement(next);
				const group = row?.closest(GROUP_SELECTOR);
				const rows = row?.closest(ROWS_SELECTOR);
				if (!row || !group || !rows)
				{
					break;
				}

				const offset = this.contentOffset(row);
				if (offset >= limit || next > bound)
				{
					break;
				}

				// The rows of the group start where its own released rows begin, if it has any.
				const rowsStart = this.contentOffset(rows)
					- (group === currentGroup ? (this.releasedLevel?.rowsHeight ?? 0) : 0);
				levels.push({
					start: next,
					groupsHeight: this.contentOffset(group) - start,
					rowsHeight: offset - rowsStart,
					offset,
					itemId: this.itemIdAt(next),
				});
				anchor = row;
			}

			if (levels.length > 0)
			{
				this.letFocusGo(container, levels[levels.length - 1].start, Infinity);
				this.changeReleased([...this.released, ...levels], anchor);
			}
		},
		// How many released steps stay released: those the visible area came near again come
		// back. Every step keeps where its first row stood, so this needs no rows rendered.
		keptLevels(container: HTMLElement): number
		{
			const limit = container.scrollTop - RELEASE_THRESHOLD / 2;
			let count = this.released.length;
			while (count > 0 && this.released[count - 1].offset > limit)
			{
				count--;
			}

			return count;
		},
		// Where a row stands in the content: read off the DOM while it is rendered. While it is
		// released, the nearest step at or above it gives a bound it stands no higher than.
		stepOffset(index: number): number | null
		{
			const row = this.rowElement(index);
			if (row)
			{
				return this.contentOffset(row);
			}

			for (let level = this.released.length - 1; level >= 0; level--)
			{
				if (this.released[level].start <= index)
				{
					return this.released[level].offset;
				}
			}

			return null;
		},
		// Drops the steps at the bottom that are far below the visible area. Runs before the
		// steps above come back, so the rows between are never rendered only to be dropped.
		releaseBelow(container: HTMLElement, keptLevels: number): void
		{
			const limit = container.scrollTop + container.clientHeight + RELEASE_THRESHOLD + LOAD_MORE_THRESHOLD;
			const keptStart = keptLevels > 0 ? this.released[keptLevels - 1].start : 0;
			const floor = Math.max(INITIAL_WINDOW, Math.ceil((keptStart + 1) / WINDOW_STEP) * WINDOW_STEP);
			const bound = this.focusBoundBelow(limit);
			// Rows removed from the end leave the window past the queue; no row stands at its
			// last steps to measure, so it is first brought to the step the queue ends in.
			let count = Math.max(
				floor,
				Math.min(this.visibleCount, Math.ceil(this.totalRows / WINDOW_STEP) * WINDOW_STEP),
			);
			while (count - WINDOW_STEP >= floor)
			{
				const offset = this.stepOffset(count - WINDOW_STEP);
				if (offset === null || offset <= limit || count - WINDOW_STEP <= bound)
				{
					break;
				}

				count -= WINDOW_STEP;
			}

			this.letFocusGo(container, 0, count);
			this.visibleCount = count;
		},
		handleScroll(): void
		{
			const container = this.$refs.container as HTMLElement | undefined;
			if (!container)
			{
				return;
			}

			const kept = this.keptLevels(container);
			this.releaseBelow(container, kept);
			if (kept < this.released.length)
			{
				// The rows coming back are not in the DOM until the next render, so nothing
				// else is measured off it in this pass.
				this.changeReleased(this.released.slice(0, kept), this.rowElement(this.releasedCount));
			}
			else
			{
				this.releaseAbove(container);
			}

			if (!this.canLoadMore)
			{
				return;
			}

			const reachedThreshold = container.scrollTop + container.clientHeight
				>= container.scrollHeight - LOAD_MORE_THRESHOLD;
			if (reachedThreshold)
			{
				this.visibleCount += WINDOW_STEP;
			}
		},
	},
	template: `
		<div
			ref="container"
			class="disk-docked-uploader-queue-list"
			tabindex="-1"
			data-testid="disk-docked-uploader-queue-list"
			@scroll="handleScroll"
		>
			<div
				v-if="releasedLevel !== null && releasedLevel.groupsHeight > 0"
				class="disk-docked-uploader-queue-released"
				aria-hidden="true"
				:style="{ height: releasedLevel.groupsHeight + 'px' }"
			/>
			<div
				v-for="group in visibleGroups"
				:key="group.key"
				class="disk-docked-uploader-queue-group"
				:data-testid="groupTestId(group)"
				:data-start="group.startIndex"
				:data-end="group.startIndex + group.size"
			>
				<QueueToolbar
					:queue="group.queue"
					:caption="group.caption"
					:rowsCollapsed="group.collapsed"
					:rowsLabel="listLabel(group) ?? ''"
					:awaitingParams="group.queue !== null && awaitsBizProcParams(group.queue)"
					@cancelQueue="$emit('cancelQueue', $event)"
					@cancelPending="$emit('cancelPending')"
					@toggleRows="toggleRows"
				/>
				<div
					v-if="group.releasedHeight > 0"
					class="disk-docked-uploader-queue-released"
					aria-hidden="true"
					:style="{ height: group.releasedHeight + 'px' }"
				/>
				<div
					v-if="group.rows.length > 0"
					class="disk-docked-uploader-queue-rows"
					role="list"
					:aria-label="listLabel(group)"
				>
					<QueueRow
						v-for="(item, offset) in group.rows"
						:key="item.itemId"
						:item="item"
						:index="group.startIndex + group.firstRow + offset"
						:data-row="group.startIndex + group.firstRow + offset"
						:aria-posinset="group.firstRow + offset + 1"
						:aria-setsize="group.size"
						@action="$emit('action', $event)"
					/>
				</div>
			</div>
		</div>
	`,
});
