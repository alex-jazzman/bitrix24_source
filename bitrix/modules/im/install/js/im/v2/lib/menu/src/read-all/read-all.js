import { Core } from 'im.v2.application.core';
import {
	SystemFolderCode,
	type RecentTypeItem,
	type ParentChatIdType,
} from 'im.v2.const';
import { type ImModelFolder, type ImModelFolderDefinition } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';

const isCompositeFolder = (folder: ImModelFolder): boolean => {
	return Core.getStore().getters['recent/folders/isComposite'](folder.id);
};

const getFolderDefinitions = (folder: ImModelFolder): ImModelFolderDefinition[] => {
	if (isCompositeFolder(folder))
	{
		return Core.getStore().getters['recent/folders/getSourceDefinitions'](folder.id);
	}

	return [folder.definition];
};

// The read of all chats, shared by every surface that offers it. What a folder may read is decided by
// the server (canReadAll); the chats list has no such flag and keeps the messenger-wide read.
export const ReadAllOperation = {
	isAvailableFor(folder: ?ImModelFolder): boolean
	{
		if (!folder)
		{
			return false;
		}

		return folder.canReadAll === true || folder.code === SystemFolderCode.default;
	},

	runByFolder(folder: ImModelFolder): void
	{
		// The recent list has no read of its own: it is served by the messenger-wide call, which clears
		// the counters of every section.
		if (folder.code === SystemFolderCode.default)
		{
			(new ChatService()).readAll();

			return;
		}

		(new ChatService()).readAllByFolder(folder.id, getFolderDefinitions(folder));
	},

	runBySection(section: RecentTypeItem, parentChatId: ParentChatIdType): void
	{
		(new ChatService()).readAllByRecentType(section, parentChatId);
	},
};
