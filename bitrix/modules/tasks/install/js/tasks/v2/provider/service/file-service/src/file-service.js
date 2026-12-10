import { Runtime, Type, Loc, Text, Event } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { FileStatus, type UploaderFileInfo } from 'ui.uploader.core';
import { VueUploaderAdapter } from 'ui.uploader.vue';
import { VueRefValue } from 'ui.vue3';
import { Notifier } from 'ui.notification-manager';
import type { Store } from 'ui.vue3.vuex';

import { Core } from 'tasks.v2.core';
import { Model, Endpoint } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { taskService } from 'tasks.v2.provider.service.task-service';

import { mapDtoToModel } from './mappers';
import { processCheckListFileIds } from './util';
import type { FileId, FileDto } from './types';

export type BrowseParams = {
	bindElement: HTMLElement,
	onShowCallback?: Function,
	onHideCallback?: Function,
	compact: boolean,
};

export const EntityTypes = Object.freeze({
	Task: 'task',
	CheckListItem: 'checkListItem',
	Result: 'result',
});

export type EntityType = $Values<typeof EntityTypes>;

export class FileService extends EventEmitter
{
	#entityId: number | string;
	#entityType: EntityType;
	#loadedIds: Set<FileId> = new Set();
	#objectsIds: { [id: FileId]: number } = {};
	#promises: Promise[] = [];
	#adapter: VueUploaderAdapter | null = null;
	#fileBrowserClosed: boolean = false;
	#filesToAttach: UploaderFileInfo[] = [];
	#filesToDetach: UploaderFileInfo[] = [];
	#isDetachedErrorMode: boolean = false;
	#browseElement: HTMLElement;
	#saveAttachedFilesDebounced: Function;
	#saveDetachedFilesDebounced: Function;
	#isDraftActive: boolean = false;
	#isSynchronizing: boolean = false;

	constructor(entityId: number | string, entityType: EntityType = EntityTypes.Task)
	{
		super();

		this.setEventNamespace('Tasks.V2.Provider.Service.FileService');
		this.setEntityId(entityId, entityType);
		this.initAdapter(entityId, entityType);
		this.#bindEvents();

		this.#saveAttachedFilesDebounced = Runtime.debounce(this.#saveAttachedFiles, 3000, this);
		this.#saveDetachedFilesDebounced = Runtime.debounce(this.#saveDetachedFiles, 3000, this);
	}

