import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state';

/**
 * Commands shared by the toolbar of the web, the Tab keys and the ribbon of the phone.
 */
export function toggleHeadingLevel(editor: Object | null, level: number): boolean
{
	if (!editor)
	{
		return false;
	}

	if (level === 0)
	{
		return editor.commands.setParagraph();
	}

	return editor.commands.toggleHeading({ level });
}

// An empty value takes the color off. In a table the highlight paints the cell, as in the toolbar of the web.
export function applyHighlightColor(editor: Object | null, value: string | null): void
{
	if (!editor)
	{
		return;
	}

	if (editor.isActive('table'))
	{
		editor.commands.setCellAttribute('backgroundColor', value || null);

		return;
	}

	if (value)
	{
		editor.commands.setHighlight({ color: value });
	}
	else
	{
		editor.commands.unsetHighlight();
	}
}

export function applyTextColor(editor: Object | null, value: string | null): void
{
	if (!editor)
	{
		return;
	}

	if (value)
	{
		editor.commands.setColor(value);
	}
	else
	{
		editor.commands.unsetColor();
	}
}

export function resolveListItemType(editor: Object | null): string | null
{
	if (editor?.isActive('listItem'))
	{
		return 'listItem';
	}

	if (editor?.isActive('taskItem'))
	{
		return 'taskItem';
	}

	return null;
}

export function indentListItem(editor: Object | null): boolean
{
	const type = resolveListItemType(editor);

	return type ? editor.commands.sinkListItem(type) : false;
}

export function outdentListItem(editor: Object | null): boolean
{
	const type = resolveListItemType(editor);

	return type ? editor.commands.liftListItem(type) : false;
}

export function canIndentListItem(editor: Object | null): boolean
{
	const type = resolveListItemType(editor);

	return type ? Boolean(editor.can().sinkListItem(type)) : false;
}

const ITEM_OF_LIST: { [string]: string } = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem' };

// The list the caret is in: the nearest one, so that a nested list changes alone.
function findCaretList(state: Object): ?{ node: Object, pos: number }
{
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 0; depth--)
	{
		const node = $from.node(depth);
		if (Object.hasOwn(ITEM_OF_LIST, node.type.name))
		{
			return { node, pos: $from.before(depth) };
		}
	}

	return null;
}

// Tasks keep items of their own, and the toggle of the editor turns a list into tasks or back only by
// taking the item of the caret out of it. The list here changes as a whole, its items with it.
function buildSwitchedList(state: Object, typeName: string): ?{ node: Object, pos: number, size: number }
{
	const list = findCaretList(state);
	const listType = state.schema.nodes[typeName];
	const itemType = state.schema.nodes[ITEM_OF_LIST[typeName]];
	if (!list || !listType || !itemType || ITEM_OF_LIST[list.node.type.name] === itemType.name)
	{
		return null;
	}

	try
	{
		const items = [];
		list.node.forEach((item) => {
			const attrs = itemType.name === 'taskItem' ? { checked: false } : null;
			items.push(itemType.createChecked(attrs, item.content, item.marks));
		});

		return { node: listType.createChecked(null, items), pos: list.pos, size: list.node.nodeSize };
	}
	catch
	{
		return null;
	}
}

export function canSwitchListType(editor: Object | null, typeName: string): boolean
{
	return editor?.isEditable === true && buildSwitchedList(editor.state, typeName) !== null;
}

export function switchListType(editor: Object | null, typeName: string): boolean
{
	if (editor?.isEditable !== true)
	{
		return false;
	}

	return editor.commands.command(({ state, tr, dispatch }) => {
		const switched = buildSwitchedList(state, typeName);
		if (!switched)
		{
			return false;
		}

		if (dispatch)
		{
			// The items keep their size, so the caret keeps its place.
			const selection = state.selection.toJSON();
			tr.replaceWith(switched.pos, switched.pos + switched.size, switched.node);
			try
			{
				tr.setSelection(Selection.fromJSON(tr.doc, selection));
			}
			catch
			{
				tr.setSelection(TextSelection.near(tr.doc.resolve(state.selection.from)));
			}
		}

		return true;
	});
}

/**
 * Types the text the way the keyboard does: the input handlers of the plugins see it first,
 * so "@" opens the mention picker as if it were typed.
 */
export function typeText(editor: Object | null, text: string): void
{
	const view = editor?.view;
	if (!view)
	{
		return;
	}

	const { from, to } = view.state.selection;
	const handled = view.someProp('handleTextInput', (handler) => handler(view, from, to, text));
	if (!handled)
	{
		view.dispatch(view.state.tr.insertText(text, from, to));
	}
}

/**
 * A button that puts something in at the caret puts it after a picture or a file the selection holds, not
 * in its place: a node is selected by a tap on it, not to be typed over.
 */
export function stepOffSelectedNode(editor: Object | null): void
{
	const view = editor?.view;
	const selection = view?.state?.selection;
	if (!(selection instanceof NodeSelection))
	{
		return;
	}

	const { tr } = view.state;
	view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(selection.to), 1)));
}

/**
 * The "@" of a button: unlike a typed one it always opens the mention picker, so a space goes first
 * where the caret stands right after a word.
 */
export function typeMentionTrigger(editor: Object | null): void
{
	const view = editor?.view;
	if (!view)
	{
		return;
	}

	stepOffSelectedNode(editor);

	const { $from, from, to } = view.state.selection;
	const before = $from.parentOffset > 0 ? view.state.doc.textBetween(from - 1, from, '\n', '\n') : '';
	if (before !== '' && !/\s/.test(before))
	{
		view.dispatch(view.state.tr.insertText(' ', from, to));
	}

	typeText(editor, '@');
}

/**
 * Moves an empty caret that stands outside any text (a document that starts with a table) into the
 * nearest text block, so that the commands of the ribbon apply on entering edit.
 */
export function placeCaretInText(editor: Object | null): boolean
{
	const selection = editor?.state.selection;
	if (!selection?.empty || selection.$from.parent.inlineContent)
	{
		return false;
	}

	const { doc, tr } = editor.state;
	const $pos = doc.resolve(selection.from);
	const target = TextSelection.findFrom($pos, 1, true) ?? TextSelection.findFrom($pos, -1, true);
	if (!target)
	{
		return false;
	}

	editor.view.dispatch(tr.setSelection(target).setMeta('addToHistory', false));

	return true;
}
