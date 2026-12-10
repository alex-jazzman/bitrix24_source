import { NOTE_ICON_NAMES } from 'note.ui.mobile-bridge';

import { rowMenuEntryLabel, type RowMenuEntry, type RowMenuMessages } from './build-document-row-menu';

const DESTRUCTIVE_ENTRIES = new Set(['delete']);
const SHEET_ICONS = Object.freeze({
	createChild: 'create-nested',
	createDocument: 'create',
	rename: 'rename',
	move: 'move',
	archive: 'archive',
	delete: 'delete',
});

export type RowSheetItem = { id: string, title: string, icon?: string, destructive: boolean };

export type RowSheetSpec = {
	kind: 'menu',
	title: string,
	titleGlyph: { emoji: string } | { icon: string },
	sections: Array<{ id: string, items: Array<RowSheetItem> }>,
};

/**
 * The native sheet of a row: each group between separators is a section, in the order of the web menu.
 * The title stands after the emoji of the row, or after the icon of a document or of a base when it has none,
 * as in the row itself. The facade of the sheets assigns the sheet id.
 */
export function toRowSheetSpec(
	entries: Array<RowMenuEntry>,
	options: { title?: string, emoji?: ?string, collection?: boolean, messages: RowMenuMessages },
): RowSheetSpec
{
	const groups = [[]];
	(entries ?? []).forEach((entry) => {
		if (entry.separator === true)
		{
			groups.push([]);

			return;
		}

		groups.at(-1).push(entry);
	});

	const sections = groups
		.filter((group) => group.length > 0)
		.map((group, index) => ({
			id: `g${index + 1}`,
			items: group.map((entry) => toSheetItem(entry, options?.messages)),
		}))
	;

	return {
		kind: 'menu',
		title: String(options?.title ?? ''),
		titleGlyph: titleGlyphOf(options),
		sections,
	};
}

function titleGlyphOf(options: Object): { emoji: string } | { icon: string }
{
	const emoji = String(options?.emoji ?? '').trim();
	if (emoji !== '')
	{
		return { emoji };
	}

	return { icon: options?.collection === true ? 'collection' : 'document' };
}

function toSheetItem(entry: RowMenuEntry, messages: RowMenuMessages): RowSheetItem
{
	const icon = iconOf(entry);
	const item = {
		id: entry.id,
		title: rowMenuEntryLabel(entry, messages),
		destructive: DESTRUCTIVE_ENTRIES.has(entry.id),
	};

	if (NOTE_ICON_NAMES.includes(icon))
	{
		item.icon = icon;
	}

	return item;
}

// The favorite and track items show what the press does, as their labels say.
function iconOf(entry: RowMenuEntry): string
{
	switch (entry.id)
	{
		case 'favorite':
			return entry.active ? 'favorite-off' : 'favorite';
		case 'notify':
			return entry.active ? 'track-off' : 'track';
		default:
			return SHEET_ICONS[entry.id] ?? '';
	}
}
