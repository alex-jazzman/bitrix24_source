import { Type } from 'main.core';
import { FileStatus, Uploader, UploaderEvent, type UploaderFileInfo, type UploaderOptions } from 'ui.uploader.core';
import { normalizeDiskFileInfo } from '../../rich-text/src/disk-file-info';

type FileInfo = Record<string, unknown> & { serverFileId?: string | number | null };
type ImageUploadComplete = (info: UploaderFileInfo) => void;
export type DiskUploaderFile = {
	toJSON: () => FileInfo,
	getServerFileId?: () => string | number | null,
	getStatus?: () => string,
	getClientPreview?: () => Blob | null,
	getClientPreviewUrl?: () => string | null,
	getClientPreviewWidth?: () => number | null,
	getClientPreviewHeight?: () => number | null,
	revokeClientPreviewUrl?: () => void,
};
type DiskUploaderEvent = {
	getData: () => { file?: DiskUploaderFile, files?: DiskUploaderFile[] } | null,
	preventDefault?: () => void,
};
type DiskUploader = {
	subscribe: (name: string, handler: (event: DiskUploaderEvent) => void) => void,
	unsubscribe: (name: string, handler: (event: DiskUploaderEvent) => void) => void,
	addFiles: (files: ArrayLike<unknown>) => DiskUploaderFile[],
	getFiles: () => Array<{ getServerFileId?: () => string | number | null }>,
	removeFile: (file: DiskUploaderFile, options: { removeFromServer: boolean }) => void,
	assignBrowse: (element: HTMLElement) => void,
	destroy: (options: { removeFilesFromServer: boolean }) => void,
};
type DiskEditor = {
	dispatchCommand: (command: unknown, payload: unknown) => unknown,
	update: (callback: () => void, options: { tag: string }) => void,
};
type InsertionPosition = { insert: (callback: () => void) => void, destroy: () => void };

type DiskFileControllerOptions = {
	config: { controller: string, controllerOptions: { signedScope: string } },
	maxFileCount: number,
	editor: DiskEditor,
	position: InsertionPosition,
	commands: { addFile: unknown, insertFile: unknown, getInsertedFiles: unknown },
	historyTags: { push: string, merge: string },
	onUploadConfirmed?: (serverFileId: string, proof: string) => void,
	fileCompleteEvent?: string,
	beforeFilesAddEvent?: string,
	createUploader?: (options: UploaderOptions) => DiskUploader,
};

export class DiskFileController
{
	#uploader: DiskUploader;
	#editor: DiskEditor;
	#position: InsertionPosition;
	#commands: DiskFileControllerOptions['commands'];
	#historyTags: DiskFileControllerOptions['historyTags'];
	#fileCompleteEvent: string;
	#beforeFilesAddEvent: string;
	#maxFileCount: number;
	#onUploadConfirmed: DiskFileControllerOptions['onUploadConfirmed'];
	#inserted: Set<string> = new Set();
	#savedIds: Set<string> = new Set();
	#detachedFiles: Map<string, FileInfo> = new Map();
	#clientPreviewOwners: Map<string, DiskUploaderFile> = new Map();
	#pasteBatches: WeakMap<DiskUploaderFile, { inserted: boolean }> = new WeakMap();
	#imagePastes = new WeakMap<DiskUploaderFile, ImageUploadComplete>();
	#reservedPasteSlots = 0;
	#reconciling = false;
	#destroyed = false;
	#hydrating = false;
	#hydrated = false;

