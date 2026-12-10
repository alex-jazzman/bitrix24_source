import { ErrorCode } from 'im.v2.const';
import { Notifier } from 'im.v2.lib.notifier';
import { Utils } from 'im.v2.lib.utils';
import { DiskService } from 'im.v2.provider.service.disk';

import type { RunActionError } from 'im.v2.lib.rest';
import type { ImModelFile } from 'im.v2.model';

const notifyError = (error: RunActionError): void => {
	if (error.code === ErrorCode.file.videoNoteDownloadRestricted)
	{
		Notifier.file.onVideoNoteDownloadRestricted();

		return;
	}

	Notifier.onDefaultError();
};

const downloadVideoNote = async (file: ImModelFile): Promise<void> => {
	try
	{
		const diskService = new DiskService();
		const urlDownload = await diskService.getDownloadUrl(file.id);

		// The store keeps the model it has, so the fresh address travels in a copy of it.
		if (!Utils.file.downloadFiles([{ ...file, urlDownload }]))
		{
			Notifier.file.onVideoNoteDownloadRestricted();
		}
	}
	catch (error)
	{
		notifyError(error);
	}
};

export const MenuFileActions = {
	// Both the address and the flag that shows the item are page load snapshots, so a video note asks
	// the server again. One request binds one file, so a plain attachment is downloaded as it is.
	async download(file: ImModelFile): Promise<void>
	{
		if (!file.isVideoNote)
		{
			Utils.file.downloadFiles([file]);

			return;
		}

		await downloadVideoNote(file);
	},

	notifyError,
};
