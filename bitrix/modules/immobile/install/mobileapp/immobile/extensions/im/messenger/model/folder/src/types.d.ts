import { MessengerModel, PayloadData } from '../../base';

export type FolderType = 'system' | 'personal';

export type FolderCode = 'default' | 'tasksTask' | 'copilot'
	| 'openChannel' | 'collab' | 'lines' | 'all' | 'vibecodeApp' | null;

export interface FolderModelState {
	id: number;
	parentChatId: number | null;
	type: FolderType;
	code: FolderCode;
	title: string;
	description: string | null;
	sort: number;
	hiddenBySystem: boolean;
	hiddenByUser: boolean;
	canHide: boolean;
	isMuted: boolean;
	chatIds: Array<number>;
	recentSection: string | null;
	sourceFolders: Array<string>;
}

/**
 * What a folder is made of, as one pair: the name of the recent list and the frame of nesting.
 * `parentChatId` 0 holds the root list alone, a number holds the chats of that parent, `null`
 * holds every level. A plain system folder is one such pair, the composite folder is the pairs
 * of its members, a personal folder is none - it is described by a list of chats.
 */
export interface FolderDefinitionState {
	recentSection: string;
	parentChatId: number | null;
}

/**
 * A single folder member as delivered by REST inside `definition.chats`.
 * `dialogId`: group chat → "chat" + chatId, private chat → companion userId (string).
 */
export interface FolderRestChatDto {
	chatId: number;
	dialogId: string;
}

export interface FolderRestDefinitionDto {
	chats: Array<FolderRestChatDto>;
	recentSection: string | null;
	parentChatId: number | null;
	sourceFolders: Array<string>;
}

/**
 * Raw folder payload as received from REST (before `normalize()` flattens it into
 * FolderModelState). Membership lives under `definition.chats`, not on the top level.
 */
export interface FolderRestDto {
	id: number;
	parentChatId: number;
	type: FolderType;
	code: FolderCode;
	title: string;
	hiddenBySystem: boolean;
	hiddenByUser: boolean;
	canHide: boolean;
	isMuted: boolean;
	definition: FolderRestDefinitionDto;
}

declare type FolderModelCollection = {
	collection: Record<number, FolderModelState>;
	sortedIds: Array<number>;
}

export type FolderModel = MessengerModel<FolderModelCollection>;

export type FolderModelActions =
	| 'folderModel/set'
	| 'folderModel/setFromLocalDatabase'
	| 'folderModel/add'
	| 'folderModel/addFromPull'
	| 'folderModel/update'
	| 'folderModel/delete'
	| 'folderModel/sort'
	| 'folderModel/setChats'
;

export type FolderModelMutations =
	| 'folderModel/add'
	| 'folderModel/update'
	| 'folderModel/delete'
	| 'folderModel/sort'
	| 'folderModel/setChats'
	| 'folderModel/setState'
;

export interface FolderSetData extends PayloadData {
	folderList: Array<FolderModelState>;
}

export interface FolderAddData extends PayloadData {
	folder: FolderModelState;
}

export interface FolderUpdateData extends PayloadData {
	id: number;
	fields: Partial<FolderModelState>;
}

export interface FolderDeleteData extends PayloadData {
	id: number;
}

export interface FolderSortData extends PayloadData {
	sortedIds: Array<number>;
}

export interface FolderChatsData extends PayloadData {
	folderId: number;
	chatIds: Array<number>;
}

export interface FolderAddPayload {
	folder: FolderModelState;
}

export interface FolderChatsPayload {
	folderId: number;
	chatIds: Array<number>;
}
