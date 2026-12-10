import {
	type FileCommitParams,
	type SendBatchDiskEntry,
	type SendBatchParams,
	type SendBatchState,
} from '../types/uploading';

export class SendBatch
{
	#id: string;
	#dialogId: string;
	#uploaderIds: Array<string>;
	#tempMessageIds: Array<string>;
	#diskEntries: Array<SendBatchDiskEntry>;
	#binarySnapshot: Array<File>;
	#text: string;
	#replyId: ?number;
	#state: SendBatchState;
	#errorCode: ?string;
	#infoHelperCode: ?string;
	#failureFinalization: Promise<void> = Promise.resolve();
	#discardRequested: boolean = false;
	#discardPromise: ?Promise<boolean> = null;
	#settledUploaderIds: Set<string> = new Set();
	#diskCommitParams: Map<string, FileCommitParams> = new Map();
	#publishedUploaderIds: Set<string> = new Set();
	#publishedDiskEntryIds: Set<string> = new Set();
	#binarySnapshotCaptured: boolean = false;

	constructor(params: SendBatchParams)
	{
		this.#id = params.id;
		this.#dialogId = params.dialogId;
		this.#uploaderIds = [...params.uploaderIds];
		this.#tempMessageIds = [...params.tempMessageIds];
		this.#diskEntries = [...params.diskEntries];
		this.#binarySnapshot = [...params.binarySnapshot];
		this.#text = params.text;
		this.#replyId = params.replyId;
		this.#state = params.state;
		this.#errorCode = params.errorCode;
		this.#infoHelperCode = params.infoHelperCode;
	}

	getId(): string
	{
		return this.#id;
	}

	getDialogId(): string
	{
		return this.#dialogId;
	}

	getUploaderIds(): Array<string>
	{
		return [...this.#uploaderIds];
	}

	getTempMessageIds(): Array<string>
	{
		return [...this.#tempMessageIds];
	}

	getDiskEntries(): Array<SendBatchDiskEntry>
	{
		return [...this.#diskEntries];
	}

	getBinarySnapshot(): Array<File>
	{
		return [...this.#binarySnapshot];
	}

	getText(): string
	{
		return this.#text;
	}

	getReplyId(): ?number
	{
		return this.#replyId;
	}

	getState(): SendBatchState
	{
		return this.#state;
	}

	getErrorCode(): ?string
	{
		return this.#errorCode;
	}

	getInfoHelperCode(): ?string
	{
		return this.#infoHelperCode;
	}

	setFailureFinalization(promise: Promise<void>)
	{
		this.#failureFinalization = promise;
		void promise.catch(() => {});
	}

	waitForFailureFinalization(): Promise<void>
	{
		return this.#failureFinalization;
	}

	requestDiscard()
	{
		this.#discardRequested = true;
	}

	cancelDiscard()
	{
		this.#discardRequested = false;
	}

	isDiscardRequested(): boolean
	{
		return this.#discardRequested;
	}

	setDiscardPromise(promise: Promise<boolean>)
	{
		this.#discardPromise = promise;
	}

	clearDiscardPromise()
	{
		this.#discardPromise = null;
	}

	getDiscardPromise(): ?Promise<boolean>
	{
		return this.#discardPromise;
	}

	hasUploader(uploaderId: string): boolean
	{
		return this.#uploaderIds.includes(uploaderId);
	}

	setMessageContext(text: string, replyId: ?number)
	{
		if (text !== '')
		{
			this.#text = text;
		}

		if (replyId > 0)
		{
			this.#replyId = replyId;
		}
	}

	addDiskEntries(entries: Array<SendBatchDiskEntry>)
	{
		const existingIds: Set<string> = new Set(
			this.#diskEntries.map((entry: SendBatchDiskEntry) => entry.temporaryFileId),
		);

		entries.forEach((entry: SendBatchDiskEntry) => {
			if (!existingIds.has(entry.temporaryFileId))
			{
				this.#diskEntries.push(entry);
				existingIds.add(entry.temporaryFileId);
			}
		});
	}

	setDiskCommitParams(params: FileCommitParams)
	{
		this.#diskCommitParams.set(params.temporaryFileId, params);
	}

	hasDiskCommitParams(temporaryFileId: string): boolean
	{
		return this.#diskCommitParams.has(temporaryFileId);
	}

	getDiskCommitParams(): Array<FileCommitParams>
	{
		const params: Array<FileCommitParams> = [];
		this.#diskEntries.forEach((entry: SendBatchDiskEntry) => {
			const commitParams: ?FileCommitParams = this.#diskCommitParams.get(entry.temporaryFileId);
			if (commitParams)
			{
				params.push(commitParams);
			}
		});

		return params;
	}

	markUploaderPublished(uploaderId: string)
	{
		this.#publishedUploaderIds.add(uploaderId);
	}

	getUnpublishedUploaderIds(): Array<string>
	{
		return this.#uploaderIds.filter((uploaderId: string) => !this.#publishedUploaderIds.has(uploaderId));
	}

	markDiskEntryPublished(temporaryFileId: string)
	{
		this.#publishedDiskEntryIds.add(temporaryFileId);
	}

	getUnpublishedDiskEntries(): Array<SendBatchDiskEntry>
	{
		return this.#diskEntries.filter((entry: SendBatchDiskEntry) => {
			return !this.#publishedDiskEntryIds.has(entry.temporaryFileId);
		});
	}

