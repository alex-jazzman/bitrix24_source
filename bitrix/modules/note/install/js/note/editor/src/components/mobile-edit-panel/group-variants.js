import {
	AlignCenterIcon,
	AlignJustifyIcon,
	AlignLeftIcon,
	AlignRightIcon,
	HeadingFourIcon,
	HeadingOneIcon,
	HeadingThreeIcon,
	HeadingTwoIcon,
	ListBulletedIcon,
	ListOrderedIcon,
	ListTaskIcon,
	ParagraphIcon,
	SubscriptIcon,
	SuperscriptIcon,
} from '../ui/icons';
import { resolveHeadingLevel } from '../../utils/editor-state';
import {
	applyHighlightColor,
	applyTextColor,
	canSwitchListType,
	switchListType,
	toggleHeadingLevel,
} from '../../utils/editor-commands';

export type GroupVariant = {
	id: string,
	labelKey: string,
	icon?: Object,
	// The swatch of a color; empty for the one that takes the color off.
	color?: string,
	// The name of a color in the color panel.
	nameKey?: string,
	// The name of the step of the history the choice makes.
	step: string,
	// The choice only stores a mark for the text to come (no selection): no change, no step of the history.
	storesMark?: (editor: Object) => boolean,
	run: (editor: Object) => void,
	isActive: (editor: Object) => boolean,
	isEnabled: (editor: Object) => boolean,
};

export type ColorRow = {
	id: 'color' | 'highlight',
	labelKey: string,
	variants: Array<GroupVariant>,
};

export type GroupId = 'heading' | 'list' | 'color' | 'align' | 'script';

const always = (): boolean => true;
const noSelection = (editor: Object): boolean => editor.state.selection.empty;

function applicable(command: string): (editor: Object) => boolean
{
	return (editor: Object): boolean => editor.can()[command]?.() === true;
}

function toggle(command: string): (editor: Object) => void
{
	return (editor: Object): void => {
		editor.commands[command]();
	};
}

const HEADING_ICONS = [ParagraphIcon, HeadingOneIcon, HeadingTwoIcon, HeadingThreeIcon, HeadingFourIcon];

function headingVariant(level: number): GroupVariant
{
	return {
		id: level === 0 ? 'paragraph' : `heading-${level}`,
		labelKey: level === 0 ? 'NOTE_EDITOR_TOOLBAR_PARAGRAPH' : `NOTE_EDITOR_TOOLBAR_HEADING_${level}`,
		icon: HEADING_ICONS[level],
		step: 'heading',
		run: (editor) => toggleHeadingLevel(editor, level),
		isActive: (editor) => resolveHeadingLevel(editor) === level,
		isEnabled: (editor) => !editor.isActive('table'),
	};
}

function listVariant(id: string, labelKey: string, icon: Object, node: string, command: string): GroupVariant
{
	return {
		id,
		labelKey,
		icon,
		step: node === 'taskList' ? 'task-list' : 'list',
		// One kind of list for another: tasks and the plain lists change into each other as a whole list.
		run: (editor) => {
			if (!switchListType(editor, node))
			{
				editor.commands[command]();
			}
		},
		isActive: (editor) => editor.isActive(node),
		isEnabled: (editor) => applicable(command)(editor) || canSwitchListType(editor, node),
	};
}

const OTHER_ALIGNS = ['center', 'right', 'justify'];

function alignVariant(align: string, labelKey: string, icon: Object): GroupVariant
{
	return {
		id: align,
		labelKey,
		icon,
		step: 'align',
		run: (editor) => editor.commands.setTextAlign(align),
		isActive: (editor) => (
			align === 'left'
				? editor.isActive({ textAlign: 'left' }) || !OTHER_ALIGNS.some((other) => editor.isActive({ textAlign: other }))
				: editor.isActive({ textAlign: align })
		),
		isEnabled: always,
	};
}

function scriptVariant(id: string, labelKey: string, icon: Object, command: string): GroupVariant
{
	return {
		id,
		labelKey,
		icon,
		step: 'script',
		storesMark: noSelection,
		run: toggle(command),
		isActive: (editor) => editor.isActive(id),
		isEnabled: applicable(command),
	};
}

// Eight swatches a row, taken from the palette of the color picker of the web; the first one takes the color off.
export const TEXT_COLORS: $ReadOnlyArray<string> = Object.freeze([
	'', '#a1a6ac', '#f11716', '#f36509', '#2fb644', '#0070bf', '#662793', '#f0008c',
]);
export const HIGHLIGHT_COLORS: $ReadOnlyArray<string> = Object.freeze([
	'', '#dbdde0', '#ffbdbb', '#ffdd93', '#e3f299', '#aae9fc', '#c4baed', '#ffc4e4',
]);

