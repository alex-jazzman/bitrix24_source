import { Type } from 'main.core';

import { isNoteIconName } from './icon-names';

export type NoteSheetItem = {
	id: string,
	title: string,
	icon?: string,
	destructive?: boolean,
	selected?: boolean,
	disabled?: boolean,
	// The value of the item, under its title, and an arrow when it leads to a level of its own.
	subtitle?: string,
	arrow?: boolean,
};

export type NoteSheetSection = {
	id: string,
	title?: string,
	items: Array<NoteSheetItem>,
};

export type NoteSheetTile = {
	id: string,
	title: string,
	icon?: string,
};

export type NoteSheetTocItem = {
	id: string,
	level: number,
	title: string,
	current?: boolean,
};

export type NoteSheetConfirm = {
	message: string,
	toggle: { label: string, value: boolean } | null,
	confirmLabel: string,
	destructive?: boolean,
};

// One line of text: the answer is `itemId: 'submit'` with the text in `value`.
export type NoteSheetInput = {
	value: string,
	maxLength: number,
	placeholder?: string,
	submitLabel?: string,
};

// What stands before the title of a menu: the emoji of the document, or an icon of the dictionary when it has none.
export type NoteSheetTitleGlyph = { emoji: string } | { icon: string };

export type NoteSheet = {
	kind: 'menu' | 'confirm' | 'toc' | 'input',
	title?: string,
	subtitle?: string,
	// A menu only: a block of help under its title.
	info?: { text: string },
	titleGlyph?: NoteSheetTitleGlyph,
	sections?: Array<NoteSheetSection>,
	tiles?: Array<NoteSheetTile>,
	toc?: { items: Array<NoteSheetTocItem> },
	confirm?: NoteSheetConfirm,
	input?: NoteSheetInput,
};

const MIN_TOC_LEVEL = 1;
const MAX_TOC_LEVEL = 6;
const ITEM_FLAGS = Object.freeze(['destructive', 'selected', 'disabled', 'arrow']);
const MAX_EMOJI_LENGTH = 16;
const MAX_INPUT_LENGTH = 255;

function readText(value: any): string
{
	return Type.isString(value) ? value.trim() : '';
}

function readId(value: any): string
{
	return Type.isNumber(value) && Number.isFinite(value) ? String(value) : readText(value);
}

function readList(value: any): Array<any>
{
	return Type.isArray(value) ? value : [];
}

function pickText(key: string, value: any): Object
{
	const text = readText(value);

	return text === '' ? {} : { [key]: text };
}

function pickIcon(icon: any): Object
{
	return isNoteIconName(icon) ? { icon } : {};
}

function pickInfo(input: any): Object
{
	const text = Type.isPlainObject(input) ? readText(input.text) : '';

	return text === '' ? {} : { info: { text } };
}

// A glyph without a title has nothing to stand before, so it is dropped.
function pickTitleGlyph(input: any, title: string): Object
{
	if (title === '' || !Type.isPlainObject(input))
	{
		return {};
	}

	const emoji = readText(input.emoji);
	if (emoji !== '' && emoji.length <= MAX_EMOJI_LENGTH)
	{
		return { titleGlyph: { emoji } };
	}

	return isNoteIconName(input.icon) ? { titleGlyph: { icon: input.icon } } : {};
}

function pickFlags(input: Object, flags: Array<string>): Object
{
	return Object.fromEntries(
		flags.filter((flag: string) => input[flag] === true).map((flag: string) => [flag, true]),
	);
}

// The shell answers with the id, so an entry without a title or an id cannot be shown or chosen.
function readEntryBase(input: any, kind: string): { id: string, title: string } | null
{
	if (!Type.isPlainObject(input))
	{
		return null;
	}

	const id = readId(input.id);
	const title = readText(input.title);
	if (id === '' || title === '')
	{
		// eslint-disable-next-line no-console
		console.warn(`note.ui.mobile-bridge: sheet ${kind} without id or title is dropped`, input);

		return null;
	}

	return { id, title };
}

function normalizeItem(input: any): NoteSheetItem | null
{
	const item = readEntryBase(input, 'item');

	return item === null ? null : {
		...item, ...pickIcon(input.icon), ...pickText('subtitle', input.subtitle), ...pickFlags(input, ITEM_FLAGS),
	};
}

