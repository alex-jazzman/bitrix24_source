import { NodeStatus } from '../../const/const';
import {
	type BodyEntry,
	type GridComposer,
	type GridGroup,
	type GridNode,
	type GridRow,
	type RowId,
} from '../../model/grid/types';

/** The rows of a group, as the nodes of the grid keep them. */
export function getGroupNodeKey(groupKey: string): string
{
	return `g:${groupKey}`;
}

/** The children of a row in the tree, as the nodes of the grid keep them. */
export function getRowNodeKey(rowId: RowId): string
{
	return `r:${rowId}`;
}

export type BodyEntriesState = {
	rows: GridRow[],
	groups: GridGroup[] | null,
	hasMoreGroups: boolean,
	collapsedGroupKeys: string[],
	isTree: boolean,
	expandedRowIds: RowId[],
	nodes: { [nodeKey: string]: GridNode },
	rowNodes: { [rowId: string]: string },
	/** The rows a node asks for at once: as many placeholders stand for its first page. */
	pageSize: number,
	addedRows?: { [rowId: string]: { outside: boolean } },
	composer?: GridComposer | null,
};

/** The node the composer adds its row to: a group, the children of a row, or the list itself. */
function getComposerNode(composer: GridComposer): string | null
{
	if (composer.group !== undefined)
	{
		return getGroupNodeKey(composer.group);
	}

	return composer.parentId === undefined ? null : getRowNodeKey(composer.parentId);
}

/**
 * The body of the table row by row. A plain list is its rows. Grouped, each group is its header and, unless it is
 * collapsed, its rows; shown as a tree, an expanded row is followed by its children, a level deeper. The rows of
 * a node not loaded yet are placeholders, those after its loaded pages one row that brings them.
 */
export function getBodyEntries(state: BodyEntriesState): BodyEntry[]
{
	const added = state.addedRows ?? {};
	const composer = state.composer ?? null;
	const composerNode = composer ? getComposerNode(composer) : null;
	const hasAdded = Object.keys(added).length > 0;
	if (state.groups === null && !state.isTree && !hasAdded && composer === null)
	{
		return state.rows.map((row: GridRow): BodyEntry => ({ kind: 'row', key: row.id, row, level: 0, node: null }));
	}

	const rowsById = new Map<string, GridRow>(state.rows.map((row: GridRow): [string, GridRow] => [String(row.id), row]));
	const collapsed = new Set(state.collapsedGroupKeys);
	const expanded = new Set(state.expandedRowIds.map(String));
	const entries: BodyEntry[] = [];

	const pushComposer = (nodeKey: string | null, level: number): void => {
		if (composer !== null && composerNode === nodeKey)
		{
			entries.push({ kind: 'composer', key: 'composer', composer, level });
		}
	};

	const pushNode = (nodeKey: string, level: number, expected: number): void => {
		pushComposer(nodeKey, level);
		const node: GridNode | undefined = state.nodes[nodeKey];
		const ids = node?.ids ?? [];
		ids.forEach((id: RowId): void => {
			const row = rowsById.get(String(id));
			if (row)
			{
				// eslint-disable-next-line @typescript-eslint/no-use-before-define
				pushRow(row, level, nodeKey);
			}
		});

		const total = node ? node.total : expected;
		// An added row the filter leaves out is shown, not counted: the rows to load are those of the total.
		const counted = ids.filter((id: RowId): boolean => !added[String(id)]?.outside).length;
		const rest = Math.max(0, total - counted);
		if (rest === 0)
		{
			return;
		}

		if (!node || (node.status === NodeStatus.Loading && ids.length === 0))
		{
			const count = Math.min(rest, state.pageSize);
			for (let index = 0; index < count; index++)
			{
				entries.push({ kind: 'pending', key: `pending:${nodeKey}:${index}`, node: nodeKey, level, index });
			}

			return;
		}

		entries.push({
			kind: 'more',
			key: `more:${nodeKey}`,
			node: nodeKey,
			level,
			rest,
			failed: node.status === NodeStatus.Failed,
		});
	};

	const pushRow = (row: GridRow, level: number, node: string | null): void => {
		entries.push({ kind: 'row', key: row.id, row, level, node });
		if (added[String(row.id)]?.outside)
		{
			entries.push({ kind: 'notice', key: `notice:${row.id}`, rowId: row.id, level });
		}

		const childCount = row.childCount ?? 0;
		const nodeKey = getRowNodeKey(row.id);
		// A row without children yet opens for the composer of its first one.
		const hasChildren = childCount > 0 || (composer !== null && composerNode === nodeKey);
		if (state.isTree && hasChildren && expanded.has(String(row.id)))
		{
			pushNode(nodeKey, level + 1, childCount);
		}
	};

	if (state.groups === null)
	{
		pushComposer(null, 0);
		state.rows.forEach((row: GridRow): void => {
			if (!state.rowNodes[String(row.id)])
			{
				pushRow(row, 0, null);
			}
		});

		return entries;
	}

	// A row composed outside the groups goes to the group its values give it, as the source tells.
	pushComposer(null, 0);
	state.groups.forEach((group: GridGroup): void => {
		const isCollapsed = collapsed.has(group.key);
		entries.push({ kind: 'group', key: `group:${group.key}`, group, collapsed: isCollapsed });
		if (!isCollapsed)
		{
			pushNode(getGroupNodeKey(group.key), 0, group.count);
		}
	});

	if (state.hasMoreGroups)
	{
		entries.push({ kind: 'more-groups', key: 'more-groups' });
	}

	return entries;
}

