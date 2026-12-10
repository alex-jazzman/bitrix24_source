import { Runtime, Text } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Uploader, UploaderEvent, type UploaderFile } from 'ui.uploader.core';

import {
	COMMIT_FAILED_ERROR_CODE,
	DOCUMENT_ADD_FAILED_ERROR_CODE,
	DOCUMENT_REJECTED_ERROR_CODE,
	LIMIT_EXCEEDED_ERROR_CODE,
} from './file-error-text';
import {
	BatchFileStatus,
	type BatchFileItem,
	type BatchFileStatusType,
	type BatchSelectionFile,
	type BatchUploadServiceOptions,
	type ServerBatchItem,
} from './types';

const UPLOAD_CONTROLLER = 'sign.upload.blankUploadController';
const DEFAULT_ACCEPTED_FILE_TYPES = ['.pdf', '.doc', '.docx', '.rtf', '.odt'];
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);
const DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024;
const PROGRESS_EMIT_INTERVAL = 100;
// no document exists for a file in one of these statuses yet
const PENDING_STATUSES: Set<BatchFileStatusType> = new Set([
	BatchFileStatus.pending,
	BatchFileStatus.uploading,
	BatchFileStatus.committing,
]);

/**
 * Owns the batch: uploader instance, per-file state, limit slicing and retry.
 *
 * The service knows nothing about the popup: the view reads its state and the wizard step owns
 * its lifetime, so closing the popup does not stop the upload.
 */
export class BatchUploadService extends EventEmitter
{
	static events = Object.freeze({
		itemsChange: 'itemsChange',
		allUploaded: 'allUploaded',
		rejected: 'rejected',
		documentRetryRequested: 'documentRetryRequested',
	});

	#uploader: Uploader;
	#limitTotal: number;
	#resolveLimitLeft: (() => number) | null;
	#autoDetectType: boolean;
	#isDestroyed: boolean = false;
	#selectionFiles: Map<string, BatchSelectionFile> = new Map();
	#documentIdsByFile: Map<string, number> = new Map();
	#addedSelectionId: string | null = null;
	#addedPosition: number | null = null;
	#lastPosition: number = 0;
	#items: Map<string, BatchFileItem> = new Map();
	#serverFileIds: Map<string, string> = new Map();
	// Files whose uploaded token is spent: a document exists for them, or the server answered the
	// commit that carried them. Such a file never goes into a commit again - its token is gone
	// together with its blank, so a second commit of it could only fail.
	#spentIds: Set<string> = new Set();
	// Legacy calls keep one placeholder mode per request.
	#hasPlaceholdersById: Map<string, boolean> = new Map();
	// mode of the selection being added: addFiles() of the uploader gives every file of it an id
	#addedHasPlaceholders: boolean = false;
	#doneCount: number = 0;
	// a commit is in flight until its outcome is applied, and only one may run at a time
	#isCommitting: boolean = false;
	#hasDeferredCommit: boolean = false;

