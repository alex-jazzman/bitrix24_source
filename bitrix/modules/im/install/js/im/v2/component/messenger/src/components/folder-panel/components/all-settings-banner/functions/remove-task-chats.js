import { Core } from 'im.v2.application.core';
import { SystemFolderCode } from 'im.v2.const';
import { FolderService, type FolderSourceItem } from 'im.v2.provider.service.folder';

export async function removeTaskChats(): Promise<void>
{
	const allFolderId = Core.getStore().getters['recent/folders/getByCode'](SystemFolderCode.all).id;
	const folderService = new FolderService();

	const { sources } = await folderService.getSources(allFolderId);
	const codes = sources
		.filter((source: FolderSourceItem) => {
			return source.togglable && source.enabled && source.code !== SystemFolderCode.tasksTaskRoot;
		})
		.map((source: FolderSourceItem) => source.code)
	;

	await folderService.updateSources(allFolderId, codes);
}
