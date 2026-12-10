import { Loc, Type } from 'main.core';

export const MORE_SHEET_TILE_FAVORITE = 'favorite';
export const MORE_SHEET_TILE_LINK = 'link';
export const MORE_SHEET_TILE_HISTORY = 'history';

// The phone has no print and no page width, and the link is a tile above the sections.
const PHONE_DROPPED_ITEMS = new Set(['print', 'full-width', 'copy-link']);

// Web icon modifiers to the meaning names of the shell dictionary (NOTE_ICON_NAMES of note.ui.mobile-bridge).
const ICON_NAMES = new Map([
	['o-copy', 'copy'],
	['o-download', 'export'],
	['o-share', 'upload'],
	['o-duplicate', 'duplicate'],
	['o-move-to', 'move'],
	['o-settings', 'access'],
	['o-box-with-lid', 'archive'],
	['o-trashcan', 'delete'],
	['o-smile', 'icon'],
	['o-save-template', 'template'],
]);

export function createMoreSheetLabels(): Object
{
	return {
		favoriteAdd: Loc.getMessage('NOTE_EDITOR_MORE_SHEET_TILE_FAVORITE_ADD'),
		favoriteIn: Loc.getMessage('NOTE_EDITOR_MORE_SHEET_TILE_FAVORITE_IN'),
		link: Loc.getMessage('NOTE_EDITOR_MORE_SHEET_TILE_LINK'),
		history: Loc.getMessage('NOTE_EDITOR_MORE_SHEET_TILE_HISTORY'),
	};
}

function toSheetItem(item: Object): Object
{
	const sheetItem = {
		id: String(item.id),
		title: String(item.text ?? ''),
		destructive: item.danger === true,
		disabled: false,
	};

	const icon = ICON_NAMES.get(item.iconModifier);
	if (icon)
	{
		sheetItem.icon = icon;
	}

	if (Type.isBoolean(item.isSelected))
	{
		sheetItem.selected = item.isSelected;
	}

	return sheetItem;
}

// The native sheet of the dots menu, built from the same groups as the web popup. The tiles are run by the
// page itself; `tileHandlers` fills the map for them where the caller has them, and the link tile falls back
// to the copy link item of the groups.
export function buildMoreSheet({ groups, isFavorite, iconItem, labels, tileHandlers, isTemplate = false }: {
	groups: Array<Array<Object>>,
	isFavorite: boolean,
	// A template is kept in no favorites.
	isTemplate?: boolean,
	iconItem: ?Object,
	labels: Object,
	tileHandlers?: Object,
}): { descriptor: Object, handlers: Map<string, Function> }
{
	const handlers: Map<string, Function> = new Map();
	const sections = [];

	if (iconItem)
	{
		sections.push({ id: 'icon', items: [toSheetItem(iconItem)] });
		handlers.set(String(iconItem.id), iconItem.onClick);
	}

	let copyLink = null;
	(groups ?? []).forEach((group: Array<Object>, index: number) => {
		const items = [];
		group.forEach((item: Object) => {
			if (item.id === 'copy-link')
			{
				copyLink = item.onClick;
			}

			if (PHONE_DROPPED_ITEMS.has(item.id))
			{
				return;
			}

			items.push(toSheetItem(item));
			handlers.set(String(item.id), item.onClick);
		});

		if (items.length > 0)
		{
			sections.push({ id: `g${index}`, items });
		}
	});

	const tiles = [
		{
			id: MORE_SHEET_TILE_FAVORITE,
			title: String((isFavorite ? labels?.favoriteIn : labels?.favoriteAdd) ?? ''),
			// The icon shows what the press does, as the row sheets of the sidebar do.
			icon: isFavorite ? 'favorite-off' : 'favorite',
		},
		{ id: MORE_SHEET_TILE_LINK, title: String(labels?.link ?? ''), icon: 'copy-link' },
		{ id: MORE_SHEET_TILE_HISTORY, title: String(labels?.history ?? ''), icon: 'history' },
	].filter((tile) => !isTemplate || tile.id !== MORE_SHEET_TILE_FAVORITE);

	const tileActions = {
		[MORE_SHEET_TILE_LINK]: copyLink,
		...tileHandlers,
	};
	tiles.forEach((tile) => {
		if (Type.isFunction(tileActions[tile.id]))
		{
			handlers.set(tile.id, tileActions[tile.id]);
		}
	});

	return {
		descriptor: { kind: 'menu', title: '', tiles, sections },
		handlers,
	};
}
