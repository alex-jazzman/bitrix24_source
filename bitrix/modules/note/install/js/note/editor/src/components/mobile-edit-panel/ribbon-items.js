import { AllSelection, TextSelection } from '@tiptap/pm/state';
import { Editor, Outline } from 'ui.icon-set.api.vue';

import {
	AlignLeftIcon,
	BlockquoteIcon,
	BoldIcon,
	CodeIcon,
	HeadingIcon,
	ItalicIcon,
	LinkIcon,
	ListIcon,
	StrikeIcon,
	SuperscriptIcon,
	TextColorLetterIcon,
	UnderlineIcon,
} from '../ui/icons';
import { icon } from '../ui/icons/icon-helper';
import { resolveHeadingLevel } from '../../utils/editor-state';
import {
	canIndentListItem,
	indentListItem,
	outdentListItem,
	resolveListItemType,
	typeMentionTrigger,
} from '../../utils/editor-commands';

export type RibbonItem = {
	id: string,
	kind: 'button' | 'group',
	icon: Object | string,
	chevron?: boolean,
	// The button keeps a state of the text on or off, and says so with aria-pressed.
	toggle?: boolean,
	// Shown only while the caret is in a list.
	inList?: boolean,
	labelKey: string,
	// A press the editor cannot answer by itself goes up to the panel as an event of this name.
	event?: string,
	// Without a selection the button formats the text about to be typed; the first such press hints how to select.
	storedMark?: boolean,
	run?: (editor: Object, history: ?Object) => void,
	isActive: (editor: Object) => boolean,
	isEnabled: (editor: Object) => boolean,
};

// The chevron of the group icons of the toolbar, for the groups whose icon is drawn without it.
export const RibbonChevronIcon = icon(`
	<svg width="12" height="24" viewBox="24 0 12 24" fill="none" xmlns="http://www.w3.org/2000/svg">
	<path fill-rule="evenodd" clip-rule="evenodd" d="M32.788 10.7881C32.9052 10.6711 33.0947 10.671 33.2119 10.7881C33.329 10.9052 33.3289 11.0947 33.2119 11.2119L30.2119 14.2119C30.0947 14.3291 29.9052 14.3291 29.788 14.2119L26.788 11.2119C26.6709 11.0948 26.6709 10.9052 26.788 10.7881C26.9052 10.6711 27.0947 10.671 27.2119 10.7881L29.9999 13.5762L32.788 10.7881Z" fill="currentColor"/>
	</svg>
`);

const editable = (editor: Object): boolean => editor.isEditable === true;
const never = (): boolean => false;

// What the place of the caret does not take is grey: a quote in a task, a mark in a code block.
function applicable(command: string): (editor: Object) => boolean
{
	return (editor: Object): boolean => editable(editor) && editor.can()[command]?.() === true;
}

function step(stepId: string, command: (editor: Object) => void): (editor: Object, history: ?Object) => void
{
	return (editor: Object, history: ?Object): void => {
		history?.label(stepId);
		command(editor);
	};
}

// A selection the formatting of the ribbon applies to: the ribbon turns into the buttons of SELECTION_ITEMS.
export function isSelecting(editor: Object | null): boolean
{
	const selection = editor?.state?.selection;

	return (selection instanceof TextSelection || selection instanceof AllSelection) && !selection.empty;
}

function mark(id: string, labelKey: string, iconComponent: Object, toggle: string, storedMark = false): RibbonItem
{
	return {
		id,
		kind: 'button',
		icon: iconComponent,
		toggle: true,
		storedMark,
		labelKey,
		run: (editor: Object, history: ?Object): void => {
			// Without a selection the mark is only stored for the text to come: no change, no step of the history.
			if (!editor.state.selection.empty)
			{
				history?.label(id);
			}
			editor.commands[toggle]();
		},
		isActive: (editor) => editor.isActive(id),
		isEnabled: applicable(toggle),
	};
}

function isList(editor: Object): boolean
{
	return ['bulletList', 'orderedList', 'taskList'].some((node) => editor.isActive(node));
}

// Formats the selected text, so it is not one of the insertions of "+": it stays in the ribbon of a selection.
const LINK_ITEM: RibbonItem = Object.freeze({
	id: 'link',
	kind: 'button',
	icon: LinkIcon,
	labelKey: 'NOTE_EDITOR_TOOLBAR_LINK',
	event: 'link',
	isActive: (editor) => editor.isActive('link'),
	isEnabled: editable,
});

/**
 * The ribbon of the edit panel of the phone, in the order of the PRD: what is used most comes first. The groups "▾"
 * open their menu over their button. The indents stand right after the lists, and only while the caret is in one:
 * the phone has no Tab to nest an item with. "@", "Фото" and "Ссылка" are also in the "+", as a quick way in.
 */
