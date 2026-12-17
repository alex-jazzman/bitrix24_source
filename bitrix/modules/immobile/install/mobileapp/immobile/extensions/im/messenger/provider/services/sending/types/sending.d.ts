import { DialogId } from '../../../../types/common';
import { FileStatus } from '../../../../model/files/src/types';

export type DiskFolderId = number;
export type FileId = string;
export type TemporallyFileId = string;

export type DiskFolderIdRequestPromiseCollection = Record<DialogId, DiskFolderId | Promise<DiskFolderId>>
export type UploadRegistry = Record<FileId | TemporallyFileId, UploadRegistryData>
export type UploadRegistryData = {
	chatId: number,
	deviceFile: DeviceFile,
	dialogId: string,
	diskFolderId: number,
	temporaryFileId: string,
	realFileIdInt: number,
	cleanupToken: string | null,
	temporaryMessageId: string,
	taskId: TemporallyFileId | string,
	status: FileStatus,
	uploadStarted?: boolean,
	/** Read back by the commit of the set: it is where as_file takes its value */
	asFile?: boolean,
}

export type PreparedTasks = {
	taskId: string,
	controller: string,
	controllerOptions: object,
	resize: {
		height: number,
		quality: number,
		width: number,
	},
	type: string,
	mimeType: string,
	chunk: number,
	params: {
		dialogId: string,
		temporaryMessageId: string,
	},
	name: string,
	url: string,
}

export type PreparedUploadFile = {
	temporaryMessageId: string,
	temporaryFileId: string,
	deviceFile: DeviceFile,
	diskFolderId: DiskFolderId,
	dialogId: DialogId,
	/** "Send without compression": absent on every path but the attach surface, and then it is off */
	asFile?: boolean,
}

export type PreparedMessage = {
	text: string,
	fileIds: string,
	temporaryMessageId: string,
	dialogId: DialogId,
	diskFolderId: number,
	previousId: number,
}

export type PreviewSendMessageParams = {
	dialogId: DialogId,
	temporaryMessageId: string,
	fileIds: Array<string>,
	text: string | null,
	diskFolderId: DiskFolderId,
	replyId: number | null,
	/** "Send without compression": kept on the message so a repeat of a failed send does not lose it */
	asFile?: boolean,
}

/** The set waiting for the commit of its message: what the success metric is sent with */
export type AttachSetAnalyticsData = {
	dialogId: DialogId,
	filesCount: number,
	compositionChanged: boolean,
}

export type SendMessageParams = {
	text?: string,
	fileIds?: string,
	temporaryMessageId: string,
	dialogId: DialogId,
	diskFolderId: number,
}

export type ForwardTransportParams = {
	dialogId: DialogId,
	forwardIds: Record<string, number>,
}

export type ForwardTransportResponse = {
	id?: number | null,
	uuidMap?: Record<string, number>,
	failureMap?: Record<string, string>,
}

/**
 * Form of the file object the media library hands over. `previewUrl` is empty whenever the preview
 * could not be built, and `size` is the third component of the identity key of an attachment.
 */
export type DeviceFile = {
	height: number,
	id: string,
	name: string,
	previewHeight: number,
	previewUrl: string | null,
	previewWidth: number,
	size: number,
	type: string,
	url: string,
	width: number,
}

export type FileParams = {
	is_transcribable?: 'Y',
	is_voice_note?: 'Y',
	is_video_note?: 'Y',
}

export type FilesIdsCollection = Array<Record<FileId, TemporallyFileId>>

export type PrepareDeviceFile = (file: DeviceFile) => Promise<DeviceFile>;

// a file picked on Disk: unlike a device file, it carries the attributes of the Disk object
export type DiskSelectionFile = {
	id: string | number,
	dataAttributes: { ID: number } & Record<string, unknown>,
}

export type BatchSelectionItem = (DeviceFile & { dataAttributes?: never }) | DiskSelectionFile;

export type FilesUploadBatchState = 'uploading' | 'committing' | 'failed' | 'done';

export type OpenBatchParams = {
	dialogId: DialogId,
	chatId: number,
	messageIds: Array<string>,
	deviceFilesSnapshot: Array<BatchSelectionItem>,
	// the selection items of each message, all of deviceFilesSnapshot for the first message if not given
	filesByMessageId?: Record<string, Array<BatchSelectionItem>>,
	// kept for a resend of the items
	prepareFile?: PrepareDeviceFile | null,
	text?: string | null,
	replyId?: number | null,
}

export type SendFilesParams = {
	replyId?: number | null,
	prepareFile?: PrepareDeviceFile | null,
	// the message sent again: one message, no new one in the feed
	resendMessageId?: string | null,
	// lets the caller recognize the message of this send
	temporaryMessageId?: string | null,
}

export type FilesUploadBatch = {
	id: string,
	dialogId: DialogId,
	chatId: number,
	messageIds: Array<string>,
	settledMessageIds: Set<string>,
	deviceFilesSnapshot: Array<BatchSelectionItem>,
	// copies of the selection items: a resend reads them, not the models
	filesByMessageId: Record<string, Array<BatchSelectionItem>>,
	prepareFile: PrepareDeviceFile | null,
	sourceFileIds: Set<string>,
	temporaryFileIds: Set<TemporallyFileId>,
	uploadFilesByTemporaryId: Map<TemporallyFileId, {
		temporaryFileId: TemporallyFileId,
		temporaryMessageId: string,
		diskFolderId: DiskFolderId,
	}>,
	startedUploadFileIds: Set<string>,
	rollbackFileIds: Set<number>,
	pendingTerminalFileIds: Set<TemporallyFileId>,
	settledTerminalFileIds: Set<TemporallyFileId>,
	text?: string | null,
	replyId?: number | null,
	state: FilesUploadBatchState,
	errorCode: string | number | null,
	infoHelperCode: string | null,
	isDetached?: boolean,
	isCancelled?: boolean,
	failurePromise?: Promise<void>,
	cleanupPromise?: Promise<void>,
}
