import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

import { BlockHandleView, createPointerQuery, isBlockHandleEnvironment } from './block-handle-view';

export { isBlockHandleEnvironment } from './block-handle-view';

export const blockHandlePluginKey = new PluginKey('note-block-handle');

// Set on the editor where a heading gets the handle: the menu of the handle copies its link, and the link
// button of the heading gives its place in the side field to the handle.
const BLOCK_HANDLE_ATTRIBUTE = 'data-block-handle';

// The handle view acts through its own transactions, so the one of the command is never dispatched.
// A dry run (`editor.can()`) only asks whether there is a block to act on.
function viewCommand(storage: Object, run: (view: BlockHandleView) => boolean): Function
{
	return () => ({ tr, dispatch }) => {
		const view = storage.view;
		if (!view)
		{
			return false;
		}

		if (!dispatch)
		{
			return view.getKeyboardBlock() !== null;
		}

		tr.setMeta('preventDispatch', true);

		return run(view);
	};
}

export const BlockHandle = Extension.create({
	name: 'noteBlockHandle',

	addOptions: () => ({ documentId: null }),

	addStorage: () => ({ view: null }),

	addCommands()
	{
		return {
			focusBlockHandle: viewCommand(this.storage, (view) => view.focusBlockHandle()),
			moveBlockUp: viewCommand(this.storage, (view) => view.moveBlock('up')),
			moveBlockDown: viewCommand(this.storage, (view) => view.moveBlock('down')),
		};
	},

	addProseMirrorPlugins()
	{
		const editor = this.editor;
		const documentId = this.options.documentId;
		const storage = this.storage;
		const pointerQuery = createPointerQuery();
		let handleView = null;

		return [
			new Plugin({
				key: blockHandlePluginKey,
				view: (view) => {
					handleView = new BlockHandleView({ view, editor, documentId, pointerQuery });
					storage.view = handleView;

					return handleView;
				},
				props: {
					attributes: () => (
						isBlockHandleEnvironment(editor, { pointer: true, pointerQuery })
							? { [BLOCK_HANDLE_ATTRIBUTE]: 'true' }
							: {}
					),
					handleDrop: (_view, event, _slice, moved) => handleView?.handleDrop(event, moved) ?? false,
					// The pointer is followed by the view itself, over the whole column (see BlockHandleView).
					handleDOMEvents: {
						keydown: () => {
							handleView?.onKeyDown();

							return false;
						},
					},
				},
			}),
		];
	},
});
