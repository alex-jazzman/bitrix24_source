import { CellType, PercentView, UserView, type CellTypeValue } from '../../const/const';
import { type CellValue, type FilterItem, type QuickActionEvent } from '../../model/grid/types';

export type CellAlign = 'left' | 'right' | 'center';

export type SkeletonShape = { kind: 'line', width: number }
	| { kind: 'user', width: number }
	| { kind: 'users', count: number }
	| { kind: 'pill', width: number }
	| { kind: 'pills', width: number }
	| { kind: 'check' }
	| { kind: 'square', size: number }
	| { kind: 'stage', width: number }
	| { kind: 'file', width: number };

export type EditorKind = 'text' | 'number' | 'money' | 'date' | 'datetime' | 'enum' | 'user' | 'toggle';

export type CellTypeMeta = {
	align: CellAlign,
	/** Content 24px tall (avatar, label, chip) that takes the special vertical padding. */
	tall: boolean,
	editor: EditorKind | null,
	skeleton: (room: number, share: number) => SkeletonShape,
	/** How many lines the cell takes when the column says nothing. */
	lines?: number,
	/**
	 * Content of buttons s (28), 4 taller than a tall value: the cell takes the paddings of a quick
	 * action shown at all times, so the row keeps its height.
	 */
	buttonContent?: boolean,
	/**
	 * The value puts the counter of the cell into its own first line, right after the text: after the whole
	 * value it would stand past its widest line, away from a short name.
	 */
	decorInValue?: boolean,
	/** Names the value for the page filter, for a type the grid does not know. */
	filterValue?: (value: CellValue) => FilterItem | null,
	/** Runs the quick action of a column with the handler target; its button waits for a promise it gives. */
	quickAction?: (event: QuickActionEvent) => void | Promise<unknown>,
};

/**
 * A look of a type that lines up its own way or has a component of its own registers under this key
 * in the descriptions and the renderers; the other looks take the ones of their type.
 */
export function getViewKey(type: string, view: string): string
{
	return `${type}:${view}`;
}

const line = (width: number): SkeletonShape => ({ kind: 'line', width: Math.round(width) });

/**
 * One description per column type: how the cell lines up, what its placeholder looks like
 * and which editor changes it. The renderer and the server value shape follow the same list.
 */
