export type KnowledgeBase = {
	uid: KnowledgeBaseUid,
	name: string,
	description: string,
	fileIds: Array<PersistentFileId | TempFileId>,
	fileIdsReplaces: ?FileIdReplaces,
	sourceType?: KnowledgeBaseSourceType,
	collection?: NoteCollection,
	isAvailable?: boolean,
};

export type KnowledgeBaseSourceType = 'files' | 'note';

export type NoteCollection = {
	id: number,
	title: string,
};

export type TempFileId = string;
export type PersistentFileId = number;

export type KnowledgeBaseUid = string;

export type KnowledgeBaseModifyResult = {
	uid: KnowledgeBaseUid,
	fileIds: Array<PersistentFileId>,
	fileIdsReplaces: FileIdReplaces,
};

export type NoteKnowledgeBaseModifyResult = {
	uid: KnowledgeBaseUid,
};

export type FileIdReplaces = { [tempFileId: TempFileId]: PersistentFileId };