	// Progress arrives from xhr.upload.onprogress without any pacing of its own.
	#emitProgressChange: () => void = Runtime.throttle(
		() => this.#emitItemsChange(),
		PROGRESS_EMIT_INTERVAL,
	) as () => void;

	constructor(options: BatchUploadServiceOptions)
	{
		super();
		this.setEventNamespace('BX.Sign.V2.B2e.BatchUploadService');

		this.#limitTotal = options.limitTotal;
		this.#autoDetectType = options.autoDetectType === true;
		this.#resolveLimitLeft = options.resolveLimitLeft ?? null;
		this.#uploader = new Uploader({
			id: 'sign-b2e-batch-upload',
			controller: UPLOAD_CONTROLLER,
			acceptedFileTypes: options.acceptedFileTypes ?? (
				this.#autoDetectType
					? [...DEFAULT_ACCEPTED_FILE_TYPES, '.jpg', '.jpeg', '.png']
					: DEFAULT_ACCEPTED_FILE_TYPES
			),
			multiple: true,
			autoUpload: true,
			maxFileSize: options.maxFileSize ?? DEFAULT_MAX_FILE_SIZE,
			events: {
				[UploaderEvent.FILE_ADD_START]: (event: BaseEvent) => this.#onFileAddStart(event),
				[UploaderEvent.FILE_UPLOAD_START]: (event: BaseEvent) => this.#onFileUploadStart(event),
				[UploaderEvent.FILE_UPLOAD_PROGRESS]: (event: BaseEvent) => this.#onFileUploadProgress(event),
				[UploaderEvent.FILE_UPLOAD_COMPLETE]: (event: BaseEvent) => this.#onFileUploadComplete(event),
				[UploaderEvent.FILE_ERROR]: (event: BaseEvent) => this.#onFileError(event),
				[UploaderEvent.UPLOAD_COMPLETE]: () => this.#onUploadComplete(),
			},
		});
	}

	/** One call contains the entire confirmed selection, before any file starts uploading. */
	addFiles(
		files: File[],
		limitLeft: number,
		hasPlaceholders: boolean = false,
		selectionId: string = Text.getRandom(),
	): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const accepted: File[] = [];
		const rejected: File[] = [];
		let placesLeft = Math.max(limitLeft, 0);
		let acceptsImages: boolean | null = null;
		files.forEach((file: File) => {
			const isImage = this.#autoDetectType && this.#isImage(file.name);
			if (isImage && acceptsImages !== null)
			{
				(acceptsImages ? accepted : rejected).push(file);

				return;
			}

			const fits = placesLeft > 0;
			(fits ? accepted : rejected).push(file);
			if (fits)
			{
				placesLeft--;
			}

			if (isImage)
			{
				acceptsImages = fits;
			}
		});

		if (accepted.length > 0)
		{
			this.#addToUploader(accepted, hasPlaceholders, selectionId);
		}

		if (rejected.length > 0)
		{
			this.emit(BatchUploadService.events.rejected, {
				names: rejected.map((file: File) => file.name),
			});
		}
	}

	removeFile(id: string): void
	{
		const item = this.#items.get(id);
		if (
			this.#isDestroyed
			|| item?.status === BatchFileStatus.committing
			|| item?.errorCode === DOCUMENT_ADD_FAILED_ERROR_CODE
		)
		{
			return;
		}

		const file = this.#uploader.getFile(id);
		if (file !== null)
		{
			this.#uploader.removeFile(file, { removeFromServer: false });
		}

		this.#deleteItem(id);
		this.#emitItemsChange();
		if (this.#autoDetectType)
		{
			this.#onUploadComplete();
		}
	}

	/**
	 * The uploader core has no public retry, so the very same binary is added again. The retried
	 * file gets a new id and a new server file id, so it is committed as a new one.
	 *
	 * A place in the process may have been taken by another file since the failure: uploading the
	 * whole file again only to have the server refuse it says nothing, so the row is refused here.
	 */
	retryFile(id: string): void
	{
		if (
			this.#isDestroyed
			|| (this.#autoDetectType && this.#items.get(id)?.status !== BatchFileStatus.error)
		)
		{
			return;
		}

		const selection = this.#selectionFiles.get(id);
		if (this.#autoDetectType && this.#hasCreatedDocument(id))
		{
			const documentId = this.#documentIdsByFile.get(id);
			if (documentId !== undefined && this.#items.get(id)?.errorCode === DOCUMENT_ADD_FAILED_ERROR_CODE)
			{
				this.emit(BatchUploadService.events.documentRetryRequested, { documentId });
			}

			return;
		}

		const imageIds = selection?.isImage ? this.#getSelectionImageIds(selection.selectionId) : [];
		const hasReservedPlace = imageIds.some((imageId: string) => {
			const item = this.#items.get(imageId);

			return item !== undefined && PENDING_STATUSES.has(item.status);
		});
		if (this.#resolveLimitLeft !== null && this.#resolveLimitLeft() <= 0 && !hasReservedPlace)
		{
			this.#failByLimit(id);

			return;
		}

		const retryIds = imageIds.length > 0
			? imageIds.filter((imageId: string) => this.#items.get(imageId)?.status === BatchFileStatus.error)
			: [id]
		;
		retryIds.forEach((retryId: string) => this.#retryFile(retryId));
	}

	#retryFile(id: string): void
	{
		const file = this.#uploader.getFile(id);
		const binary = file === null ? null : file.getBinary();
		if (file === null || binary === null)
		{
			return;
		}

		const hasPlaceholders = this.#hasPlaceholders(id);
		const selection = this.#selectionFiles.get(id);
		this.#uploader.removeFile(file, { removeFromServer: false });
		this.#deleteItem(id);
		this.#addToUploader([binary], hasPlaceholders, selection?.selectionId, selection?.position);
	}

	getItems(): BatchFileItem[]
	{
		const items = [...this.#items.values()];
		if (this.#autoDetectType)
		{
			items.sort((left: BatchFileItem, right: BatchFileItem) => {
				return this.#selectionFiles.get(left.id)!.position - this.#selectionFiles.get(right.id)!.position;
			});
		}

		return items;
	}

	/**
	 * Uploaded file ids that may still go into a commit, in the order the user selected them: this
	 * order becomes the order of documents in the group.
	 */
	getUploadedFileIds(): string[]
	{
		return this.#getCommitCandidateIds().map((id: string) => String(this.#serverFileIds.get(id)));
	}

	/**
	 * The server outcome is the source of truth for the final status of a file.
	 *
	 * A refused file keeps its token spent: the server consumed the token before it failed, so the
	 * same file id would only fail again. Its row offers a retry, which uploads the file anew.
	 */
	applyServerItems(serverItems: ServerBatchItem[]): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const outcomeByServerFileId: Map<string, ServerBatchItem> = new Map();
		serverItems.forEach((serverItem: ServerBatchItem) => {
			outcomeByServerFileId.set(String(serverItem.fileId), serverItem);
		});

		this.#items.forEach((item: BatchFileItem, id: string) => {
			const serverFileId = this.#serverFileIds.get(id);
			const outcome = serverFileId === undefined ? null : outcomeByServerFileId.get(serverFileId);
			if (!outcome)
			{
				return;
			}

			this.#spentIds.add(id);
			if (outcome.success && outcome.documentId !== null)
			{
				this.#documentIdsByFile.set(id, outcome.documentId);
			}

			this.#setItem({
				...item,
				status: outcome.success ? BatchFileStatus.done : BatchFileStatus.error,
				progress: outcome.success ? 100 : item.progress,
				// the failure is shown by its code: an upload message of an earlier try is stale
				errorMessage: null,
				errorCode: outcome.success ? null : outcome.errorCode,
			});
		});

		this.#emitItemsChange();
		this.#finishCommit();
	}

	/**
	 * The batch endpoint creates drafts before their files are checked by the signing service.
	 * Once that check is over, a missing draft is the outcome of a rejected file.
	 */
	getVerifiedServerItems(serverItems: ServerBatchItem[], documentUids: string[]): ServerBatchItem[]
	{
		const existingUids = new Set(documentUids);

		return serverItems.map((item: ServerBatchItem): ServerBatchItem => {
			if (item.success !== true || (item.uid !== null && existingUids.has(item.uid)))
			{
				return item;
			}

			return {
				...item,
				success: false,
				errorCode: DOCUMENT_REJECTED_ERROR_CODE,
			};
		});
	}

	/**
	 * The batch endpoint failed as a whole: the files of that very call are uploaded, but no
	 * document was created for them and no token was consumed, so their rows drop the uploaded look
	 * and they go into the next commit.
	 *
	 * Only the files of the failed call go back. A file refused earlier by an outcome of its own
	 * keeps its token spent - the server consumed it before refusing - so returning it here would
	 * send an already spent token again and could create a second document for it.
	 */
	applyCommitFailure(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		[...this.#spentIds].forEach((id: string) => {
			const item = this.#items.get(id);
			if (item === undefined || item.status !== BatchFileStatus.committing)
			{
				return;
			}

			this.#spentIds.delete(id);
			this.#setItem({
				...item,
				status: BatchFileStatus.error,
				errorMessage: null,
				errorCode: COMMIT_FAILED_ERROR_CODE,
			});
		});

		this.#emitItemsChange();
		this.#finishCommit();
	}

	/**
	 * The documents of these files exist on the server, but the wizard could not take them in: their
	 * rows must say so instead of keeping the uploaded look. The tokens stay spent - a document
	 * exists for every one of them.
	 */
	applyDocumentFailure(serverFileIds: string[]): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const failedIds: Set<string> = new Set(serverFileIds.map((fileId: string) => String(fileId)));
		let hasFailed = false;
		this.#items.forEach((item: BatchFileItem, id: string) => {
			const serverFileId = this.#serverFileIds.get(id);
			if (serverFileId === undefined || !failedIds.has(serverFileId))
			{
				return;
			}

			hasFailed = true;
			this.#setItem({
				...item,
				status: BatchFileStatus.error,
				errorMessage: null,
				errorCode: DOCUMENT_ADD_FAILED_ERROR_CODE,
			});
		});

		if (hasFailed)
		{
			this.#emitItemsChange();
		}
	}

	applyDocumentSuccess(documentId: number): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#items.forEach((item: BatchFileItem, id: string) => {
			if (this.#documentIdsByFile.get(id) === documentId)
			{
				this.#setItem({ ...item, status: BatchFileStatus.done, progress: 100, errorMessage: null, errorCode: null });
			}
		});
		this.#emitItemsChange();
	}

	/** Automatic image selections reserve one document place, including files still being prepared. */
	getPendingCount(): number
	{
		const pendingItems = this.getItems().filter((item: BatchFileItem) => PENDING_STATUSES.has(item.status));
		if (!this.#autoDetectType)
		{
			return pendingItems.length;
		}

		return new Set(pendingItems.map((item: BatchFileItem) => {
			const selection = this.#selectionFiles.get(item.id);

			return selection?.isImage ? `images:${selection.selectionId}` : `file:${item.id}`;
		})).size;
	}

	/**
	 * Work the batch moves on by itself: files on their way through the uploader and a commit
	 * waiting for its answer.
	 *
	 * A place held is not work. An uploaded file whose selection is held back by a neighbour of
	 * its own - a failed image of the same document - keeps its place in the limit, but nothing
	 * moves it any more: it waits for the user to retry or remove that neighbour, and both live
	 * in the window. So a closed window leaves such a batch with nothing to wait for.
	 */
	hasRunningWork(): boolean
	{
		if (this.#isCommitting || this.#hasDeferredCommit)
		{
			return true;
		}

		return this.getItems().some((item: BatchFileItem) => {
			return item.status === BatchFileStatus.pending
				|| item.status === BatchFileStatus.committing
				|| (item.status === BatchFileStatus.uploading && !this.#serverFileIds.has(item.id))
			;
		});
	}

	/**
	 * Bytes of the files still on their way into documents: a new selection joins them in the same
	 * batch, so it has to fit the total size limit together with what is already here.
	 */
	getPendingSize(): number
	{
		return this.getItems()
			.filter((item: BatchFileItem) => PENDING_STATUSES.has(item.status))
			.reduce((totalSize: number, item: BatchFileItem) => totalSize + item.size, 0)
		;
	}

	getLimitTotal(): number
	{
		return this.#limitTotal;
	}

	getDoneCount(): number
	{
		return this.#doneCount;
	}

	getDocumentCount(): number
	{
		return new Set(this.#documentIdsByFile.values()).size;
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#uploader.destroy();
		this.#items.clear();
		this.#serverFileIds.clear();
		this.#spentIds.clear();
		this.#hasPlaceholdersById.clear();
		this.#selectionFiles.clear();
		this.#documentIdsByFile.clear();
		this.#doneCount = 0;
		this.#isCommitting = false;
		this.#hasDeferredCommit = false;
	}

	/**
	 * The only place items are written: an item is replaced, never changed in place, so the view
	 * re-renders only the rows that really changed, and the done counter stays in step.
	 */
	#setItem(item: BatchFileItem): void
	{
		const wasDone = this.#items.get(item.id)?.status === BatchFileStatus.done;
		const isDone = item.status === BatchFileStatus.done;
		if (wasDone !== isDone)
		{
			this.#doneCount += isDone ? 1 : -1;
		}

		this.#items.set(item.id, item);
	}

	#deleteItem(id: string): void
	{
		if (this.#items.get(id)?.status === BatchFileStatus.done)
		{
			this.#doneCount--;
		}

		this.#items.delete(id);
		this.#serverFileIds.delete(id);
		this.#spentIds.delete(id);
		this.#hasPlaceholdersById.delete(id);
		if (!this.#documentIdsByFile.has(id))
		{
			this.#selectionFiles.delete(id);
		}
	}

	/**
	 * The uploader raises this synchronously for every file of the selection being added, which is
	 * the only moment the mode of that selection and the id of the file are known together.
	 */
	#addToUploader(
		files: File[],
		hasPlaceholders: boolean,
		selectionId: string = Text.getRandom(),
		position: number | null = null,
	): void
	{
		this.#addedHasPlaceholders = hasPlaceholders;
		this.#addedSelectionId = selectionId;
		this.#addedPosition = position;
		try
		{
			this.#uploader.addFiles(files);
		}
		finally
		{
			this.#addedHasPlaceholders = false;
			this.#addedSelectionId = null;
			this.#addedPosition = null;
		}
		this.#emitItemsChange();
	}

	#onFileAddStart(event: BaseEvent): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const file: UploaderFile = event.getData().file;
		this.#hasPlaceholdersById.set(file.getId(), this.#addedHasPlaceholders);
		if (this.#autoDetectType)
		{
			this.#selectionFiles.set(file.getId(), {
				selectionId: this.#addedSelectionId ?? Text.getRandom(),
				position: this.#addedPosition ?? ++this.#lastPosition,
				isImage: this.#isImage(file.getName()),
			});
			this.#setItem({
				id: file.getId(),
				name: file.getName(),
				size: file.getSize(),
				status: BatchFileStatus.pending,
				progress: 0,
				errorMessage: null,
				errorCode: null,
			});
		}
	}

	#isImage(name: string): boolean
	{
		return IMAGE_EXTENSIONS.has(name.slice(name.lastIndexOf('.') + 1).toLowerCase());
	}

	#getSelectionImageIds(selectionId: string): string[]
	{
		return this.getItems()
			.filter((item: BatchFileItem) => {
				const selection = this.#selectionFiles.get(item.id);

				return selection?.isImage && selection.selectionId === selectionId;
			})
			.map((item: BatchFileItem) => item.id)
		;
	}

	#hasCreatedDocument(id: string): boolean
	{
		if (this.#documentIdsByFile.has(id))
		{
			return true;
		}

		const selection = this.#selectionFiles.get(id);

		return selection?.isImage === true && [...this.#documentIdsByFile.keys()].some((fileId: string) => {
			const createdSelection = this.#selectionFiles.get(fileId);

			return createdSelection?.isImage && createdSelection.selectionId === selection.selectionId;
		});
	}

	#hasPlaceholders(id: string): boolean
	{
		return this.#hasPlaceholdersById.get(id) === true;
	}

	/**
	 * Uploaded files that may still go into a commit, in the order the user selected them.
	 */
	#getCommitCandidateIds(): string[]
	{
		const blockedImageSelections: Set<string> = new Set();
		this.#selectionFiles.forEach((selection: BatchSelectionFile, id: string) => {
			if (
				selection.isImage
				&& (
					this.#documentIdsByFile.has(id)
					|| (this.#items.has(id) && (!this.#serverFileIds.has(id) || this.#spentIds.has(id)))
				)
			)
			{
				blockedImageSelections.add(selection.selectionId);
			}
		});

		const candidateIds: string[] = [];
		this.getItems().forEach((item: BatchFileItem) => {
			const { id } = item;
			if (this.#serverFileIds.has(id) && !this.#spentIds.has(id))
			{
				const selection = this.#selectionFiles.get(id);
				if (selection?.isImage && blockedImageSelections.has(selection.selectionId))
				{
					return;
				}

				candidateIds.push(id);
			}
		});

		return candidateIds;
	}

	#failByLimit(id: string): void
	{
		const item = this.#items.get(id);
		if (item === undefined)
		{
			return;
		}

		this.#setItem({
			...item,
			status: BatchFileStatus.error,
			errorMessage: null,
			errorCode: LIMIT_EXCEEDED_ERROR_CODE,
		});
		this.#emitItemsChange();
	}

	#onFileUploadStart(event: BaseEvent): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const file: UploaderFile = event.getData().file;
		if (this.#autoDetectType && !this.#items.has(file.getId()))
		{
			return;
		}

		this.#setItem({
			id: file.getId(),
			name: file.getName(),
			size: file.getSize(),
			status: BatchFileStatus.uploading,
			progress: file.getProgress(),
			errorMessage: null,
			errorCode: null,
		});
		this.#emitItemsChange();
	}

	#onFileUploadProgress(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;
		const item = this.#items.get(file.getId());
		if (!item)
		{
			return;
		}

		this.#setItem({
			...item,
			status: BatchFileStatus.uploading,
			progress: file.getProgress(),
		});
		this.#emitProgressChange();
	}

	#onFileUploadComplete(event: BaseEvent): void
	{
		const file: UploaderFile = event.getData().file;
		const item = this.#items.get(file.getId());
		if (!item)
		{
			return;
		}

		const serverFileId = file.getServerFileId();
		if (serverFileId !== null)
		{
			this.#serverFileIds.set(file.getId(), String(serverFileId));
		}

		this.#setItem({ ...item, progress: 100 });
		this.#emitItemsChange();
	}

	#onFileError(event: BaseEvent): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const file: UploaderFile = event.getData().file;
		const item = this.#items.get(file.getId());
		if (this.#autoDetectType && !item)
		{
			return;
		}

		this.#serverFileIds.delete(file.getId());

		this.#setItem({
			id: file.getId(),
			name: file.getName(),
			size: file.getSize(),
			status: BatchFileStatus.error,
			progress: item?.progress ?? 0,
			errorMessage: file.getErrors()[0]?.getMessage() ?? null,
			errorCode: null,
		});
		this.#emitItemsChange();
	}

	/**
	 * The uploader raises this every time its queue runs dry, so only the files no document exists
	 * for go to the commit: otherwise a retry would create the whole batch a second time.
	 *
	 * A queue that ran dry while a commit is in flight waits for its outcome: the group is created
	 * by the first commit, and a second one started before that would create a second group.
	 */
	#onUploadComplete(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		if (this.#isCommitting)
		{
			this.#hasDeferredCommit = true;

			return;
		}

		this.#startCommit();
	}

	/**
	 * The files of the commit take the committing status: the upload of every one of them is over,
	 * so their rows must stop looking like an upload until the outcome arrives.
	 *
	 * Automatic calls preserve the selection boundary; legacy calls preserve the placeholder mode.
	 *
	 * A commit is never started from a file the server refused the whole call for: that file is
	 * back among the candidates, but its row shows the failure and offers a repeat, so it waits
	 * for the user. Starting from it would send the very same call again, and a call that keeps
	 * failing would repeat for good while the selections behind it wait. It still joins a commit
	 * another file of its mode or selection starts - that call is not the one that failed.
	 */
	#startCommit(): void
	{
		const candidateIds = this.#getCommitCandidateIds();
		const headId = candidateIds.find((id: string) => {
			return this.#items.get(id)?.status !== BatchFileStatus.error;
		});
		if (headId === undefined)
		{
			return;
		}

		const hasPlaceholders = this.#hasPlaceholders(headId);
		const selectionId = this.#selectionFiles.get(headId)?.selectionId;
		const commitIds = candidateIds.filter((id: string) => {
			return this.#autoDetectType
				? this.#selectionFiles.get(id)?.selectionId === selectionId
				: this.#hasPlaceholders(id) === hasPlaceholders
			;
		});
		if (commitIds.length < candidateIds.length)
		{
			this.#hasDeferredCommit = true;
		}

		const fileIds: string[] = [];
		commitIds.forEach((id: string) => {
			const item = this.#items.get(id);
			const serverFileId = this.#serverFileIds.get(id);
			if (item === undefined || serverFileId === undefined)
			{
				return;
			}

			this.#spentIds.add(id);
			fileIds.push(serverFileId);
			this.#setItem({
				...item,
				status: BatchFileStatus.committing,
				progress: 100,
				errorMessage: null,
				errorCode: null,
			});
		});

		this.#isCommitting = true;
		this.#emitItemsChange();
		this.emit(BatchUploadService.events.allUploaded, {
			fileIds,
			hasPlaceholders: this.#autoDetectType ? false : hasPlaceholders,
			...(this.#autoDetectType ? { autoDetectType: true, selectionId } : {}),
		});
	}

	/**
	 * Called once the outcome of the commit is already in the items, so a deferred commit picks up
	 * the files the finished one did not create a document for.
	 */
	#finishCommit(): void
	{
		this.#isCommitting = false;
		if (this.#failLeftoverCommitting())
		{
			this.#emitItemsChange();
		}

		if (!this.#hasDeferredCommit)
		{
			return;
		}

		this.#hasDeferredCommit = false;
		this.#startCommit();
	}

	/**
	 * A file the outcome said nothing about would keep the committing look for good, and its row
	 * would stay unremovable: it is failed instead, so the user can retry or remove it. Its token
	 * stays spent - the server did answer the commit that carried it.
	 */
	#failLeftoverCommitting(): boolean
	{
		let hasLeftover = false;
		this.#items.forEach((item: BatchFileItem, id: string) => {
			if (item.status !== BatchFileStatus.committing)
			{
				return;
			}

			hasLeftover = true;
			this.#setItem({
				...item,
				status: BatchFileStatus.error,
				errorMessage: null,
				errorCode: COMMIT_FAILED_ERROR_CODE,
			});
		});

		return hasLeftover;
	}

	#emitItemsChange(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.emit(BatchUploadService.events.itemsChange, { items: this.getItems() });
	}
}
