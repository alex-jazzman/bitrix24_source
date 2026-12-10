import { MessengerModel, PayloadData } from '../../base';

declare type FolderPinModelCollection = {
	collection: Record<number, Set<number>>;
}

export type FolderPinModel = MessengerModel<FolderPinModelCollection>;

export type FolderPinModelActions =
	| 'folderPinModel/set'
	| 'folderPinModel/setFromLocalDatabase'
	| 'folderPinModel/add'
	| 'folderPinModel/delete'
;

export type FolderPinModelMutations =
	| 'folderPinModel/set'
	| 'folderPinModel/add'
	| 'folderPinModel/delete'
;

/**
 * The whole pin set of a single folder: the payload of the `set` actions and the data of the
 * `set` mutation carry the same shape.
 */
export interface FolderPinSetData extends PayloadData {
	folderId: number;
	chatIds: Array<number>;
}

/**
 * A single 'folder - chat' pair: the payload of the `add` / `delete` actions and the data of the
 * mutations of the same name.
 */
export interface FolderPinPairData extends PayloadData {
	folderId: number;
	chatId: number;
}
