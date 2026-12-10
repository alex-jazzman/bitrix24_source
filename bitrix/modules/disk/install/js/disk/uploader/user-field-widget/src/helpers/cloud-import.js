import { Runtime, Text, Type } from 'main.core';
import { formatFileSize, getFileExtension, Uploader } from 'ui.uploader.core';

import CloudLoadController from './cloud-load-controller';
import CloudUploadController from './cloud-upload-controller';

export type CloudFile = {
	serviceId: string,
	id: string,
	name: string,
	size: number,
	extension?: ?string,
};

const adaptCloudFileToLegacy = (file: CloudFile): Object => {
	const size = Text.toNumber(file.size);

	return {
		id: file.id,
		type: 'file',
		name: file.name,
		size: formatFileSize(size),
		sizeInt: size,
		ext: Type.isStringFilled(file.extension) ? file.extension : getFileExtension(file.name),
		provider: file.serviceId,
	};
};

export const addCloudFiles = (uploader: ?Uploader, files: CloudFile[]): Promise<Object> => {
	const cloudFiles = Type.isArray(files) ? files : [];

	return Runtime.loadExtension('disk.legacy.external-loader').then((): Object => {
		const legacyItems = {};
		cloudFiles.forEach((file: CloudFile): void => {
			const legacyItem = adaptCloudFileToLegacy(file);
			legacyItems[legacyItem.id] = legacyItem;

			if (uploader !== null && uploader instanceof Uploader)
			{
				const controllerOptions = { fileId: file.id, serviceId: file.serviceId };
				uploader.addFile({
					id: file.id,
					serverFileId: file.id,
					name: file.name,
					size: legacyItem.sizeInt,
					loadController: new CloudLoadController(uploader.getServer(), controllerOptions),
					uploadController: new CloudUploadController(uploader.getServer(), controllerOptions),
				});
			}
		});

		return legacyItems;
	});
};
