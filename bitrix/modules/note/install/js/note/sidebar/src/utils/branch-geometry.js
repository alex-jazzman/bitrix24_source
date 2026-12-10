import type { SidebarDocument } from '../type';

// The rows a branch of the tree is drawn of, in px. A row of a document and of a knowledge base is 30 (the
// mobile layout passes its own), the loader of a branch is 32, the load-more sentinel 1: a stub has to stand
// exactly where the rows would.
export const ROW_HEIGHT = 30;
export const LOADER_HEIGHT = 32;
export const SENTINEL_HEIGHT = 1;

// What a tree of the panel is drawn from: the rows of a branch, whether a row is open, whether a branch is
// still loading or goes on.
export type BranchSource = {
	children: (collectionId: number, parentId: number | null) => SidebarDocument[],
	isExpanded: (docId: number) => boolean,
	isLoading: (collectionId: number, parentId: number | null) => boolean,
	hasNext: (collectionId: number, parentId: number | null) => boolean,
};

// One row of the top level of a scrolling area and the branch it opens: a knowledge base opens its root
// branch, a document of "Shared with me" opens its own.
export type TopRow = { docId: number | null, collectionId: number, parentId: number | null, open: boolean };

export type BranchPlace = { collectionId: number, parentId: number | null, top: number, height: number };

function memoKey(collectionId: number, parentId: number | null): string
{
	return `${collectionId}:${parentId === null ? 'root' : parentId}`;
}

// The height of the list of children of a branch: its rows, the open branches under them, the loader and
// the sentinel.
export function branchHeight(
	source: BranchSource,
	collectionId: number,
	parentId: number | null,
	memo: Map<string, number> = new Map(),
	rowHeight: number = ROW_HEIGHT,
): number
{
	const key = memoKey(collectionId, parentId);
	if (memo.has(key))
	{
		return memo.get(key);
	}

	let height = 0;
	for (const child of source.children(collectionId, parentId))
	{
		height += rowHeight;
		const id = Number(child.id);
		if (source.isExpanded(id))
		{
			height += branchHeight(source, collectionId, id, memo, rowHeight);
		}
	}

	if (source.isLoading(collectionId, parentId))
	{
		height += LOADER_HEIGHT;
	}

	if (source.hasNext(collectionId, parentId))
	{
		height += SENTINEL_HEIGHT;
	}

	memo.set(key, height);

	return height;
}

// The open branches of an area in the order they are drawn, each with its top from the first row of the
// area. `visit` answers whether to go inside a branch: a branch left as a stub draws nothing under it.
// `onRow` sees the top of every row passed on the way.
export function walkArea(
	source: BranchSource,
	rows: TopRow[],
	visit: (place: BranchPlace) => boolean,
	onRow: ((docId: number, top: number) => void) | null = null,
	rowHeight: number = ROW_HEIGHT,
): void
{
	const memo = new Map();
	let offset = 0;
	for (const row of rows)
	{
		if (row.docId !== null)
		{
			onRow?.(row.docId, offset);
		}

		offset += rowHeight;
		if (!row.open)
		{
			continue;
		}

		const height = branchHeight(source, row.collectionId, row.parentId, memo, rowHeight);
		if (visit({ collectionId: row.collectionId, parentId: row.parentId, top: offset, height }))
		{
			walkBranch(source, row.collectionId, row.parentId, offset, visit, onRow, memo, rowHeight);
		}
		offset += height;
	}
}

// The open branches under one branch whose list starts at `top`.
export function walkBranch(
	source: BranchSource,
	collectionId: number,
	parentId: number | null,
	top: number,
	visit: (place: BranchPlace) => boolean,
	onRow: ((docId: number, top: number) => void) | null = null,
	memo: Map<string, number> = new Map(),
	rowHeight: number = ROW_HEIGHT,
): void
{
	let offset = top;
	for (const child of source.children(collectionId, parentId))
	{
		const id = Number(child.id);
		onRow?.(id, offset);
		offset += rowHeight;
		if (!source.isExpanded(id))
		{
			continue;
		}

		const height = branchHeight(source, collectionId, id, memo, rowHeight);
		if (visit({ collectionId, parentId: id, top: offset, height }))
		{
			walkBranch(source, collectionId, id, offset, visit, onRow, memo, rowHeight);
		}
		offset += height;
	}
}
