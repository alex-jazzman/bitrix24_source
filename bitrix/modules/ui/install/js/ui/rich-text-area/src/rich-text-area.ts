import { Type, Runtime } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import {
	$addUpdateTag,
	COMMAND_PRIORITY_LOW,
	COMMAND_PRIORITY_NORMAL,
	HISTORY_MERGE_TAG,
	PASTE_COMMAND,
	type PasteCommandType,
	type CommandListener,
} from 'ui.lexical.core';
import { objectKlassEquals } from 'ui.lexical.utils';
import { Plugins, TextEditor, Commands, type TextEditorOptions } from 'ui.text-editor';
import { VueUploaderAdapter } from 'ui.uploader.vue';

import {
	FileEvent,
	getFilesFromDataTransfer,
	isFilePasted,
	Uploader,
	UploaderFile,
	type UploaderOptions,
	type UploaderFileInfo,
} from 'ui.uploader.core';

const { DRAG_END_COMMAND, DRAG_START_COMMAND } = Commands;

import type { TileWidgetItem } from 'ui.uploader.tile-widget';
import type { RichTextAreaOptions } from './rich-text-area-options';

type InsertedFileNode = InstanceType<typeof Plugins.File.FileNode>
	| InstanceType<typeof Plugins.File.FileImageNode>
	| InstanceType<typeof Plugins.File.FileVideoNode>;

export class RichTextArea extends EventEmitter
{
	#textEditor: TextEditor | null = null;
	#uploaderAdapter: VueUploaderAdapter | null = null;
	#allowDropFiles: boolean = true;
	#syncHighlightsDebounced = Runtime.debounce(this.#syncHighlights, 500);
	#lastInserted: Set<string | number> = new Set();
	#destroyed: boolean = false;