export const RIBBON_ITEMS: $ReadOnlyArray<RibbonItem> = Object.freeze([
	{
		id: 'heading',
		kind: 'group',
		icon: HeadingIcon,
		toggle: true,
		labelKey: 'NOTE_EDITOR_TOOLBAR_HEADINGS',
		event: 'group',
		isActive: (editor) => resolveHeadingLevel(editor) > 0,
		isEnabled: (editor) => editable(editor) && !editor.isActive('table'),
	},
	mark('bold', 'NOTE_EDITOR_TOOLBAR_BOLD', BoldIcon, 'toggleBold', true),
	mark('italic', 'NOTE_EDITOR_TOOLBAR_ITALIC', ItalicIcon, 'toggleItalic', true),
	{
		id: 'list',
		kind: 'group',
		icon: ListIcon,
		toggle: true,
		labelKey: 'NOTE_EDITOR_TOOLBAR_LISTS',
		event: 'group',
		isActive: isList,
		// The menu holds the three kinds: the group is open while any of them applies.
		isEnabled: (editor) => ['toggleBulletList', 'toggleOrderedList', 'toggleTaskList']
			.some((command) => applicable(command)(editor)),
	},
	{
		id: 'outdent',
		kind: 'button',
		icon: Editor.DECREASE_INDENT,
		labelKey: 'NOTE_EDITOR_MOBILE_RIBBON_OUTDENT',
		inList: true,
		run: step('outdent', outdentListItem),
		isActive: never,
		isEnabled: (editor) => editable(editor) && resolveListItemType(editor) !== null,
	},
	{
		id: 'indent',
		kind: 'button',
		icon: Editor.INCREASE_INDENT,
		labelKey: 'NOTE_EDITOR_MOBILE_RIBBON_INDENT',
		inList: true,
		run: step('indent', indentListItem),
		isActive: never,
		isEnabled: (editor) => editable(editor) && canIndentListItem(editor),
	},
	// "@" always opens the picker of the mention, after a word with a space before it.
	{
		id: 'mention',
		kind: 'button',
		icon: Outline.MENTION,
		labelKey: 'NOTE_EDITOR_MOBILE_GRID_MENTION',
		run: step('mention', typeMentionTrigger),
		isActive: never,
		isEnabled: editable,
	},
	// The same "Файл" as in "+": the whole picker of the shell, or any file of the browser.
	{
		id: 'file',
		kind: 'button',
		icon: Outline.ATTACH,
		labelKey: 'NOTE_EDITOR_TOOLBAR_FILE',
		event: 'file',
		isActive: never,
		isEnabled: editable,
	},
	LINK_ITEM,
	{
		id: 'quote',
		kind: 'button',
		icon: BlockquoteIcon,
		toggle: true,
		labelKey: 'NOTE_EDITOR_TOOLBAR_BLOCKQUOTE',
		run: step('quote', (editor) => editor.commands.toggleBlockquote()),
		isActive: (editor) => editor.isActive('blockquote'),
		isEnabled: applicable('toggleBlockquote'),
	},
	// One button for the color of the text and of its background, with no chevron, as "+": it opens a panel.
	{
		id: 'color',
		kind: 'button',
		icon: TextColorLetterIcon,
		labelKey: 'NOTE_EDITOR_MOBILE_RIBBON_COLOR',
		event: 'group',
		storedMark: true,
		isActive: (editor) => Boolean(editor.getAttributes('textStyle')?.color) || editor.isActive('highlight'),
		isEnabled: editable,
	},
	mark('underline', 'NOTE_EDITOR_TOOLBAR_UNDERLINE', UnderlineIcon, 'toggleUnderline'),
	mark('strike', 'NOTE_EDITOR_TOOLBAR_STRIKE', StrikeIcon, 'toggleStrike'),
	mark('code', 'NOTE_EDITOR_TOOLBAR_CODE', CodeIcon, 'toggleCode'),
	{
		id: 'align',
		kind: 'group',
		icon: AlignLeftIcon,
		chevron: true,
		toggle: true,
		labelKey: 'NOTE_EDITOR_MOBILE_RIBBON_ALIGN',
		event: 'group',
		isActive: (editor) => ['center', 'right', 'justify'].some((align) => editor.isActive({ textAlign: align })),
		isEnabled: editable,
	},
	{
		id: 'script',
		kind: 'group',
		icon: SuperscriptIcon,
		chevron: true,
		toggle: true,
		labelKey: 'NOTE_EDITOR_MOBILE_RIBBON_SCRIPT',
		event: 'group',
		storedMark: true,
		isActive: (editor) => editor.isActive('subscript') || editor.isActive('superscript'),
		isEnabled: editable,
	},
]);

// The buttons of the ribbon where the caret stands: the indents only in a list.
export function resolveRibbonItems(editor: Object | null): Array<RibbonItem>
{
	const inList = editor ? resolveListItemType(editor) !== null : false;

	return RIBBON_ITEMS.filter((item) => inList || item.inList !== true);
}

const SELECTION_ITEM_IDS = Object.freeze(['bold', 'italic', 'underline', 'strike', 'code', 'link', 'color']);

// The ribbon of a selection: what formats the selected text, all of it on one screen from 360 px.
export const SELECTION_ITEMS: $ReadOnlyArray<RibbonItem> = Object.freeze(
	SELECTION_ITEM_IDS.map((id) => RIBBON_ITEMS.find((item) => item.id === id)),
);
