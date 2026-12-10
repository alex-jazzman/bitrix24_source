import { Runtime, Text, Type } from 'main.core';
import { formatFileSize, Uploader } from 'ui.uploader.core';

import { type DiskPicker } from 'disk.disk-picker';

import { userFieldSettings } from '../user-field-settings';
import { addCloudFiles } from './cloud-import';

const loadingDialogs: Set<string> = new Set();

const adaptPickerResultItemToLegacy = (item: Object): Object => {
	const id = `n${item.objectId}`;
	const adaptedItem = {
		id,
		type: 'file',
		name: item.name,
		size: formatFileSize(item.size),
		sizeInt: item.size,
		ext: item.extension ?? '',
		storage: item.parentFolderName,
	};

	if (Type.isStringFilled(item.previewUrl))
	{
		adaptedItem.previewUrl = item.previewUrl;
	}

	if (item.editorFileType !== null)
	{
		adaptedItem.fileType = item.editorFileType;
	}

	return adaptedItem;
};

const resolveOnOpen = (options: Object): ?Function => {
	if (Type.isFunction(options.onOpen))
	{
		return options.onOpen;
	}

	return Type.isFunction(options.onLoad) ? options.onLoad : null;
};

export const openDiskFileDialog = (options): void => {
	const dialogOptions = Type.isPlainObject(options) ? options : {};
	const dialogId: string = Type.isStringFilled(dialogOptions.dialogId)
		? dialogOptions.dialogId
		: `file-dialog-${Text.getRandom(5)}`
	;

	openUniversalDiskPicker(dialogId, dialogOptions);
};

const resolveCloudSources = (options: Object): ?{ initialServiceId: ?string } => {
	if (!userFieldSettings.isPickerCloudSourcesEnabled() || !userFieldSettings.canUseImportService())
	{
		return null;
	}

	return {
		initialServiceId: Type.isStringFilled(options.cloudServiceId) ? options.cloudServiceId : null,
	};
};

const openUniversalDiskPicker = (dialogId: string, options: Object): void => {
	const onOpen: ?Function = resolveOnOpen(options);
	const onSelect: ?Function = Type.isFunction(options.onSelect) ? options.onSelect : null;
	const onClose: ?Function = Type.isFunction(options.onClose) ? options.onClose : null;
	const onError: ?Function = Type.isFunction(options.onError) ? options.onError : null;
	const uploader: ?Uploader = options.uploader instanceof Uploader ? options.uploader : null;

	if (loadingDialogs.has(dialogId))
	{
		return;
	}

	loadingDialogs.add(dialogId);

	const cloudSources = resolveCloudSources(options);
	const cloudParams = cloudSources === null ? {} : { cloudSources };

	Runtime.loadExtension('disk.disk-picker')
		.then((exports: { DiskPicker: Class<DiskPicker> }): void => {
			const picker: DiskPicker = new exports.DiskPicker();
			picker.open(createPickerOptions(dialogId, cloudParams, { onOpen, onSelect, onClose, onError, uploader }));
		})
		.catch((error): void => {
			loadingDialogs.delete(dialogId);
			if (onError !== null)
			{
				onError(error);
			}
		})
	;
};

const createPickerOptions = (dialogId: string, cloudParams: Object, callbacks: Object): Object => {
	const { onOpen, onSelect, onClose, onError, uploader } = callbacks;

	return {
		selectionMode: 'multiple',
		...cloudParams,
		onOpen: (): void => {
			if (onOpen !== null)
			{
				onOpen();
			}
		},
		onSelect: (result): void => {
			const selectedItems = {};
			result.items.forEach((item): void => {
				const adaptedItem = adaptPickerResultItemToLegacy(item);
				selectedItems[adaptedItem.id] = adaptedItem;

				if (uploader !== null)
				{
					uploader.addFile(adaptedItem.id, { name: adaptedItem.name, preload: true });
				}
			});

			const cloudItems = Type.isArray(result.cloudItems) ? result.cloudItems : [];
			if (cloudItems.length === 0)
			{
				if (onSelect !== null)
				{
					onSelect(null, null, selectedItems);
				}

				return;
			}

			addCloudFiles(uploader, cloudItems)
				.then((cloudLegacyItems: Object): void => {
					if (onSelect !== null)
					{
						onSelect(null, null, { ...selectedItems, ...cloudLegacyItems });
					}
				})
				.catch((error): void => {
					console.error(error);
					if (onSelect !== null)
					{
						onSelect(null, null, selectedItems);
					}
				})
			;
		},
		onClose: (): void => {
			loadingDialogs.delete(dialogId);
			if (onClose !== null)
			{
				onClose();
			}
		},
		onError: (error): void => {
			loadingDialogs.delete(dialogId);
			if (onError !== null)
			{
				onError(error);
			}
		},
	};
};
