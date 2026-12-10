export type MultiUploadingResult = {
	uploadingId: string,
	uploaderIds: Array<string>,
	sourceFilesCount: number,
	loadAllComplete: Promise<any>,
	uploadAllComplete: Promise<any>,
};

export type SendBatchDiskEntry = {
	temporaryFileId: string,
	realFileId: string,
};

export type SendBatchRegistration = {
	id: string,
	dialogId: string,
	uploaderIds: string[],
	diskEntries?: SendBatchDiskEntry[],
	holderUploaderIds?: string[],
};

export type ValueOf<T> = T[keyof T];
