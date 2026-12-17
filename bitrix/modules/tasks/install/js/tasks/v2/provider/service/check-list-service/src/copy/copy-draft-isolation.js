import { type CheckListModel } from 'tasks.v2.model.check-list';
import { type CheckListCopyDraft } from 'tasks.v2.model.interface';

export function selectSubtreeIds(
	checkLists: CheckListModel[],
	rootId: number | string,
): Set<number | string>
{
	const childrenByParentId = new Map();
	checkLists.forEach((item: CheckListModel) => {
		const children = childrenByParentId.get(item.parentId) ?? [];
		children.push(item);
		childrenByParentId.set(item.parentId, children);
	});

	const subtreeIds = new Set([rootId]);
	const queue = [rootId];

	for (let index = 0; index < queue.length; index++)
	{
		const children = childrenByParentId.get(queue[index]) ?? [];
		children.forEach((item: CheckListModel) => {
			if (!subtreeIds.has(item.id))
			{
				subtreeIds.add(item.id);
				queue.push(item.id);
			}
		});
	}

	return subtreeIds;
}

export function selectCopyDraftIds(
	checkLists: CheckListModel[],
	draft: ?CheckListCopyDraft,
): Set<number | string>
{
	if (!draft)
	{
		return new Set();
	}

	return selectSubtreeIds(checkLists, draft.rootId);
}

export function selectCopyDraftItems(
	checkLists: CheckListModel[],
	draft: ?CheckListCopyDraft,
): CheckListModel[]
{
	const draftIds = selectCopyDraftIds(checkLists, draft);
	const items = checkLists.filter((item: CheckListModel) => draftIds.has(item.id));

	return [
		...items.filter((item: CheckListModel) => item.id !== draft?.rootId),
		...items.filter((item: CheckListModel) => item.id === draft?.rootId),
	];
}

export function excludeCopyDraftItems(
	checkLists: CheckListModel[],
	draft: ?CheckListCopyDraft,
): CheckListModel[]
{
	if (!draft)
	{
		return checkLists;
	}

	const draftIds = selectCopyDraftIds(checkLists, draft);

	return checkLists.filter((item: CheckListModel) => !draftIds.has(item.id));
}

export function mergeCopyDraftItems(
	checkLists: CheckListModel[],
	draftItems: CheckListModel[],
): CheckListModel[]
{
	if (draftItems.length === 0)
	{
		return checkLists;
	}

	const draftIds = new Set(draftItems.map(({ id }) => id));

	return [
		...checkLists.filter((item: CheckListModel) => !draftIds.has(item.id)),
		...draftItems,
	];
}