const META: { [type: string]: CellTypeMeta } = {
	[CellType.Text]: { align: 'left', tall: false, editor: 'text', skeleton: (room, share) => line(room * share) },
	[CellType.Title]: { align: 'left', tall: false, editor: 'text', decorInValue: true, skeleton: (room, share) => line(room * (0.45 + share / 2)) },
	[CellType.Number]: { align: 'right', tall: false, editor: 'number', skeleton: (room, share) => line(Math.min(room, 24 + 24 * share)) },
	[CellType.Percent]: { align: 'right', tall: false, editor: 'number', skeleton: (room) => line(Math.min(room, 36)) },
	[CellType.Money]: { align: 'right', tall: false, editor: 'money', skeleton: (room, share) => line(Math.min(room, 56 + 40 * share)) },
	[CellType.Date]: { align: 'left', tall: false, editor: 'date', skeleton: (room) => line(Math.min(room, 78)) },
	[CellType.DateTime]: { align: 'left', tall: false, editor: 'datetime', skeleton: (room) => line(Math.min(room, 116)) },
	[CellType.Boolean]: { align: 'center', tall: true, editor: 'toggle', skeleton: () => ({ kind: 'check' }) },
	[CellType.Enum]: { align: 'left', tall: true, editor: 'enum', skeleton: (room, share) => ({ kind: 'pill', width: Math.round(Math.min(room, 72 + 56 * share)) }) },
	[CellType.User]: { align: 'left', tall: true, editor: 'user', skeleton: (room, share) => ({ kind: 'user', width: Math.round(Math.min(room - 32, room * share)) }) },
	[CellType.Users]: { align: 'left', tall: true, editor: null, skeleton: (room, share) => ({ kind: 'users', count: share > 0.6 ? 3 : 2 }) },
	[CellType.Link]: { align: 'left', tall: false, editor: null, skeleton: (room, share) => line(room * share) },
	[CellType.Tags]: { align: 'left', tall: true, editor: null, skeleton: (room, share) => ({ kind: 'pills', width: Math.round(Math.min(room / 2 - 10, 36 + 20 * share)) }) },
	[CellType.Phone]: { align: 'left', tall: false, editor: 'text', skeleton: (room) => line(Math.min(room, 112)) },
	[CellType.Email]: { align: 'left', tall: false, editor: 'text', skeleton: (room, share) => line(Math.min(room, 90 + 60 * share)) },
	[CellType.Stage]: { align: 'left', tall: false, editor: 'enum', lines: 2, skeleton: (room, share) => ({ kind: 'stage', width: Math.round(Math.min(room, 180) * (0.5 + share / 2)) }) },
	[CellType.Deadline]: { align: 'left', tall: true, editor: 'date', skeleton: (room) => ({ kind: 'pill', width: Math.min(room, 104) }) },
	[CellType.File]: { align: 'left', tall: true, editor: null, skeleton: (room, share) => ({ kind: 'file', width: Math.round(Math.min(room - 32, room * share)) }) },
	[CellType.Image]: { align: 'left', tall: true, editor: null, skeleton: () => ({ kind: 'square', size: 24 }) },
	[CellType.Progress]: { align: 'left', tall: true, editor: null, skeleton: (room) => ({ kind: 'pill', width: Math.min(room, 44) }) },
	// The pills of people (30), a switch with its caption (36) and two lines of text (34) fit the box of two lines.
	[CellType.Avatars]: { align: 'left', tall: false, editor: null, lines: 2, skeleton: () => ({ kind: 'users', count: 3 }) },
	[CellType.Buttons]: { align: 'left', tall: true, buttonContent: true, editor: null, skeleton: (room) => ({ kind: 'pill', width: Math.min(room, 88) }) },
	[CellType.Switch]: { align: 'left', tall: false, editor: 'toggle', lines: 2, skeleton: (room, share) => line(Math.min(room, 40 + 80 * share)) },
	[CellType.TwoLines]: { align: 'left', tall: false, editor: null, lines: 2, skeleton: (room, share) => ({ kind: 'user', width: Math.round(Math.min(room - 32, room * share)) }) },
	// The ring (24) goes before the number, so the column lines up to the left; the value stays a percent.
	[getViewKey(CellType.Percent, PercentView.Ring)]: { align: 'left', tall: true, editor: 'number', skeleton: (room) => ({ kind: 'user', width: Math.min(room - 32, 32) }) },
};

const CUSTOM_META: Map<string, CellTypeMeta> = new Map();

export function registerCustomCellMeta(renderer: string, meta: CellTypeMeta): void
{
	CUSTOM_META.set(renderer, meta);
}

export function getCellTypeMeta(type: CellTypeValue): CellTypeMeta
{
	return META[type] ?? META[CellType.Text];
}

/**
 * The description of a column: a custom column takes the one its module registered, a look of
 * the type the one of its own, if it has one.
 */
export function getColumnMeta(column: { type: CellTypeValue, renderer?: string, view?: string }): CellTypeMeta
{
	if (column.type === CellType.Custom && column.renderer && CUSTOM_META.has(column.renderer))
	{
		return CUSTOM_META.get(column.renderer) as CellTypeMeta;
	}

	if (column.view)
	{
		const viewMeta = META[getViewKey(column.type, column.view)];
		if (viewMeta)
		{
			return viewMeta;
		}
	}

	return getCellTypeMeta(column.type);
}

/** The lines a column wrapped from its menu takes. */
export const WRAPPED_LINES = 3;

const WRAPPABLE_TYPES: Set<string> = new Set([
	CellType.Text,
	CellType.Title,
	CellType.Link,
	CellType.Email,
	CellType.Phone,
	CellType.Tags,
	CellType.Enum,
	CellType.File,
]);

/** A column of text the user may wrap onto several lines or keep to one. */
export function canWrapColumn(column: { type: CellTypeValue }): boolean
{
	return WRAPPABLE_TYPES.has(column.type);
}