	constructor(options: DiskFileControllerOptions)
	{
		const { controller, controllerOptions } = options.config;
		if (
			!Type.isStringFilled(controller)
			|| !Type.isStringFilled(controllerOptions?.signedScope)
		)
		{
			throw new TypeError('Disk uploader requires a signed controller context.');
		}

		this.#editor = options.editor;
		this.#position = options.position;
		this.#commands = options.commands;
		this.#historyTags = options.historyTags;
		this.#fileCompleteEvent = options.fileCompleteEvent ?? UploaderEvent.FILE_COMPLETE;
		this.#beforeFilesAddEvent = options.beforeFilesAddEvent ?? UploaderEvent.BEFORE_FILES_ADD;
		this.#maxFileCount = options.maxFileCount;
		this.#onUploadConfirmed = options.onUploadConfirmed;
		const createUploader = options.createUploader ?? ((uploaderOptions: UploaderOptions): DiskUploader => {
			return new Uploader(uploaderOptions) as unknown as DiskUploader;
		});
		this.#uploader = createUploader({
			controller,
			controllerOptions,
			files: [],
			multiple: true,
			maxFileCount: options.maxFileCount,
			assignServerFile: false,
			imagePreviewHeight: 1200,
			imagePreviewWidth: 1200,
			imagePreviewQuality: 0.85,
			treatOversizeImageAsFile: true,
			ignoreUnknownImageTypes: true,
		});
		this.#uploader.subscribe(this.#fileCompleteEvent, this.#onFileComplete);
		this.#uploader.subscribe(this.#beforeFilesAddEvent, this.#onBeforeFilesAdd);
		this.#uploader.subscribe(UploaderEvent.FILE_REMOVE, this.#onFileRemove);
	}

	getUploader(): DiskUploader
	{
		return this.#uploader;
	}

	isSavedFileId(id: string | number): boolean
	{
		return this.#savedIds.has(String(id));
	}

	assignBrowse(element: HTMLElement): void
	{
		if (!this.#destroyed)
		{
			this.#uploader.assignBrowse(element);
		}
	}

	hydrateSavedFiles(files: unknown[]): void
	{
		if (this.#destroyed || this.#hydrated)
		{
			return;
		}

		this.#hydrated = true;
		for (const source of files)
		{
			const file = source as { serverFileId?: string | number | null, toJSON?: () => FileInfo };
			const id = file.serverFileId ?? file.toJSON?.().serverFileId;
			if (Type.isStringFilled(id) || Type.isNumber(id))
			{
				this.#savedIds.add(String(id));
			}
		}
		this.#hydrating = true;
		try
		{
			this.#uploader.addFiles(files);
		}
		finally
		{
			this.#hydrating = false;
		}
	}

	addFiles(files: ArrayLike<unknown>, pasteBatch = false, resumePasteHistory = false): DiskUploaderFile[]
	{
		if (this.#destroyed)
		{
			return [];
		}

		const added = this.#uploader.addFiles(files);
		if (pasteBatch)
		{
			const batch = { inserted: resumePasteHistory };
			added.forEach((file): void => {
				this.#pasteBatches.set(file, batch);
			});
		}

		return added;
	}

	getRemainingSlots(): number
	{
		const occupancy = this.#getOccupancy();

		return occupancy === null ? 0 : Math.max(0, this.#maxFileCount - occupancy);
	}

	reservePasteSlots(count: number): boolean
	{
		if (this.#destroyed || count > this.getRemainingSlots())
		{
			return false;
		}

		this.#reservedPasteSlots += count;

		return true;
	}

	releasePasteSlot(): void
	{
		this.#reservedPasteSlots--;
	}

	addPastedImage(file: File, complete: ImageUploadComplete): DiskUploaderFile | null
	{
		this.releasePasteSlot();
		const [upload] = this.addFiles([file]);
		if (upload)
		{
			this.#imagePastes.set(upload, complete);
		}

		return upload ?? null;
	}

	isPastedImage(file: DiskUploaderFile): boolean
	{
		return this.#imagePastes.has(file);
	}

	insertConfirmedFile(info: FileInfo): boolean
	{
		const id = info?.serverFileId;
		if (
			this.#destroyed
			|| !Type.isStringFilled(id)
			|| !/^n[1-9]\d*$/.test(id)
			|| this.getRemainingSlots() < 1
		)
		{
			return false;
		}

		if (!this.#uploader.getFiles().some((file): boolean => file.getServerFileId?.() === id))
		{
			this.#savedIds.add(id);
			this.#hydrating = true;
			try
			{
				this.#uploader.addFiles([info]);
			}
			finally
			{
				this.#hydrating = false;
			}
		}

		const editorInfo = normalizeDiskFileInfo(info);
		this.#editor.dispatchCommand(this.#commands.addFile, editorInfo);
		this.#position.insert((): void => {
			this.#editor.dispatchCommand(this.#commands.insertFile, { serverFileId: id, info: editorInfo });
		});

		return true;
	}

	reconcileFiles(): void
	{
		if (this.#destroyed || this.#reconciling)
		{
			return;
		}

		const insertedIds = this.#getInsertedIds();
		if (insertedIds === null)
		{
			return;
		}

		this.#reconciling = true;
		try
		{
			for (const id of insertedIds)
			{
				const info = this.#detachedFiles.get(id);
				if (info && !this.#hasUploaderFile(id))
				{
					this.#editor.dispatchCommand(this.#commands.addFile, info);
					this.#savedIds.add(id);
					this.#hydrating = true;
					try
					{
						this.#uploader.addFiles([this.#getUploaderInfo(id, info)]);
					}
					finally
					{
						this.#hydrating = false;
					}

					if (this.#hasUploaderFile(id))
					{
						this.#detachedFiles.delete(id);
					}
				}
			}

			this.#detachUnusedFiles(insertedIds);
		}
		finally
		{
			this.#reconciling = false;
		}
	}

	#detachUnusedFiles(insertedIds: Set<string>): void
	{
		for (const file of this.#uploader.getFiles() as DiskUploaderFile[])
		{
			if (this.#imagePastes.has(file) && file.getStatus?.() !== FileStatus.COMPLETE)
			{
				continue;
			}

			const id = file.getServerFileId?.();
			if ((Type.isStringFilled(id) || Type.isNumber(id)) && !insertedIds.has(String(id)))
			{
				this.#uploader.removeFile(file, { removeFromServer: false });
			}
		}
	}

	getInsertedFileIds(): Set<string> | null
	{
		return this.#getInsertedIds();
	}

	discardDetachedFiles(ids: string[]): void
	{
		for (const id of ids)
		{
			this.#clientPreviewOwners.get(id)?.revokeClientPreviewUrl?.();
			this.#clientPreviewOwners.delete(id);
			this.#detachedFiles.delete(id);
		}
	}

	getInsertedFileNodeIds(): string[] | null
	{
		let ids: string[] | null = null;
		this.#editor.dispatchCommand(this.#commands.getInsertedFiles, (nodes: Array<{ getInfo: () => FileInfo }>): void => {
			ids = [];
			for (const node of nodes)
			{
				const id = node.getInfo()?.serverFileId;
				if (Type.isStringFilled(id) || Type.isNumber(id))
				{
					ids.push(String(id));
				}
			}
		});

		return ids;
	}

	#hasUploaderFile(id: string): boolean
	{
		return this.#uploader.getFiles().some((file): boolean => String(file.getServerFileId?.()) === id);
	}

	#getInsertedIds(): Set<string> | null
	{
		const ids = this.getInsertedFileNodeIds();

		return ids === null ? null : new Set(ids);
	}

	#onFileRemove = (event: DiskUploaderEvent): void => {
		const file = event.getData()?.file;
		const id = file?.getServerFileId?.();
		if (!this.#destroyed && file && (Type.isStringFilled(id) || Type.isNumber(id)))
		{
			const key = String(id);
			const owner = this.#clientPreviewOwners.get(key);
			if (Type.isStringFilled(file.getClientPreviewUrl?.()) && !owner)
			{
				this.#clientPreviewOwners.set(key, file);
			}
			else if (owner && owner !== file)
			{
				file.revokeClientPreviewUrl?.();
			}

			this.#detachedFiles.set(key, this.#clientPreviewOwners.get(key)?.toJSON() ?? file.toJSON());
		}
		else
		{
			file?.revokeClientPreviewUrl?.();
		}
	};

	#getUploaderInfo(id: string, info: FileInfo): FileInfo
	{
		const owner = this.#clientPreviewOwners.get(id);
		const preview = owner?.getClientPreview?.();
		if (!Type.isBlob(preview))
		{
			return info;
		}

		return {
			...info,
			clientPreview: preview,
			clientPreviewWidth: owner?.getClientPreviewWidth?.() ?? info.clientPreviewWidth,
			clientPreviewHeight: owner?.getClientPreviewHeight?.() ?? info.clientPreviewHeight,
		};
	}

	#onBeforeFilesAdd = (event: DiskUploaderEvent): void => {
		const batch = event.getData()?.files;
		if (this.#hydrating)
		{
			return;
		}

		if (this.#destroyed || !Array.isArray(batch))
		{
			event.preventDefault?.();

			return;
		}

		const occupancy = this.#getOccupancy();
		if (occupancy === null || occupancy + batch.length > this.#maxFileCount)
		{
			event.preventDefault?.();
		}
	};

	#getOccupancy(): number | null
	{
		let insertedCount = 0;
		let counted = false;
		const insertedIds = new Set<string>();
		this.#editor.dispatchCommand(this.#commands.getInsertedFiles, (nodes: Array<{ getInfo: () => FileInfo }>): void => {
			counted = true;
			insertedCount = nodes.length;
			for (const node of nodes)
			{
				const id = node.getInfo()?.serverFileId;
				if (Type.isStringFilled(id) || Type.isNumber(id))
				{
					insertedIds.add(String(id));
				}
			}
		});
		if (!counted)
		{
			return null;
		}

		const pendingCount = this.#uploader.getFiles().filter((file): boolean => {
			const id = file.getServerFileId?.();

			return id === null || id === undefined || !insertedIds.has(String(id));
		}).length;

		return insertedCount + pendingCount + this.#reservedPasteSlots;
	}

	#onFileComplete = (event: DiskUploaderEvent): void => {
		if (this.#destroyed || this.#hydrating)
		{
			return;
		}

		const file = event.getData()?.file;
		const info = file?.toJSON();
		const id = info?.serverFileId;
		if (
			!file
			|| !info
			|| !this.#uploader.getFiles().includes(file)
			|| !Type.isStringFilled(id)
			|| !/^n[1-9]\d*$/.test(id)
			|| this.#savedIds.has(id)
			|| this.#inserted.has(id)
		)
		{
			return;
		}

		const customData = info?.customData;
		const proof = Type.isPlainObject(customData) ? customData.uploadProof : null;
		if (!Type.isStringFilled(proof))
		{
			return;
		}

		this.#inserted.add(id);
		this.#onUploadConfirmed?.(id, proof);
		const editorInfo = normalizeDiskFileInfo(info);

		const completeImage = this.#imagePastes.get(file);
		if (completeImage)
		{
			completeImage(editorInfo as UploaderFileInfo);

			return;
		}

		const insert = (): void => {
			this.#editor.dispatchCommand(this.#commands.addFile, editorInfo);
			this.#position.insert((): void => {
				this.#editor.dispatchCommand(this.#commands.insertFile, { serverFileId: id, info: editorInfo });
			});
		};
		const batch = this.#pasteBatches.get(file);
		if (batch)
		{
			this.#editor.update(insert, { tag: batch.inserted ? this.#historyTags.merge : this.#historyTags.push });
			batch.inserted = true;
		}
		else
		{
			insert();
		}
	};

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#uploader.unsubscribe(this.#fileCompleteEvent, this.#onFileComplete);
		this.#uploader.unsubscribe(this.#beforeFilesAddEvent, this.#onBeforeFilesAdd);
		this.#uploader.unsubscribe(UploaderEvent.FILE_REMOVE, this.#onFileRemove);
		this.#position.destroy();
		for (const file of this.#uploader.getFiles() as DiskUploaderFile[])
		{
			file.revokeClientPreviewUrl?.();
		}
		this.#uploader.destroy({ removeFilesFromServer: false });
		for (const file of this.#clientPreviewOwners.values())
		{
			file.revokeClientPreviewUrl?.();
		}
		this.#inserted.clear();
		this.#savedIds.clear();
		this.#detachedFiles.clear();
		this.#clientPreviewOwners.clear();
	}
}
