import { hasInjectionContext, inject, markRaw } from 'ui.vue3';
import { defineStore, type Pinia } from 'ui.vue3.pinia';

import {
	ActionPanelPosition,
	ColumnWidth,
	GridDensity,
	NodeStatus,
	GridLayout,
	LoadingState,
	PaginationMode,
	ServiceColumnWidth,
	type ActionPanelPositionValue,
	type GridDensityValue,
	type GridLayoutValue,
	type LoadingStateValue,
	type PaginationModeValue,
} from '../../const/const';
import {
	getBodyEntries,
	getGroupEntryIndex,
	getGroupNodeKey,
	getRowNodeKey,
} from '../../lib/body-entries/body-entries';
import { getColumnLines } from '../../lib/cell-type/cell-type';
import { clampColumnWidth, getStickyOffsets } from '../../lib/column-layout/column-layout';
import { type DropSlot } from '../../lib/row-drag/drop-slots';
import {
	type BodyEntry,
	type CellAction,
	type CellValue,
	type EditingCell,
	type EmptyStateOptions,
	type EmptyStateView,
	type GridColumn,
	type GridComposer,
	type GridGroup,
	type GridGroupMove,
	type GridGrouping,
	type GridNode,
	type GridRow,
	type GridSelection,
	type GridSort,
	type GridState,
	type GroupActionsLock,
	type GroupEntry,
	type GroupProgress,
	type GroupReveal,
	type RowEntry,
	type RowId,
	type RowMoveSnapshot,
} from './types';

export function getCellKey(rowId: RowId, columnId: string): string
{
	return `${rowId}:${columnId}`;
}

/**
 * The Pinia of a grid, provided to its components by the grid itself. Installed in the app by app.use(),
 * a Pinia registers it with the devtools for good, so the app of every grid ever destroyed with all its
 * rows would stay in memory.
 */
export const GRID_PINIA_KEY = 'uiDataGridPinia';

/**
 * The rows and the columns are kept as they come, not as deep proxies: every change puts a new array in their
 * place, and a new object in place of the row or the column it changes, so a render that reads every value
 * of a row needs no proxy and no tracking for each of them. A change made in place would not be seen.
 */
function keepAsIs<T extends object>(items: T[]): T[]
{
	return markRaw(items);
}

/** A list whose rows the count of the grid counts: the list itself, the top of the tree, or a group. */
function isTopNode(nodeKey: string | null): boolean
{
	return nodeKey === null || nodeKey.startsWith(getGroupNodeKey(''));
}

/** The counts of children of the parents a row has left and come to. */
function changeChildCounts(rows: GridRow[], from: string | null, to: string | null): GridRow[]
{
	return rows.map((row: GridRow): GridRow => {
		const nodeKey = getRowNodeKey(row.id);
		const delta = Number(nodeKey === to) - Number(nodeKey === from);

		return delta === 0 ? row : { ...row, childCount: Math.max(0, (row.childCount ?? 0) + delta) };
	});
}

/** The counts of the groups a row has left and come to. */
function changeGroupCounts(groups: GridGroup[], from: string | null, to: string | null): GridGroup[]
{
	return groups.map((group: GridGroup): GridGroup => {
		const nodeKey = getGroupNodeKey(group.key);
		const delta = Number(nodeKey === to) - Number(nodeKey === from);

		return delta === 0 ? group : { ...group, count: Math.max(0, group.count + delta) };
	});
}

/** The steps of the cascade the rows of a group just expanded come in with: the rows past the last come with it. */
const CASCADE_STEPS = 8;

/** The entries that never come in as a cascade: the headers, the placeholders and the composer, waiting for input. */
const NO_CASCADE_KINDS: ReadonlySet<BodyEntry['kind']> = new Set(['group', 'more-groups', 'pending', 'composer']);