type ColumnShape = {
	type: CellTypeValue,
	renderer?: string,
	lines?: number,
	defaultLines?: number,
	wrap?: boolean,
	view?: string,
};

export function getColumnLines(column: ColumnShape): number
{
	const lines = Math.max(1, column.lines ?? getColumnMeta(column).lines ?? 1);

	return column.type === CellType.User && column.view === UserView.Card ? Math.max(lines, 2) : lines;
}

/**
 * A name of three lines with gaps between them: a column that comes with three lines and more. A name the user
 * wrapped into three lines from the menu keeps plain lines without gaps.
 */
export function isTitleOfThreeLines(column: ColumnShape): boolean
{
	const lines = getColumnLines(column);

	return column.type === CellType.Title && lines > 2 && (column.defaultLines ?? lines) > 2;
}

/** The texts a wrapped column shows whole, however many lines they take; lists keep to the lines with «+N». */
const FULL_TEXT_TYPES: Set<string> = new Set([
	CellType.Text,
	CellType.Title,
	CellType.Link,
	CellType.Email,
	CellType.Phone,
	CellType.File,
]);

/** A column the user wrapped from its menu whose texts show whole, not cut after a few lines. */
export function isFullTextColumn(column: ColumnShape): boolean
{
	return column.wrap === true && FULL_TEXT_TYPES.has(column.type);
}

/** What «Wrap text» of the menu of a column sets: the lines of the column and whether it is wrapped. */
export type WrapToggle = { isWrapped: boolean, lines: number, wrap: boolean };

/**
 * «Wrap text» of the menu of a column.
 *
 * A text is wrapped only once the user has turned it on: on, it shows whole and the column takes the wrapped lines
 * at least, for its padding and its least height; off, the column is as it came, its text cut after its lines.
 * A title wraps its name only: the property and the note keep the lines the column came with.
 *
 * A list is wrapped while it takes the wrapped lines, as it came or turned on: off, it goes back to the lines it
 * came with, or to one line when it came wrapped.
 */
export function getWrapToggle(column: ColumnShape): WrapToggle
{
	const own = column.defaultLines ?? getColumnLines(column);
	if (FULL_TEXT_TYPES.has(column.type))
	{
		return column.wrap === true
			? { isWrapped: true, lines: own, wrap: false }
			: { isWrapped: false, lines: Math.max(own, WRAPPED_LINES), wrap: true };
	}

	const isWrapped = column.wrap ?? getColumnLines(column) >= WRAPPED_LINES;

	return isWrapped
		? { isWrapped, lines: own < WRAPPED_LINES ? own : 1, wrap: false }
		: { isWrapped, lines: Math.max(own, WRAPPED_LINES), wrap: true };
}

/**
 * Where the editor of a column works: a field in the cell; a box over the cell for a text, wide and
 * tall enough to be read whole, as spreadsheets expand a cell being edited; a popup bound to the cell.
 */
export type EditorPlace = 'field' | 'box' | 'popup';

const BOXED_TYPES: Set<string> = new Set([CellType.Text, CellType.Title, CellType.Link]);

export function getEditorPlace(column: ColumnShape): EditorPlace | null
{
	const editor = getColumnMeta(column).editor;
	if (editor === null || editor === 'toggle')
	{
		return null;
	}

	if (editor === 'text' && BOXED_TYPES.has(column.type))
	{
		return 'box';
	}

	return (editor === 'text' || editor === 'number' || editor === 'money') ? 'field' : 'popup';
}

type ToolShape = ColumnShape & { editable?: boolean, filter?: object, quickAction?: { always?: boolean } };

/**
 * How many tools a cell of the column may have: the quick action of a filled cell, the pencil and the
 * filter by the value. A column aligned to the right keeps room for all of them in its cells, its header
 * and its placeholders, so its values and its title end on one line.
 */
export function getColumnToolCount(column: ToolShape): number
{
	const editor = getColumnMeta(column).editor;
	const tools = [
		Boolean(column.quickAction?.always),
		Boolean(column.editable) && editor !== null && editor !== 'toggle',
		Boolean(column.filter),
	];

	return tools.filter(Boolean).length;
}
