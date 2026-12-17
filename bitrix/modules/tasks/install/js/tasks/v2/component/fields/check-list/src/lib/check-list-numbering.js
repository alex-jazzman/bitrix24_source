import { type CheckListModel } from 'tasks.v2.model.check-list';

type ItemId = number | string;

export function buildDisplayNumbers(
	items: CheckListModel[],
	rootId: ItemId,
	excludedIds: Set<ItemId> = new Set(),
): Map<ItemId, string>
{
	const numbers: Map<ItemId, string> = new Map();
	const children: Map<ItemId, CheckListModel[]> = new Map();
	for (const item of items)
	{
		const parentId = item.parentId ?? 0;
		const siblings = children.get(parentId) ?? [];
		siblings.push(item);
		children.set(parentId, siblings);
	}

	const visited: Set<ItemId> = new Set([rootId]);
	const visit = (parentId: ItemId, prefix: string): void => {
		const siblings = (children.get(parentId) ?? [])
			.filter(({ id }) => !excludedIds.has(id) && !visited.has(id))
			.sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
		;
		siblings.forEach((item, index) => {
			visited.add(item.id);
			const number = prefix ? `${prefix}.${index + 1}` : String(index + 1);
			numbers.set(item.id, number);
			visit(item.id, number);
		});
	};

	if (!excludedIds.has(rootId))
	{
		visit(rootId, '');
	}

	return numbers;
}