const useStore = defineStore('uiDataGrid', {
	state: (): GridState => ({
		columns: [],
		hiddenColumnIds: [],
		lockedColumnIds: [],
		pinnedColumnIds: [],
		columnWidths: {},
		rows: [],
		totalCount: 0,
		page: 1,
		lastLoadedPage: 1,
		topShift: 0,
		pageSize: 50,
		pageSizes: [10, 20, 50, 100],
		maxOffset: null,
		sort: null,
		defaultSort: null,
		selectedIds: [],
		selectionAnchorId: null,
		isAllSelected: false,
		highlightedIds: [],
		loading: LoadingState.Idle,
		loadError: null,
		layout: GridLayout.Viewport,
		density: GridDensity.Large,
		actionPanelPosition: ActionPanelPosition.Bottom,
		paginationMode: PaginationMode.Pages,
		visiblePage: 1,
		editingCell: null,
		savingCells: [],
		refreshingRowIds: [],
		loadingColumnIds: [],
		filterValues: {},
		features: {
			selectable: true,
			columnSettings: true,
			columnMenu: true,
			resizable: true,
			movable: true,
			footer: true,
			rowMenu: true,
			scrollEars: true,
			tree: false,
		},
		height: null,
		groupProgress: null,
		groupActionsLock: null,
		grouping: null,
		groups: [],
		hasMoreGroups: false,
		collapsedGroupKeys: [],
		selectedGroupKeys: [],
		isTree: false,
		expandedRowIds: [],
		nodes: {},
		rowNodes: {},
		structureVersion: 0,
		addedRows: {},
		highlightedGroupKeys: [],
		cascadeGroupKeys: [],
		revealRowId: null,
		groupReveal: null,
		composer: null,
		emptyState: {},
		isFiltered: false,
		rowDrag: null,
		draggingRowId: null,
		draggingGroupKey: null,
		movingRowId: null,
		movingGroupKey: null,
		moveVersion: 0,
	}),

	getters: {
		/** The order of the rows the titles of the columns show: the sort of the user, else the one of the source. */
		shownSort(): GridSort | null
		{
			return this.sort ?? this.defaultSort;
		},
		/** What the empty list shows: a list the filter does not narrow has no rows at all. */
		emptyView(): EmptyStateView
		{
			const { noData, ...notFound } = this.emptyState;

			return noData && !this.isFiltered ? noData : notFound;
		},
		/** The column that spans the room the container has left, if any. */
		growColumnId(): string | null
		{
			return this.visibleColumns.find((column: GridColumn): boolean => {
				return Boolean(column.grow) && !this.pinnedColumnIds.includes(column.id);
			})?.id ?? null;
		},
		visibleColumnIds(): string[]
		{
			return this.visibleColumns.map((column: GridColumn): string => column.id);
		},
		hasCheckboxColumn(): boolean
		{
			return this.features.selectable;
		},
		/** The column of the row menus, which heads the gear of the column settings. */
		hasActionsColumn(): boolean
		{
			return this.features.rowMenu || this.features.columnSettings;
		},
		/** The column of the grips of the rows, the first of the table. */
		hasDragColumn(): boolean
		{
			return this.rowDrag !== null;
		},
		/** A sort puts the rows in its own order, and a move being saved holds the next one back. */
		canDragRows(): boolean
		{
			return this.rowDrag !== null
				&& this.sort === null
				&& this.movingRowId === null
				&& this.movingGroupKey === null;
		},
		/**
		 * The groups go in the order the source keeps for them, unless the rows are sorted by the column they are
		 * grouped by; one move is saved at a time.
		 */
		canDragGroups(): boolean
		{
			return Boolean(this.rowDrag?.groups)
				&& this.grouping !== null
				&& this.sort?.columnId !== this.grouping.columnId
				&& this.movingRowId === null
				&& this.movingGroupKey === null;
		},
		serviceColumnsWidth(): number
		{
			return (this.hasDragColumn ? ServiceColumnWidth.Drag : 0)
				+ (this.hasCheckboxColumn ? ServiceColumnWidth.Checkbox : 0)
				+ (this.hasActionsColumn ? ServiceColumnWidth.Actions : 0);
		},
		serviceColumnCount(): number
		{
			return Number(this.hasDragColumn) + Number(this.hasCheckboxColumn) + Number(this.hasActionsColumn);
		},
		getColumnWidth(): (columnId: string) => number
		{
			return (columnId: string): number => {
				const column = this.columns.find((item: GridColumn): boolean => item.id === columnId);

				return this.columnWidths[columnId] ?? column?.width ?? ColumnWidth.Default;
			};
		},

		/**
		 * The selected ids to look up: a page of a thousand rows asks for each of them. Raw: a set read through
		 * the reactive store would be wrapped in a proxy that tracks every id looked up. Without the rows that came
		 * anew as ones the user may not select: the block of a dragged row reads it too.
		 */
		selectedIdSet(): Set<RowId>
		{
			return markRaw(new Set(this.selectableSelectedIds));
		},

		/** The rows the user may not select (GridRow.selectable), by their ids as text. Raw, as the set of the ids. */
		unselectableIds(): Set<string>
		{
			return markRaw(new Set(
				this.rows
					.filter((row: GridRow): boolean => row.selectable === false)
					.map((row: GridRow): string => String(row.id)),
			));
		},

		isRowSelectable(): (rowId: RowId) => boolean
		{
			return (rowId: RowId): boolean => !this.unselectableIds.has(String(rowId));
		},

		/** The rows of the page the user may select. */
		selectableRows(): GridRow[]
		{
			return this.rows.filter((row: GridRow): boolean => row.selectable !== false);
		},

		/**
		 * The ids checked one by one that may be selected: a row may come anew, after a refresh or a reload, as one
		 * the user may not select.
		 */
		selectableSelectedIds(): RowId[]
		{
			return this.unselectableIds.size === 0
				? this.selectedIds
				: this.selectedIds.filter((id: RowId): boolean => !this.unselectableIds.has(String(id)));
		},

		/** A row is selected by itself, with its whole group, or with all the rows; never one the user may not select. */
		isRowSelected(): (rowId: RowId) => boolean
		{
			return (rowId: RowId): boolean => {
				if (!this.isRowSelectable(rowId))
				{
					return false;
				}

				if (this.isAllSelected || this.selectedIdSet.has(rowId))
				{
					return true;
				}

				return this.selectedGroupKeys.length > 0 && this.selectedGroupNodes.has(this.rowNodes[String(rowId)]);
			};
		},

		/** The nodes of the groups selected whole. Raw, as the set of the ids. */
		selectedGroupNodes(): Set<string>
		{
			return markRaw(new Set(this.selectedGroupKeys.map((key: string): string => getGroupNodeKey(key))));
		},

		isEditing(): (rowId: RowId, columnId: string) => boolean
		{
			return (rowId: RowId, columnId: string): boolean => {
				return this.editingCell?.rowId === rowId && this.editingCell?.columnId === columnId;
			};
		},

		isSaving(): (rowId: RowId, columnId: string) => boolean
		{
			return (rowId: RowId, columnId: string): boolean => this.savingCells.includes(getCellKey(rowId, columnId));
		},

		/** The row is being asked for anew: it shows so, and tells the screen reader it is busy. */
		isRowRefreshing(): (rowId: RowId) => boolean
		{
			return (rowId: RowId): boolean => this.refreshingRowIds.includes(String(rowId));
		},

		isPinned(): (columnId: string) => boolean
		{
			return (columnId: string): boolean => this.pinnedColumnIds.includes(columnId);
		},

		/** The shown column a step to the left (-1) or to the right (1) in the same part, pinned or not, if any. */
		getColumnNeighbor(): (columnId: string, step: -1 | 1) => string | null
		{
			return (columnId: string, step: -1 | 1): string | null => {
				const isPinned = this.pinnedColumnIds.includes(columnId);
				const part = this.visibleColumns.filter((column: GridColumn): boolean => {
					return this.pinnedColumnIds.includes(column.id) === isPinned;
				});
				const index = part.findIndex((column: GridColumn): boolean => column.id === columnId);

				return index === -1 ? null : (part[index + step]?.id ?? null);
			};
		},

		visibleColumns(): GridColumn[]
		{
			// A locked column is shown though the settings of the user hid it before it was locked.
			const shown = this.columns.filter((column: GridColumn): boolean => {
				return !this.hiddenColumnIds.includes(column.id) || this.lockedColumnIds.includes(column.id);
			});

			return [
				...shown.filter((column: GridColumn): boolean => this.pinnedColumnIds.includes(column.id)),
				...shown.filter((column: GridColumn): boolean => !this.pinnedColumnIds.includes(column.id)),
			];
		},

		pinnedColumns(): GridColumn[]
		{
			return this.visibleColumns.filter((column: GridColumn): boolean => this.pinnedColumnIds.includes(column.id));
		},

		/**
		 * The place of each pinned column among the pinned ones. The cells of the body take their offset from
		 * the variable of the table by this place, which does not change as the columns are resized: a resize
		 * restyles the table and renders none of its rows.
		 */
		pinnedIndexes(): { [columnId: string]: number }
		{
			return Object.fromEntries(this.pinnedColumns.map((column: GridColumn, index: number): [string, number] => {
				return [column.id, index];
			}));
		},

		stickyOffsets(): { [columnId: string]: number }
		{
			const offsets = getStickyOffsets(
				this.pinnedColumns.map((column: GridColumn): number => this.getColumnWidth(column.id)),
				this.serviceColumnsWidth,
			);

			return Object.fromEntries(
				this.pinnedColumns.map((column: GridColumn, index: number): [string, number] => [column.id, offsets[index]]),
			);
		},

		pinnedWidth(): number
		{
			return this.pinnedColumns.reduce(
				(width: number, column: GridColumn): number => width + this.getColumnWidth(column.id),
				this.serviceColumnsWidth,
			);
		},

		tableWidth(): number
		{
			return this.visibleColumns.reduce(
				(width: number, column: GridColumn): number => width + this.getColumnWidth(column.id),
				this.serviceColumnsWidth,
			);
		},

		/** The pages of the list, up to the deepest one the data source gives: the count of the rows stays as it is. */
		pageCount(): number
		{
			const count = Math.max(1, Math.ceil(this.totalCount / this.pageSize));

			return this.maxOffset === null ? count : Math.min(count, Math.floor(this.maxOffset / this.pageSize) + 1);
		},

		hasMorePages(): boolean
		{
			return this.lastLoadedPage < this.pageCount;
		},

		selectedCount(): number
		{
			if (this.isAllSelected)
			{
				return this.totalCount;
			}

			const ofGroups = this.groups
				.filter((group: GridGroup): boolean => this.selectedGroupKeys.includes(group.key))
				.reduce((count: number, group: GridGroup): number => count + group.count, 0);

			return this.selectableSelectedIds.length + ofGroups;
		},

		isPageSelected(): boolean
		{
			const rows = this.selectableRows;

			return rows.length > 0 && rows.every((row: GridRow): boolean => this.isRowSelected(row.id));
		},

		isPagePartiallySelected(): boolean
		{
			return !this.isPageSelected && this.rows.some((row: GridRow): boolean => this.isRowSelected(row.id));
		},

		selection(): GridSelection
		{
			const selection: GridSelection = {
				ids: this.isAllSelected ? [] : [...this.selectableSelectedIds],
				isAll: this.isAllSelected,
				count: this.selectedCount,
			};
			if (!this.isAllSelected && this.selectedGroupKeys.length > 0)
			{
				selection.groups = [...this.selectedGroupKeys];
				selection.grouping = this.grouping;
			}

			return selection;
		},

		isLoading(): boolean
		{
			return this.loading !== LoadingState.Idle;
		},

		/** The rows come by groups, or as a tree: page by page for each group or row, not by the pages of the list. */
		isStructured(): boolean
		{
			return this.grouping !== null || this.isTree;
		},

		/** What the body of the table shows, row by row (getBodyEntries). Raw: a new list for every change. */
		bodyEntries(): BodyEntry[]
		{
			return markRaw(getBodyEntries({
				rows: this.rows,
				groups: this.grouping === null ? null : this.groups,
				hasMoreGroups: this.hasMoreGroups,
				collapsedGroupKeys: this.collapsedGroupKeys,
				isTree: this.isTree,
				expandedRowIds: this.expandedRowIds,
				nodes: this.nodes,
				rowNodes: this.rowNodes,
				pageSize: this.pageSize,
				addedRows: this.addedRows,
				composer: this.composer,
			}));
		},

		/** The place of each row among the entries of the body, by the id of the row as a string. */
		/** The rows of the body and the placeholders of the rows to come: the headers and the lines around them aside. */
		rowEntryCount(): number
		{
			return this.bodyEntries.filter((entry: BodyEntry): boolean => entry.kind === 'row' || entry.kind === 'pending')
				.length;
		},
		entryIndexes(): Map<string, number>
		{
			const indexes = new Map<string, number>();
			this.bodyEntries.forEach((entry: BodyEntry, index: number): void => {
				if (entry.kind === 'row')
				{
					indexes.set(String(entry.key), index);
				}
			});

			return markRaw(indexes);
		},

		/**
		 * The step of the cascade an entry of the body comes in with, by its place after the header of its group,
		 * up to the last step, while the group is just expanded (cascadeGroupKeys); null for none. Asked by a row as
		 * it is created: without a group just expanded it costs a row nothing.
		 */
		getCascadeStep(): (index: number) => number | null
		{
			return (index: number): number | null => {
				if (this.cascadeGroupKeys.length === 0)
				{
					return null;
				}

				const entries = this.bodyEntries;
				const entry = entries[index];
				if (!entry || NO_CASCADE_KINDS.has(entry.kind))
				{
					return null;
				}

				const header = getGroupEntryIndex(entries, index);
				if (header === -1 || !this.cascadeGroupKeys.includes((entries[header] as GroupEntry).group.key))
				{
					return null;
				}

				return Math.min(index - header - 1, CASCADE_STEPS - 1);
			};
		},

		isRowExpanded(): (rowId: RowId) => boolean
		{
			return (rowId: RowId): boolean => this.expandedRowIds.some((id: RowId): boolean => String(id) === String(rowId));
		},

		isGroupSelected(): (groupKey: string) => boolean
		{
			return (groupKey: string): boolean => this.isAllSelected || this.selectedGroupKeys.includes(groupKey);
		},
	},

	actions: {
		setColumns(columns: GridColumn[]): void
		{
			this.columns = keepAsIs([...columns]);
		},

		/**
		 * The rows of the list in place of those on screen. Shown as a tree, the children loaded under the rows
		 * that stay are kept with them, as after a refresh; those of the rows gone go too.
		 */
		setRows(rows: GridRow[], totalCount: number): void
		{
			const others = rows.filter((row: GridRow): boolean => !this.addedRows[String(row.id)]);
			const roots = [...this.keepAddedRows(rows), ...others];
			this.rows = keepAsIs([...roots, ...this.keepChildRows(roots)]);
			this.totalCount = totalCount;
			this.topShift = 0;
		},

		/**
		 * The rows added on top of the list, as a refresh brings them anew or as they were: they keep their place on
		 * top until the rows are loaded anew, whatever their place in the order of the list.
		 */
		keepAddedRows(rows: GridRow[]): GridRow[]
		{
			if (Object.keys(this.addedRows).length === 0)
			{
				return [];
			}

			const fresh = new Map(rows.map((row: GridRow): [string, GridRow] => [String(row.id), row]));

			return this.rows
				.filter((row: GridRow): boolean => Boolean(this.addedRows[String(row.id)]) && !this.rowNodes[String(row.id)])
				.map((row: GridRow): GridRow => fresh.get(String(row.id)) ?? row);
		},

		/** The rows loaded anew are those of the source: the rows added on the page take their places in them. */
		clearAdded(): void
		{
			this.addedRows = markRaw({});
		},

		/** A row added on top of the list, the count of the rows with it unless the filter leaves it out. */
		addTopRow(row: GridRow, outside: boolean): void
		{
			this.rows = keepAsIs([row, ...this.rows.filter((item: GridRow): boolean => String(item.id) !== String(row.id))]);
			this.markAdded(row.id, outside);
			if (!outside)
			{
				this.totalCount += 1;
			}
		},

		/**
		 * A row added on top of a group or of the children of a row whose rows are loaded; a node not loaded yet gets
		 * it with its first page. A node loaded after the row was saved counts it already: `counted`.
		 */
		addNodeRow(nodeKey: string, row: GridRow, outside: boolean, counted: boolean = false): void
		{
			const node = this.nodes[nodeKey];
			if (!node)
			{
				return;
			}

			const id = String(row.id);
			const ids = [row.id, ...node.ids.filter((item: RowId): boolean => String(item) !== id)];
			const isNew = ids.length > node.ids.length;
			this.rows = keepAsIs([...this.rows.filter((item: GridRow): boolean => String(item.id) !== id), row]);
			const total = node.total + (isNew && !outside && !counted ? 1 : 0);
			this.nodes = markRaw({ ...this.nodes, [nodeKey]: { ...node, ids, total } });
			this.rowNodes = markRaw({ ...this.rowNodes, [id]: nodeKey });
			this.markAdded(row.id, outside);
		},

		markAdded(rowId: RowId, outside: boolean): void
		{
			this.addedRows = markRaw({ ...this.addedRows, [String(rowId)]: { outside } });
			this.highlightRow(rowId);
		},

		/**
		 * Takes a row added out of the list, as one the filter leaves out that the user put away: it was never counted.
		 */
		dismissAdded(rowId: RowId): void
		{
			const id = String(rowId);
			const added = this.addedRows[id];
			if (!added)
			{
				return;
			}

			const { [id]: dismissed, ...rest } = this.addedRows;
			this.addedRows = markRaw(rest);
			const nodeKey = this.rowNodes[id];
			if (nodeKey && this.nodes[nodeKey])
			{
				const node = this.nodes[nodeKey];
				const ids = node.ids.filter((item: RowId): boolean => String(item) !== id);
				const total = node.total - (added.outside ? 0 : 1);
				this.nodes = markRaw({ ...this.nodes, [nodeKey]: { ...node, ids, total } });
				const { [id]: place, ...rowNodes } = this.rowNodes;
				this.rowNodes = markRaw(rowNodes);
			}

			this.rows = keepAsIs(this.rows.filter((row: GridRow): boolean => String(row.id) !== id));
			this.selectedIds = this.selectedIds.filter((item: RowId): boolean => String(item) !== id);
		},

		/** The count of a group changed by a row added to it or taken out of it. */
		changeGroupCount(groupKey: string, delta: number): void
		{
			this.groups = keepAsIs(this.groups.map((group: GridGroup): GridGroup => {
				return group.key === groupKey ? { ...group, count: Math.max(0, group.count + delta) } : group;
			}));
			this.totalCount = Math.max(0, this.totalCount + delta);
		},

		changeChildCount(rowId: RowId, delta: number): void
		{
			this.rows = keepAsIs(this.rows.map((row: GridRow): GridRow => {
				return String(row.id) === String(rowId)
					? { ...row, childCount: Math.max(0, (row.childCount ?? 0) + delta) }
					: row;
			}));
		},

		highlightGroup(groupKey: string): void
		{
			const others = this.highlightedGroupKeys.filter((key: string): boolean => key !== groupKey);
			this.highlightedGroupKeys = [...others, groupKey];
		},

		forgetGroupHighlight(groupKey: string): void
		{
			this.highlightedGroupKeys = this.highlightedGroupKeys.filter((key: string): boolean => key !== groupKey);
		},

		reveal(rowId: RowId | null): void
		{
			this.revealRowId = rowId;
		},

		/** By default the header comes to the top of the rows seen at once, and neither flashes nor takes the focus. */
		revealGroup(groupKey: string, options: Partial<Omit<GroupReveal, 'key'>> = {}): void
		{
			this.groupReveal = { align: 'top', smooth: false, focus: false, highlight: false, ...options, key: groupKey };
		},

		forgetGroupReveal(): void
		{
			this.groupReveal = null;
		},

		setComposer(composer: GridComposer | null): void
		{
			this.composer = composer;
		},

		appendRows(rows: GridRow[], totalCount: number): void
		{
			const known = new Set(this.rows.map((row: GridRow): RowId => row.id));

			this.rows = keepAsIs([...this.rows, ...rows.filter((row: GridRow): boolean => !known.has(row.id))]);
			this.totalCount = totalCount;
		},

		/** The children loaded under the rows given and under their children, with their nodes; the rest are let go. */
		keepChildRows(rows: GridRow[]): GridRow[]
		{
			if (Object.keys(this.nodes).length === 0 || this.grouping !== null)
			{
				return [];
			}

			const nodes: { [nodeKey: string]: GridNode } = {};
			const rowNodes: { [rowId: string]: string } = {};
			const kept: GridRow[] = [];
			const rowsById = new Map(this.rows.map((row: GridRow): [string, GridRow] => [String(row.id), row]));
			const keep = (parents: GridRow[]): void => {
				parents.forEach((parent: GridRow): void => {
					const nodeKey = getRowNodeKey(parent.id);
					const node = this.nodes[nodeKey];
					if (!node)
					{
						return;
					}

					nodes[nodeKey] = node;
					const children = node.ids
						.map((id: RowId): GridRow | undefined => rowsById.get(String(id)))
						.filter((row: GridRow | undefined): row is GridRow => row !== undefined);
					children.forEach((child: GridRow): void => {
						rowNodes[String(child.id)] = nodeKey;
					});
					kept.push(...children);
					keep(children);
				});
			};
			keep(rows);
			this.nodes = markRaw(nodes);
			this.rowNodes = markRaw(rowNodes);

			return kept;
		},

		/** Takes a row away, out of the counts as well unless it is an added one the filter leaves out: never counted. */
		removeRow(rowId: RowId): void
		{
			const counted = this.addedRows[String(rowId)]?.outside !== true;
			if (this.addedRows[String(rowId)])
			{
				const { [String(rowId)]: removed, ...rest } = this.addedRows;
				this.addedRows = markRaw(rest);
			}

			const nodeKey = this.rowNodes[String(rowId)];
			this.rows = keepAsIs(this.rows.filter((row: GridRow): boolean => row.id !== rowId));
			this.selectedIds = this.selectedIds.filter((id: RowId): boolean => id !== rowId);
			if (nodeKey)
			{
				const node = this.nodes[nodeKey];
				const ids = node.ids.filter((id: RowId): boolean => String(id) !== String(rowId));
				const total = counted ? Math.max(0, node.total - 1) : node.total;
				this.nodes = markRaw({ ...this.nodes, [nodeKey]: { ...node, ids, total } });
				if (counted)
				{
					this.groups = keepAsIs(this.groups.map((group: GridGroup): GridGroup => {
						return getGroupNodeKey(group.key) === nodeKey ? { ...group, count: Math.max(0, group.count - 1) } : group;
					}));
				}
			}

			if (counted)
			{
				this.totalCount = Math.max(0, this.totalCount - 1);
			}
		},

		/**
		 * Groups the rows by a column, or lists them again: the rows, the groups and what was loaded of them go,
		 * and the collapsed groups of another column with them.
		 */
		setGrouping(grouping: GridGrouping | null): void
		{
			if (this.grouping?.columnId !== grouping?.columnId)
			{
				this.collapsedGroupKeys = [];
			}

			this.grouping = grouping;
			this.clearStructure();
			this.rows = keepAsIs([]);
			this.totalCount = 0;
			this.clearSelection();
		},

		/** Shows the rows as a tree or as a list: what was loaded under them goes. */
		setTree(isTree: boolean): void
		{
			this.isTree = isTree;
			this.expandedRowIds = [];
			this.clearStructure();
		},

		/** Forgets the groups and the rows loaded by groups or under rows, for a new load of them. */
		clearStructure(): void
		{
			const nodeRows = new Set(Object.keys(this.rowNodes));
			if (nodeRows.size > 0)
			{
				this.rows = keepAsIs(this.rows.filter((row: GridRow): boolean => !nodeRows.has(String(row.id))));
			}

			this.groups = keepAsIs([]);
			this.hasMoreGroups = false;
			this.selectedGroupKeys = [];
			this.nodes = markRaw({});
			this.rowNodes = markRaw({});
			this.cascadeGroupKeys = [];
			this.structureVersion++;
		},

		/**
		 * The groups of a refresh in place of those loaded: the rows loaded of the groups that stay are kept for
		 * the refresh to bring anew, those of the groups gone go.
		 */
		updateGroups(groups: GridGroup[], totalCount: number, hasMore: boolean): void
		{
			const keys = new Set(groups.map((group: GridGroup): string => getGroupNodeKey(group.key)));
			const gone = Object.keys(this.nodes).filter((nodeKey: string): boolean => {
				return nodeKey.startsWith('g:') && !keys.has(nodeKey);
			});
			if (gone.length > 0)
			{
				const goneSet = new Set(gone);
				const rowNodes = { ...this.rowNodes };
				const nodes = { ...this.nodes };
				const goneRows = new Set<string>();
				for (const [rowId, nodeKey] of Object.entries(rowNodes))
				{
					if (goneSet.has(nodeKey))
					{
						goneRows.add(rowId);
						delete rowNodes[rowId];
					}
				}

				gone.forEach((nodeKey: string): void => {
					delete nodes[nodeKey];
				});
				this.rows = keepAsIs(this.rows.filter((row: GridRow): boolean => !goneRows.has(String(row.id))));
				this.nodes = markRaw(nodes);
				this.rowNodes = markRaw(rowNodes);
			}

			const present = new Set(groups.map((group: GridGroup): string => group.key));
			this.selectedGroupKeys = this.selectedGroupKeys.filter((key: string): boolean => present.has(key));
			this.groups = keepAsIs([...groups]);
			this.hasMoreGroups = hasMore;
			this.totalCount = totalCount;
		},

		/** The groups of the first page in place of those loaded, or the next page of them under them. */
		setGroups(groups: GridGroup[], totalCount: number, hasMore: boolean, append: boolean = false): void
		{
			if (append)
			{
				const known = new Set(this.groups.map((group: GridGroup): string => group.key));
				const added = groups.filter((group: GridGroup): boolean => !known.has(group.key));
				this.groups = keepAsIs([...this.groups, ...added]);
			}
			else
			{
				this.clearStructure();
				this.rows = keepAsIs([]);
				this.groups = keepAsIs([...groups]);
			}

			this.hasMoreGroups = hasMore;
			this.totalCount = totalCount;
		},

		toggleGroup(groupKey: string): void
		{
			this.collapsedGroupKeys = this.collapsedGroupKeys.includes(groupKey)
				? this.collapsedGroupKeys.filter((key: string): boolean => key !== groupKey)
				: [...this.collapsedGroupKeys, groupKey];
		},

		/** All the groups loaded collapsed, or none of them. */
		setGroupsCollapsed(collapsed: boolean): void
		{
			this.collapsedGroupKeys = collapsed ? this.groups.map((group: GridGroup): string => group.key) : [];
		},

		setCollapsedGroupKeys(keys: string[]): void
		{
			this.collapsedGroupKeys = [...keys];
		},

		/** The groups the user has just expanded: their rows come in as a cascade (getCascadeStep). */
		markCascade(groupKeys: string[]): void
		{
			const added = groupKeys.filter((key: string): boolean => !this.cascadeGroupKeys.includes(key));
			if (added.length > 0)
			{
				this.cascadeGroupKeys = [...this.cascadeGroupKeys, ...added];
			}
		},

		forgetCascade(groupKeys: string[]): void
		{
			if (groupKeys.some((key: string): boolean => this.cascadeGroupKeys.includes(key)))
			{
				this.cascadeGroupKeys = this.cascadeGroupKeys.filter((key: string): boolean => !groupKeys.includes(key));
			}
		},

		toggleRowExpanded(rowId: RowId): void
		{
			this.expandedRowIds = this.isRowExpanded(rowId)
				? this.expandedRowIds.filter((id: RowId): boolean => String(id) !== String(rowId))
				: [...this.expandedRowIds, rowId];
		},

		setNodeStatus(nodeKey: string, status: GridNode['status'], total: number | null = null): void
		{
			const node = this.nodes[nodeKey] ?? { ids: [], total: 0, loadedPages: 0, status };
			this.nodes = markRaw({ ...this.nodes, [nodeKey]: { ...node, status, total: total ?? node.total } });
		},

		/**
		 * The rows of a page of a group or of the children of a row: in place of those loaded for the first page,
		 * else under them. A row loaded already in another node moves to this one. `kept` are the rows moved into the
		 * node while the page was asked for, which it may not have yet. The page follows the moves made before it.
		 */
		setNodeRows(nodeKey: string, rows: GridRow[], total: number, page: number, kept: RowId[] = []): void
		{
			const previous = this.nodes[nodeKey];
			const keptSet = new Set(kept.map(String));
			const isKept = (id: RowId): boolean => Boolean(this.addedRows[String(id)]) || keptSet.has(String(id));
			// The rows added to the node or moved into it stay on top of it, as the source brings them anew or as they were.
			const addedHere = page === 1 && previous ? previous.ids.filter(isKept) : [];
			const addedSet = new Set(addedHere.map(String));
			const incoming = new Set(rows.map((row: GridRow): string => String(row.id)));
			const shown = page === 1 && previous ? previous.ids.map(String) : [];
			const dropped = new Set(shown.filter((id: string): boolean => !addedSet.has(id)));
			const before = previous?.ids ?? [];
			const stay = page === 1 ? addedHere : before.filter((id: RowId): boolean => !incoming.has(String(id)));
			const fresh = rows.map((row: GridRow): RowId => row.id).filter((id: RowId): boolean => !addedSet.has(String(id)));
			const ids = [...stay, ...fresh];
			const rowNodes = { ...this.rowNodes };
			const nodes = { ...this.nodes };
			for (const row of rows)
			{
				const other = rowNodes[String(row.id)];
				if (other && other !== nodeKey && nodes[other])
				{
					nodes[other] = {
						...nodes[other],
						ids: nodes[other].ids.filter((id: RowId): boolean => String(id) !== String(row.id)),
					};
				}

				rowNodes[String(row.id)] = nodeKey;
				dropped.delete(String(row.id));
			}

			for (const id of dropped)
			{
				delete rowNodes[id];
			}

			nodes[nodeKey] = { ids, total, loadedPages: page, status: NodeStatus.Idle };
			const rest = this.rows.filter((row: GridRow): boolean => {
				return !incoming.has(String(row.id)) && !dropped.has(String(row.id));
			});
			this.rows = keepAsIs([...rest, ...rows]);
			this.nodes = markRaw(nodes);
			this.rowNodes = markRaw(rowNodes);
		},

		setNodePages(nodeKey: string, loadedPages: number): void
		{
			const node = this.nodes[nodeKey];
			if (node)
			{
				this.nodes = markRaw({ ...this.nodes, [nodeKey]: { ...node, loadedPages } });
			}
		},

		toggleGroupSelected(groupKey: string): void
		{
			if (this.isAllSelected)
			{
				this.isAllSelected = false;
				this.selectedGroupKeys = this.groups.map((group: GridGroup): string => group.key);
			}

			const nodeKey = getGroupNodeKey(groupKey);
			const ofGroup = new Set((this.nodes[nodeKey]?.ids ?? []).map(String));
			this.selectedIds = this.selectedIds.filter((id: RowId): boolean => !ofGroup.has(String(id)));
			this.selectedGroupKeys = this.selectedGroupKeys.includes(groupKey)
				? this.selectedGroupKeys.filter((key: string): boolean => key !== groupKey)
				: [...this.selectedGroupKeys, groupKey];
		},

		prependRow(row: GridRow): void
		{
			this.rows = keepAsIs([row, ...this.rows.filter((item: GridRow): boolean => item.id !== row.id)]);
			this.totalCount += 1;
			this.highlightedIds = [...this.highlightedIds, row.id];
		},

		setCellValue(rowId: RowId, columnId: string, value: CellValue): void
		{
			this.rows = keepAsIs(this.rows.map((row: GridRow): GridRow => {
				return row.id === rowId ? { ...row, values: { ...row.values, [columnId]: value } } : row;
			}));
		},

		setCellActions(rowId: RowId, columnId: string, actions: CellAction[]): void
		{
			this.rows = keepAsIs(this.rows.map((row: GridRow): GridRow => {
				return row.id === rowId ? { ...row, actions: { ...row.actions, [columnId]: actions } } : row;
			}));
		},

		/** A row the source gave anew; a row of the tree keeps the count of its children when the source left it out. */
		replaceRow(saved: GridRow): void
		{
			this.rows = keepAsIs(this.rows.map((row: GridRow): GridRow => {
				if (row.id !== saved.id)
				{
					return row;
				}

				return saved.childCount === undefined && row.childCount !== undefined
					? { ...saved, childCount: row.childCount }
					: saved;
			}));
		},

		/**
		 * Puts a dragged row, or the block of rows it leads, where its slot says at once, before the source saves it:
		 * together in their order, among the rows of the list or the ids of a node, with the value of the group they go
		 * to. Gives what restoreRowMove needs to take the move back if the source refuses, row by row; null for a row
		 * not in the grid.
		 */
		applyRowMove(slot: DropSlot): RowMoveSnapshot[] | null
		{
			const ids = (slot.move.ids ?? [slot.move.id]).map(String);
			if (!this.rows.some((item: GridRow): boolean => String(item.id) === String(slot.move.id)))
			{
				return null;
			}

			// The block goes before the row its place is at among the rows but the block, or after them all.
			const block = new Set(ids);
			const others = this.getListIds(slot.nodeKey).filter((item: RowId): boolean => !block.has(String(item)));
			const anchor = others[slot.index] ?? null;
			const snapshots: RowMoveSnapshot[] = [];
			ids.forEach((id: string): void => {
				const row = this.rows.find((item: GridRow): boolean => String(item.id) === id);
				if (row)
				{
					snapshots.push(this.moveRowBefore(row, slot, anchor));
				}
			});

			return snapshots;
		},

		/** Puts one row of a move before a row of the list it goes to, or after them all; tells where it came from. */
		moveRowBefore(row: GridRow, slot: DropSlot, anchor: RowId | null): RowMoveSnapshot
		{
			const id = String(row.id);
			const from = this.rowNodes[id] ?? null;
			const siblings = this.getListIds(from);
			const fromIndex = siblings.findIndex((item: RowId): boolean => String(item) === id);
			const group = slot.move.group;
			const changesGroup = Boolean(group) && from !== slot.nodeKey;
			const values = group && changesGroup ? { ...row.values, [group.columnId]: group.value } : row.values;
			const list = this.getListIds(slot.nodeKey).filter((item: RowId): boolean => String(item) !== id);
			const place = anchor === null ? -1 : list.findIndex((item: RowId): boolean => String(item) === String(anchor));
			const moved = values === row.values ? row : { ...row, values };
			this.placeRow(moved, from, slot.nodeKey, place === -1 ? list.length : place);

			return {
				row,
				from,
				fromIndex: Math.max(fromIndex, 0),
				nextId: fromIndex === -1 ? null : (siblings[fromIndex + 1] ?? null),
				to: slot.nodeKey,
				groupColumnId: group && changesGroup ? group.columnId : null,
			};
		},

		/**
		 * Takes back the move alone: the row goes back to its list, before the row it stood before when it is still
		 * there, with the value of its group and the counts as they were. What changed meanwhile, as a cell edited or
		 * a row added, stays. The rows of a block go back the other way round.
		 */
		restoreRowMove(snapshots: RowMoveSnapshot[]): void
		{
			[...snapshots].reverse().forEach((snapshot: RowMoveSnapshot): void => this.restoreOneMove(snapshot));
		},

		restoreOneMove(snapshot: RowMoveSnapshot): void
		{
			const id = String(snapshot.row.id);
			const current = this.rows.find((item: GridRow): boolean => String(item.id) === id);
			let row = current ?? snapshot.row;
			const columnId = snapshot.groupColumnId;
			if (current && columnId !== null)
			{
				const values = { ...current.values };
				if (snapshot.row.values[columnId] === undefined)
				{
					delete values[columnId];
				}
				else
				{
					values[columnId] = snapshot.row.values[columnId];
				}

				row = { ...current, values };
			}

			const list = this.getListIds(snapshot.from).filter((item: RowId): boolean => String(item) !== id);
			const next = snapshot.nextId === null
				? -1
				: list.findIndex((item: RowId): boolean => String(item) === String(snapshot.nextId));
			const index = next === -1 ? Math.min(snapshot.fromIndex, list.length) : next;
			this.placeRow(row, snapshot.to, snapshot.from, index);
		},

		/** The ids of the rows of a list in their order: the list itself or the top of the tree, or a node. */
		getListIds(nodeKey: string | null): RowId[]
		{
			if (nodeKey === null)
			{
				return this.rows
					.filter((item: GridRow): boolean => !this.rowNodes[String(item.id)])
					.map((item: GridRow): RowId => item.id);
			}

			return this.nodes[nodeKey]?.ids ?? [];
		},

		/**
		 * Puts a row from one list into another at a place among its rows. A row going to another node changes the
		 * counts of both, and leaves sight for a node not loaded, which brings it with its rows.
		 */
		placeRow(row: GridRow, from: string | null, to: string | null, index: number): void
		{
			const id = String(row.id);
			const nodes = { ...this.nodes };
			const rowNodes = { ...this.rowNodes };
			const delta = from === to ? 0 : 1;
			this.moveVersion++;
			if (from !== null && nodes[from])
			{
				const node = nodes[from];
				const ids = node.ids.filter((item: RowId): boolean => String(item) !== id);
				const shift = (node.shift ?? 0) - delta;
				nodes[from] = { ...node, ids, total: Math.max(0, node.total - delta), shift };
			}

			delete rowNodes[id];
			let rows = this.rows.filter((item: GridRow): boolean => String(item.id) !== id);
			if (to === null)
			{
				const top = rows.filter((item: GridRow): boolean => !rowNodes[String(item.id)]);
				top.splice(index, 0, row);
				rows = [...top, ...rows.filter((item: GridRow): boolean => Boolean(rowNodes[String(item.id)]))];
			}
			else if (nodes[to])
			{
				const ids = nodes[to].ids.filter((item: RowId): boolean => String(item) !== id);
				ids.splice(index, 0, row.id);
				const shift = (nodes[to].shift ?? 0) + delta;
				nodes[to] = { ...nodes[to], ids, total: nodes[to].total + delta, shift };
				rowNodes[id] = to;
				rows = [...rows, row];
			}

			this.rows = keepAsIs(delta === 0 ? rows : changeChildCounts(rows, from, to));
			this.nodes = markRaw(nodes);
			this.rowNodes = markRaw(rowNodes);
			if (delta !== 0)
			{
				this.groups = keepAsIs(changeGroupCounts(this.groups, from, to));
				this.totalCount += Number(isTopNode(to)) - Number(isTopNode(from));
				this.topShift += Number(to === null) - Number(from === null);
			}
		},

		setDraggingRow(rowId: RowId | null): void
		{
			this.draggingRowId = rowId;
		},

		setDraggingGroup(groupKey: string | null): void
		{
			this.draggingGroupKey = groupKey;
		},

		setMovingRow(rowId: RowId | null): void
		{
			this.movingRowId = rowId;
		},

		setMovingGroup(groupKey: string | null): void
		{
			this.movingGroupKey = groupKey;
		},

		/**
		 * Puts a group of the grouping before or after another one, or first, at once; its rows, its node and whether
		 * it is collapsed go with its key. Gives the order the groups had, null for a move of no group shown.
		 */
		applyGroupMove(move: GridGroupMove): string[] | null
		{
			const keys = this.groups.map((group: GridGroup): string => group.key);
			const isKnown = (key: string | null): boolean => key === null || keys.includes(key);
			if (this.grouping?.columnId !== move.columnId || !keys.includes(move.key) || !isKnown(move.targetKey))
			{
				return null;
			}

			const moved = this.groups.find((group: GridGroup): boolean => group.key === move.key) as GridGroup;
			const groups = this.groups.filter((group: GridGroup): boolean => group.key !== move.key);
			let index = 0;
			if (move.targetKey !== null)
			{
				index = groups.findIndex((group: GridGroup): boolean => group.key === move.targetKey);
				index += move.position === 'after' ? 1 : 0;
			}

			groups.splice(index, 0, moved);
			this.groups = keepAsIs(groups);
			this.moveVersion++;

			return keys;
		},

		/** Puts the groups back in the order they had; a group loaded since goes after them. */
		restoreGroupMove(keys: string[]): void
		{
			const place = (group: GridGroup): number => {
				const index = keys.indexOf(group.key);

				return index === -1 ? keys.length : index;
			};
			const groups = [...this.groups].sort((one: GridGroup, other: GridGroup): number => place(one) - place(other));
			this.groups = keepAsIs(groups);
			this.moveVersion++;
		},

		/**
		 * The counts and the totals of the groups shown as the source gives them anew, as after a row moved between
		 * them; the groups it gives that are not shown are not added, and the order stays.
		 */
		updateGroupTotals(groups: GridGroup[]): void
		{
			const fresh = new Map(groups.map((group: GridGroup): [string, GridGroup] => [group.key, group]));
			this.groups = keepAsIs(this.groups.map((group: GridGroup): GridGroup => {
				const update = fresh.get(group.key);
				if (!update)
				{
					return group;
				}

				const { aggregates, ...rest } = group;

				return update.aggregates === undefined
					? { ...rest, count: update.count }
					: { ...rest, count: update.count, aggregates: update.aggregates };
			}));
		},

		startEditing(rowId: RowId, columnId: string, byKeyboard: boolean = false): void
		{
			this.editingCell = { rowId, columnId, byKeyboard };
		},

		/** An editor closing itself names its cell: it must not close the editor opened after it. */
		stopEditing(cell: EditingCell | null = null): void
		{
			if (cell === null || this.editingCell === cell)
			{
				this.editingCell = null;
			}
		},

		setSaving(rowId: RowId, columnId: string, saving: boolean): void
		{
			const key = getCellKey(rowId, columnId);
			const rest = this.savingCells.filter((item: string): boolean => item !== key);
			this.savingCells = saving ? [...rest, key] : rest;
		},

		setRowRefreshing(rowId: RowId, refreshing: boolean): void
		{
			const id = String(rowId);
			const rest = this.refreshingRowIds.filter((item: string): boolean => item !== id);
			this.refreshingRowIds = refreshing ? [...rest, id] : rest;
		},

		setGroupProgress(progress: GroupProgress | null): void
		{
			this.groupProgress = progress;
		},

		setGroupActionsLock(lock: GroupActionsLock | null): void
		{
			this.groupActionsLock = lock;
		},

		stopGroupAction(): void
		{
			if (this.groupProgress)
			{
				this.groupProgress = { ...this.groupProgress, stopped: true };
			}
		},

		setFilterValues(values: { [field: string]: unknown }, isFiltered: boolean): void
		{
			this.filterValues = values;
			this.isFiltered = isFiltered;
		},

		/** Kept as it is: its component and handlers are not to be made reactive. */
		setEmptyState(emptyState: EmptyStateOptions): void
		{
			this.emptyState = markRaw(emptyState);
		},

		highlightRow(rowId: RowId): void
		{
			this.highlightedIds = [...this.highlightedIds.filter((id: RowId): boolean => id !== rowId), rowId];
		},

		forgetHighlight(rowId: RowId): void
		{
			this.highlightedIds = this.highlightedIds.filter((id: RowId): boolean => id !== rowId);
		},

		setLoading(loading: LoadingStateValue): void
		{
			this.loading = loading;
		},

		setLoadError(loadError: LoadingStateValue | null): void
		{
			this.loadError = loadError;
		},

		setSort(sort: GridSort | null): void
		{
			this.sort = sort;
		},

		setDefaultSort(sort: GridSort | null = null): void
		{
			this.defaultSort = sort;
		},

		setPage(page: number): void
		{
			this.page = page;
			this.lastLoadedPage = page;
			this.topShift = 0;
		},

		/** The last page of the list loaded: the rows moved to its top or from it before are in the page. */
		setLastLoadedPage(page: number): void
		{
			this.lastLoadedPage = page;
			this.topShift = 0;
		},

		setPageSize(pageSize: number): void
		{
			this.pageSize = pageSize;
		},

		toggleRow(rowId: RowId): void
		{
			if (!this.isRowSelectable(rowId))
			{
				return;
			}

			if (this.isAllSelected)
			{
				this.isAllSelected = false;
				this.selectedIds = this.selectableRows.map((row: GridRow): RowId => row.id);
			}

			// A row taken out of a group selected whole leaves the loaded rest of it selected one by one.
			const nodeKey = this.rowNodes[String(rowId)];
			if (nodeKey && this.selectedGroupNodes.has(nodeKey))
			{
				this.selectedGroupKeys = this.selectedGroupKeys.filter((key: string): boolean => {
					return getGroupNodeKey(key) !== nodeKey;
				});
				const ofGroup = (this.nodes[nodeKey]?.ids ?? []).filter((id: RowId): boolean => this.isRowSelectable(id));
				this.selectedIds = [...new Set([...this.selectedIds, ...ofGroup])];
			}

			this.selectedIds = this.selectedIdSet.has(rowId)
				? this.selectedIds.filter((id: RowId): boolean => id !== rowId)
				: [...this.selectedIds, rowId];
			this.selectionAnchorId = rowId;
		},

		selectRangeTo(rowId: RowId): void
		{
			if (!this.isRowSelectable(rowId))
			{
				return;
			}

			// The range is the rows between as the table shows them: a child under its parent, not where it loaded.
			const ids = this.bodyEntries
				.filter((entry: BodyEntry): entry is RowEntry => entry.kind === 'row')
				.map((entry: RowEntry): RowId => entry.row.id);
			const from = ids.indexOf(this.selectionAnchorId ?? rowId);
			const to = ids.indexOf(rowId);

			if (from === -1 || to === -1)
			{
				this.toggleRow(rowId);

				return;
			}

			const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1)
				.filter((id: RowId): boolean => this.isRowSelectable(id));
			this.selectedIds = [...new Set([...this.selectedIds, ...range])];
		},

		setPageSelected(selected: boolean): void
		{
			this.isAllSelected = false;
			this.selectedGroupKeys = [];
			this.selectedIds = selected ? this.selectableRows.map((row: GridRow): RowId => row.id) : [];
			this.selectionAnchorId = null;
		},

		selectAll(): void
		{
			this.isAllSelected = true;
			this.selectedGroupKeys = [];
		},

		/**
		 * Unchecks rows; a selection of all the rows or of groups whole is let go as a whole, it has no rows to leave
		 * out. Ids match by their text: the server answers with a number for an id the page has as a string of digits.
		 */
		deselectRows(ids: RowId[]): void
		{
			if (ids.length === 0)
			{
				return;
			}

			if (this.isAllSelected || this.selectedGroupKeys.length > 0)
			{
				this.clearSelection();

				return;
			}

			const released = new Set(ids.map((id: RowId): string => String(id)));
			this.selectedIds = this.selectedIds.filter((id: RowId): boolean => !released.has(String(id)));
			if (this.selectionAnchorId !== null && released.has(String(this.selectionAnchorId)))
			{
				this.selectionAnchorId = null;
			}
		},

		/**
		 * The selection once the rows have come anew: the rows and the groups `groupKeys` that came again stay
		 * selected, the rest are let go. The rows of the groups and the children of the rows come later, by
		 * themselves, so they are let go too. All the rows stay selected while the list has any.
		 */
		keepLoadedSelection(groupKeys: string[]): void
		{
			if (this.isAllSelected)
			{
				if (this.totalCount === 0)
				{
					this.clearSelection();
				}

				return;
			}

			const loaded = new Set(this.rows.map((row: GridRow): string => String(row.id)));
			const groups = new Set(this.groups.map((group: GridGroup): string => group.key));
			this.selectedIds = this.selectedIds.filter((id: RowId): boolean => loaded.has(String(id)));
			this.selectedGroupKeys = groupKeys.filter((key: string): boolean => groups.has(key));
			if (this.selectionAnchorId !== null && !loaded.has(String(this.selectionAnchorId)))
			{
				this.selectionAnchorId = null;
			}
		},

		clearSelection(): void
		{
			this.isAllSelected = false;
			this.selectedGroupKeys = [];
			this.selectedIds = [];
			this.selectionAnchorId = null;
		},

		setColumnWidth(columnId: string, width: number): void
		{
			this.columnWidths = {
				...this.columnWidths,
				[columnId]: clampColumnWidth(width, ColumnWidth.Min),
			};
		},

		setHiddenColumnIds(columnIds: string[]): void
		{
			this.hiddenColumnIds = columnIds.filter((id: string): boolean => !this.lockedColumnIds.includes(id));
		},

		setColumnsLoading(columnIds: string[], loading: boolean): void
		{
			const rest = this.loadingColumnIds.filter((id: string): boolean => !columnIds.includes(id));
			this.loadingColumnIds = loading ? [...rest, ...columnIds] : rest;
		},

		setVisiblePage(page: number): void
		{
			this.visiblePage = page;
		},

		toggleColumnVisibility(columnId: string): void
		{
			if (this.lockedColumnIds.includes(columnId))
			{
				return;
			}

			this.hiddenColumnIds = this.hiddenColumnIds.includes(columnId)
				? this.hiddenColumnIds.filter((id: string): boolean => id !== columnId)
				: [...this.hiddenColumnIds, columnId];
		},

		/**
		 * Lines the cells of a column may take: the text of a column wraps or keeps to one line. «Wrap text»
		 * says whether the column is wrapped as well.
		 */
		setColumnLines(columnId: string, lines: number, wrap?: boolean): void
		{
			this.columns = keepAsIs(this.columns.map((column: GridColumn): GridColumn => {
				if (column.id !== columnId)
				{
					return column;
				}

				return { ...column, defaultLines: column.defaultLines ?? getColumnLines(column), lines, wrap };
			}));
		},

		/**
		 * Puts a column in the place of another of the same part, pinned or not: after it when the column comes
		 * from the left, before it when from the right, as a column dragged over the other one lands.
		 */
		moveColumn(columnId: string, targetId: string): void
		{
			const from = this.columns.findIndex((column: GridColumn): boolean => column.id === columnId);
			const to = this.columns.findIndex((column: GridColumn): boolean => column.id === targetId);
			const isSamePart = this.pinnedColumnIds.includes(columnId) === this.pinnedColumnIds.includes(targetId);
			if (from === -1 || to === -1 || from === to || !isSamePart)
			{
				return;
			}

			const columns = [...this.columns];
			const [column] = columns.splice(from, 1);
			columns.splice(to, 0, column);
			this.columns = keepAsIs(columns);
		},

		setColumnPinned(columnId: string, pinned: boolean): void
		{
			const rest = this.pinnedColumnIds.filter((id: string): boolean => id !== columnId);
			this.pinnedColumnIds = pinned ? [...rest, columnId] : rest;
		},

		setLayout(layout: GridLayoutValue): void
		{
			this.layout = layout;
		},

		setDensity(density: GridDensityValue): void
		{
			this.density = density;
		},

		setActionPanelPosition(position: ActionPanelPositionValue): void
		{
			this.actionPanelPosition = position;
		},

		setPaginationMode(mode: PaginationModeValue): void
		{
			this.paginationMode = mode;
		},
	},
});

/** The store of the grid a component belongs to; out of a component, the one of the Pinia given or the active one. */
export function useGridStore(pinia: Pinia | null = null): GridStore
{
	return useStore(pinia ?? (hasInjectionContext() ? inject<Pinia | null>(GRID_PINIA_KEY, null) : null) ?? undefined);
}

export type GridStore = ReturnType<typeof useStore>;
