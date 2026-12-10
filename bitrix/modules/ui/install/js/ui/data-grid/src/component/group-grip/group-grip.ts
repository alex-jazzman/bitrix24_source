import { Dom, Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { defineComponent, nextTick, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY, GridLayout } from '../../const/const';
import { dropGroup } from '../../feature/move-group/move-group';
import { EdgeScroll } from '../../lib/edge-scroll/edge-scroll';
import { getGroupTitle } from '../../lib/group-key/group-key';
import { hint } from '../../lib/hint/hint';
import { vHint } from '../../lib/hint/v-hint';
import { DragAnnouncer } from '../../lib/row-drag/drag-announce';
import { drawDropLine } from '../../lib/row-drag/drop-line';
import { findGroupSlot, getGroupDropSlots, type GroupDropSlot } from '../../lib/row-drag/group-slots';
import { KeyboardDrag } from '../../lib/row-drag/keyboard-drag';
import { trackRowDrag, type RowTarget } from '../../lib/row-drag/pointer-drag';
import { findScroller } from '../../lib/window-pin/window-pin';
import { useGridStore } from '../../model/grid/grid';
import { type BodyEntry, type GridColumn, type GridContext, type GroupEntry } from '../../model/grid/types';

import '../row-grip/row-grip.css';
import './group-grip.css';

/** What a drag of a group keeps: the keyboard and its line, and the grid it is drawn over. */
type GroupDragState = {
	/** The places for the body they were found for: the pointer asks for them on every move. */
	entries: BodyEntry[] | null,
	slots: GroupDropSlot[],
	keyboard: KeyboardDrag<GroupDropSlot> | null,
	line: HTMLElement | null,
	root: HTMLElement | null,
};

/**
 * The grip of the header of a group: the group, with its rows, is dragged by it with the mouse among the groups
 * loaded, and lifted, moved by the arrows and put down with the keyboard. The groups sorted by their column or a
 * move being saved leave it disabled.
 */
export const GroupGrip = defineComponent({
	name: 'UiDataGridGroupGrip',
	directives: {
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		entry: {
			type: Object as PropType<GroupEntry>,
			required: true,
		},
	},
	setup()
	{
		const drag: GroupDragState = { entries: null, slots: [], keyboard: null, line: null, root: null };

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
			return !this.grid.canDragGroups;
		},
		/** The rows are sorted by the column they are grouped by: the sort sets the order of the groups. */
		sortedHint(): string
		{
			const columnId = this.grid.grouping?.columnId;
			if (!columnId || this.grid.sort?.columnId !== columnId)
			{
				return '';
			}

			const column = this.grid.columns.find((item: GridColumn): boolean => item.id === columnId);

			return Loc.getMessage('UI_DATA_GRID_GROUP_DRAG_SORTED_HINT', { '#COLUMN#': column?.title ?? '' }) ?? '';
		},
		hintText(): string
		{
			return this.sortedHint || (Loc.getMessage('UI_DATA_GRID_GROUP_DRAG_HINT') ?? '');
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
		/** The places of the group, found anew once the body has changed. */
		getSlots(): GroupDropSlot[]
		{
			const entries = this.grid.bodyEntries;
			if (this.drag.entries !== entries)
			{
				this.drag.entries = entries;
				this.drag.slots = getGroupDropSlots(entries, this.entry.group.key, this.grid.grouping?.columnId ?? '');
			}

			return this.drag.slots;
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
		getTitle(): string
		{
			const columnId = this.grid.grouping?.columnId;
			const column = this.grid.columns.find((item: GridColumn): boolean => item.id === columnId);
			const emptyTitle = column?.emptyGroupTitle ?? Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';

			return getGroupTitle(this.entry.group.value, emptyTitle);
		},
		handlePointerDown(event: PointerEvent): void
		{
			if (this.isDisabled || this.drag.keyboard !== null)
			{
				return;
			}

			const root = this.getRoot();
			let slots: GroupDropSlot[] = [];
			const find = (target: RowTarget | null): GroupDropSlot | null => {
				return target === null ? null : findGroupSlot(slots, this.grid.bodyEntries, target);
			};
			trackRowDrag(event, {
				grip: this.$el as HTMLElement,
				row: (this.$el as HTMLElement).closest('tr') as HTMLElement,
				label: this.getTitle(),
				body: this.getBody() as HTMLElement,
				root,
				scroller: this.getScroller(root),
				edgeScroll: this.edgeScroll,
				hasInside: false,
				resolve: (target: RowTarget | null) => {
					slots = this.getSlots();

					return find(target)?.line ?? null;
				},
				onStart: (): void => {
					slots = this.getSlots();
					this.grid.setDraggingGroup(this.entry.group.key);
				},
				onDrop: (target: RowTarget | null): void => {
					const slot = find(target);
					this.grid.setDraggingGroup(null);
					if (slot && !slot.isOrigin)
					{
						void dropGroup(this.grid, (this.context as GridContext).dataSource, slot.move);
					}
				},
				onCancel: (): void => {
					this.grid.setDraggingGroup(null);
					this.announceCancel();
				},
			});
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (this.handleKey(event.key))
			{
				event.preventDefault();
				event.stopPropagation();
			}
		},
		/** Whether the key is one of the drag: the header and the grid do not take it then. */
		handleKey(key: string): boolean
		{
			const keyboard = this.drag.keyboard;
			if (key === ' ' || key === 'Enter')
			{
				if (keyboard)
				{
					void this.dropByKeyboard(keyboard.current());
				}
				else
				{
					this.lift();
				}

				return true;
			}

			if (keyboard === null)
			{
				return false;
			}

			if (key === 'ArrowUp' || key === 'ArrowDown')
			{
				this.moveTo(keyboard.step(key === 'ArrowUp' ? -1 : 1));

				return true;
			}

			if (key === 'Escape')
			{
				this.cancel();

				return true;
			}

			return false;
		},
		/** What a place of the group is told by: the lift, a step or the drop there. */
		getPlaceText(code: string, slot: GroupDropSlot): string
		{
			return Loc.getMessage(code, {
				'#POSITION#': String(slot.position),
				'#COUNT#': String(slot.count),
			}) ?? '';
		},
		lift(): void
		{
			const slots = this.isDisabled ? [] : this.getSlots();
			if (slots.length < 2)
			{
				return;
			}

			this.drag.root = this.getRoot();
			this.drag.keyboard = new KeyboardDrag(slots);
			this.grid.setDraggingGroup(this.entry.group.key);
			const current = this.drag.keyboard.current();
			this.announcer.tell(this.getPlaceText('UI_DATA_GRID_GROUP_DRAG_LIFTED_ARIA', current));
			this.drawLine(current);
		},
		moveTo(slot: GroupDropSlot): void
		{
			this.announcer.tellPlace(this.getPlaceText('UI_DATA_GRID_GROUP_DRAG_POSITION_ARIA', slot));
			const entry = this.grid.bodyEntries[slot.line.entryIndex];
			if (entry?.kind === 'group')
			{
				this.grid.revealGroup(entry.group.key, { align: 'nearest' });
			}

			void nextTick((): void => {
				requestAnimationFrame((): void => this.drawLine(slot));
			});
		},
		/** The groups have changed under the lifted one: the places are found anew, the current one by its move. */
		resyncKeyboard(): void
		{
			const keyboard = this.drag.keyboard as KeyboardDrag<GroupDropSlot>;
			const { targetKey, position } = keyboard.current().move;
			const current = keyboard.resync(this.getSlots(), (slot: GroupDropSlot): boolean => {
				return slot.move.targetKey === targetKey && slot.move.position === position;
			});
			if (current === null)
			{
				this.endDrag();
				this.announcer.tell(Loc.getMessage('UI_DATA_GRID_ROW_DRAG_PLACE_GONE_ARIA') ?? '');

				return;
			}

			void nextTick((): void => this.drawLine(current));
		},
		async dropByKeyboard(slot: GroupDropSlot): Promise<void>
		{
			const root = this.drag.root;
			const { key } = this.entry.group;
			this.endDrag();
			const { dataSource } = this.context as GridContext;
			const isMoved = slot.isOrigin || await dropGroup(this.grid, dataSource, slot.move);
			if (isMoved)
			{
				this.announcer.tell(this.getPlaceText('UI_DATA_GRID_GROUP_DRAG_DROPPED_ARIA', slot));
			}

			// The header has gone to its new place in the body, which takes the focus from the grip.
			await nextTick();
			root?.querySelector<HTMLElement>(`[data-testid="ui-data-grid-group-grip-${CSS.escape(key)}"]`)?.focus();
		},
		/** Escape or the focus gone: the group stays where it is. */
		cancel(): void
		{
			this.endDrag();
			this.announceCancel();
		},
		announceCancel(): void
		{
			this.announcer.tell(Loc.getMessage('UI_DATA_GRID_GROUP_DRAG_CANCELLED_ARIA') ?? '');
		},
		handleBlur(): void
		{
			if (this.drag.keyboard !== null)
			{
				this.cancel();
			}
		},
		endDrag(): void
		{
			this.drag.keyboard = null;
			this.drag.entries = null;
			this.drag.slots = [];
			this.grid.setDraggingGroup(null);
			this.announcer.stop();
			this.removeLine();
		},
		drawLine(slot: GroupDropSlot): void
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

			drawDropLine(this.drag.line, root, body, slot.line);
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
			class="ui-data-grid-row-grip ui-data-grid-group-grip"
			:class="{ '--disabled': isDisabled }"
			v-hint="hint(hintText)"
			data-ui-tooltip=""
			:aria-label="loc('UI_DATA_GRID_GROUP_DRAG_HANDLE_ARIA')"
			:aria-disabled="isDisabled ? 'true' : null"
			:aria-description="isDisabled && sortedHint ? sortedHint : null"
			:data-testid="'ui-data-grid-group-grip-' + entry.group.key"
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