// The names of the colors, in the order of both palettes: the first one is the plain text, or no background.
const COLOR_NAMES = Object.freeze(['GRAY', 'RED', 'ORANGE', 'GREEN', 'BLUE', 'PURPLE', 'PINK']);

function colorNameKey(row: 'color' | 'highlight', index: number): string
{
	if (index === 0)
	{
		return row === 'color' ? 'NOTE_EDITOR_MOBILE_COLOR_DEFAULT' : 'NOTE_EDITOR_MOBILE_MENU_COLOR_NONE';
	}

	return `NOTE_EDITOR_MOBILE_COLOR_${COLOR_NAMES[index - 1]}`;
}

function sameColor(left: ?string, right: string): boolean
{
	return String(left ?? '').toLowerCase() === right;
}

function colorVariant(row: 'color' | 'highlight', value: string, index: number): GroupVariant
{
	const read = (editor: Object): ?string => (
		row === 'color' ? editor.getAttributes('textStyle')?.color : editor.getAttributes('highlight')?.color
	);

	return {
		id: `${row}-${value || 'none'}`,
		color: value,
		nameKey: colorNameKey(row, index),
		labelKey: value === ''
			? 'NOTE_EDITOR_MOBILE_MENU_COLOR_NONE'
			: (row === 'color' ? 'NOTE_EDITOR_TOOLBAR_TEXT_COLOR' : 'NOTE_EDITOR_TOOLBAR_HIGHLIGHT'),
		step: row,
		// The highlight of a table paints the cell: that is a change even without a selection.
		storesMark: (editor) => noSelection(editor) && (row === 'color' || !editor.isActive('table')),
		run: (editor) => (row === 'color' ? applyTextColor(editor, value) : applyHighlightColor(editor, value)),
		isActive: (editor) => sameColor(read(editor), value),
		isEnabled: always,
	};
}

export const COLOR_ROWS: $ReadOnlyArray<ColorRow> = Object.freeze([
	{
		id: 'color',
		labelKey: 'NOTE_EDITOR_TOOLBAR_TEXT_COLOR',
		variants: TEXT_COLORS.map((value, index) => colorVariant('color', value, index)),
	},
	{
		id: 'highlight',
		labelKey: 'NOTE_EDITOR_MOBILE_MENU_HIGHLIGHT',
		variants: HIGHLIGHT_COLORS.map((value, index) => colorVariant('highlight', value, index)),
	},
]);

/**
 * The variants of the groups "▾" of the ribbon: the same as in the toolbar of the web.
 */
export const GROUP_VARIANTS: { [GroupId]: $ReadOnlyArray<GroupVariant> } = Object.freeze({
	heading: [0, 1, 2, 3, 4].map((level) => headingVariant(level)),
	list: [
		listVariant('bulletList', 'NOTE_EDITOR_MOBILE_MENU_LIST_BULLETED', ListBulletedIcon, 'bulletList', 'toggleBulletList'),
		listVariant('orderedList', 'NOTE_EDITOR_MOBILE_MENU_LIST_ORDERED', ListOrderedIcon, 'orderedList', 'toggleOrderedList'),
		listVariant('taskList', 'NOTE_EDITOR_MOBILE_MENU_LIST_TASK', ListTaskIcon, 'taskList', 'toggleTaskList'),
	],
	color: COLOR_ROWS.flatMap(({ variants }) => variants),
	align: [
		alignVariant('left', 'NOTE_EDITOR_MOBILE_MENU_ALIGN_LEFT', AlignLeftIcon),
		alignVariant('center', 'NOTE_EDITOR_MOBILE_MENU_ALIGN_CENTER', AlignCenterIcon),
		alignVariant('right', 'NOTE_EDITOR_MOBILE_MENU_ALIGN_RIGHT', AlignRightIcon),
		alignVariant('justify', 'NOTE_EDITOR_MOBILE_MENU_ALIGN_JUSTIFY', AlignJustifyIcon),
	],
	script: [
		scriptVariant('subscript', 'NOTE_EDITOR_TOOLBAR_SUBSCRIPT', SubscriptIcon, 'toggleSubscript'),
		scriptVariant('superscript', 'NOTE_EDITOR_TOOLBAR_SUPERSCRIPT', SuperscriptIcon, 'toggleSuperscript'),
	],
});

// Runs the choice under the name of its step; a mark stored for the text to come makes none.
export function chooseVariant(variant: GroupVariant, editor: Object, history: ?Object): void
{
	if (variant.storesMark?.(editor) !== true)
	{
		history?.label(variant.step);
	}
	variant.run(editor);
}
