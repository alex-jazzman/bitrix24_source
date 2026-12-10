import 'ui.viewer';

import { Loc } from 'main.core';

import { VideoNoteDownloadManager } from 'im.v2.lib.feature';
import { MenuFileActions } from 'im.v2.lib.menu';
import { Notifier } from 'im.v2.lib.notifier';

import { SidebarMenu } from '../sidebar-base-menu';
import { FileManager } from './file-manager';

import type { MenuItemOptions } from 'ui.system.menu';
import type { ApplicationContext } from 'im.v2.const';
import type { ImModelFile, ImModelSidebarFileItem } from 'im.v2.model';

type MediaMenuContext = {
	sidebarFile: ImModelSidebarFileItem,
	file: ImModelFile,
	messageId: number,
	dialogId: string,
}

export class FileMenu extends SidebarMenu
{
	context: MediaMenuContext;

	constructor(applicationContext: ApplicationContext)
	{
		super(applicationContext);

		this.id = 'im-sidebar-context-menu';
		this.mediaManager = new FileManager();
	}

	getMenuItems(): MenuItemOptions | null[]
	{
		return [
			this.getOpenContextMessageItem(),
			this.getDownloadFileItem(),
			this.getSaveFileOnDiskItem(),
			this.getDeleteFileItem(),
		];
	}

	getDownloadFileItem(): ?MenuItemOptions
	{
		const { file } = this.context;
		if (VideoNoteDownloadManager.isForbiddenFor(file) || !file.urlDownload)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_DOWNLOAD_FILE'),
			dataset: { testid: 'im-sidebar-menu-download-file' },
			onClick: async function() {
				this.menuInstance.close();
				await MenuFileActions.download(file);
			}.bind(this),
		};
	}

	getSaveFileOnDiskItem(): ?MenuItemOptions
	{
		if (VideoNoteDownloadManager.isForbiddenFor(this.context.file) || !this.context.sidebarFile.fileId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_SAVE_FILE_ON_DISK_MSGVER_1'),
			dataset: { testid: 'im-sidebar-menu-save-on-disk' },
			onClick: async function() {
				this.menuInstance.close();
				try
				{
					await this.mediaManager.saveOnDisk([this.context.sidebarFile.fileId]);
					Notifier.file.onDiskSaveComplete();
				}
				catch (error)
				{
					MenuFileActions.notifyError(error);
				}
			}.bind(this),
		};
	}

	getDeleteFileItem(): ?MenuItemOptions
	{
		if (this.getCurrentUserId() !== this.context.sidebarFile.authorId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_DELETE_FILE'),
			dataset: { testid: 'im-sidebar-menu-delete-file' },
			onClick: function() {
				this.mediaManager.delete(this.context.sidebarFile);
				this.menuInstance.close();
			}.bind(this),
		};
	}
}