	constructor(richTextAreaOptions: RichTextAreaOptions)
	{
		super();
		this.setEventNamespace('BX.UI.RichTextArea');

		const options: RichTextAreaOptions = Type.isPlainObject(richTextAreaOptions)
			? richTextAreaOptions
			: {} as RichTextAreaOptions;

		this.subscribeFromOptions(options.widgetOptions.events as { [eventName: string]: Function });

		this.#createTextEditor(options.editorOptions, options.editorInstance);
		this.#createUploaderAdapter(options.uploaderOptions, options.uploaderInstance, options.files);

		const fileInfos = this.#uploaderAdapter!.getUploader().getFiles().map((file: UploaderFile) => {
			return file.toJSON();
		});

		this.getEditor().dispatchCommand(Plugins.File.ADD_FILES_COMMAND, fileInfos);

		this.#registerCommands();
	}

	#createTextEditor(editorOptions: TextEditorOptions | undefined, editorInstance: TextEditor | undefined): TextEditor
	{
		if (editorInstance)
		{
			this.#textEditor = editorInstance;
		}
		else
		{
			const options: TextEditorOptions = Type.isPlainObject(editorOptions) ? { ...editorOptions } : {};
			this.#textEditor = new TextEditor(options);
		}

		this.#textEditor.subscribe('onChange', this.#handleEditorChange);

		return this.#textEditor;
	}

	#handleEditorChange = (event: BaseEvent<{ isInitialChange: boolean, tags: Set<string> }>): void => {
		const { tags, isInitialChange } = event.getData()!;
		if (tags.has('historic'))
		{
			// Undo/Redo case uses setEditorState that's why we need a new update circle
			this.getEditor().update(() => {
				this.#syncHighlights();
			});
		}
		else if (isInitialChange)
		{
			this.#syncHighlights(true);
		}
		else
		{
			this.#syncHighlightsDebounced();
		}
	};

	#createUploaderAdapter(
		uploaderOptions: UploaderOptions | undefined,
		uploader: Uploader | undefined,
		files: UploaderFileInfo[] | undefined,
	): void
	{
		if (uploader instanceof Uploader)
		{
			this.#uploaderAdapter = new VueUploaderAdapter(uploader);
		}
		else
		{
			const options: UploaderOptions = Type.isPlainObject(uploaderOptions) ? uploaderOptions : {};
			const defaultOptions: UploaderOptions = {
				imagePreviewHeight: 1200, // double size (see DiskUploaderController)
				imagePreviewWidth: 1200,
				imagePreviewQuality: 0.85,
				treatOversizeImageAsFile: true,
				ignoreUnknownImageTypes: true,
				multiple: true,
			};

			this.#uploaderAdapter = new VueUploaderAdapter({
				...defaultOptions,
				...options,
			});
		}

		this.#uploaderAdapter.subscribe('Item:onAdd', this.#handleItemAdd);
		this.#uploaderAdapter.subscribe('Item:onComplete', this.#handleItemComplete);
		this.#uploaderAdapter.subscribe('Item:onRemove', this.#handleItemRemove);

		this.#uploaderAdapter.getUploader().addFiles(files);
	}

	#handleItemAdd = (event: BaseEvent<{ item: TileWidgetItem }>): void => {
		const item: TileWidgetItem = event.getData()!.item;
		const fileCount = this.getFileCount();

		this.emit('Item:onAdd', { item, fileCount });
	};

	#handleItemComplete = (event: BaseEvent<{ item: TileWidgetItem }>): void => {
		const item: TileWidgetItem = event.getData()!.item;
		const fileCount = this.getFileCount();

		this.getEditor().dispatchCommand(Plugins.File.ADD_FILE_COMMAND, item);

		this.emit('Item:onComplete', { item, fileCount });
	};

	#handleItemRemove = (event: BaseEvent<{ item: TileWidgetItem }>): void => {
		const item: TileWidgetItem = event.getData()!.item;

		this.removeFile(event.getData()!.item.serverFileId);
		const fileCount = this.getFileCount();

		this.emit('Item:onRemove', { item, fileCount });
	};

	getUploaderAdapter(): VueUploaderAdapter
	{
		return this.#uploaderAdapter!;
	}

	getUploader(): Uploader
	{
		return this.#uploaderAdapter!.getUploader();
	}

	getFileCount(): number
	{
		return this.getUploader().getFiles().length;
	}

	getEditor(): TextEditor
	{
		return this.#textEditor!;
	}

	isFilePluginEnabled(): boolean
	{
		const filePlugin: InstanceType<typeof Plugins.File.FilePlugin> | null = this.getEditor().getPlugin('File');

		return filePlugin?.isEnabled() === true;
	}

	canDropFiles(): boolean
	{
		return this.#allowDropFiles;
	}

	insertFile(fileInfo: TileWidgetItem | UploaderFileInfo): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.getEditor().dispatchCommand(Plugins.File.INSERT_FILE_COMMAND, {
			serverFileId: fileInfo.serverFileId as string | number,
			width: 600, // half size of imagePreviewWidth
			height: 600, // half size of imagePreviewHeight
			info: fileInfo,
		});
	}

	removeFile(serverFileId: string | number | null): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.getEditor().dispatchCommand(
			Plugins.File.REMOVE_FILE_COMMAND,
			{
				serverFileId: serverFileId as string | number,
				skipHistoryStack: true,
			},
		);

		this.#syncHighlights(); // onChange doesn't emit due to history-merge
	}

	#registerCommands(): void
	{
		this.getEditor().registerCommand(
			PASTE_COMMAND,
			(clipboardEvent: PasteCommandType) => {
				if (!objectKlassEquals(clipboardEvent, ClipboardEvent))
				{
					return false;
				}

				const clipboardData: DataTransfer | null = clipboardEvent.clipboardData;
				if (!clipboardData || !isFilePasted(clipboardData))
				{
					return false;
				}

				clipboardEvent.preventDefault();

				getFilesFromDataTransfer(clipboardData)
					.then((files: File[]): void => {
						if (this.#destroyed)
						{
							return;
						}

						if (files.length > 0)
						{
							this.emit('onBeforeFilePaste');
						}

						files.forEach((file: File): void => {
							this.getUploader().addFile(file, {
								events: {
									[FileEvent.LOAD_ERROR]: () => {},
									[FileEvent.UPLOAD_ERROR]: () => {},
									[FileEvent.UPLOAD_COMPLETE]: (event: BaseEvent): void => {
										if (this.#destroyed)
										{
											return;
										}

										const uploaderFile: UploaderFile = event.getTarget();

										this.emit('onFilePaste', { file: uploaderFile });
										this.insertFile(uploaderFile.toJSON());
									},
								},
							});
						});
					})
					.catch((): void => {
						console.error('RichTextArea: clipboard pasting error.');
					})
				;

				return true;
			},
			COMMAND_PRIORITY_NORMAL,
		);

		this.getEditor().registerCommand(
			DRAG_START_COMMAND,
			(() => {
				this.#allowDropFiles = false;
			}) as unknown as CommandListener<void>,
			COMMAND_PRIORITY_LOW,
		);

		this.getEditor().registerCommand(
			DRAG_END_COMMAND,
			(() => {
				this.#allowDropFiles = true;
			}) as unknown as CommandListener<void>,
			COMMAND_PRIORITY_LOW,
		);
	}

	#syncHighlights(initialSync: boolean = false): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.getEditor().dispatchCommand(Plugins.File.GET_INSERTED_FILES_COMMAND, (nodes: InsertedFileNode[]) => {
			const inserted: Set<number | string> = new Set();
			for (const node of nodes)
			{
				const { serverFileId } = node.getInfo();
				if (Type.isStringFilled(serverFileId) || Type.isNumber(serverFileId))
				{
					inserted.add(serverFileId);
				}
			}

			const isInsertedChanged: boolean = this.#isInsertedChanged(inserted);
			this.#lastInserted = new Set(inserted);

			let hasInsertedItems = false;
			this.getUploader().getFiles().forEach((file: UploaderFile) => {
				if (inserted.has(file.getServerFileId() as string | number))
				{
					hasInsertedItems = true;
					file.setCustomData('tileSelected', true);
					inserted.delete(file.getServerFileId() as string | number);
				}
				else
				{
					file.setCustomData('tileSelected', false);
				}
			});

			// Redo/Undo history can have files that were removed from uploader
			const staleNodes = nodes.filter((node) => inserted.has(node.getInfo().serverFileId as string | number));
			if (staleNodes.length > 0)
			{
				$addUpdateTag(HISTORY_MERGE_TAG);
				for (const node of staleNodes)
				{
					node.remove();
				}
			}

			if (!initialSync && isInsertedChanged)
			{
				this.emit('Item:onInsertChange', { hasInsertedItems });
			}
		});
	}

	#isInsertedChanged(inserted: Set<string | number>): boolean
	{
		if (this.#lastInserted.size !== inserted.size)
		{
			return true;
		}

		for (const serverFileId of this.#lastInserted)
		{
			if (!inserted.has(serverFileId))
			{
				return true;
			}
		}

		return false;
	}

	isDestroyed(): boolean
	{
		return this.#destroyed;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;

		// Uploader.destroy() emits Item:onRemove for every file, the editor must not be touched by then.
		this.#uploaderAdapter!.unsubscribe('Item:onAdd', this.#handleItemAdd);
		this.#uploaderAdapter!.unsubscribe('Item:onComplete', this.#handleItemComplete);
		this.#uploaderAdapter!.unsubscribe('Item:onRemove', this.#handleItemRemove);

		// An editor passed from outside may be destroyed already: its prototype is null then.
		const isEditorAlive: boolean = Type.isFunction(this.#textEditor!.destroy);
		if (isEditorAlive)
		{
			this.#textEditor!.unsubscribe('onChange', this.#handleEditorChange);
		}

		this.#uploaderAdapter!.destroy();

		if (isEditorAlive)
		{
			this.#textEditor!.destroy();
		}

		this.#textEditor = null;
		this.#uploaderAdapter = null;

		this.unsubscribeAll();
	}
}
