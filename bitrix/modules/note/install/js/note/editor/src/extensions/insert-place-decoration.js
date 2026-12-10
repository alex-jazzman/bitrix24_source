import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const INSERT_PLACE_PLUGIN_KEY = new PluginKey('noteEditorInsertPlace');

// While the grid of insertions stands in the place of the keyboard the editor has no focus and draws no caret:
// the place of the insertion is drawn instead - a blinking caret, or the selection the insertion will replace.
export function createInsertPlacePlugin(): Plugin
{
	return new Plugin({
		key: INSERT_PLACE_PLUGIN_KEY,
		state: {
			init(): DecorationSet
			{
				return DecorationSet.empty;
			},
			apply(transaction, decorations: DecorationSet): DecorationSet
			{
				const meta = transaction.getMeta(INSERT_PLACE_PLUGIN_KEY);
				if (!meta)
				{
					// DecorationSet.map is ProseMirror API, not Array.map.
					// eslint-disable-next-line unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument
					return decorations.map(transaction.mapping, transaction.doc);
				}

				const { from, to, clear } = meta;
				if (clear || !Number.isInteger(from) || !Number.isInteger(to))
				{
					return DecorationSet.empty;
				}

				return DecorationSet.create(transaction.doc, [
					from === to
						? Decoration.widget(from, createCaret, { side: -1, key: 'note-insert-caret', ignoreSelection: true })
						: Decoration.inline(from, to, {
							class: 'note-editor-insert-place',
							'data-testid': 'note-editor-insert-place',
						}),
				]);
			},
		},
		props: {
			decorations(state): DecorationSet
			{
				return this.getState(state);
			},
		},
	});
}

function createCaret(): HTMLElement
{
	const caret = document.createElement('span');
	caret.className = 'note-editor-insert-caret';
	caret.setAttribute('data-testid', 'note-editor-insert-caret');
	caret.setAttribute('aria-hidden', 'true');

	return caret;
}

export function showInsertPlace(editor: Object, { from, to }: { from: number, to: number }): void
{
	dispatchMeta(editor, { from, to });
}

export function clearInsertPlace(editor: Object): void
{
	if (editor?.state && INSERT_PLACE_PLUGIN_KEY.getState(editor.state)?.find().length > 0)
	{
		dispatchMeta(editor, { clear: true });
	}
}

function dispatchMeta(editor: Object, meta: Object): void
{
	const view = editor?.view;
	if (!view?.state || view.isDestroyed || !INSERT_PLACE_PLUGIN_KEY.getState(view.state))
	{
		return;
	}

	view.dispatch(view.state.tr.setMeta(INSERT_PLACE_PLUGIN_KEY, meta).setMeta('addToHistory', false));
}
