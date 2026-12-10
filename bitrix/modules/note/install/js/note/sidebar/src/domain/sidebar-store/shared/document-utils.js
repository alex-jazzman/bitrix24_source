import type { SidebarDocument } from '../../../type';

export function sortDocuments(docs: SidebarDocument[]): SidebarDocument[]
{
	return [...docs].sort((a, b) => {
		const leftPos = Number(a?.position || 0);
		const rightPos = Number(b?.position || 0);
		if (leftPos !== rightPos)
		{
			return rightPos - leftPos;
		}

		return Number(b?.id || 0) - Number(a?.id || 0);
	});
}

// Rows of a branch merged into the rows a branch already holds - the open context, a batch of remembered
// branches. Whatever was loaded wins field by field (it may carry what only listByParent brings, the size of
// the level for one), keeps its order and the branch keeps its cursor; a row it lacks goes where its position
// puts it.
export function mergeIntoLoaded(loaded: SidebarDocument[], incoming: SidebarDocument[]): SidebarDocument[]
{
	const result = [...loaded];
	const indexById = new Map(result.map((doc, index) => [Number(doc.id), index]));
	for (const doc of incoming)
	{
		const index = indexById.get(Number(doc.id));
		if (index !== undefined)
		{
			result[index] = { ...doc, ...result[index] };

			continue;
		}

		const before = result.findIndex((row) => comesBefore(doc, row));
		result.splice(before < 0 ? result.length : before, 0, doc);
		indexById.clear();
		result.forEach((row, rowIndex) => indexById.set(Number(row.id), rowIndex));
	}

	return result;
}

// The order of listByParent: position descending, then id descending.
function comesBefore(left: SidebarDocument, right: SidebarDocument): boolean
{
	const leftPosition = Number(left.position || 0);
	const rightPosition = Number(right.position || 0);
	if (leftPosition !== rightPosition)
	{
		return leftPosition > rightPosition;
	}

	return Number(left.id || 0) > Number(right.id || 0);
}

export function normalizeDocumentForStore(
	doc: mixed,
	normalizeParentId: (value: mixed) => number | null,
	fallback: Object = {},
): SidebarDocument | null
{
	const id = Number(doc?.id ?? fallback.id ?? 0);
	const collectionId = Number(doc?.collectionId ?? fallback.collectionId ?? 0);
	const parentIdValue = doc?.parentId ?? fallback.parentId;
	const parentId = normalizeParentId(parentIdValue);
	if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(collectionId) || collectionId <= 0)
	{
		return null;
	}

	return {
		...doc,
		id,
		collectionId,
		parentId,
		title: String(doc?.title ?? fallback.title ?? ''),
		position: Number.isFinite(Number(doc?.position))
			? Number(doc.position)
			: (Number.isFinite(Number(fallback.position)) ? Number(fallback.position) : 0),
		hasChildren: Boolean(doc?.hasChildren ?? fallback.hasChildren ?? false),
		// How many documents lie inside. The sidebar row itself only needs to know whether there are
		// any, but the same node is drawn as a card in the block of nested documents, and the sole of
		// a card says the number. Kept explicitly so a merge of a partial update does not drop it.
		childCount: Number(doc?.childCount ?? fallback.childCount ?? 0) || 0,
		isArchived: Boolean(doc?.isArchived ?? fallback.isArchived ?? false),
	};
}
