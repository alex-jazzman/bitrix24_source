import { Runtime, Text, Type, ajax, Event, Loc } from 'main.core';
import { FeaturePromotersRegistry } from 'ui.info-helper';
import { Uploader } from 'ui.uploader.core';

import { DocumentService } from '../const';
import { userFieldSettings } from '../user-field-settings';
import { loadDiskFileDialog } from './load-disk-file-dialog';
import { openDiskFileDialog } from './open-disk-file-dialog';
import { addCloudFiles } from './cloud-import';

const loadingDialogs: Set<string> = new Set();
let notificationExtensionPromise: ?Promise = null;

export const openCloudFileDialog = (options): void => {
	if (!userFieldSettings.canUseImportService())
	{
		FeaturePromotersRegistry.getPromoter({ featureId: userFieldSettings.getImportFeatureId() }).show();

		return;
	}

	options = Type.isPlainObject(options) ? options : {};
	const dialogId: string = Type.isStringFilled(options.dialogId) ? options.dialogId : `cloud-dialog-${Text.getRandom(5)}`;
	const serviceId: string = Type.isStringFilled(options.serviceId) ? options.serviceId : DocumentService.Google;
	const onLoad: ?Function = Type.isFunction(options.onLoad) ? options.onLoad : null;
	const onSelect: ?Function = Type.isFunction(options.onSelect) ? options.onSelect : null;
	const onClose: ?Function = Type.isFunction(options.onClose) ? options.onClose : null;
	const uploader: ?Uploader = options.uploader instanceof Uploader ? options.uploader : null;

	if (serviceId !== DocumentService.Google && userFieldSettings.isPickerCloudSourcesEnabled())
	{
		openDiskFileDialog({ ...options, cloudServiceId: serviceId });

		return;
	}

	if (loadingDialogs.has(dialogId))
	{
		return;
	}

	loadingDialogs.add(dialogId);

	loadDiskFileDialog(dialogId, { service: serviceId, cloudImport: 1 }).then((): void => {
		loadingDialogs.delete(dialogId);
		if (onLoad !== null)
		{
			onLoad();
		}

		BX.DiskFileDialog.obCallback[dialogId] = {
			saveButton: (tab, path, selectedItems): void => {
				const files = Object.values(selectedItems)
					.filter((item): boolean => item.type === 'file')
					.map((item): Object => ({
						serviceId: item.provider,
						id: item.id,
						name: item.name,
						size: Text.toNumber(item.sizeInt),
					}))
				;

				addCloudFiles(uploader, files).then((): void => {
					if (onSelect !== null)
					{
						onSelect(tab, path, selectedItems);
					}
				});
			},
			popupDestroy: (): void => {
				loadingDialogs.delete(dialogId);
				if (onClose !== null)
				{
					onClose();
				}
			},
		};

		if (serviceId === DocumentService.Google)
		{
			ajax({
				url: '/bitrix/tools/disk/uf.php?action=getGoogleAppData',
				dataType: 'json',
				onsuccess(data)
				{
					handleGoogleAppDataResponse(data, options, dialogId);
				},
				onfailure()
				{
					handleGoogleAppDataFailure();
				},
			});

			return;
		}

		if (BX.DiskFileDialog.popupWindow === null)
		{
			BX.DiskFileDialog.openDialog(dialogId);
		}
	});
};

export const handleGoogleAppDataResponse = (data: Object, options: Object, dialogId: string): Promise<void> => {
	if (Type.isPlainObject(data) && Type.isStringFilled(data.authUrl))
	{
		openAuthPopup(data.authUrl, options);

		return Promise.resolve();
	}

	if (Type.isPlainObject(data) && data.status === 'success')
	{
		return initGooglePicker(data, dialogId).then((picker) => {
			picker.loadAndShowPicker();
		}).catch((error) => {
			console.error(error);
		});
	}

	return handleGoogleAppDataFailure();
};

export const handleGoogleAppDataFailure = (): Promise<void> => {
	BX.DiskFileDialog.sendRequest = false;

	if (notificationExtensionPromise === null)
	{
		notificationExtensionPromise = Runtime.loadExtension('ui.notification').catch((error) => {
			notificationExtensionPromise = null;
			throw error;
		});
	}

	return notificationExtensionPromise.then(({ Center }) => {
		Center.notify({
			content: Loc.getMessage('DISK_UF_WIDGET_GOOGLE_PICKER_LOAD_ERROR'),
			autoHideDelay: 8000,
		});
	});
};

const openAuthPopup = function(authUrl: string, dialogOptions: any): void {
	BX.util.popup(authUrl, 1030, 700);
	Event.bind(window, 'hashchange', () => {
		const matches = document.location.hash.match(/external-auth-(\w+)/);
		if (!matches)
		{
			return;
		}
		BX.DiskFileDialog.sendRequest = false;
		openCloudFileDialog(dialogOptions);
	});
};

const initGooglePicker = async function(data: any, dialogId: string): Promise {
	return Runtime.loadExtension('disk.google-drive-picker').then(({ GoogleDrivePicker }) => {
		return new GoogleDrivePicker(
			data.clientId,
			data.appId,
			data.apiKey,
			data.accessToken,
			BX.DiskFileDialog.obCallback[dialogId],
		);
	});
};
