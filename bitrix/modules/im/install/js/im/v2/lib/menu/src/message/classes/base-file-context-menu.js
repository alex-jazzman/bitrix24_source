import { Loc, Type } from 'main.core';

import { DiskService } from 'im.v2.provider.service.disk';
import { PopupType } from 'im.v2.const';
import { VideoNoteDownloadManager } from 'im.v2.lib.feature';
import { Notifier } from 'im.v2.lib.notifier';

import type { MenuItemOptions } from 'ui.system.menu';
import type { ImModelFile, ImModelMessage } from 'im.v2.model';

import { BaseMenu } from '../../base/base';
import { MenuFileActions } from '../../file-actions';

export class BaseFileContextMenu extends BaseMenu
{
	context: ImModelMessage & {dialogId: string, fileId: number};

	id: String = PopupType.messageBaseFileMenu;
	diskService: DiskService;

	constructor()
	{
		super();

		this.id = 'bx-im-message-file-context-menu';
		this.diskService = new DiskService();
	}

	getMenuItems(): MenuItemOptions | null[]
	{
		return [
			this.getDownloadFileItem(),
			this.getSaveToDiskItem(),
		];
	}

	getDownloadFileItem(): ?MenuItemOptions
	{
		const file = this.#getMessageFile();
		if (!file)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSAGE_FILE_MENU_DOWNLOAD_FILE'),
			dataset: { testid: 'im-message-file-menu-download-file' },
			onClick: async function() {
				this.menuInstance.close();
				await MenuFileActions.download(file);
			}.bind(this),
		};
	}

	getSaveToDiskItem(): ?MenuItemOptions
	{
		const file = this.#getMessageFile();
		if (!file)
		{
			return null;
		}

		const fileIds = this.#getSavableFileIds();
		if (!Type.isArrayFilled(fileIds))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_MESSAGE_FILE_MENU_SAVE_ON_DISK_MSGVER_1'),
			dataset: { testid: 'im-message-file-menu-save-on-disk' },
			onClick: async function() {
				this.menuInstance.close();
				try
				{
					await this.diskService.save(fileIds);
					Notifier.file.onDiskSaveComplete();
				}
				catch (error)
				{
					MenuFileActions.notifyError(error);
				}
			}.bind(this),
		};
	}

	// Both items go through here, so one gate closes them together: a video note follows the portal
	// download policy, and an allowed one still needs a link a stale model may no longer carry.
	#getMessageFile(): ?ImModelFile
	{
		if (!this.context.fileId)
		{
			return null;
		}

		const file = this.store.getters['files/get'](this.context.fileId);
		if (VideoNoteDownloadManager.isForbiddenFor(file))
		{
			return null;
		}

		if (file?.isVideoNote && !VideoNoteDownloadManager.hasUsableDownloadUrl(file))
		{
			return null;
		}

		return file;
	}

	// The item saves the whole message, not the file of its own tile, and the server rejects a batch
	// with a forbidden video note as a whole. Dropping such a note keeps the rest of the message savable.
	#getSavableFileIds(): number[]
	{
		const fileIds = Type.isArray(this.context.files) ? this.context.files : [];

		return fileIds.filter((fileId) => {
			return !VideoNoteDownloadManager.isForbiddenFor(this.store.getters['files/get'](fileId));
		});
	}
}
