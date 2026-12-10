import { Loc, Type } from 'main.core';

import { FAVORITES_MODE_FAVORITES } from '../../domain/sidebar-store/shared/constants';

export type RowMenuContext = 'tree' | 'shared' | 'favorites';

export type RowRights = {
	canMove: boolean,
	canArchive: boolean,
	canDelete: boolean,
};

export type RowMenuEntryId =
	'createChild' | 'createDocument' | 'favorite' | 'rename' | 'notify' | 'move' | 'archive' | 'delete';

export type RowMenuEntry = { id: RowMenuEntryId, active?: boolean } | { separator: true };

export type RowMenuMessages = {
	favoriteOn: string,
	favoriteOff: string,
	rename: string,
	notifyOn: string,
	notifyOff: string,
	move: string,
	archive: string,
	delete: string,
	createChild?: string,
	createDocument?: string,
};

const MANAGED_CONTEXTS = new Set(['tree', 'favorites']);
const DANGER_ENTRIES = new Set(['delete']);
// Move, archive and delete as in the "More" menu of the editor.
const ENTRY_ICONS = Object.freeze({
	createChild: 'plus-l',
	createDocument: 'plus-l',
	rename: 'edit-l',
	move: 'o-move-to',
	archive: 'o-box-with-lid',
	delete: 'o-trashcan',
});

/**
 * Manage items of a row the server would accept. An unknown right or state counts as a refusal:
 * the item is left out instead of ending in an error. Delete stays for an archived article - the
 * server removes it, as the "More" menu of the editor does.
 */
export function resolveRowRights(options: {
	context?: RowMenuContext,
	canEditCollection?: boolean,
	isArchived?: boolean,
	collectionArchived?: boolean,
	rightsPending?: boolean,
} = {}): RowRights
{
	const canManage = MANAGED_CONTEXTS.has(options?.context)
		&& options?.canEditCollection === true
		&& options?.rightsPending !== true
	;
	const isLive = canManage
		&& options?.isArchived === false
		&& options?.collectionArchived === false
	;

	return {
		canMove: isLive,
		canArchive: isLive,
		canDelete: canManage,
	};
}

/**
 * Whether a nested row of a favorites branch moves within that branch: in the favorites list, in a branch of
 * the tree of a live base and a live root article, for a document of the base of the branch, with the right
 * of the tree or the one the top-level row carries (unless it is being read again). The server checks again.
 */
export function canMoveFavoriteNested(options: {
	mode: string,
	row: Object,
	doc: Object,
	hasTreeRight?: boolean,
}): boolean
{
	const row = options?.row;
	if (
		options?.mode !== FAVORITES_MODE_FAVORITES
		|| row?.expandVia !== 'tree'
		|| row.collectionArchived === true
		|| row.isArchived === true
	)
	{
		return false;
	}

	const branchCollectionId = Number(row.entityType === 'collection' ? row.entityId : row.collectionId);
	if (Number(options?.doc?.collectionId) !== branchCollectionId)
	{
		return false;
	}

	return options?.hasTreeRight === true
		|| (row.canEditCollection === true && row.rightsPending !== true)
	;
}

/**
 * Manage items of the row of a knowledge base, the same in the tree and in the favorites block: the
 * right of the base page (MODERATE, `canManagePermissions`). An archived base can only be deleted.
 */
export function resolveCollectionRowRights(options: {
	canManagePermissions?: boolean,
	isArchived?: boolean,
	rightsPending?: boolean,
} = {}): RowRights
{
	const canManage = options?.canManagePermissions === true && options?.rightsPending !== true;

	return {
		canMove: false,
		canArchive: canManage && options?.isArchived === false,
		canDelete: canManage,
	};
}

/**
 * Entries of the row menu, grouped: favorite, rename, notify, move | archive, delete. Empty groups drop out
 * along with their separator; a knowledge base has no notify and no move. The mobile layout puts
 * "create nested" of an article, or "create article" of a base, first, in a group of its own: the "+"
 * of the web row is not drawn there.
 */