	initAdapter(entityId: number | string, entityType: EntityType): void
	{
		this.#adapter = new VueUploaderAdapter({
			id: getKey(entityId, entityType),
			controller: Core.getParams().features.disk ? 'disk.uf.integration.diskUploaderController' : null,
			imagePreviewHeight: 1200,
			imagePreviewWidth: 1200,
			imagePreviewQuality: 0.85,
			ignoreUnknownImageTypes: true,
			treatOversizeImageAsFile: true,
			multiple: true,
			maxFileSize: null,
		});

		this.#adapter.subscribeFromOptions({
			'Item:onAdd': (event: BaseEvent) => {
				const { item: file } = event.getData();

				this.#addLoadedIds([file.serverFileId]);

				this.emit('onFileAdd');
			},
			'Item:onComplete': (event: BaseEvent) => {
				const { item: file } = event.getData();

				this.#addLoadedObjectsIds([file]);

				const fileIds = new Set(this.#entityFileIds);
				if (!this.#getIdsByObjectId(file.customData.objectId).some((id: FileId) => fileIds.has(id)))
				{
					this.#attachFiles([...fileIds, file.serverFileId], file);
					this.emit('onFileAttach', file);
				}

				this.emit('onFileComplete', file);
			},
			'Item:onError': (event: BaseEvent) => {
				const { item: file, error } = event.getData();

				this.emit('onFileError', { file, error });
			},
			'Item:onRemove': (event: BaseEvent) => {
				const { item: file } = event.getData();

				const idsToRemove = new Set(this.#getIdsByObjectId(file.customData.objectId));
				this.#removeLoadedObjectsIds(idsToRemove);

				if (this.#isSynchronizing)
				{
					return;
				}

				this.#detachFiles(this.#getEntityFileIds(idsToRemove), file);

				this.emit('onFileRemove', { file });
			},
		});
	}

	#bindEvents(): void
	{
		if (this.#entityType === EntityTypes.Task)
		{
			Event.bind(window, 'beforeunload', this.handleSave);
		}
	}

	#unbindEvents(): void
	{
		if (this.#entityType === EntityTypes.Task)
		{
			Event.unbind(window, 'beforeunload', this.handleSave);
		}
	}

	handleSave = async (): Promise<void> => {
		await this.#saveAttachedFiles();
		await this.#saveDetachedFiles();
	};

	setEntityId(entityId: number | string, entityType: EntityType = EntityTypes.Task): void
	{
		this.#entityId = entityId;
		this.#entityType = entityType;
	}

	getEntityId(): string
	{
		return this.#entityId;
	}

	getAdapter(): VueUploaderAdapter
	{
		return this.#adapter;
	}

	getFiles(): VueRefValue<UploaderFileInfo>
	{
		return this.#adapter.getReactiveItems();
	}

	getFileItems(): UploaderFileInfo[]
	{
		return this.#adapter.getItems();
	}

	isUploading(): boolean
	{
		return this.getFileItems().some(({ status }) => [
			FileStatus.LOADING,
			FileStatus.PENDING,
			FileStatus.PREPARING,
			FileStatus.UPLOADING,
		].includes(status));
	}

	hasUploadingError(): boolean
	{
		return this.#getFailedFileItems().length > 0;
	}

	removeFailedFiles(): void
	{
		const uploader = this.#adapter.getUploader();

		this.#getFailedFileItems().forEach(({ id }) => uploader.removeFile(id));
	}

	#getFailedFileItems(): UploaderFileInfo[]
	{
		return this.getFileItems().filter(({ status }) => [
			FileStatus.UPLOAD_FAILED,
			FileStatus.LOAD_FAILED,
		].includes(status));
	}

	browse(params: BrowseParams): void
	{
		Runtime.loadExtension('disk.uploader.user-field-widget')
			.then(({ UserFieldMenu }) => {
				const menu = new UserFieldMenu({
					dialogId: 'task-card',
					uploader: this.#adapter.getUploader(),
					compact: params.compact || false,
					menuOptions: {
						minWidth: 220,
						animation: 'fading',
						closeByEsc: true,
						bindOptions: {
							forceBindPosition: true,
						},
						events: {
							onPopupClose: () => {
								params.onHideCallback?.();
							},
							onPopupShow: () => {
								params.onShowCallback?.();
							},
						},
					},
				});

				menu.show(params.bindElement);
			})
			.catch((error) => console.error(error))
		;
	}

	browseFiles(): void
	{
		if (!this.#browseElement)
		{
			this.#browseElement = document.createElement('div');
			this.#adapter.getUploader().assignBrowse(this.#browseElement);
		}

		this.#browseElement.click();
	}

	browseMyDrive(): void
	{
		Runtime.loadExtension('disk.uploader.user-field-widget')
			.then(({ openDiskFileDialog }) => {
				openDiskFileDialog({
					dialogId: 'task-card',
					uploader: this.#adapter.getUploader(),
				});
			})
			.catch((error) => console.error(error))
		;
	}

	setFileBrowserClosed(value: boolean): void
	{
		this.#fileBrowserClosed = value;
	}

	isFileBrowserClosed(): boolean
	{
		return this.#fileBrowserClosed;
	}

	resetFileBrowserClosedState(): void
	{
		this.#fileBrowserClosed = false;
	}

	destroy(removeFilesFromServer: boolean = true): void
	{
		this.#adapter.unsubscribeAll('Item:onAdd');
		this.#adapter.unsubscribeAll('Item:onComplete');
		this.#adapter.unsubscribeAll('Item:onRemove');
		this.#adapter.getUploader().destroy({ removeFilesFromServer });

		this.#unbindEvents();
	}

	async list(ids: FileId[]): Promise<UploaderFileInfo[]>
	{
		if (!Type.isArrayFilled(ids))
		{
			return [];
		}

		const unloadedIds = ids.filter((id) => !this.#loadedIds.has(id));
		if (unloadedIds.length === 0)
		{
			await Promise.all(this.#promises);

			return this.getFileItems();
		}

		const promise = new Resolvable();
		this.#promises.push(promise);
		this.#addLoadedIds(unloadedIds);

		FileService.#enqueueListObjects(this, unloadedIds, promise);

		await promise;
		await Promise.all(this.#promises);

		return this.getFileItems();
	}

	static #listObjectsBatch: { service: FileService, ids: FileId[], promise: Object }[] = [];
	static #listObjectsScheduled: boolean = false;

	static #enqueueListObjects(service: FileService, ids: FileId[], promise: Object): void
	{
		FileService.#listObjectsBatch.push({ service, ids, promise });

		if (!FileService.#listObjectsScheduled)
		{
			FileService.#listObjectsScheduled = true;
			queueMicrotask(() => {
				void FileService.#flushListObjects();
			});
		}
	}

	static async #flushListObjects(): Promise<void>
	{
		const batch = FileService.#listObjectsBatch;
		FileService.#listObjectsBatch = [];
		FileService.#listObjectsScheduled = false;

		const ids = [...new Set(batch.flatMap((entry) => entry.ids))];

		try
		{
			const data = await apiClient.post(Endpoint.FileListObjects, { ids });

			batch.forEach((entry) => {
				const entryIds = new Set(entry.ids);
				try
				{
					entry.service.#handleLoadedFiles(data.filter((fileDto: FileDto) => entryIds.has(fileDto.id)));
				}
				catch (error)
				{
					entry.service.#removeLoadedIds(entry.ids);
					console.error(Endpoint.FileListObjects, error);
				}
				finally
				{
					entry.promise.resolve();
				}
			});
		}
		catch (error)
		{
			batch.forEach((entry) => {
				entry.service.#removeLoadedIds(entry.ids);
				entry.promise.resolve();
			});

			console.error(Endpoint.FileListObjects, error);
		}
	}

	remove(idsToRemove: FileId[], { synchronize = false }: { synchronize?: boolean } = {}): void
	{
		const retainedIds = new Set(synchronize
			? this.#entityFileIds.map((file) => file?.id ?? file)
			: []);

		[...this.getFileItems()].forEach((file: UploaderFileInfo) => {
			const fileIds = new Set([file.serverFileId, ...this.#getIdsByObjectId(file.customData.objectId)]);
			if (
				![...fileIds].some((id: FileId) => idsToRemove.includes(id))
				|| [...fileIds].some((id: FileId) => retainedIds.has(id))
			)
			{
				return;
			}

			const isAttached = [...fileIds].some((id: FileId) => Type.isNumber(id) && id > 0);
			this.#isSynchronizing = synchronize;
			try
			{
				this.#adapter.getUploader().removeFile(file.id, { removeFromServer: !synchronize || !isAttached });
			}
			finally
			{
				this.#isSynchronizing = false;
			}
		});
	}

	loadFilesFromData(data: FileDto[]): void
	{
		const ids = data.map((fileDto: FileDto) => fileDto.id);

		this.#addLoadedIds(ids);

		this.#handleLoadedFiles(data);
	}

	hasPendingRequests(): boolean
	{
		return this.#filesToAttach.length > 0 || this.#filesToDetach.length > 0;
	}

	beginDraft(): void
	{
		if (
			this.#entityType !== EntityTypes.Task
			|| idUtils.isTemplate(this.#entityId)
			|| this.isDraftActive()
		)
		{
			return;
		}

		this.#isDraftActive = true;
	}

	isDraftActive(): boolean
	{
		return this.#isDraftActive;
	}

	async commitDraft(): Promise<void>
	{
		if (!this.isDraftActive())
		{
			return;
		}

		await this.#saveAttachedFilesDebounced();
		await this.#saveDetachedFilesDebounced();

		this.#endDraft();
	}

	#handleLoadedFiles(data: FileDto[]): void
	{
		const files = data.map((fileDto: FileDto) => mapDtoToModel(fileDto));

		const objectsIds = new Set(Object.values(this.#objectsIds));
		const newFiles = files.filter(({ customData }) => !objectsIds.has(customData.objectId));
		this.#adapter.getUploader().addFiles(newFiles);
		this.#addLoadedObjectsIds(files);
	}

	#addLoadedIds(ids: FileId[]): void
	{
		ids.forEach((id: FileId): void => this.#loadedIds.add(id));
	}

	#addLoadedObjectsIds(files: UploaderFileInfo[]): void
	{
		files.forEach((file: UploaderFileInfo) => {
			this.#objectsIds[file.serverFileId] = file.customData.objectId;
		});
	}

	#removeLoadedObjectsIds(ids: FileId[]): void
	{
		ids.forEach((id: FileId) => {
			delete this.#objectsIds[id];
		});

		this.#removeLoadedIds(ids);
	}

	#removeLoadedIds(ids: FileId[]): void
	{
		ids.forEach((id: FileId): void => this.#loadedIds.delete(id));
	}

	#getIdsByObjectId(objectIdToFind: number): FileId[]
	{
		return Object.entries(this.#objectsIds)
			.filter(([, objectId]): boolean => objectId === objectIdToFind)
			.map(([id]): FileId => (this.#isObjectId(id) ? id : Number(id)))
		;
	}

	#attachFiles(fileIds: FileId[], attachedFile: UploaderFileInfo): void
	{
		switch (this.#entityType)
		{
			case EntityTypes.Task:
			{
				const id = this.#entityId;

				void taskService.updateStoreTask(id, { fileIds });

				if (this.#isDetachedErrorMode)
				{
					this.#emitFileAttachComplete(attachedFile, true);

					return;
				}

				if (idUtils.isReal(id) && this.#isObjectId(attachedFile.serverFileId))
				{
					this.#filesToAttach.push(attachedFile);

					if (!this.isDraftActive())
					{
						this.#saveAttachedFilesDebounced();
					}

					// The link is confirmed by the attach request, not by the queueing.
					break;
				}

				this.#emitFileAttachComplete(attachedFile, true);

				break;
			}

			case EntityTypes.CheckListItem:
			{
				this.#processCheckListFileIds(fileIds);

				this.#emitFileAttachComplete(attachedFile, true);

				break;
			}

			case EntityTypes.Result:
			{
				void this.$store.dispatch(`${Model.Results}/update`, {
					id: this.#entityId,
					fields: { fileIds },
				});

				this.#emitFileAttachComplete(attachedFile, true);

				break;
			}

			default:
				break;
		}
	}

	#emitFileAttachComplete(file: UploaderFileInfo, isSuccess: boolean): void
	{
		this.emit('onFileAttachComplete', { file, isSuccess });
	}

	#detachFiles(fileIds: FileId[], detachedFile: UploaderFileInfo): void
	{
		switch (this.#entityType)
		{
			case EntityTypes.Task:
			{
				const id = this.#entityId;

				taskService.updateStoreTask(id, { fileIds });

				if (idUtils.isReal(id))
				{
					this.#moveDetachedFileToQueue(
						detachedFile,
						this.#filesToAttach,
						this.#filesToDetach,
						this.isDraftActive() ? undefined : this.#saveDetachedFilesDebounced,
					);
				}

				break;
			}

			case EntityTypes.CheckListItem:
			{
				this.#processCheckListFileIds(fileIds);

				break;
			}

			case EntityTypes.Result:
			{
				void this.$store.dispatch(`${Model.Results}/update`, {
					id: this.#entityId,
					fields: { fileIds },
				});

				break;
			}

			default:
				break;
		}
	}

	#getEntityFileIds(excludedIds: Set<FileId> = new Set()): []
	{
		if (this.#entityType === EntityTypes.Task || this.#entityType === EntityTypes.Result)
		{
			return this.#entityFileIds.filter((id: FileId) => !excludedIds.has(id));
		}

		if (this.#entityType === EntityTypes.CheckListItem)
		{
			return this.#entityFileIds.filter((attach) => !excludedIds.has(attach.id));
		}

		return [];
	}

	#processCheckListFileIds(fileIds: FileId[]): void
	{
		const attachments = processCheckListFileIds(fileIds);

		void this.$store.dispatch(`${Model.CheckList}/update`, {
			id: this.#entityId,
			fields: { attachments },
		});
	}

	#isObjectId(id: number | string): boolean
	{
		return String(id).startsWith('n');
	}

	async #saveAttachedFiles(): void
	{
		if (!Type.isArrayFilled(this.#filesToAttach))
		{
			return;
		}

		const id = idUtils.unbox(this.#entityId);
		const filesToAttach = this.#filesToAttach;

		try
		{
			const ids = filesToAttach.map((file) => file.serverFileId);
			this.#filesToAttach = [];

			if (idUtils.isTemplate(this.#entityId))
			{
				await apiClient.post(Endpoint.TemplateUpdate, { template: { id, fileIds: this.#entityFileIds } });
			}
			else
			{
				await apiClient.post(Endpoint.FileAttach, { task: { id }, ids });
			}

			filesToAttach.forEach((file: UploaderFileInfo) => this.#emitFileAttachComplete(file, true));
		}
		catch (error)
		{
			console.error('FileService: saveAttachedFiles error', error);

			filesToAttach.forEach((file: UploaderFileInfo) => this.#emitFileAttachComplete(file, false));

			this.notifyError(Loc.getMessage('TASKS_V2_NOTIFY_FILE_ATTACH_ERROR'));
		}
	}

	async #saveDetachedFiles(): void
	{
		if (!Type.isArrayFilled(this.#filesToDetach))
		{
			return;
		}

		const id = idUtils.unbox(this.#entityId);
		const filesBeforeDetach = this.#filesToDetach;

		try
		{
			const ids = this.#filesToDetach.map((file) => file.serverFileId);
			this.#filesToDetach = [];

			if (idUtils.isTemplate(this.#entityId))
			{
				await apiClient.post(Endpoint.TemplateUpdate, { template: { id, fileIds: this.#entityFileIds } });
			}
			else
			{
				await apiClient.post(Endpoint.FileDetach, { task: { id }, ids });
			}

			this.emit('onFilesDetachComplete', { ids });
		}
		catch (error)
		{
			console.error('FileService: saveDetachedFiles error', error);

			this.#isDetachedErrorMode = true;

			this.#adapter.getUploader().addFiles(filesBeforeDetach);

			this.#isDetachedErrorMode = false;

			this.notifyError(Loc.getMessage('TASKS_V2_NOTIFY_FILE_DETACH_ERROR'));
		}
	}

	notifyError(text: string): void
	{
		Notifier.notifyViaBrowserProvider({
			id: `file-service-error-${Text.getRandom()}`,
			text,
		});
	}

	#endDraft(): void
	{
		this.#isDraftActive = false;
	}

	#moveDetachedFileToQueue(
		detachedFile: UploaderFileInfo,
		filesToAttach: UploaderFileInfo[],
		filesToDetach: UploaderFileInfo[],
		onDetached?: Function,
	): void
	{
		const attachedIndex = filesToAttach.findIndex((file: UploaderFileInfo) => {
			return file.serverFileId === detachedFile.serverFileId;
		});

		if (attachedIndex === -1)
		{
			filesToDetach.push(detachedFile);
			onDetached?.();

			return;
		}

		filesToAttach.splice(attachedIndex, 1);
	}

	get #entityFileIds(): []
	{
		if (this.#entityType === EntityTypes.Task)
		{
			// a draft task is already dropped from the store by the time its id is replaced
			return taskService.getStoreTask(this.#entityId)?.fileIds ?? [];
		}

		if (this.#entityType === EntityTypes.Result)
		{
			return this.$store.getters[`${Model.Results}/getById`](this.#entityId).fileIds;
		}

		return this.$store.getters[`${Model.CheckList}/getById`](this.#entityId).attachments;
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}

const services: { [key: string]: FileService } = {};

const getKey = (entityId: number, entityType: EntityType): string => `${entityType}:${entityId}`;

export const fileService = {
	get(entityId: number, entityType: EntityType = EntityTypes.Task): FileService
	{
		const key = getKey(entityId, entityType);
		services[key] ??= new FileService(entityId, entityType);

		return services[key];
	},
	replace(tempId: number, entityId: number, entityType: EntityType = EntityTypes.Task): void
	{
		const oldKey = getKey(tempId, entityType);
		const newKey = getKey(entityId, entityType);

		services[newKey] = services[oldKey];

		// drop server-rejected files while the id is still a draft one, so removal queues no detach request
		services[newKey]?.removeFailedFiles();
		services[newKey]?.setEntityId(entityId, entityType);

		delete services[oldKey];
	},
	delete(entityId: number, entityType: EntityType = EntityTypes.Task, removeFilesFromServer: boolean = true): void
	{
		const key = getKey(entityId, entityType);

		services[key]?.destroy(removeFilesFromServer);

		delete services[key];
	},
};

function Resolvable(): Promise
{
	const promise = new Promise((resolve) => {
		this.resolve = resolve;
	});

	promise.resolve = this.resolve;

	return promise;
}