function normalizeSection(input: any, index: number): NoteSheetSection | null
{
	if (!Type.isPlainObject(input))
	{
		return null;
	}

	const items = readList(input.items).map((item: any) => normalizeItem(item)).filter(Boolean);
	if (items.length === 0)
	{
		return null;
	}

	const id = readId(input.id);

	return { id: id === '' ? `section-${index}` : id, ...pickText('title', input.title), items };
}

function normalizeTile(input: any): NoteSheetTile | null
{
	const tile = readEntryBase(input, 'tile');

	return tile === null ? null : { ...tile, ...pickIcon(input.icon) };
}

function readTocLevel(value: any): number
{
	const level = Math.round(Number(value));
	if (!Number.isFinite(level))
	{
		return MIN_TOC_LEVEL;
	}

	return Math.min(MAX_TOC_LEVEL, Math.max(MIN_TOC_LEVEL, level));
}

function normalizeTocItem(input: any): NoteSheetTocItem | null
{
	const entry = readEntryBase(input, 'toc item');
	if (entry === null)
	{
		return null;
	}

	return { id: entry.id, level: readTocLevel(input.level), title: entry.title, ...pickFlags(input, ['current']) };
}

function normalizeToggle(input: any): { label: string, value: boolean } | null
{
	if (!Type.isPlainObject(input))
	{
		return null;
	}

	const label = readText(input.label);

	return label === '' ? null : { label, value: input.value === true };
}

function normalizeConfirm(input: any): NoteSheetConfirm | null
{
	if (!Type.isPlainObject(input))
	{
		return null;
	}

	const message = readText(input.message);
	const confirmLabel = readText(input.confirmLabel);
	if (message === '' || confirmLabel === '')
	{
		return null;
	}

	return {
		message,
		toggle: normalizeToggle(input.toggle),
		confirmLabel,
		...pickFlags(input, ['destructive']),
	};
}

function readMenu(input: Object): Object | null
{
	const sections = readList(input.sections)
		.map((section: any, index: number) => normalizeSection(section, index))
		.filter(Boolean)
	;
	const tiles = readList(input.tiles).map((tile: any) => normalizeTile(tile)).filter(Boolean);
	if (sections.length === 0 && tiles.length === 0)
	{
		return null;
	}

	return {
		...(sections.length > 0 ? { sections } : {}),
		...(tiles.length > 0 ? { tiles } : {}),
	};
}

function readConfirm(input: Object): Object | null
{
	const confirm = normalizeConfirm(input.confirm);

	return confirm === null ? null : { confirm };
}

function readToc(input: Object): Object | null
{
	const items = readList(input.toc?.items).map((item: any) => normalizeTocItem(item)).filter(Boolean);

	return items.length === 0 ? null : { toc: { items } };
}

// The value is kept as the caller gave it: the reader starts from the name as it stands.
function readInput(input: Object): Object | null
{
	if (!Type.isPlainObject(input.input))
	{
		return null;
	}

	const { value, maxLength } = input.input;
	const limit = Number.isInteger(maxLength) && maxLength > 0
		? Math.min(maxLength, MAX_INPUT_LENGTH)
		: MAX_INPUT_LENGTH
	;

	return {
		input: {
			value: Type.isString(value) ? value.slice(0, limit) : '',
			maxLength: limit,
			...pickText('placeholder', input.input.placeholder),
			...pickText('submitLabel', input.input.submitLabel),
		},
	};
}

const BODY_READERS = Object.freeze({
	menu: readMenu,
	confirm: readConfirm,
	toc: readToc,
	input: readInput,
});

/**
 * The only shape of a sheet the shell is sent: whatever the caller passed, the shell sees the fields
 * of the contract and nothing else. The id of the sheet is given by the facade, never by the caller.
 */
export function normalizeSheet(input: any): NoteSheet | null
{
	if (!Type.isPlainObject(input) || !Object.hasOwn(BODY_READERS, input.kind))
	{
		return null;
	}

	const body = BODY_READERS[input.kind](input);
	if (body === null)
	{
		return null;
	}

	return {
		kind: input.kind,
		...pickText('title', input.title),
		...pickText('subtitle', input.subtitle),
		...(input.kind === 'menu' ? pickTitleGlyph(input.titleGlyph, readText(input.title)) : {}),
		...(input.kind === 'menu' ? pickInfo(input.info) : {}),
		...body,
	};
}
