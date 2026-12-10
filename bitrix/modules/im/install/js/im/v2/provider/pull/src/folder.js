import { Core } from 'im.v2.application.core';
import { FolderManager } from 'im.v2.lib.folder';
import { Logger } from 'im.v2.lib.logger';
import { UuidManager } from 'im.v2.lib.uuid';
import { type ImModelFolder } from 'im.v2.model';

import { type PullExtraParams } from './types/common';
import {
	type FolderCreateParams,
	type FolderUpdateParams,
	type FolderDeleteParams,
	type FolderSortParams,
	type FolderChatAddParams,
	type FolderChatDeleteParams,
} from './types/folder';

// The rule itself belongs to the folder registry (recent/folders/getVisibleList), and the pushed folder
// is not in the registry yet: both sides of the comparison below go through one function here, so the
// two readings cannot drift apart. A folder carrying neither field is visible.
const isFolderVisible = (folder: ?ImModelFolder): boolean => {
	return Boolean(folder) && !folder.hiddenBySystem && !folder.hiddenByUser;
};

export class FolderPullHandler
{
	getModuleId(): string
	{
		return 'im';
	}

	handleFolderCreate(params: FolderCreateParams)
	{
		Logger.warn('FolderPullHandler: handleFolderCreate', params);

		void Core.getStore().dispatch('recent/folders/add', params.folder);
	}

	handleFolderUpdate(params: FolderUpdateParams)
	{
		Logger.warn('FolderPullHandler: handleFolderUpdate', params);

		this.#handleVisibilityLoss(params.folder);

		void Core.getStore().dispatch('recent/folders/update', params.folder);
	}

	handleFolderDelete(params: FolderDeleteParams)
	{
		Logger.warn('FolderPullHandler: handleFolderDelete', params);

		FolderManager.handleOpenedFolder(params.folderId);

		void Core.getStore().dispatch('recent/folders/delete', { id: params.folderId });
	}

	handleFolderSort(params: FolderSortParams, extra: PullExtraParams)
	{
		// the client that sorted has already applied the order on its own; its echo comes back later
		// than the next gesture and carries the order that was canonical at the time of its request
		const uuidManager = UuidManager.getInstance();
		if (uuidManager.hasActionUuid(extra.action_uuid))
		{
			Logger.warn('FolderPullHandler: handleFolderSort: we have this uuid, skip');
			uuidManager.removeActionUuid(extra.action_uuid);

			return;
		}

		Logger.warn('FolderPullHandler: handleFolderSort', params);

		void Core.getStore().dispatch('recent/folders/sort', params.folderIds);
	}

	handleFolderChatAdd(params: FolderChatAddParams)
	{
		Logger.warn('FolderPullHandler: handleFolderChatAdd', params);

		void Core.getStore().dispatch('recent/folders/update', params.folder);
	}

	handleFolderChatDelete(params: FolderChatDeleteParams)
	{
		Logger.warn('FolderPullHandler: handleFolderChatDelete', params);

		void Core.getStore().dispatch('recent/folders/update', params.folder);
	}

	// The same event carries a rename, a new composition and an added chat, so the leave is bound to the
	// transition and not to the fact of an update: reading a folder must not throw the person out of it
	// when someone renames it. The comparison runs before the model is written - afterwards the previous
	// state is gone, and the folder is needed in place to resolve its layout. A stored folder that is
	// visible carries neither field, so the payload alone answers what the merge would give.
	#handleVisibilityLoss(folder: ImModelFolder): void
	{
		const storedFolder: ?ImModelFolder = Core.getStore().getters['recent/folders/getById'](folder.id);
		if (!isFolderVisible(storedFolder) || isFolderVisible(folder))
		{
			return;
		}

		FolderManager.handleOpenedFolder(folder.id);
	}
}