	getUnpublishedDiskCommitParams(): Array<FileCommitParams>
	{
		return this.getDiskCommitParams().filter((params: FileCommitParams) => {
			return !this.#publishedDiskEntryIds.has(params.temporaryFileId);
		});
	}

	hasPublishedPortions(): boolean
	{
		return this.#publishedUploaderIds.size > 0 || this.#publishedDiskEntryIds.size > 0;
	}

	areAllDiskEntriesPrepared(): boolean
	{
		return this.#diskEntries.every((entry: SendBatchDiskEntry) => {
			return this.#diskCommitParams.has(entry.temporaryFileId);
		});
	}

	/**
	 * Takes a holder that lost all of its files out of the group. A holder emptied by a cancel
	 * gets no completion event of its own any more, so a group left waiting for it would keep
	 * the rest of its messages unpublished forever.
	 */
	dropUploader(uploaderId: string)
	{
		this.#uploaderIds = this.#uploaderIds.filter((currentId: string) => currentId !== uploaderId);
		this.#settledUploaderIds.delete(uploaderId);
		this.#publishedUploaderIds.delete(uploaderId);
	}

	isEmpty(): boolean
	{
		return this.#uploaderIds.length === 0 && this.#diskEntries.length === 0;
	}

	markUploaderSettled(uploaderId: string)
	{
		if (this.hasUploader(uploaderId))
		{
			this.#settledUploaderIds.add(uploaderId);
		}
	}

	areAllUploadersSettled(): boolean
	{
		return this.#uploaderIds.every((uploaderId: string) => this.#settledUploaderIds.has(uploaderId));
	}

	setBinarySnapshot(files: Array<File>)
	{
		this.#binarySnapshot = [...files];
	}

	captureBinarySnapshot(files: Array<File>)
	{
		if (this.#binarySnapshotCaptured)
		{
			return;
		}

		this.#binarySnapshot = [...files];
		this.#binarySnapshotCaptured = true;
	}

	fail(errorCode: ?string, infoHelperCode: ?string = null): boolean
	{
		if (this.#state === 'failed' || this.#state === 'done')
		{
			return false;
		}

		this.#state = 'failed';
		this.#errorCode = errorCode;
		this.#infoHelperCode = infoHelperCode;

		return true;
	}

	startCommitting(): boolean
	{
		if (
			this.#state !== 'uploading'
			|| !this.areAllUploadersSettled()
			|| !this.areAllDiskEntriesPrepared()
		)
		{
			return false;
		}

		this.#state = 'committing';

		return true;
	}

	markDone()
	{
		this.#state = 'done';
	}
}