/** The index of the header of the group an entry is in, -1 for none. */
export function getGroupEntryIndex(entries: BodyEntry[], index: number): number
{
	for (let current = Math.min(index, entries.length - 1); current >= 0; current--)
	{
		if (entries[current].kind === 'group')
		{
			return current;
		}
	}

	return -1;
}

/** The first entry of the kinds given from an index on, going down the body or up it; -1 for none. */
function findEntryIndex(entries: BodyEntry[], from: number, step: 1 | -1, kinds: BodyEntry['kind'][]): number
{
	for (let current = from; current >= 0 && current < entries.length; current += step)
	{
		if (kinds.includes(entries[current].kind))
		{
			return current;
		}
	}

	return -1;
}

/**
 * Where an arrow takes the focus from a header of a group or a row, as in a tree grid: down and up to the next and
 * the previous of them, past the placeholders, the buttons and the notes; with Alt to the header of the next and
 * the previous group; left from a row to the header of its group; right from an open header to its first row.
 * The index of the entry; -1 for a key taken with nowhere to go, null for a key left to the browser.
 */
export function getGroupKeyTarget(entries: BodyEntry[], index: number, key: string, withAlt: boolean): number | null
{
	const entry = entries[index];
	if (!entry || (entry.kind !== 'group' && entry.kind !== 'row'))
	{
		return null;
	}

	const group = getGroupEntryIndex(entries, index);
	if (key === 'ArrowDown' || key === 'ArrowUp')
	{
		const step = key === 'ArrowDown' ? 1 : -1;

		return withAlt
			? findEntryIndex(entries, group + step, step, ['group'])
			: findEntryIndex(entries, index + step, step, ['group', 'row']);
	}

	return withAlt ? null : getSideTarget(entries, index, group, key);
}

/** Left from a row to the header of its group, right from an open header to its first row. */
function getSideTarget(entries: BodyEntry[], index: number, group: number, key: string): number | null
{
	const entry = entries[index];
	if (key === 'ArrowLeft')
	{
		// An open header collapses by its own key; a collapsed one stays as it is.
		return entry.kind === 'row' ? group : -1;
	}

	if (key === 'ArrowRight' && entry.kind === 'group')
	{
		return !entry.collapsed && entries[index + 1]?.kind === 'row' ? index + 1 : -1;
	}

	return null;
}
