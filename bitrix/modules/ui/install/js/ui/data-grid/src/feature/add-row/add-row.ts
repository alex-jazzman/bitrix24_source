import { Loc, Type } from 'main.core';

import { getGroupNodeKey, getRowNodeKey } from '../../lib/body-entries/body-entries';
import { getGroupKey, getGroupTitle } from '../../lib/group-key/group-key';
import { type GridStore } from '../../model/grid/grid';
import {
	type GridAddOutcome,
	type GridAddPlacement,
	type GridColumn,
	type GridComposer,
	type GridDataSource,
	type GridDraft,
	type GridDraftFields,
	type GridGroup,
	type GridRow,
	type RowId,
} from '../../model/grid/types';
import { loadNode } from '../load-node/load-node';
import { refreshRows } from '../load-rows/load-rows';

/**
 * Shows a row added to the list where the user looks for it: on top of its group, of the children of its parent,
 * or of the list, whatever its place in the order of the list, marked, until the rows are loaded anew. A row the
 * filter leaves out is shown so, with a note under it. The grid scrolls to the row; the row of a collapsed group
 * leaves the group as it is and its header flashes. What to tell the user is the host's: the outcome says where
 * the row went and whether it is seen.
 */
export async function addRow(
	grid: GridStore,
	dataSource: GridDataSource,
	row: GridRow,
	placement: GridAddPlacement = {},
): Promise<GridAddOutcome>
{
	const outside = placement.matchesFilter === false;
	const outcome: GridAddOutcome = {
		row,
		visible: true,
		group: null,
		groupTitle: null,
		parentId: placement.parentId ?? null,
		matchesFilter: !outside,
		show: null,
	};

	if (grid.isTree && !Type.isNil(placement.parentId))
	{
		return { ...outcome, visible: await addChild(grid, dataSource, row, placement.parentId, outside) };
	}

	if (grid.grouping !== null && Type.isFunction(dataSource.fetchGroups))
	{
		return { ...outcome, ...await addToGroup(grid, dataSource, row, placement, outside) };
	}

	grid.addTopRow(row, outside);
	grid.reveal(row.id);

	return outcome;
}

function findGroup(grid: GridStore, key: string): GridGroup | null
{
	return grid.groups.find((group: GridGroup): boolean => group.key === key) ?? null;
}

function getGroupingColumn(grid: GridStore): GridColumn | null
{
	return grid.columns.find((column: GridColumn): boolean => column.id === grid.grouping?.columnId) ?? null;
}

type GroupOutcome = Pick<GridAddOutcome, 'visible' | 'group' | 'groupTitle' | 'show'>;

async function addToGroup(
	grid: GridStore,
	dataSource: GridDataSource,
	row: GridRow,
	placement: GridAddPlacement,
	outside: boolean,
): Promise<GroupOutcome>
{
	const columnId = grid.grouping?.columnId ?? '';
	const key = placement.group ?? getGroupKey(row.values[columnId]);
	let group = findGroup(grid, key);
	let isCounted = false;
	if (!group && !outside)
	{
		// A group the row starts, or one on a page of the groups not loaded: the groups come anew, with the row counted.
		await refreshRows(grid, dataSource, true);
		group = findGroup(grid, key);
		isCounted = true;
	}

	if (!group)
	{
		return { visible: false, group: null, groupTitle: null, show: null };
	}

	if (!isCounted && !outside)
	{
		grid.changeGroupCount(key, 1);
	}

	const column = getGroupingColumn(grid);
	const groupOutcome: GroupOutcome = {
		visible: true,
		group: findGroup(grid, key),
		groupTitle: getGroupTitle(
			group.value,
			column?.emptyGroupTitle ?? Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '',
			column?.type,
		),
		show: null,
	};

	if (grid.collapsedGroupKeys.includes(key))
	{
		// The rows of the group loaded before come back as they are when the user opens it: the row goes among them.
		const nodeKey = getGroupNodeKey(key);
		if (grid.nodes[nodeKey])
		{
			grid.addNodeRow(nodeKey, row, outside);
		}

		grid.highlightGroup(key);

		return {
			...groupOutcome,
			visible: false,
			show: (): Promise<void> => showInGroup(grid, dataSource, key, row, outside),
		};
	}

	await showInGroup(grid, dataSource, key, row, outside);

	return groupOutcome;
}

