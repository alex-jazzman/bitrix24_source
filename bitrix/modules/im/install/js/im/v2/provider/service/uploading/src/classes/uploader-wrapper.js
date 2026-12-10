import { ajax as Ajax, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import {
	Uploader,
	UploaderEvent,
	FileEvent,
	FilterType,
	FileOrigin,
	type UploaderFile,
	type UploaderFileOptions,
	FileStatus as UploaderFileStatus,
} from 'ui.uploader.core';

import { UploaderVideoCompressionFilter } from './video-compression-filter';

import { type UploaderWrapperFileOptions, type UploaderWrapperOptions } from './types/uploader-wrapper';

export class UploaderWrapper extends EventEmitter
{
	static EVENT_NAMESPACE = 'BX.Messenger.v2.Service.Uploading.UploaderWrapper';
	static CONTROLLER = 'disk.uf.integration.diskUploaderController';
	static Event = {
		onFileAddStart: 'onFileAddStart',
		onFileAdd: 'onFileAdd',
		onFileLoadComplete: 'onFileLoadComplete',
		onFileStateChange: 'onFileStateChange',
		onFileStatusChange: 'onFileStatusChange',
		onFileUploadStart: 'onFileUploadStart',
		onFileUploadProgress: 'onFileUploadProgress',
		onFileUploadComplete: 'onFileUploadComplete',
		onFileUploadError: 'onFileUploadError',
		onFileUploadCancel: 'onFileUploadCancel',
		onMaxFileCountExceeded: 'onMaxFileCountExceeded',
		onUploadComplete: 'onUploadComplete',
	};

	#id: string;
	#uploader: Uploader;
	#customData: { [key: string]: any } = {};
	#pendingCleanupTokens: Map<string, ?string> = new Map();

	constructor({ uploaderId, uploaderOptions, events, customData }: UploaderWrapperOptions)
	{
		super();
		this.setEventNamespace(UploaderWrapper.EVENT_NAMESPACE);
		this.subscribeFromOptions(events);

		this.#id = uploaderId;
		this.#uploader = new Uploader({
			controller: UploaderWrapper.CONTROLLER,
			multiple: true,
			imageResizeWidth: 1280,
			imageResizeHeight: 1280,
			imageResizeMode: 'contain',
			imageResizeMimeType: 'image/jpeg',
			imageResizeMimeTypeMode: 'force',
			imagePreviewHeight: 720,
			imagePreviewWidth: 720,
			treatOversizeImageAsFile: true,
			ignoreUnknownImageTypes: true,
			maxFileSize: null,
			imageResizeFilter: (file: UploaderFile) => {
				return !file.getCustomData('sendAsFile') && !file.isAnimated();
			},
			...uploaderOptions,
			events: {
				[UploaderEvent.FILE_ADD_START]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileAddStart, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_ADD]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileAdd, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_LOAD_COMPLETE]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileLoadComplete, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_STATE_CHANGE]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileStateChange, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_STATUS_CHANGE]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileStatusChange, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_UPLOAD_START]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileUploadStart, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_UPLOAD_PROGRESS]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileUploadProgress, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_UPLOAD_COMPLETE]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileUploadComplete, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.ERROR]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileUploadError, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.FILE_ERROR]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onFileUploadError, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.MAX_FILE_COUNT_EXCEEDED]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onMaxFileCountExceeded, { ...event.getData(), uploaderId });
				},
				[UploaderEvent.UPLOAD_COMPLETE]: (event: BaseEvent) => {
					this.emit(UploaderWrapper.Event.onUploadComplete, { ...event.getData(), uploaderId });
				},
			},
			filters: [
				{
					type: FilterType.PREPARATION,
					filter: UploaderVideoCompressionFilter,
				},
			],
		});

		if (Type.isPlainObject(customData))
		{
			this.#customData = customData;
		}
	}

	getId(): string
	{
		return this.#id;
	}

	setCustomData(key, value)
	{
		this.#customData[key] = value;
	}

	getCustomData(key: string): any
	{
		return this.#customData[key];
	}

	addFiles(filesOptions: Array<UploaderWrapperFileOptions>): Array<UploaderFile>
	{
		const filesEntries: Array<Array<File | Blob, UploaderFileOptions>> = filesOptions.map((fileOption) => {
			return Object.values(fileOption);
		});

		return this.#uploader.addFiles(filesEntries);
	}

	addDiskFiles(items: Array<{ id: string, name: string, customData?: { [key: string]: any } }>): Array<UploaderFile>
	{
		return items
			.map((item) => {
				return this.#uploader.addFile(item.id, {
					name: item.name,
					preload: true,
					customData: item.customData ?? {},
				});
			})
			.filter(Boolean);
	}

	removeFile(fileId: string)
	{
		this.#uploader.getFile(fileId)?.remove?.();
	}

	getFiles(): Array<UploaderFile>
	{
		return this.#uploader.getFiles();
	}

	getFilesIds(): Array<string>
	{
		return this.getFiles().map((file: UploaderFile) => {
			return file.getId();
		});
	}

	isAllPending(): boolean
	{
		return this.getFiles().every((currentFile: UploaderFile) => {
			return currentFile.getStatus() === UploaderFileStatus.PENDING;
		});
	}

	isAllLoadSettled(): boolean
	{
		return this.getFiles().every((currentFile: UploaderFile) => {
			const status = currentFile.getStatus();

			return status === UploaderFileStatus.PENDING
				|| status === UploaderFileStatus.COMPLETE
				|| status === UploaderFileStatus.LOAD_FAILED
				|| status === UploaderFileStatus.UPLOAD_FAILED;
		});
	}

	isAllCompleted(): boolean
	{
		return this.getFiles().every((currentFile: UploaderFile) => {
			return currentFile.getStatus() === UploaderFileStatus.COMPLETE;
		});
	}

	getServerFilesIds(): Array<string>
	{
		return this.getFiles().map((file: UploaderFile) => {
			return file.getServerFileId().toString().slice(1);
		});
	}

	getBinaryFiles(): Array<File>
	{
		return this.getFiles().map((file: UploaderFile) => {
			return file.getBinary();
		});
	}

	/**
	 * A parallel upload of the same holder can still land after the group has already failed, and
	 * only the response carries the proof needed to remove what it uploaded. The rollback therefore
	 * waits out this window before it collects the proofs, so a late arrival is removed too instead
	 * of being left on the server for the daily agent.
	 */
	static #CLEANUP_COLLECTION_WINDOW: number = 1000;

	async removeUploadedClientFiles(): Promise<void>
	{
		const removableFiles: Array<UploaderFile> = this.getFiles().filter((file: UploaderFile) => {
			return file.getOrigin() === FileOrigin.CLIENT && file.getServerFileId() !== null;
		});
		removableFiles.forEach((file: UploaderFile) => {
			const wireId = file.getServerFileId();
			const cleanupToken = file.getCustomData('cleanupToken');
			if (Type.isStringFilled(wireId))
			{
				const savedToken = this.#pendingCleanupTokens.get(wireId) ?? null;
				this.#pendingCleanupTokens.set(
					wireId,
					Type.isStringFilled(cleanupToken) ? cleanupToken : savedToken,
				);
			}
		});
		const releaseFile = (wireId: string): void => {
			this.#uploader.getFiles().find((file: UploaderFile) => file.getServerFileId() === wireId)
				?.remove({ removeFromServer: false });
		};
		[...this.#pendingCleanupTokens].forEach(([wireId, token]) => {
			if (Type.isStringFilled(token))
			{
				return;
			}

			// Without a cleanup token the server refuses to remove the file for a regular member,
			// so it is only released here and stays in the chat folder.
			releaseFile(wireId);
			this.#pendingCleanupTokens.delete(wireId);
		});

		const fileIds = [...this.#pendingCleanupTokens.keys()];
		if (fileIds.length === 0)
		{
			return;
		}

		const cleanupTokens: { [wireId: string]: string } = Object.fromEntries(this.#pendingCleanupTokens);
		const controllerOptions = this.#uploader.getServer().getControllerOptions();
		if (Type.isPlainObject(controllerOptions))
		{
			controllerOptions.cleanupTokens = cleanupTokens;
		}

		try
		{
			await new Promise((resolve) => {
				setTimeout(resolve, UploaderWrapper.#CLEANUP_COLLECTION_WINDOW);
			});
			const response = await Ajax.runAction('ui.fileuploader.remove', {
				data: {
					fileIds,
					controllerOptions: JSON.stringify(controllerOptions),
				},
				getParameters: {
					controller: this.#uploader.getServer().getController(),
				},
			});
			const successfulIds: Set<string> = new Set(
				(response?.data?.files ?? [])
					.filter((result) => result?.success === true)
					.map((result) => String(result.id)),
			);
			fileIds.forEach((fileId: string) => {
				if (successfulIds.has(fileId))
				{
					this.#pendingCleanupTokens.delete(fileId);
					releaseFile(fileId);
				}
			});
			if (fileIds.some((fileId: string) => !successfulIds.has(fileId)))
			{
				throw new Error('UploaderWrapper: server cleanup was not confirmed');
			}
		}
		finally
		{
			if (Type.isPlainObject(controllerOptions) && controllerOptions.cleanupTokens === cleanupTokens)
			{
				delete controllerOptions.cleanupTokens;
			}
		}
	}

	stopAndWaitForActiveUploads(): Promise<void>
	{
		const activeUploadSettlements: Array<Promise<void>> = this.getFiles()
			.filter((file: UploaderFile) => file.isPreparing() || file.isUploading())
			.map((file: UploaderFile) => {
				return new Promise((resolve) => {
					const settle = (): void => resolve();
					file.subscribeOnce(FileEvent.UPLOAD_COMPLETE, settle);
					file.subscribeOnce(FileEvent.UPLOAD_ERROR, settle);
				});
			});

		this.stop();
		this.getFiles().filter((file: UploaderFile) => file.isLoading()).forEach((file: UploaderFile) => file.abort());

		return Promise.all(activeUploadSettlements).then(() => {});
	}

	start()
	{
		this.#uploader.setAutoUpload(true);
		this.#uploader.start();
	}

	stop()
	{
		this.#uploader.stop();
	}

	// The files uploaded by this holder keep their copies in the chat folder unless the caller says
	// otherwise: by the time a holder is destroyed they are usually part of a message already.
	destroy(options: { removeFilesFromServer?: boolean } = {})
	{
		const { removeFilesFromServer = false } = options;

		this.#uploader.destroy({ removeFilesFromServer });
	}
}
