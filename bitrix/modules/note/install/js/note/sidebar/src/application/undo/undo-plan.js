import { Type } from 'main.core';

import { toNullableId, type LastAction } from './last-action';

type Place = { collectionId: number, parentId: number | null, position: number | null };

export type UndoStep =
	| { op: 'rename', documentId: number, collectionId: number, title: string }
	| { op: 'toggle', revert: () => Promise<mixed> }
	| { op: 'move', documentId: number, to: Place }
	| { op: 'restoreArchived', documentId: number, withNested: boolean }
	| { op: 'findRecycled', documentId: number, collectionId: number }
	| { op: 'restoreRecycled', documentId: number, withNested: boolean }
	| { op: 'reload', collectionId: number, parentId: number | null }
;

/**
 * The steps that take the tree back to where it was before the action, in the order to run them. The
 * nested articles left behind return under the article, each to the end, in their former order.
 */
export function buildUndoPlan(action: LastAction): Array<UndoStep>
{
	switch (action?.type)
	{
		case 'rename':
			return [{
				op: 'rename',
				documentId: action.documentId,
				collectionId: action.collectionId,
				title: action.title,
			}];
		case 'favorite':
		case 'notify':
			return [{ op: 'toggle', revert: action.revert }];
		case 'move':
			return [moveBack(action), ...childrenBack(action)];
		case 'archive':
			return [
				{ op: 'restoreArchived', documentId: action.documentId, withNested: action.withNested },
				...placeBack(action),
			];
		case 'delete':
			return [
				{ op: 'findRecycled', documentId: action.documentId, collectionId: action.collectionId },
				{ op: 'restoreRecycled', documentId: action.documentId, withNested: action.withNested },
				...placeBack(action),
			];
		default:
			return [];
	}
}

/**
 * The article to hand to the move: the row of the store once the branch is read again, else the
 * snapshot of the record - where the article or the nested one is after the action.
 */
export function docForMove(action: LastAction, queries: Object, id: number): Object
{
	const isMain = Number(id) === action.documentId;
	const collectionId = isMain && action.type === 'move' ? action.after.collectionId : action.collectionId;
	const stored = queries?.findLoadedDocument?.(collectionId, Number(id)) ?? null;
	if (stored)
	{
		return stored;
	}

	if (isMain)
	{
		return {
			id: action.documentId,
			collectionId,
			parentId: action.type === 'move' ? toNullableId(action.after.parentId) : action.parentId,
			title: action.title,
			hasChildren: action.hasChildren,
		};
	}

	const child = (action.liftedChildren ?? []).find((item) => Number(item.id) === Number(id));

	return {
		id: Number(id),
		collectionId: action.collectionId,
		// A nested article left behind rises to the place its parent had.
		parentId: action.parentId,
		title: String(child?.title ?? ''),
		hasChildren: Boolean(child?.hasChildren),
	};
}

/**
 * Whether the tree still shows what the action left: nothing has changed the article since. A nested
 * article left behind but not known in full cannot be brought back, so such an action is not undone.
 * Neither is one that took the article from a level the store did not hold: its place there is not known,
 * and the server would put it back at the end of the level.
 */
export function isUndoable(action: LastAction | null, queries: Object): boolean
{
	if (!action)
	{
		return false;
	}

	if (action.withNested === false && action.hasChildren && action.liftedChildren === null)
	{
		return false;
	}

	const stored = queries?.findLoadedDocumentAnywhere?.(action.documentId) ?? null;

	switch (action.type)
	{
		case 'rename':
			return stored === null || String(stored.title ?? '') === String(action.after.title ?? '');
		case 'favorite':
		case 'notify':
			return Type.isFunction(action.revert);
		case 'move':
			return action.position !== null && (stored === null || (
				Number(stored.collectionId) === Number(action.after.collectionId)
				&& toNullableId(stored.parentId) === toNullableId(action.after.parentId)
			));
		case 'archive':
		case 'delete':
			return action.position !== null && stored === null;
		default:
			return false;
	}
}

/**
 * Whether the nested articles left behind are still where the server lifted them: the former parent of
 * the article in its former base. One the store does not hold is taken to be there.
 */
export function liftedChildrenInPlace(action: LastAction, queries: Object): boolean
{
	if (action.withNested !== false)
	{
		return true;
	}

	return (action.liftedChildren ?? []).every((child) => {
		const stored = queries?.findLoadedDocumentAnywhere?.(Number(child.id)) ?? null;

		return stored === null || (
			Number(stored.collectionId) === action.collectionId
			&& toNullableId(stored.parentId) === action.parentId
		);
	});
}

function moveBack(action: LastAction): UndoStep
{
	return {
		op: 'move',
		documentId: action.documentId,
		to: { collectionId: action.collectionId, parentId: action.parentId, position: action.position },
	};
}

function childrenBack(action: LastAction): Array<UndoStep>
{
	if (action.withNested !== false)
	{
		return [];
	}

	return (action.liftedChildren ?? []).map((child) => ({
		op: 'move',
		documentId: Number(child.id),
		to: { collectionId: action.collectionId, parentId: action.documentId, position: null },
	}));
}

// A restored article is read again under its parent and put back to its place among the neighbours.
function placeBack(action: LastAction): Array<UndoStep>
{
	return [
		{ op: 'reload', collectionId: action.collectionId, parentId: action.parentId },
		moveBack(action),
		...childrenBack(action),
	];
}
