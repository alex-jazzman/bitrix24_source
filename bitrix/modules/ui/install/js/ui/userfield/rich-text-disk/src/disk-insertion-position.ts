import { type TextEditor } from 'ui.text-editor';
import { type CommandListenerPriority, type LexicalCommand } from 'ui.lexical.core';

type Selection = {
	anchor: { key: string },
	focus: { key: string },
	clone: () => Selection,
	isCollapsed: () => boolean,
};

export type DiskInsertionCore = {
	createCommand: (name: string) => LexicalCommand<void>,
	COMMAND_PRIORITY_HIGH: CommandListenerPriority,
	$getNodeByKey: (key: string) => unknown | null,
	$getRoot: () => { selectEnd: () => void },
	$getSelection: () => unknown,
	$isRangeSelection: (selection: unknown) => selection is Selection,
	$setSelection: (selection: Selection) => void,
};

export class DiskInsertionPosition
{
	#editor: TextEditor;
	#core: DiskInsertionCore;
	#positionCommand: LexicalCommand<void>;
	#lastSelection: Selection | null = null;
	#unregister: Array<() => void> = [];

	constructor(editor: TextEditor, core: DiskInsertionCore)
	{
		this.#editor = editor;
		this.#core = core;
		this.#positionCommand = core.createCommand('RICH_TEXT_DISK_FILE_POSITION');
		const unregisterUpdate = editor.registerUpdateListener(({ editorState }): void => {
			editorState.read((): void => {
				const selection = core.$getSelection();
				if (core.$isRangeSelection(selection))
				{
					this.#lastSelection = selection.isCollapsed() ? selection.clone() : null;
				}
			});
		});
		const unregisterCommand = editor.registerCommand(
			this.#positionCommand,
			(): boolean => {
				this.#restoreOrSelectEnd();

				return true;
			},
			core.COMMAND_PRIORITY_HIGH,
		);
		this.#unregister = [unregisterUpdate, unregisterCommand];
	}

	insert(callback: () => void): void
	{
		this.#editor.dispatchCommand(this.#positionCommand);
		callback();
	}

	#restoreOrSelectEnd(): void
	{
		const core = this.#core;
		const currentSelection = core.$getSelection();
		if (core.$isRangeSelection(currentSelection) && currentSelection.isCollapsed())
		{
			return;
		}

		const selection = this.#lastSelection;
		if (
			selection !== null
			&& core.$getNodeByKey(selection.anchor.key) !== null
			&& core.$getNodeByKey(selection.focus.key) !== null
		)
		{
			core.$setSelection(selection.clone());
		}
		else
		{
			core.$getRoot().selectEnd();
		}
	}

	destroy(): void
	{
		this.#unregister.forEach((unregister): void => unregister());
		this.#unregister = [];
		this.#lastSelection = null;
	}
}
