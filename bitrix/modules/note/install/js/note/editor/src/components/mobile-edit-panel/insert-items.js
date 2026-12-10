import { Outline } from 'ui.icon-set.api.vue';

import {
	BlockquoteIcon,
	CalloutInfoIcon,
	CodeBlockIcon,
	HorizontalRuleIcon,
	LinkIcon,
	TableIcon,
	VideoIcon,
} from '../ui/icons';
import { flashInsertedBlock } from '../../extensions/inserted-block-flash';
import { stepOffSelectedNode, typeMentionTrigger } from '../../utils/editor-commands';

export type InsertSection = 'insert' | 'blocks';

// What an item asks of the panel and the page around the editor.
export type InsertContext = {
	// Files of the shell or the browser: the sources of the shell or the kinds of the browser; the step is labelled
	// once something is chosen.
	pickFiles: (request: { step: string, sources?: Array<string>, accept?: string }) => void,
	openLink: () => void,
};

export type InsertItem = {
	id: string,
	section: InsertSection,
	labelKey: string,
	// A component of the icons of the editor, or a name of the platform set.
	icon: Object | string,
	// A picker of the system takes the screen: the keyboard must not come up over it.
	picksFiles?: boolean,
	run?: (editor: Object, history: ?Object, ctx: InsertContext) => void,
};

// A block of the toolbar of the web: under the name of its step, and lit up once it is in.
function block(id: string, labelKey: string, icon: Object, step: string, node: string, command: Function): InsertItem
{
	return {
		id,
		section: 'blocks',
		labelKey,
		icon,
		run: (editor, history) => {
			history?.label(step);
			command(editor);
			flashInsertedBlock(editor, node);
		},
	};
}

// A block the caret is in turns into it, or back.
function wrap(id: string, labelKey: string, icon: Object, command: Function): InsertItem
{
	return {
		id,
		section: 'blocks',
		labelKey,
		icon,
		run: (editor, history) => {
			history?.label(id);
			command(editor);
		},
	};
}

function insert(id: string, labelKey: string, icon: Object | string, run: Function): InsertItem
{
	return { id, section: 'insert', labelKey, icon, run };
}

function files(id: string, labelKey: string, icon: string, request: Object): InsertItem
{
	return {
		id,
		section: 'insert',
		labelKey,
		icon,
		picksFiles: true,
		run: (editor, history, ctx) => ctx.pickFiles(request),
	};
}

/**
 * What the "+" of the phone holds, the same as the insertions of the web: what goes into the text first, then
 * the blocks the text turns into.
 */
export const INSERT_ITEMS: $ReadOnlyArray<InsertItem> = Object.freeze([
	insert('table', 'NOTE_EDITOR_TOOLBAR_INSERT_TABLE', TableIcon, (editor, history) => {
		history?.label('table');
		editor.commands.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
		flashInsertedBlock(editor, 'table');
	}),
	// The whole picker of the shell - the gallery, the camera, the files and Disk in one place - or any file of the
	// browser.
	files('file', 'NOTE_EDITOR_TOOLBAR_FILE', Outline.ATTACH, { step: 'insert-file' }),
	// The card of the address takes the focus itself.
	insert('video-link', 'NOTE_EDITOR_MOBILE_GRID_VIDEO_LINK', VideoIcon, (editor, history) => {
		history?.label('video-link');
		editor.commands.insertVideoEmbedForm?.();
	}),
	insert('link', 'NOTE_EDITOR_TOOLBAR_LINK', LinkIcon, (editor, history, ctx) => {
		ctx.openLink();
	}),
	// As the menu of the web: the date goes in and its calendar opens.
	insert('date', 'NOTE_EDITOR_TOOLBAR_DATE', Outline.CALENDAR, (editor, history) => {
		history?.label('date');
		stepOffSelectedNode(editor);
		editor.chain().focus().insertDate().run();
		editor.commands.openDatePicker();
	}),
	// "@" always opens the picker of the mention, after a word with a space before it.
	insert('mention', 'NOTE_EDITOR_MOBILE_GRID_MENTION', Outline.MENTION, (editor, history) => {
		history?.label('mention');
		typeMentionTrigger(editor);
	}),
	wrap('quote', 'NOTE_EDITOR_TOOLBAR_BLOCKQUOTE', BlockquoteIcon, (editor) => editor.commands.toggleBlockquote()),
	wrap('callout', 'NOTE_EDITOR_TOOLBAR_CALLOUT', CalloutInfoIcon, (editor) => {
		editor.commands.toggleCallout({ type: 'info' });
	}),
	wrap('code-block', 'NOTE_EDITOR_TOOLBAR_CODE_BLOCK', CodeBlockIcon, (editor) => editor.commands.toggleCodeBlock()),
	block('divider', 'NOTE_EDITOR_TOOLBAR_HORIZONTAL_RULE', HorizontalRuleIcon, 'divider', 'horizontalRule', (editor) => {
		editor.commands.setHorizontalRule();
	}),
]);
