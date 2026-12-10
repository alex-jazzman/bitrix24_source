import { Dom, Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { defineComponent, nextTick, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY, GridLayout } from '../../const/const';
import { dropRow, getHiddenPlace } from '../../feature/move-row/move-row';
import { EdgeScroll } from '../../lib/edge-scroll/edge-scroll';
import { getGroupTitle } from '../../lib/group-key/group-key';
import { hint } from '../../lib/hint/hint';
import { vHint } from '../../lib/hint/v-hint';
import { DragAnnouncer } from '../../lib/row-drag/drag-announce';
import { drawDropLine, type LinePlace } from '../../lib/row-drag/drop-line';
import { findDropSlot, getDropSlots, isSameMove, type DropSlot } from '../../lib/row-drag/drop-slots';
import { describeSlot, KeyboardRowDrag } from '../../lib/row-drag/keyboard-drag';
import { trackRowDrag, type RowTarget } from '../../lib/row-drag/pointer-drag';
import { findScroller } from '../../lib/window-pin/window-pin';
import { useGridStore } from '../../model/grid/grid';
import {
	type BodyEntry,
	type GridColumn,
	type GridContext,
	type GridGroup,
	type GridRow,
	type RowDragRules,
	type RowId,
} from '../../model/grid/types';
import { TREE_INDENT } from '../node-row/node-row';

import './row-grip.css';

/**
 * What a drag keeps between its events: the rows it takes, the places for the entries they were found for, the
 * keyboard and its line.
 */
type DragState = {
	block: RowId[],
	entries: BodyEntry[] | null,
	slots: DropSlot[],
	keyboard: KeyboardRowDrag | null,
	line: HTMLElement | null,
	root: HTMLElement | null,
};

/** The most rows a block takes, as the controller does (Bitrix\\UI\\DataGrid\\RowMove::MAX_IDS). */
const MAX_BLOCK_ROWS = 500;

/** The gap between two entries a part of an entry stands at; none for the inside of a row. */
function getGap(entryIndex: number, zone: string): number | null
{
	if (zone === 'inside')
	{
		return null;
	}

	return zone === 'after' ? entryIndex + 1 : entryIndex;
}

/**
 * The grip of a row: the row, or the block of the rows selected with it, is dragged by it with the mouse, and lifted,
 * moved by the arrows and put down with the keyboard. A sorted list or a move being saved leaves it disabled.
 */
export const RowGrip = defineComponent({
	name: 'UiDataGridRowGrip',
	directives: {
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		row: {
			type: Object as PropType<GridRow>,
			required: true,
		},
		rowIndex: {
			type: Number,
			required: true,
		},
		level: {
			type: Number,
			default: 0,
		},
	},
	setup()
	{
		const drag: DragState = { block: [], entries: null, slots: [], keyboard: null, line: null, root: null };

		return {
			grid: useGridStore(),
			hint,
			Outline,
			edgeScroll: new EdgeScroll(),
			announcer: new DragAnnouncer(),
			drag,
		};
	},
	computed: {
		isDisabled(): boolean
		{
			return !this.grid.canDragRows;
		},
		sortedColumn(): GridColumn | null
		{
			const columnId = this.grid.sort?.columnId;
			if (!columnId)
			{
				return null;
			}

			return this.grid.columns.find((column: GridColumn): boolean => column.id === columnId) ?? null;
		},
		sortedHint(): string
		{
			return this.sortedColumn
				? (Loc.getMessage('UI_DATA_GRID_ROW_DRAG_SORTED_HINT', { '#COLUMN#': this.sortedColumn.title }) ?? '')
				: '';
		},
		/**
		 * All the rows, whole groups or more rows than a block takes are selected: the row goes alone, though it is
		 * selected.
		 */
		isBlockUnavailable(): boolean
		{
			const isWhole = this.grid.isAllSelected || this.grid.selectedGroupKeys.length > 0;
			const isTooMany = this.grid.selectableSelectedIds.length > MAX_BLOCK_ROWS;

			return (isWhole || isTooMany) && this.grid.isRowSelected(this.row.id);
		},
		blockHint(): string
		{
			const text = Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_UNAVAILABLE_HINT') ?? '';

			return this.isBlockUnavailable ? text : '';
		},
		hintText(): string
		{
			return this.sortedHint || this.blockHint || (Loc.getMessage('UI_DATA_GRID_ROW_DRAG_HINT') ?? '');
		},
		/** What a screen reader is told beside the name of the grip: why it is disabled, or that the row goes alone. */
		description(): string | null
		{
			if (this.isDisabled)
			{
				return this.sortedHint || null;
			}

			return this.blockHint || null;
		},
	},
	watch: {
		'grid.bodyEntries': function(): void
		{
			if (this.drag.keyboard !== null)
			{
				this.resyncKeyboard();
			}
		},
	},
	beforeUnmount()
	{
		this.edgeScroll.stop();
		this.announcer.stop();
		this.removeLine();
	},
	methods: {
		/**
		 * The rows the grip takes: the rows selected one by one and loaded, in the order of the body, when this one is
		 * among them, the rows under a selected one going with it; else this row alone.
		 */
		getBlockIds(): RowId[]
		{
			const grid = this.grid;
			const isPicked = grid.selectedIdSet.has(this.row.id);
			if (!isPicked || grid.isAllSelected || grid.selectedGroupKeys.length > 0)
			{
				return [this.row.id];
			}

			const ids: RowId[] = [];
			let parentLevel: number | null = null;
			grid.bodyEntries.forEach((entry: BodyEntry): void => {
				if (entry.kind !== 'row')
				{
					return;
				}

				if (parentLevel !== null && entry.level > parentLevel)
				{
					return;
				}

				parentLevel = null;
				if (grid.selectedIdSet.has(entry.row.id))
				{
					ids.push(entry.row.id);
					parentLevel = entry.level;
				}
			});

			return ids.length > 0 && ids.length <= MAX_BLOCK_ROWS ? ids : [this.row.id];
		},
		/** The places of the rows taken, found anew once the body has changed, as by the rows a scroll has loaded. */
		getSlots(): DropSlot[]
		{
			const entries = this.grid.bodyEntries;
			if (this.drag.entries !== entries)
			{
				this.drag.entries = entries;
				const rules = this.grid.rowDrag as RowDragRules;
				const rows = this.drag.block.length > 1 ? this.drag.block : this.row.id;
				this.drag.slots = getDropSlots(entries, rows, rules, this.grid.grouping, this.grid.isTree);
			}

			return this.drag.slots;
		},
		/** A new drag: the rows it takes and none of the places of the drag before. */
		startDrag(block: RowId[]): void
		{
			this.closeEditor();
			this.drag.block = block;
			this.drag.entries = null;
			this.drag.slots = [];
			this.drag.root = this.getRoot();
		},
		/** The drag is over: its places, kept for the body they were found for, are let go. */
		endDrag(): void
		{
			this.drag.keyboard = null;
			this.drag.entries = null;
			this.drag.slots = [];
			this.drag.block = [];
			this.announcer.stop();
			this.removeLine();
		},
		/** An editor open in the grid closes as on a click elsewhere: what was typed in it is saved. */
		closeEditor(): void
		{
			if (this.grid.editingCell === null)
			{
				return;
			}

			(this.$el as HTMLElement).focus();
			if (this.grid.editingCell !== null)
			{
				this.grid.stopEditing();
			}
		},
		/** The cell of the column of the tree in a rendered row: the levels of the rows step from its start. */
		getTreeCell(entryIndex: number): HTMLElement | null
		{
			const columnId = this.grid.visibleColumns[0]?.id;
			if (!this.grid.isTree || !columnId)
			{
				return null;
			}

			const row = this.getBody()?.querySelector(`:scope > tr[aria-rowindex="${entryIndex + 2}"]`);

			return row?.querySelector<HTMLElement>(`:scope > td[data-column-id="${CSS.escape(columnId)}"]`) ?? null;
		},
		/** The depth the pointer is at in a tree: the steps of the levels from the start of the cell of the tree. */
		getPointerLevel(target: RowTarget): number | undefined
		{
			const cell = this.getTreeCell(target.entryIndex);
			if (!cell)
			{
				return undefined;
			}

			const rect = cell.getBoundingClientRect();
			const isRtl = getComputedStyle(cell).direction === 'rtl';
			const offset = isRtl ? rect.right - target.x : target.x - rect.left;

			return Math.max(0, Math.floor(offset / TREE_INDENT));
		},
		/**
		 * The place under the pointer. The gap between two entries may hold places of several depths, where subtrees
		 * end: the one of the depth of the pointer is taken. The bottom of a row open on its children is the top of
		 * them, the line under it.
		 */
		findSlot(target: RowTarget | null): DropSlot | null
		{
			if (target === null)
			{
				return null;
			}

			const slots = this.getSlots();
			const level = this.getPointerLevel(target);
			const slot = findDropSlot(slots, target.entryIndex, target.zone, level);
			const gap = getGap(target.entryIndex, target.zone);
			const isRow = this.grid.bodyEntries[target.entryIndex]?.kind === 'row';
			if (!isRow || target.zone !== 'after' || slot === null || getGap(slot.line.entryIndex, 'after') === gap)
			{
				return slot;
			}

			// Under a row open on its children: the top of them, whose line is drawn there.
			const first = findDropSlot(slots, target.entryIndex + 1, 'before', level);

			return first && getGap(first.line.entryIndex, first.line.zone) === gap ? first : slot;
		},
		/** Where the line of a place is drawn; in a tree, in from the start of the row to the depth of the place. */
		getLinePlace(slot: DropSlot): LinePlace
		{
			const { line } = slot;
			const cell = line.zone === 'inside' ? null : this.getTreeCell(line.entryIndex);
			if (!cell)
			{
				return { entryIndex: line.entryIndex, zone: line.zone };
			}

			const row = cell.parentElement as HTMLElement;
			const cellRect = cell.getBoundingClientRect();
			const rowRect = row.getBoundingClientRect();
			const isRtl = getComputedStyle(row).direction === 'rtl';
			const start = isRtl ? rowRect.right - cellRect.right : cellRect.left - rowRect.left;

			return { entryIndex: line.entryIndex, zone: line.zone, indent: start + line.level * TREE_INDENT };
		},
		getRoot(): HTMLElement
		{
			return (this.$el as HTMLElement).closest('.ui-data-grid') as HTMLElement;
		},
		getBody(): HTMLElement | null
		{
			const root = this.drag.root ?? this.getRoot();

			return root?.querySelector<HTMLElement>('.ui-data-grid-table > tbody') ?? null;
		},
		/** What scrolls the rows: the frame of the grid, or the block of the page the grid is in, or the page. */
		getScroller(root: HTMLElement): HTMLElement
		{
			const viewport = root.querySelector<HTMLElement>('.ui-data-grid__viewport');
			if (this.grid.layout === GridLayout.Viewport && viewport)
			{
				return viewport;
			}

			return findScroller(root) ?? (document.scrollingElement as HTMLElement);
		},
		/** The text of the ghost of a block: the count of its rows. */
		getGhostLabel(block: RowId[]): string | undefined
		{
			const count = block.length;

			return count > 1
				? (Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_GHOST', { '#COUNT#': String(count) }) ?? undefined)
				: undefined;
		},
		handlePointerDown(event: PointerEvent): void
		{
			if (this.isDisabled || this.drag.keyboard !== null)
			{
				return;
			}

			const root = this.getRoot();
			const rules = this.grid.rowDrag as RowDragRules;
			const block = this.getBlockIds();
			trackRowDrag(event, {
				grip: this.$el as HTMLElement,
				row: (this.$el as HTMLElement).closest('tr') as HTMLElement,
				label: this.getGhostLabel(block),
				body: this.getBody() as HTMLElement,
				root,
				scroller: this.getScroller(root),
				edgeScroll: this.edgeScroll,
				hasInside: this.grid.isTree && rules.changeParent,
				resolve: (target: RowTarget | null): LinePlace | null => {
					const slot = this.findSlot(target);

					return slot ? this.getLinePlace(slot) : null;
				},
				onStart: (): void => {
					this.startDrag(block);
					this.grid.setDraggingRow(this.row.id);
				},
				onDrop: (target: RowTarget | null): void => {
					const slot = this.findSlot(target);
					this.endDrag();
					void this.drop(slot);
				},
				onCancel: (): void => {
					this.endDrag();
					this.grid.setDraggingRow(null);
				},
			});
		},
		async drop(slot: DropSlot | null): Promise<boolean>
		{
			const isMoved = slot !== null && await dropRow(this.grid, (this.context as GridContext).dataSource, slot);
			this.grid.setDraggingRow(null);

			return isMoved;
		},
		handleKeydown(event: KeyboardEvent): void
		{
			const wasLifted = this.drag.keyboard !== null;
			// The body may have changed since the watcher last ran: a key acts on the places as they are now.
			if (wasLifted && this.drag.entries !== this.grid.bodyEntries)
			{
				this.resyncKeyboard();
			}

			const isLifted = this.drag.keyboard !== null;
			// A lift the place of which is gone is cancelled already: its keys do nothing more.
			const handled = wasLifted && !isLifted
				? [' ', 'Enter', 'ArrowUp', 'ArrowDown', 'Escape'].includes(event.key)
				: this.handleKey(event.key, isLifted);
			if (handled)
			{
				event.preventDefault();
				event.stopPropagation();
			}
		},
		/** Whether the key is one of the drag: the row and the grid do not take it then. */
		handleKey(key: string, isLifted: boolean): boolean
		{
			if (key === ' ' || key === 'Enter')
			{
				if (isLifted)
				{
					void this.dropByKeyboard();
				}
				else
				{
					this.lift();
				}

				return true;
			}

			if (!isLifted)
			{
				return false;
			}

			if (key === 'ArrowUp' || key === 'ArrowDown')
			{
				this.moveTo((this.drag.keyboard as KeyboardRowDrag).step(key === 'ArrowUp' ? -1 : 1));

				return true;
			}

			if (key === 'Escape')
			{
				this.cancel(Loc.getMessage('UI_DATA_GRID_ROW_DRAG_CANCELLED_ARIA') ?? '');

				return true;
			}

			return false;
		},
		lift(): void
		{
			if (this.isDisabled)
			{
				return;
			}

			this.startDrag(this.getBlockIds());
			const slots = this.getSlots();
			if (slots.length === 0)
			{
				this.endDrag();

				return;
			}

			// A block has no place of its own: it starts at the gap above its first row.
			const first = this.grid.entryIndexes.get(String(this.drag.block[0])) ?? 0;
			const firstLevel = (this.grid.bodyEntries[first] as { level?: number } | undefined)?.level;
			const start = this.drag.block.length > 1 && first > 0
				? findDropSlot(slots, first - 1, 'after', firstLevel)
				: null;
			this.drag.keyboard = new KeyboardRowDrag(slots, start);
			this.grid.setDraggingRow(this.row.id);
			const current = this.drag.keyboard.current();
			const place = { '#POSITION#': String(current.position), '#COUNT#': String(current.count) };
			this.announcer.tell(this.drag.block.length > 1
				? (Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_LIFTED_ARIA', {
					'#COUNT#': String(this.drag.block.length),
					'#POSITION#': place['#POSITION#'],
					'#TOTAL#': place['#COUNT#'],
				}) ?? '')
				: (Loc.getMessage('UI_DATA_GRID_ROW_DRAG_LIFTED_ARIA', place) ?? ''));
			this.drawLine(current);
		},
		/** The body has changed under the lifted row: the places are found anew, the current one by its move. */
		resyncKeyboard(): void
		{
			const keyboard = this.drag.keyboard as KeyboardRowDrag;
			const move = keyboard.current().move;
			const current = keyboard.resync(this.getSlots(), (slot: DropSlot): boolean => isSameMove(slot.move, move));
			if (current === null)
			{
				this.cancel(Loc.getMessage('UI_DATA_GRID_ROW_DRAG_PLACE_GONE_ARIA') ?? '');

				return;
			}

			void nextTick((): void => this.drawLine(current));
		},
		moveTo(slot: DropSlot): void
		{
			const entry = this.grid.bodyEntries[slot.line.entryIndex];
			if (entry?.kind === 'row')
			{
				this.grid.reveal(entry.row.id);
			}
			else if (entry?.kind === 'group')
			{
				this.grid.revealGroup(entry.group.key, { align: 'nearest' });
			}

			this.announcer.tellPlace(describeSlot(slot, this.getGroupTitle(slot), this.getParentTitle(slot)));
			void nextTick((): void => {
				requestAnimationFrame((): void => this.drawLine(slot));
			});
		},
		async dropByKeyboard(): Promise<void>
		{
			const slot = (this.drag.keyboard as KeyboardRowDrag).current();
			const count = this.drag.block.length;
			const root = this.drag.root;
			const hidden = getHiddenPlace(this.grid, slot);
			this.endDrag();
			const isMoved = await this.drop(slot);
			if (isMoved)
			{
				this.announcer.tell(this.getDroppedText(slot, count, hidden));
			}

			// The row has gone to its new place in the body, which takes the focus from the grip, or out of sight.
			await nextTick();
			const header = hidden && 'groupKey' in hidden ? `ui-data-grid-group-${hidden.groupKey}` : null;
			const parent = hidden && 'parentId' in hidden ? `ui-data-grid-row-grip-${hidden.parentId}` : null;
			const target = [`ui-data-grid-row-grip-${this.row.id}`, header, parent]
				.filter((testId: string | null): testId is string => testId !== null)
				.map((testId: string): HTMLElement | null => {
					return root?.querySelector<HTMLElement>(`[data-testid="${CSS.escape(testId)}"]`) ?? null;
				})
				.find((element: HTMLElement | null): boolean => element !== null);
			target?.focus();
		},
		/** What a drop is told: the group or the row out of sight the rows went into, else their new place. */
		getDroppedText(slot: DropSlot, count: number, hidden: ReturnType<typeof getHiddenPlace>): string
		{
			if (hidden && 'groupKey' in hidden)
			{
				const group = this.getGroupTitle(slot) ?? '';

				return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_MOVED_TO_GROUP_ARIA', { '#GROUP#': group }) ?? '';
			}

			if (hidden)
			{
				const parent = this.getParentTitle(slot) ?? '';

				return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_MOVED_INTO_ROW_ARIA', { '#PARENT#': parent }) ?? '';
			}

			if (count > 1)
			{
				return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_BLOCK_DROPPED_ARIA', { '#COUNT#': String(count) }) ?? '';
			}

			return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_DROPPED_ARIA', {
				'#POSITION#': String(slot.position),
				'#COUNT#': String(slot.count),
			}) ?? '';
		},
		cancel(announcement: string): void
		{
			this.endDrag();
			this.grid.setDraggingRow(null);
			this.announcer.tell(announcement);
		},
		handleBlur(): void
		{
			if (this.drag.keyboard !== null)
			{
				this.cancel(Loc.getMessage('UI_DATA_GRID_ROW_DRAG_CANCELLED_ARIA') ?? '');
			}
		},
		getGroupTitle(slot: DropSlot): string | null
		{
			const group = this.grid.groups.find((item: GridGroup): boolean => item.key === slot.groupKey);
			if (!group)
			{
				return null;
			}

			const columnId = this.grid.grouping?.columnId;
			const column = this.grid.columns.find((item: GridColumn): boolean => item.id === columnId);
			const emptyTitle = column?.emptyGroupTitle ?? Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';

			return getGroupTitle(group.value, emptyTitle);
		},
		getParentTitle(slot: DropSlot): string | null
		{
			if (slot.parentId === null)
			{
				return null;
			}

			const parent = this.grid.rows.find((item: GridRow): boolean => String(item.id) === String(slot.parentId));
			const columnId = this.grid.visibleColumns[0]?.id ?? '';

			return getGroupTitle(parent?.values[columnId] ?? null, String(slot.parentId));
		},
		/** The line of the place the keyboard has taken the rows to, as the mouse draws it (lib/row-drag). */
		drawLine(slot: DropSlot): void
		{
			const root = this.drag.root;
			const body = this.getBody();
			if (!root || !body || this.drag.keyboard === null)
			{
				return;
			}

			if (this.drag.line === null)
			{
				this.drag.line = document.createElement('div');
				Dom.addClass(this.drag.line, 'ui-data-grid-row-drop-line');
				this.drag.line.setAttribute('aria-hidden', 'true');
				Dom.append(this.drag.line, root);
			}

			drawDropLine(this.drag.line, root, body, this.getLinePlace(slot));
		},
		removeLine(): void
		{
			if (this.drag.line)
			{
				Dom.remove(this.drag.line);
				this.drag.line = null;
			}
		},
	},
	template: `
		<button
			type="button"
			class="ui-data-grid-row-grip"
			:class="{ '--disabled': isDisabled }"
			v-hint="hint(hintText)"
			data-ui-tooltip=""
			:aria-label="loc('UI_DATA_GRID_ROW_DRAG_HANDLE_ARIA')"
			:aria-disabled="isDisabled ? 'true' : null"
			:aria-description="description"
			:data-testid="'ui-data-grid-row-grip-' + row.id"
			@pointerdown.stop="handlePointerDown"
			@mousedown.stop
			@click.stop
			@keydown="handleKeydown"
			@blur="handleBlur"
		>
			<span class="ui-icon-set ui-data-grid-row-grip__icon" :class="'--' + Outline.DRAG_S" aria-hidden="true"/>
		</button>
	`,
});
