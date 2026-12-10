import { type CheckListModel } from 'tasks.v2.model.check-list';
import { type UserModel } from 'tasks.v2.model.users';

/**
 * Context for computing visibility of checklist items.
 *
 * @property {boolean} [hide] - Legacy override for all roots.
 * @property {Set<number|string>} [currentUserItemIds=new Set()] - IDs of items the current user is
 *   involved in (accomplice/auditor); used by the per-root myFilter dimension (see function header).
 * @property {Set<number|string>} [forceHiddenItemIds=new Set()] - IDs of deleting items. Every item
 *   in these subtrees remains hidden regardless of the other visibility dimensions.
 */
export type ApplyHideCompletedContext = {
	hide?: boolean,
	currentUserItemIds?: Set<number | string>,
	forceHiddenItemIds?: Set<number | string>,
};

/**
 * Original checklist item plus recomputed visibility fields.
 */
export type CheckListVisibilityUpdate = {
	...CheckListModel,
	hidden: boolean,
	areCompletedCollapsed?: boolean,
};

/**
 * Full-recompute of checklist item visibility for a single entity (flat array, one entity):
 * O(n) to build the itemById index + O(n * depth) for the per-item upward walks
 * (findRoot / hasCollapsedParentAbove). Depth is the checklist nesting depth (small in practice).
 * Upward walks stop on an already visited id, so a corrupted parentId cycle cannot hang the recompute.
 *
 * Items are hidden if any visibility dimension applies:
 *   - collapse: some parent above has localCollapsedState === true (consistent with CheckListManager.isItemCollapsed);
 *   - hideCompleted: item is completed AND its root has areCompletedCollapsed enabled; completeness is
 *     (localCompleteState ?? isComplete) === true;
 *   - myFilter (per-root): the item's ROOT has myFilterActive === true AND item.id is NOT in currentUserItemIds.
 *     myFilterActive is read from the item's own root, not from context.
 *   - forceHidden: the item or any ancestor is listed in forceHiddenItemIds.
 *
 * Collapse, hideCompleted and myFilter apply only to non-root items. A root is visible unless forceHidden applies;
 * Each root owns areCompletedCollapsed. context.hide is used only by legacy callers.
 *
 * @param {CheckListModel[]} items
 * @param {ApplyHideCompletedContext} context
 * @returns {CheckListVisibilityUpdate[]}
 */
export function applyHideCompleted(
	items: CheckListModel[],
	context: ApplyHideCompletedContext,
): CheckListVisibilityUpdate[]
{
	const {
		hide,
		currentUserItemIds = new Set(),
		forceHiddenItemIds = new Set(),
	} = context;

	const itemById = new Map();

	items.forEach((item: CheckListModel) => {
		itemById.set(item.id, item);
	});

	const updates: CheckListVisibilityUpdate[] = [];

	items.forEach((item: CheckListModel) => {
		const forceHidden = isForceHidden(item, itemById, forceHiddenItemIds);

		if (item.parentId === 0 || item.parentId === null || item.parentId === undefined)
		{
			updates.push({
				...item,
				hidden: forceHidden,
				areCompletedCollapsed: hide ?? item.areCompletedCollapsed ?? false,
			});

			return;
		}

		// Non-root: compute the remaining three dimensions; forceHidden was resolved above.
		const collapseDimension = hasCollapsedParentAbove(item.parentId, itemById);
		// MyFilter is per-root: read myFilterActive from this item's own root.
		const root = findRoot(item, itemById);
		const hideCompletedDimension = (hide ?? root?.areCompletedCollapsed ?? false) && isCompleted(item);
		const myFilterDimension = root?.myFilterActive === true && !currentUserItemIds.has(item.id);

		const hidden = forceHidden || collapseDimension || hideCompletedDimension || myFilterDimension;

		updates.push({
			...item,
			hidden,
		});
	});

	return updates;
}

export function collectCurrentUserItemIds(
	items: CheckListModel[],
	currentUserId: number,
): Set<number | string>
{
	const currentUserItemIds = new Set();

	items.forEach((item: CheckListModel) => {
		const hasUser = (
			item.accomplices?.some((user: UserModel) => user.id === currentUserId)
			|| item.auditors?.some((user: UserModel) => user.id === currentUserId)
		);

		if (hasUser && item.parentId !== 0)
		{
			currentUserItemIds.add(item.id);
		}
	});

	return currentUserItemIds;
}

/**
 * Whether a recomputed item differs in visibility from its stored counterpart. applyHideCompleted
 * clones every item, so callers use this to skip unchanged clones before upserting (avoids redundant
 * Vuex updates and rerenders). A missing stored item counts as changed.
 */
export function visibilityChanged(update: CheckListVisibilityUpdate, stored: ?CheckListModel): boolean
{
	return (
		!stored
		|| stored.hidden !== update.hidden
		|| stored.areCompletedCollapsed !== update.areCompletedCollapsed
	);
}

/** Collapse via localCollapsedState is true if any parent above (walking up via parentId) is collapsed. */
function hasCollapsedParentAbove(parentId: number | string, itemById: Map<number | string, CheckListModel>): boolean
{
	let currentParentId = parentId;

	const visitedIds = new Set();

	while (currentParentId !== 0 && currentParentId !== null && currentParentId !== undefined)
	{
		if (visitedIds.has(currentParentId))
		{
			break;
		}

		visitedIds.add(currentParentId);

		const parentItem: ?CheckListModel = itemById.get(currentParentId);
		if (!parentItem)
		{
			break;
		}

		if (parentItem.localCollapsedState === true)
		{
			return true;
		}

		currentParentId = parentItem.parentId ?? 0;
	}

	return false;
}

/**
 * Root item (parentId === 0); null if no root is reachable via parentId (root not among items,
 * or the parentId chain loops back on itself).
 */
function findRoot(item: CheckListModel, itemById: Map<number | string, CheckListModel>): ?CheckListModel
{
	let current: ?CheckListModel = item;

	const visitedIds = new Set();

	while (current && current.parentId !== 0 && current.parentId !== null && current.parentId !== undefined)
	{
		if (visitedIds.has(current.id))
		{
			return null;
		}

		visitedIds.add(current.id);

		current = itemById.get(current.parentId);
	}

	return current ?? null;
}

function isCompleted(item: CheckListModel): boolean
{
	return (item.localCompleteState ?? item.isComplete) === true;
}

function isForceHidden(
	item: CheckListModel,
	itemById: Map<number | string, CheckListModel>,
	forceHiddenItemIds: Set<number | string>,
): boolean
{
	let current: ?CheckListModel = item;

	const visitedIds = new Set();

	while (current)
	{
		if (visitedIds.has(current.id))
		{
			break;
		}

		visitedIds.add(current.id);

		if (forceHiddenItemIds.has(current.id))
		{
			return true;
		}

		if (current.parentId === 0 || current.parentId === null || current.parentId === undefined)
		{
			break;
		}

		current = itemById.get(current.parentId);
	}

	return false;
}
