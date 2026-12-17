import { Type } from 'main.core';
import { EventEmitter, BaseEvent } from 'main.core.events';
import { markRaw, ref, shallowRef, type Ref } from 'ui.vue3';

import {
	Uploader,
	UploaderEvent,
	type UploaderOptions,
	type UploaderFileInfo,
	type UploaderFile,
	type UploaderError,
} from 'ui.uploader.core';

/**
 * @memberof BX.UI.Uploader
 */
export class VueUploaderAdapter extends EventEmitter
{
	#uploader: Uploader | null = null;
	#items!: Ref<UploaderFileInfo[]>;
	#uploaderError!: Ref<Record<string, any> | null>;
	#removeFilesFromServer: boolean = true;

	constructor(uploaderOptions: UploaderOptions | Uploader)
	{
		super();
		this.setEventNamespace('BX.UI.Uploader.Vue.Adapter');

		// Native private fields are unreachable through a Vue proxy, so the adapter must never become reactive.
		markRaw(this);

		this.#items = ref([]);
		this.#uploaderError = shallowRef(null);

		const events = {
			[UploaderEvent.FILE_ADD_START]: this.#handleFileAdd.bind(this),
			[UploaderEvent.FILE_REMOVE]: this.#handleFileRemove.bind(this),
			[UploaderEvent.FILE_STATE_CHANGE]: this.#handleFileStateChange.bind(this),
			[UploaderEvent.FILE_COMPLETE]: this.#handleFileComplete.bind(this),
			[UploaderEvent.FILE_ERROR]: this.#handleFileError.bind(this),
			[UploaderEvent.ERROR]: this.#handleError.bind(this),
			[UploaderEvent.UPLOAD_START]: this.#handleUploadStart.bind(this),
			[UploaderEvent.UPLOAD_COMPLETE]: this.#handleUploadComplete.bind(this),
		};

		if (uploaderOptions instanceof Uploader)
		{
			const uploader = uploaderOptions;
			this.#uploader = uploader;
			if (uploader.getFileCount() > 0)
			{
				throw new Error('VueUploaderAdapter: an uploader have some files. We cannot create an adapter.');
			}

			// Resubscribe events because adapter events must be first
			Object.keys(events).forEach((eventName) => {
				const currentListeners = [...uploader.getListeners(eventName).keys()];
				uploader.unsubscribeAll(eventName);
				uploader.subscribe(eventName, events[eventName]);
				currentListeners.forEach((listener) => {
					uploader.subscribe(eventName, listener);
				});
			});
		}
		else
		{
			const options: UploaderOptions = Type.isPlainObject(uploaderOptions) ? { ...uploaderOptions } : {};
			const userEvents = options.events;
			options.events = events;
			const uploader = new Uploader(options);
			this.#uploader = uploader;
			if (userEvents)
			{
				uploader.subscribeFromOptions(userEvents);
			}
		}
	}

	getUploader(): Uploader
	{
		// null only after destroy(); the adapter must not be used after that
		return this.#uploader!;
	}

	getReactiveItems(): Ref<UploaderFileInfo[]>
	{
		return this.#items;
	}

	getUploaderError(): Ref<Record<string, any> | null>
	{
		return this.#uploaderError;
	}

	getItems(): UploaderFileInfo[]
	{
		return this.#items.value;
	}

	getItem(id: string): UploaderFileInfo | null
	{
		return this.getItems().find((item: UploaderFileInfo): boolean => item.id === id) || null;
	}

	setRemoveFilesFromServerWhenDestroy(value: boolean = true): void
	{
		this.#removeFilesFromServer = value;
	}

	destroy(): void
	{
		if (this.#uploader === null)
		{
			return;
		}

		this.#uploader.destroy({ removeFilesFromServer: this.#removeFilesFromServer });
		this.#uploader = null;
	}

	#handleFileAdd(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;
		const item: UploaderFileInfo = file.getState();

		this.emit('Item:onBeforeAdd', { item });
		this.getItems().push(item);
		this.emit('Item:onAdd', { item });
	}

	#handleFileRemove(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;

		const position: number = this.getItems().findIndex((fileInfo: UploaderFileInfo): boolean => {
			return fileInfo.id === file.getId();
		});

		if (position >= 0)
		{
			const result: UploaderFileInfo[] = this.getItems().splice(position, 1);
			this.emit('Item:onRemove', { item: result[0] });
		}
	}

	#handleFileStateChange(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;
		const item: UploaderFileInfo | null = this.getItem(file.getId());
		if (item)
		{
			Object.assign(item, file.getState());
		}
	}

	#handleFileComplete(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;
		const item: UploaderFileInfo = file.getState();

		this.emit('Item:onComplete', { item });
	}

	#handleFileError(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;
		const error: UploaderError = event.getData().error;
		const item: UploaderFileInfo = file.getState();

		this.emit('Item:onError', { item, error });
	}

	#handleError(event: BaseEvent): void
	{
		const { error } = event.getData();
		this.#uploaderError.value = error.toJSON();

		this.emit('Uploader:onError', new BaseEvent({ data: event.getData() }));
	}

	#handleUploadStart(event: BaseEvent): void
	{
		this.emit('Uploader:onUploadStart', new BaseEvent({ data: event.getData() }));
	}

	#handleUploadComplete(event: BaseEvent): void
	{
		this.emit('Uploader:onUploadComplete', new BaseEvent({ data: event.getData() }));
	}
}
