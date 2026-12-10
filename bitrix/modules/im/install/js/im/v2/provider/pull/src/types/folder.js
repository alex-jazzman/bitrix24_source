import { type ImModelFolder } from 'im.v2.model';

export type FolderCreateParams = {
	folder: ImModelFolder,
};

// The event carries the whole state of the folder, the visibility fields included, and not the changed
// part alone: that is what lets the handler tell a folder that just went out of sight from one that was
// merely renamed.
export type FolderUpdateParams = {
	folder: ImModelFolder,
};

export type FolderDeleteParams = {
	folderId: number,
};

export type FolderSortParams = {
	folderIds: number[],
};

export type FolderChatAddParams = {
	folder: ImModelFolder,
};

export type FolderChatDeleteParams = {
	folder: ImModelFolder,
};
