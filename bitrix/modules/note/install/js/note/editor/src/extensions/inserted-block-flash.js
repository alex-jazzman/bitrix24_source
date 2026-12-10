import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const insertedBlockFlashKey = new PluginKey('note-inserted-block-flash');

export const INSERTED_BLOCK_FLASH_CLASS = 'note-editor-inserted-flash';
const FLASH_DURATION = 1200;

// The block of this type at the caret: the one it stands in, or else the last one before it (a divider
// leaves the caret in the paragraph after it).
function findBlock(state: Object, typeName: string): ?{ from: number, to: number }
{
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 0; depth--)
	{
		if ($from.node(depth).type.name === typeName)
		{
			return { from: $from.before(depth), to: $from.after(depth) };
		}
	}

	const nodeAfter = state.selection.node;
	if (nodeAfter?.type.name === typeName)
	{
		return { from: state.selection.from, to: state.selection.to };
	}

	let found = null;
	state.doc.nodesBetween(0, $from.pos, (node, pos) => {
		if (node.type.name === typeName && pos + node.nodeSize <= $from.pos)
		{
			found = { from: pos, to: pos + node.nodeSize };
		}
	});

	return found;
}

/**
 * Lights up the block just inserted for a moment, so that the eye finds it (the "+" of the phone).
 * The light is a decoration: it is not in the document and not in the history.
 */
export function flashInsertedBlock(editor: Object | null, typeName: string): boolean
{
	const view = editor?.view;
	if (!view || !insertedBlockFlashKey.getState(view.state))
	{
		return false;
	}

	const block = findBlock(view.state, typeName);
	if (!block)
	{
		return false;
	}

	view.dispatch(view.state.tr.setMeta(insertedBlockFlashKey, block).setMeta('addToHistory', false));
	setTimeout(() => {
		if (!editor.isDestroyed)
		{
			editor.view.dispatch(
				editor.view.state.tr.setMeta(insertedBlockFlashKey, { clear: true }).setMeta('addToHistory', false),
			);
		}
	}, FLASH_DURATION);

	return true;
}

export const InsertedBlockFlash = Extension.create({
	name: 'insertedBlockFlash',
	addProseMirrorPlugins(): Array<Plugin>
	{
		return [
			new Plugin({
				key: insertedBlockFlashKey,
				state: {
					init: () => ({ decorations: DecorationSet.empty }),
					apply: (tr, value) => {
						const meta = tr.getMeta(insertedBlockFlashKey);
						if (meta?.clear)
						{
							return { decorations: DecorationSet.empty };
						}

						if (meta)
						{
							return {
								decorations: DecorationSet.create(tr.doc, [
									Decoration.node(meta.from, meta.to, { class: INSERTED_BLOCK_FLASH_CLASS }),
								]),
							};
						}

						// eslint-disable-next-line unicorn/no-array-method-this-argument
						return { decorations: value.decorations.map(tr.mapping, tr.doc) };
					},
				},
				props: {
					decorations: (state) => insertedBlockFlashKey.getState(state)?.decorations ?? null,
				},
			}),
		];
	},
});
