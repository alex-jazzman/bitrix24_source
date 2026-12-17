import { Text, Type } from 'main.core';

import { type CheckListModel } from 'tasks.v2.model.check-list';
import { type CheckListCopyDraft } from 'tasks.v2.model.interface';

import { selectSubtreeIds } from './copy-draft-isolation';

export type CheckListCopyDraftPayload = {
	sourceEntityId: number | string,
	sourceCheckListId: number,
	rootId: string,
	defaultTitle: string,
	items: CheckListModel[],
};

type CopyDraftParams = {
	sourceEntityId: number | string,
	sourceCheckListId: number,
	suffix: string,
};

export function buildCopyDraftPayload(
	checkLists: CheckListModel[],
	{ sourceEntityId, sourceCheckListId, suffix }: CopyDraftParams,
): ?CheckListCopyDraftPayload
{
	const subtree = selectServerSubtree(checkLists, sourceCheckListId);
	const root = subtree.find((item: CheckListModel) => item.id === sourceCheckListId);
	if (!root)
	{
		return null;
	}

	const idsMap = new Map(subtree.map(({ id }) => [id, Text.getRandom()]));
	const rootId = idsMap.get(sourceCheckListId);
	const defaultTitle = buildDefaultTitle(root.title, suffix);

	const items = subtree.map((item: CheckListModel) => {
		const copy = copyItem(item, idsMap);

		return item.id === sourceCheckListId ? { ...copy, title: defaultTitle } : copy;
	});

	return { sourceEntityId, sourceCheckListId, rootId, defaultTitle, items };
}

export function toCopyDraftRecord(payload: CheckListCopyDraftPayload): CheckListCopyDraft
{
	return {
		sourceEntityId: payload.sourceEntityId,
		sourceCheckListId: payload.sourceCheckListId,
		rootId: payload.rootId,
		defaultTitle: payload.defaultTitle,
	};
}

export function titleForRequest(root: CheckListModel, draft: CheckListCopyDraft): string
{
	return root.title === draft.defaultTitle ? '' : root.title;
}

function selectServerSubtree(checkLists: CheckListModel[], rootId: number): CheckListModel[]
{
	const serverItems = checkLists.filter((item: CheckListModel) => Type.isNumber(item.id));
	const subtreeIds = selectSubtreeIds(serverItems, rootId);
	const subtree = serverItems.filter((item: CheckListModel) => subtreeIds.has(item.id));

	return [
		...subtree.filter((item: CheckListModel) => item.id !== rootId),
		...subtree.filter((item: CheckListModel) => item.id === rootId),
	];
}

function copyItem(item: CheckListModel, idsMap: Map<number | string, string>): CheckListModel
{
	const id = idsMap.get(item.id);
	const parentId = idsMap.get(item.parentId) ?? 0;

	return {
		...item,
		id,
		nodeId: id,
		copiedId: item.id,
		parentId,
		parentNodeId: parentId === 0 ? null : parentId,
		isComplete: false,
		localCompleteState: null,
		toggledBy: null,
		toggledDate: null,
		link: null,
		actions: {
			modify: true,
			remove: true,
			toggle: true,
		},
	};
}

function buildDefaultTitle(title: string, suffix: string): string
{
	return title.endsWith(suffix) ? title : `${title} ${suffix}`;
}
