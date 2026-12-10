import { BitrixVue } from 'ui.vue3';
import { Dom, Event, Extension, Loc, Reflection, Runtime, Type } from 'main.core';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { Menu } from 'ui.system.menu';
import { VueUploaderAdapter } from 'ui.uploader.vue';
import {
	FileStatus, UploaderEvent, getFilesFromDataTransfer, hasDataTransferOnlyFiles, isFilePasted, type Uploader,
} from 'ui.uploader.core';
import { TileWidgetComponent } from 'ui.uploader.tile-widget';
import { Center } from 'ui.notification';
import { type TextEditor } from 'ui.text-editor';
import { type CommandListenerPriority, type LexicalCommand, type PasteCommandType } from 'ui.lexical.core';

import { DiskFileController } from './disk-file-controller';
import { DiskImagePaste } from './disk-image-paste';
import { DiskInsertionPosition, type DiskInsertionCore } from './disk-insertion-position';
import {
	RichTextBlockingReason, type RichTextBlockingReasonValue, type UploadStateToken,
} from '../../rich-text/src/disk-upload-state';
import { DiskSelection } from './disk-selection';
import { DiskProofTransport } from './disk-proof-transport';

type FileCommands = {
	ADD_FILE_COMMAND: unknown,
	INSERT_FILE_COMMAND: unknown,
	GET_INSERTED_FILES_COMMAND: unknown,
	REMOVE_FILE_COMMAND: unknown,
};

type PasteCore = DiskInsertionCore & {
	PASTE_COMMAND: LexicalCommand<PasteCommandType>,
	UNDO_COMMAND: LexicalCommand<void>,
	REDO_COMMAND: LexicalCommand<void>,
	COMMAND_PRIORITY_NORMAL: CommandListenerPriority,
	HISTORY_PUSH_TAG: string,
	HISTORY_MERGE_TAG: string,
};

type DiskUploadOptions = {
	editor: TextEditor,
	container: HTMLElement,
	label: string,
	dropLabel: string,
	selectionErrorLabel: string,
	uploader: { controller: string, controllerOptions: { signedScope: string } },
	selection: { action: string, signedScope: string },
	proofFields: { scope: string, proofs: string },
	fieldIdentity: { ufId: number, valueIndex: number },
	savedFiles: Record<string, unknown>[],
	maxFileCount: number,
	commands: FileCommands,
	stateToken: UploadStateToken,
	onFileNodesChanged: () => void,
};

type PendingPaste = {
	files: File[] | null,
	retryFiles: File[] | null,
	uploads: Array<{ getServerFileId?: () => string | number | null, getStatus?: () => string }>,
	baseline: string,
	canceled: boolean,
	completedUndone: boolean,
	interveningEdit: boolean,
	loading: boolean,
};

type CompletedPaste = {
	fileIds: string[],
	visibleIds: string[],
	undoneIds: string[],
	undoneText: string | null,
};

let nextAttachmentMenuId = 0;