/** Opens the group, with its first page if it has none yet, and shows the row on top of it. */
async function showInGroup(
	grid: GridStore,
	dataSource: GridDataSource,
	key: string,
	row: GridRow,
	outside: boolean,
): Promise<void>
{
	if (grid.collapsedGroupKeys.includes(key))
	{
		grid.toggleGroup(key);
	}

	// A node loaded only now, after the row was saved, counts it in its total already.
	const nodeKey = getGroupNodeKey(key);
	const isLoadedNow = !grid.nodes[nodeKey];
	if (isLoadedNow)
	{
		await loadNode(grid, dataSource, nodeKey);
	}

	grid.addNodeRow(nodeKey, row, outside, isLoadedNow);
	grid.reveal(row.id);
}

/** A child row: its parent opens to its children, with the row on top of them. False for a parent not loaded. */
async function addChild(
	grid: GridStore,
	dataSource: GridDataSource,
	row: GridRow,
	parentId: RowId,
	outside: boolean,
): Promise<boolean>
{
	const parent = grid.rows.find((item: GridRow): boolean => String(item.id) === String(parentId));
	if (!parent)
	{
		return false;
	}

	const nodeKey = getRowNodeKey(parent.id);
	if (!outside)
	{
		// The node loaded counts the row as it takes it (addNodeRow).
		grid.changeChildCount(parent.id, 1);
	}

	if (!grid.isRowExpanded(parent.id))
	{
		grid.toggleRowExpanded(parent.id);
	}

	const isLoadedNow = !grid.nodes[nodeKey];
	if (isLoadedNow)
	{
		await loadNode(grid, dataSource, nodeKey);
	}

	grid.addNodeRow(nodeKey, row, outside, isLoadedNow);
	grid.reveal(row.id);

	return true;
}

/**
 * Opens the composer of a new row on top of the list, of a group or of the children of a row: the group or the row
 * opens for it, and the composer of another place closes.
 */
export async function startAdding(
	grid: GridStore,
	dataSource: GridDataSource,
	composer: GridComposer = {},
): Promise<void>
{
	if (composer.group !== undefined && grid.collapsedGroupKeys.includes(composer.group))
	{
		grid.toggleGroup(composer.group);
	}

	if (composer.parentId !== undefined)
	{
		if (!grid.isRowExpanded(composer.parentId))
		{
			grid.toggleRowExpanded(composer.parentId);
		}

		const nodeKey = getRowNodeKey(composer.parentId);
		const parent = grid.rows.find((row: GridRow): boolean => String(row.id) === String(composer.parentId));
		// A row without children has none to load: the composer of its first one shows at once.
		if (!grid.nodes[nodeKey] && (parent?.childCount ?? 0) > 0)
		{
			void loadNode(grid, dataSource, nodeKey);
		}
	}

	grid.setComposer(composer);
}

/**
 * Creates the row the user started: the source makes it out of the fields of the composer, with the value of the
 * group and the parent of the place, and tells where it belongs.
 */
export async function createRow(
	grid: GridStore,
	dataSource: GridDataSource,
	fields: GridDraftFields,
	composer: GridComposer,
): Promise<GridAddOutcome | null>
{
	if (!Type.isFunction(dataSource.create))
	{
		return null;
	}

	const draft: GridDraft = { values: fields.values, display: fields.display };
	if (composer.group !== undefined && grid.grouping)
	{
		const group = findGroup(grid, composer.group);
		draft.group = { columnId: grid.grouping.columnId, key: composer.group, value: group?.value ?? null };
	}

	if (composer.parentId !== undefined)
	{
		draft.parentId = composer.parentId;
	}

	const result = await dataSource.create(draft);

	return addRow(grid, dataSource, result.row, {
		group: result.group ?? composer.group,
		parentId: result.parentId ?? composer.parentId,
		matchesFilter: result.matchesFilter,
	});
}