export function buildDocumentRowMenu(options: {
	entityType: 'document' | 'collection',
	rights?: RowRights,
	isFavorite?: boolean,
	canRename?: boolean,
	hasNotifySurface?: boolean,
	isNotified?: boolean,
	isMuted?: boolean,
	canCreateChild?: boolean,
	canCreateDocument?: boolean,
}): Array<RowMenuEntry>
{
	const isDocument = options?.entityType === 'document';
	const create = [];
	if (isDocument && options?.canCreateChild === true)
	{
		create.push({ id: 'createChild' });
	}
	else if (!isDocument && options?.canCreateDocument === true)
	{
		create.push({ id: 'createDocument' });
	}

	const rights = options?.rights ?? {};
	const state = [{ id: 'favorite', active: options?.isFavorite === true }];

	if (isDocument && options?.canRename === true)
	{
		state.push({ id: 'rename' });
	}

	if (isDocument && options?.hasNotifySurface === true)
	{
		state.push({ id: 'notify', active: options?.isNotified === true && options?.isMuted !== true });
	}

	if (isDocument && rights.canMove === true)
	{
		state.push({ id: 'move' });
	}

	const manage = [];

	if (rights.canArchive === true)
	{
		manage.push({ id: 'archive' });
	}

	if (rights.canDelete === true)
	{
		manage.push({ id: 'delete' });
	}

	return [create, state, manage]
		.filter((group) => group.length > 0)
		.flatMap((group, index) => (index === 0 ? group : [{ separator: true }, ...group]))
	;
}

/**
 * Items for ActionMenuService. An entry without a handler stays in the menu but does nothing.
 */
export function toActionMenuItems(
	entries: Array<RowMenuEntry>,
	handlers: { [id: RowMenuEntryId]: Function },
	messages: RowMenuMessages,
): Array<Object>
{
	return entries.map((entry) => {
		if (entry.separator === true)
		{
			return { separator: true };
		}

		const handler = handlers?.[entry.id];

		return {
			text: rowMenuEntryLabel(entry, messages),
			iconModifier: iconOf(entry),
			testId: `note-row-menu-${entry.id}`,
			danger: DANGER_ENTRIES.has(entry.id),
			onClick: () => {
				if (Type.isFunction(handler))
				{
					handler();
				}
			},
		};
	});
}

/**
 * Labels of the row menu from the sidebar phrases. The favorite and notify entries say what the
 * press does, in the words of the star and the bell they replace.
 */
export function buildRowMenuMessages(): RowMenuMessages
{
	const msg = (code) => Loc.getMessage(code) ?? '';

	return {
		favoriteOn: msg('NOTE_SIDEBAR_FAVORITE_ON'),
		favoriteOff: msg('NOTE_SIDEBAR_ROW_MENU_FAVORITE_OFF'),
		rename: msg('NOTE_SIDEBAR_ROW_MENU_RENAME'),
		notifyOn: msg('NOTE_SIDEBAR_NOTIFY_ON'),
		notifyOff: msg('NOTE_SIDEBAR_NOTIFY_OFF'),
		move: msg('NOTE_SIDEBAR_ROW_MENU_MOVE'),
		archive: msg('NOTE_SIDEBAR_ROW_MENU_ARCHIVE'),
		delete: msg('NOTE_SIDEBAR_ROW_MENU_DELETE'),
	};
}

// The favorite and notify entries show what the press does, as their labels say.
function iconOf(entry: RowMenuEntry): string
{
	switch (entry.id)
	{
		case 'favorite':
			return entry.active ? 'o-non-favorite' : 'o-favorite';
		case 'notify':
			return entry.active ? 'o-notification-off' : 'o-notification';
		default:
			return ENTRY_ICONS[entry.id] ?? '';
	}
}

export function rowMenuEntryLabel(entry: RowMenuEntry, messages: RowMenuMessages): string
{
	switch (entry.id)
	{
		case 'createChild':
			return messages?.createChild || (Loc.getMessage('NOTE_SIDEBAR_CREATE_CHILD_DOCUMENT') ?? '');
		case 'createDocument':
			return messages?.createDocument || (Loc.getMessage('NOTE_SIDEBAR_CREATE_DOCUMENT') ?? '');
		case 'favorite':
			return entry.active ? messages?.favoriteOff : messages?.favoriteOn;
		case 'notify':
			return entry.active ? messages?.notifyOff : messages?.notifyOn;
		default:
			return messages?.[entry.id] ?? '';
	}
}