export class DiskUploadSurface
{
	#controller: DiskFileController;
	#imagePaste!: DiskImagePaste;
	#adapter: VueUploaderAdapter;
	#app: ReturnType<typeof BitrixVue.createApp>;
	#container!: HTMLElement;
	#stateToken: UploadStateToken;
	#uploader: Uploader;
	#stateEvents: string[];
	#selection: DiskSelection;
	#proofTransport: DiskProofTransport;
	#attachButton!: HTMLButtonElement;
	#toolbar!: HTMLElement;
	#browseElement!: HTMLElement;
	#dropOverlay!: HTMLElement;
	#dragInside = false;
	#dragVersion = 0;
	#menu: Menu | null = null;
	#menuId: string;
	#menuLoading = false;
	#menuErrorLabel: string;
	#selectionPending = false;
	#cloudPendingCount = 0;
	#cloudConfirmQueue: Promise<void> = Promise.resolve();
	#selectionConfirmedIds: Set<string> = new Set();
	#editor: TextEditor;
	#editorContainer: HTMLElement;
	#unregisterPaste!: () => void;
	#undoCommand!: LexicalCommand<void>;
	#redoCommand!: LexicalCommand<void>;
	#pendingPastes: PendingPaste[] = [];
	#completedPastes: CompletedPaste[] = [];
	#historyAction: 'undo' | 'redo' | null = null;
	#branchEditPending = false;
	#insertedFileSignature = '';
	#onFileNodesChanged: () => void;
	#onEditorChange = (): void => {
		this.#pendingPastes = this.#pendingPastes.filter((paste): boolean => {
			if (!paste.canceled || this.#matchesPasteBaseline(paste))
			{
				return true;
			}

			this.#controller.discardDetachedFiles(this.#getPasteFileIds(paste));

			return false;
		});
		const insertedFileNodeIds = this.#controller.getInsertedFileNodeIds();
		this.#reconcileCompletedPastes(new Set(insertedFileNodeIds ?? []));
		const signature = insertedFileNodeIds?.sort().join(',');
		const filesChanged = signature !== undefined && signature !== this.#insertedFileSignature;
		if (filesChanged)
		{
			this.#insertedFileSignature = signature;
		}
		this.#controller.reconcileFiles();
		this.syncProofs();
		if (filesChanged)
		{
			this.#onFileNodesChanged();
		}
	};

	#onPaste = (event: PasteCommandType): boolean => {
		const data = event instanceof ClipboardEvent ? event.clipboardData
			: (event instanceof InputEvent && event.inputType === 'insertFromPaste' ? event.dataTransfer : null);
		if (!data || data.types.includes('application/x-lexical-editor'))
		{
			return false;
		}

		if (this.#imagePaste.handle(data))
		{
			event.preventDefault();
			const prior = this.#pendingPastes.at(-1);
			if (prior && !prior.canceled)
			{
				prior.interveningEdit = true;
			}

			return true;
		}

		if (!isFilePasted(data))
		{
			return false;
		}

		event.preventDefault();
		const paste: PendingPaste = {
			files: null,
			retryFiles: null,
			uploads: [],
			baseline: this.#editor.getText(),
			canceled: false,
			completedUndone: false,
			interveningEdit: false,
			loading: true,
		};
		this.#pendingPastes.push(paste);
		this.#updateState();
		void getFilesFromDataTransfer(data).then((files): void => {
			paste.files = files;
			paste.loading = false;
			if (!paste.canceled && this.#pendingPastes.includes(paste))
			{
				this.#startPaste(paste);
			}
			this.#updateState();
		}).catch((): void => {
			paste.loading = false;
			this.#pendingPastes = this.#pendingPastes.filter((entry): boolean => entry !== paste);
			this.#updateState();
		});

		return true;
	};

	#onKeyDown = (event: KeyboardEvent): void => {
		const key = event.key.toLowerCase();
		const redo = (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey && !event.metaKey);
		if ((!event.metaKey && !event.ctrlKey) || event.altKey || (key !== 'z' && !redo))
		{
			return;
		}
		this.#historyAction = redo ? 'redo' : 'undo';

		const paste = this.#pendingPastes.at(-1);
		if (!paste || ((paste.interveningEdit || paste.canceled) && !this.#matchesPasteBaseline(paste)))
		{
			return;
		}

		if (redo && paste.canceled)
		{
			paste.canceled = false;
			const restored = paste.completedUndone;
			if (restored)
			{
				this.#editor.dispatchCommand(this.#redoCommand);
				paste.completedUndone = false;
			}

			if (!paste.loading)
			{
				this.#startPaste(paste, paste.retryFiles ?? paste.files, restored);
			}
		}
		else if (!redo && !paste.canceled && this.#isPastePending(paste))
		{
			this.#cancelPaste(paste);
		}
		else
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		this.#updateState();
	};

	#onBeforeInput = (event: InputEvent): void => {
		if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo')
		{
			return;
		}
		this.#historyAction = null;
		this.#branchEditPending = true;
		const paste = this.#pendingPastes.at(-1);
		if (paste && !paste.canceled)
		{
			paste.interveningEdit = true;
		}
	};

	#onDragEnter = (event: DragEvent): void => {
		const dataTransfer = event.dataTransfer;
		if (!dataTransfer?.types.includes('Files'))
		{
			return;
		}

		this.#dragInside = true;
		const version = ++this.#dragVersion;
		void hasDataTransferOnlyFiles(dataTransfer, false).then((onlyFiles): void => {
			if (onlyFiles && this.#dragInside && version === this.#dragVersion)
			{
				Dom.addClass(this.#dropOverlay, 'ui-field-rich-text__drop-overlay--active');
			}
		});
	};

	#onDragLeave = (event: DragEvent): void => {
		const bounds = this.#editorContainer.getBoundingClientRect();
		if (event.clientX > bounds.left && event.clientX < bounds.right
			&& event.clientY > bounds.top && event.clientY < bounds.bottom)
		{
			return;
		}

		this.#hideDropOverlay();
	};

	#onDragEnd = (): void => {
		this.#hideDropOverlay();
	};

	#onDragKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' && Dom.hasClass(this.#dropOverlay, 'ui-field-rich-text__drop-overlay--active'))
		{
			event.preventDefault();
			event.stopImmediatePropagation();
			this.#hideDropOverlay();
		}
	};

	#hideDropOverlay(): void
	{
		this.#dragInside = false;
		this.#dragVersion++;
		Dom.removeClass(this.#dropOverlay, 'ui-field-rich-text__drop-overlay--active');
	}

	#cancelPaste(paste: PendingPaste): void
	{
		const activePaste = paste;
		activePaste.canceled = true;
		activePaste.retryFiles = [];
		const completed: PendingPaste['uploads'] = [];
		activePaste.uploads.forEach((file, index): void => {
			if (file.getStatus?.() === FileStatus.COMPLETE)
			{
				completed.push(file);
			}
			else
			{
				if (activePaste.files?.[index])
				{
					activePaste.retryFiles?.push(activePaste.files[index]);
				}
				this.#uploader.removeFile(file as Parameters<Uploader['removeFile']>[0], { removeFromServer: true });
			}
		});
		activePaste.uploads = completed;
		if (completed.length > 0)
		{
			activePaste.completedUndone = true;
			this.#editor.dispatchCommand(this.#undoCommand);
		}
	}

	#onAttachClick = (): void => {
		void this.#showAttachMenu().catch((): void => {
			Center.notify({ content: this.#menuErrorLabel });
		});
	};

	#onUnconfirmedFileComplete = (event: {
		getData: () => { file?: ReturnType<Uploader['getFiles']>[number] } | null,
	}): void => {
		const file = event.getData()?.file;
		const info = file?.toJSON();
		const proof = Type.isPlainObject(info?.customData) ? info.customData.uploadProof : null;
		if (!file || Type.isStringFilled(proof) || this.#controller.isPastedImage(file))
		{
			return;
		}

		const id = info?.serverFileId;
		if (
			(Type.isStringFilled(id) || Type.isNumber(id))
			&& (this.#controller.isSavedFileId(id) || this.#selectionConfirmedIds.has(String(id)))
		)
		{
			return;
		}

		this.#uploader.removeFile(file, { removeFromServer: false });
		if (!Type.isStringFilled(id) || !/^n[1-9]\d*$/.test(id))
		{
			Center.notify({ content: this.#menuErrorLabel });

			return;
		}

		this.#cloudPendingCount++;
		this.#updateState();
		this.#cloudConfirmQueue = this.#cloudConfirmQueue.then(async (): Promise<void> => {
			try
			{
				await this.#selection.confirmObjectIds([Number(id.slice(1))]);
			}
			finally
			{
				this.#cloudPendingCount--;
				this.#updateState();
			}
		});
	};

	async #showAttachMenu(): Promise<void>
	{
		if (this.#menuLoading)
		{
			return;
		}

		if (this.#menu !== null)
		{
			this.#menu.show(this.#attachButton);

			return;
		}

		this.#menuLoading = true;
		const extension = await Runtime.loadExtension('disk.uploader.user-field-widget').finally((): void => {
			this.#menuLoading = false;
		});
		const { openCloudFileDialog } = extension as unknown as {
			openCloudFileDialog: (options: Record<string, unknown>) => void,
		};
		if (!this.#attachButton.isConnected)
		{
			return;
		}

		const items: Array<Record<string, unknown>> = [
			{
				title: Loc.getMessage('DISK_UF_WIDGET_UPLOAD_FILES') ?? '',
				icon: Outline.DOWNLOAD,
				onClick: (): void => {
					this.#menu?.close();
					this.#browseElement.click();
				},
			},
			{
				title: Loc.getMessage('DISK_UF_WIDGET_MY_DRIVE') ?? '',
				icon: Outline.UPLOAD,
				onClick: (): void => {
					this.#menu?.close();
					void this.#selection.open();
				},
			},
		];
		const importHandlers = Extension.getSettings('disk.uploader.user-field-widget').get(
			'importHandlers',
			{},
		) as Record<string, { name: string }>;
		if (Type.isPlainObject(importHandlers) && Object.keys(importHandlers).length > 0)
		{
			items.push({
				title: Loc.getMessage('DISK_UF_WIDGET_EXTERNAL_DRIVES') ?? '',
				subMenu: {
					items: Object.entries(importHandlers).map(([serviceId, service]) => ({
						title: service.name,
						onClick: (): void => {
							this.#menu?.close();
							openCloudFileDialog({
								dialogId: this.#menuId,
								uploader: this.#uploader,
								serviceId,
							});
						},
					})),
				},
			});
		}

		this.#menu = new Menu({
			id: this.#menuId,
			minWidth: 250,
			items,
			closeOnItemClick: false,
		} as unknown as ConstructorParameters<typeof Menu>[0]);
		this.#menu.show(this.#attachButton);
	}

	constructor(options: DiskUploadOptions)
	{
		this.#editor = options.editor;
		this.#menuId = `crm-rich-text-attach-${++nextAttachmentMenuId}`;
		this.#menuErrorLabel = options.selectionErrorLabel;
		this.#editorContainer = options.container;
		this.#stateToken = options.stateToken;
		this.#onFileNodesChanged = options.onFileNodesChanged;
		const core = Reflection.getClass('BX.UI.Lexical.Core') as PasteCore | null;
		if (!core?.createCommand || !core.$getSelection || !core.PASTE_COMMAND
			|| !core.UNDO_COMMAND || !core.REDO_COMMAND)
		{
			throw new Error('Lexical core is unavailable for rich-text Disk files.');
		}

		if (options.uploader.controllerOptions.signedScope !== options.selection.signedScope)
		{
			throw new Error('Rich-text Disk upload and selection scopes differ.');
		}

		const tiles = this.#mountAttachmentControls(options);
		this.#proofTransport = new DiskProofTransport(
			this.#container,
			options.fieldIdentity.ufId,
			options.fieldIdentity.valueIndex,
			options.selection.signedScope,
			options.proofFields,
		);

		this.#controller = new DiskFileController({
			config: options.uploader,
			maxFileCount: options.maxFileCount,
			editor: options.editor as unknown as ConstructorParameters<typeof DiskFileController>[0]['editor'],
			position: new DiskInsertionPosition(options.editor, core),
			commands: {
				addFile: options.commands.ADD_FILE_COMMAND,
				insertFile: options.commands.INSERT_FILE_COMMAND,
				getInsertedFiles: options.commands.GET_INSERTED_FILES_COMMAND,
			},
			historyTags: { push: core.HISTORY_PUSH_TAG, merge: core.HISTORY_MERGE_TAG },
			onUploadConfirmed: (serverFileId, proof): void => {
				this.#proofTransport.addUpload(serverFileId, proof);
				this.syncProofs();
			},
		});
		this.#selection = this.#createSelection(options);
		Event.bind(this.#attachButton, 'click', this.#onAttachClick);
		this.#uploader = this.#controller.getUploader() as unknown as Uploader;
		this.#uploader.assignDropzone(this.#editorContainer);
		Event.bind(this.#editorContainer, 'dragenter', this.#onDragEnter);
		Event.bind(this.#editorContainer, 'dragleave', this.#onDragLeave);
		Event.bind(window, 'drop', this.#onDragEnd);
		Event.bind(window, 'dragend', this.#onDragEnd);
		Event.bind(window, 'keydown', this.#onDragKeyDown, true);
		this.#adapter = new VueUploaderAdapter(this.#uploader);
		this.#stateEvents = [
			UploaderEvent.FILE_ADD,
			UploaderEvent.FILE_REMOVE,
			UploaderEvent.FILE_STATUS_CHANGE,
			UploaderEvent.FILE_ERROR,
			UploaderEvent.FILE_COMPLETE,
		];
		this.#stateEvents.forEach((eventName): void => {
			this.#uploader.subscribe(eventName, this.#updateState);
		});
		this.#adapter.subscribe('Item:onRemove', (event): void => {
			const id = event.getData().item?.serverFileId;
			if (Type.isStringFilled(id) || Type.isNumber(id))
			{
				options.editor.dispatchCommand(options.commands.REMOVE_FILE_COMMAND as LexicalCommand<{
					serverFileId: string | number,
					skipHistoryStack: boolean,
				}>, {
					serverFileId: id,
					skipHistoryStack: false,
				});
			}
		});
		this.#app = BitrixVue.createApp(TileWidgetComponent, {
			uploaderAdapter: this.#adapter,
			widgetOptions: {
				removeFromServer: false,
				enableDropzone: false,
				hideDropArea: true,
				insertIntoText: false,
			},
		});
		this.#app.mount(tiles);
		this.#controller.assignBrowse(this.#browseElement);
		this.#controller.hydrateSavedFiles(options.savedFiles);
		this.#uploader.subscribe(UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedFileComplete);
		this.#imagePaste = this.#createImagePaste();
		this.#insertedFileSignature = this.#controller.getInsertedFileNodeIds()?.sort().join(',') ?? '';
		this.#bindEditorEvents(core);
	}

	#createImagePaste(): DiskImagePaste
	{
		return new DiskImagePaste({
			editor: this.#editor,
			controller: this.#controller,
			uploader: this.#uploader,
			onStateChange: this.#updateState,
			onContentChange: this.#onEditorChange,
			onFailure: (): void => {
				Center.notify({ content: Loc.getMessage('TILE_UPLOADER_ERROR_ANNOUNCE') ?? '' });
			},
		});
	}

	#mountAttachmentControls(options: DiskUploadOptions): HTMLElement
	{
		this.#container = document.createElement('span');
		this.#container.className = 'ui-field-rich-text__files';
		if (options.container.parentElement)
		{
			Dom.addClass(options.container.parentElement, 'ui-field-rich-text-item--with-files');
		}
		options.container.after(this.#container);
		Dom.addClass(this.#editorContainer, 'ui-field-rich-text__editor--drop-target');
		this.#dropOverlay = document.createElement('div');
		this.#dropOverlay.className = 'ui-field-rich-text__drop-overlay';
		this.#dropOverlay.setAttribute('role', 'status');
		const dropContent = document.createElement('div');
		dropContent.className = 'ui-field-rich-text__drop-overlay-content';
		const dropIcon = new Icon({ icon: Outline.ATTACH, size: 69 }).render();
		Dom.addClass(dropIcon, 'ui-field-rich-text__drop-overlay-icon');
		const dropLabel = document.createElement('span');
		dropLabel.className = 'ui-field-rich-text__drop-overlay-label';
		dropLabel.textContent = options.dropLabel;
		dropContent.append(dropIcon, dropLabel);
		this.#dropOverlay.append(dropContent);
		this.#editorContainer.append(this.#dropOverlay);

		this.#toolbar = document.createElement('span');
		this.#toolbar.className = 'ui-field-rich-text__file-toolbar';
		options.editor.getFooterContainer().append(this.#toolbar);
		this.#attachButton = document.createElement('button');
		this.#attachButton.type = 'button';
		this.#attachButton.className = 'ui-field-rich-text__attach-button';
		this.#attachButton.title = options.label;
		this.#attachButton.setAttribute('aria-label', options.label);
		this.#attachButton.append(new Icon({ icon: Outline.ATTACH, size: 24 }).render());
		this.#toolbar.append(this.#attachButton);
		this.#browseElement = document.createElement('span');
		this.#browseElement.hidden = true;
		this.#container.append(this.#browseElement);

		const tiles = document.createElement('span');
		tiles.className = 'ui-field-rich-text__tiles';
		this.#container.append(tiles);

		return tiles;
	}

	#bindEditorEvents(core: PasteCore): void
	{
		this.#undoCommand = core.UNDO_COMMAND;
		this.#redoCommand = core.REDO_COMMAND;
		this.#unregisterPaste = this.#editor.registerCommand(
			core.PASTE_COMMAND,
			this.#onPaste,
			core.COMMAND_PRIORITY_NORMAL,
		);
		Event.bind(this.#editorContainer, 'keydown', this.#onKeyDown, true);
		Event.bind(this.#editorContainer, 'beforeinput', this.#onBeforeInput, true);
		this.#editor.subscribe('onChange', this.#onEditorChange);
		this.#updateState();
		this.syncProofs();
	}

	#startPaste(paste: PendingPaste, files: File[] | null = paste.files, resumeHistory = false): void
	{
		if (!files || files.length === 0)
		{
			this.#pendingPastes = this.#pendingPastes.filter((entry): boolean => entry !== paste);

			return;
		}

		const activePaste = paste;
		activePaste.loading = true;
		try
		{
			activePaste.uploads.push(...this.#controller.addFiles(files, true, resumeHistory));
		}
		finally
		{
			activePaste.loading = false;
		}

		if (activePaste.uploads.length === 0)
		{
			this.#pendingPastes = this.#pendingPastes.filter((entry): boolean => entry !== paste);
		}
		this.#updateState();
	}

	#isPastePending(paste: PendingPaste): boolean
	{
		const pending = new Set([
			FileStatus.INIT, FileStatus.ADDED, FileStatus.PENDING,
			FileStatus.PREPARING, FileStatus.LOADING, FileStatus.UPLOADING,
		]);

		return paste.loading || paste.uploads.some((file): boolean => {
			const status = file.getStatus?.();

			return status !== undefined && pending.has(status);
		});
	}

	#matchesPasteBaseline(paste: PendingPaste): boolean
	{
		let text = this.#editor.getText();
		for (const file of paste.uploads)
		{
			const id = file.getServerFileId?.();
			if (Type.isStringFilled(id) && /^n[1-9]\d*$/.test(id))
			{
				text = text.replaceAll(`[DISK FILE ID=${id}]`, '');
			}
		}

		return text === paste.baseline
			|| (paste.baseline === '' && /^\s*(?:\[p]\s*\[\/p])?\s*$/.test(text));
	}

	#getPasteFileIds(paste: PendingPaste): string[]
	{
		const ids: string[] = [];
		for (const file of paste.uploads)
		{
			const id = file.getServerFileId?.();
			if (Type.isStringFilled(id))
			{
				ids.push(id);
			}
		}

		return ids;
	}

	#reconcileCompletedPastes(insertedIds: Set<string>): void
	{
		const action = this.#historyAction;
		let currentText: string | null = null;
		const getCurrentText = (): string => {
			currentText ??= this.#editor.getText();

			return currentText;
		};
		const retained: CompletedPaste[] = [];
		for (const paste of this.#completedPastes)
		{
			const visibleIds = paste.fileIds.filter((id): boolean => insertedIds.has(id));
			const newlyUndone = action === 'undo'
				? paste.visibleIds.filter((id): boolean => !insertedIds.has(id))
				: [];
			const undoneIds = [...new Set([
				...paste.undoneIds.filter((id): boolean => !insertedIds.has(id)),
				...newlyUndone,
			])];
			if (newlyUndone.length > 0)
			{
				retained.push({ ...paste, visibleIds, undoneIds, undoneText: getCurrentText() });
			}
			else if (
				action === null
				&& undoneIds.length > 0
				&& (this.#branchEditPending || getCurrentText() !== paste.undoneText)
			)
			{
				this.#controller.discardDetachedFiles(undoneIds);
				const remainingIds = paste.fileIds.filter((id): boolean => !undoneIds.includes(id));
				if (remainingIds.length > 0)
				{
					retained.push({ fileIds: remainingIds, visibleIds, undoneIds: [], undoneText: null });
				}
			}
			else
			{
				retained.push({
					...paste,
					visibleIds,
					undoneIds,
					undoneText: undoneIds.length === 0 ? null : paste.undoneText,
				});
			}
		}
		this.#completedPastes = retained;
		this.#historyAction = null;
		this.#branchEditPending = false;
	}

	#createSelection(options: DiskUploadOptions): DiskSelection
	{
		return new DiskSelection({
			...options.selection,
			onPending: (pending): void => {
				this.#selectionPending = pending;
				this.#updateState();
			},
			onError: (): void => {
				Center.notify({ content: options.selectionErrorLabel });
			},
			remainingSlots: (): number => this.#controller.getRemainingSlots(),
			onConfirmed: ({ files, proof }): void => {
				let inserted = false;
				files.forEach((file): void => {
					this.#selectionConfirmedIds.add(file.serverFileId);
					inserted = this.#controller.insertConfirmedFile(file) || inserted;
				});
				if (inserted)
				{
					this.#proofTransport.addSelection(files.map((file): string => file.serverFileId), proof);
					this.syncProofs();
				}
			},
		});
	}

	syncProofs(): void
	{
		this.#proofTransport.sync(this.#controller.getInsertedFileIds());
	}

	#updateState = (): void => {
		const files = this.#uploader.getFiles();
		if (files.length > 0)
		{
			Dom.addClass(this.#container, 'ui-field-rich-text__files--filled');
		}
		else
		{
			Dom.removeClass(this.#container, 'ui-field-rich-text__files--filled');
		}
		const statuses = files.map((file): string => file.getStatus());
		const reasons: RichTextBlockingReasonValue[] = [];
		if (this.#selectionPending || this.#cloudPendingCount > 0 || this.#imagePaste?.isPending())
		{
			reasons.push(RichTextBlockingReason.WAITING_INSERTION);
		}

		if (statuses.includes(FileStatus.LOADING)
			|| this.#pendingPastes.some((paste): boolean => paste.loading && !paste.canceled))
		{
			reasons.push(RichTextBlockingReason.LOADING);
		}

		const preparing = new Set([FileStatus.INIT, FileStatus.ADDED, FileStatus.PENDING, FileStatus.PREPARING]);
		if (statuses.some((status): boolean => preparing.has(status)))
		{
			reasons.push(RichTextBlockingReason.PREPARING);
		}

		if (statuses.includes(FileStatus.UPLOADING))
		{
			reasons.push(RichTextBlockingReason.UPLOADING);
		}

		if (statuses.includes(FileStatus.LOAD_FAILED) || statuses.includes(FileStatus.UPLOAD_FAILED))
		{
			reasons.push(RichTextBlockingReason.ERROR);
		}

		this.#stateToken.update(reasons);
		this.#pendingPastes = this.#pendingPastes.filter((paste): boolean => {
			if (paste.canceled || this.#isPastePending(paste))
			{
				return true;
			}

			const fileIds = this.#getPasteFileIds(paste);
			if (fileIds.length > 0)
			{
				const insertedIds = new Set(this.#controller.getInsertedFileNodeIds() ?? []);
				this.#completedPastes.push({
					fileIds,
					visibleIds: fileIds.filter((id): boolean => insertedIds.has(id)),
					undoneIds: [],
					undoneText: null,
				});
			}

			return false;
		});
	};

	destroy(): void
	{
		this.#imagePaste.destroy();
		this.#hideDropOverlay();
		Event.unbind(this.#editorContainer, 'dragenter', this.#onDragEnter);
		Event.unbind(this.#editorContainer, 'dragleave', this.#onDragLeave);
		Event.unbind(window, 'drop', this.#onDragEnd);
		Event.unbind(window, 'dragend', this.#onDragEnd);
		Event.unbind(window, 'keydown', this.#onDragKeyDown, true);
		this.#unregisterPaste();
		Event.unbind(this.#editorContainer, 'keydown', this.#onKeyDown, true);
		Event.unbind(this.#editorContainer, 'beforeinput', this.#onBeforeInput, true);
		this.#pendingPastes = [];
		this.#completedPastes = [];
		Event.unbind(this.#attachButton, 'click', this.#onAttachClick);
		this.#menu?.destroy();
		this.#menu = null;
		this.#selection.destroy();
		this.#uploader.unsubscribe(UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedFileComplete);
		this.#proofTransport.destroy();
		this.#stateEvents.forEach((eventName): void => {
			this.#uploader.unsubscribe(eventName, this.#updateState);
		});
		this.#app.unmount();
		this.#controller.destroy();
		this.#toolbar.remove();
		this.#dropOverlay.remove();
		Dom.removeClass(this.#editorContainer, 'ui-field-rich-text__editor--drop-target');
		this.#container.remove();
		if (this.#editorContainer.parentElement)
		{
			Dom.removeClass(this.#editorContainer.parentElement, 'ui-field-rich-text-item--with-files');
		}
	}
}
