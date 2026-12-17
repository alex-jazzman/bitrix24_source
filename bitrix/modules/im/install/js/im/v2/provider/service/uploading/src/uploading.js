import { Runtime, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { FileOrigin, FileStatus as UploaderFileStatus, isResizableImage, type UploaderFile, type UploaderError } from 'ui.uploader.core';
import { type Store } from 'ui.vue3.vuex';

import { type RestClient } from 'rest.client';

import { Core } from 'im.v2.application.core';
import { FileStatus, FileType, RestMethod } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { runAction } from 'im.v2.lib.rest';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat, type ImModelUser, type ImModelMessage } from 'im.v2.model';
import { SendingService } from 'im.v2.provider.service.sending';

import { type UploaderWrapperFileOptions } from './classes/types/uploader-wrapper';
import { SendBatch } from './classes/send-batch';
import { UploaderWrapper } from './classes/uploader-wrapper';
import {
	type CommitFileParams,
	type FileCommitParams,
	type FileParams,
	type RegisterSendBatchParams,
	type RetryBatchUpload,
	type RetryBatchUploadParams,
	type RetryBatchUploadResult,
	type SendBatchDiskEntry,
	type UploadFilesParams,
	type PreviewSession,
	type PreviewSessionOrigin,
	type PreviewSessionScope,
	type CreatePreviewSessionParams,
	type AddFilesToPreviewSessionParams,
	type AddDiskFilesToPreviewSessionParams,
	type RemoveFileFromPreviewSessionParams,
	type DestroyUploaderOptions,
} from './types/uploading';
import { createDeferredPromise } from './utils/deferred-promise';

type CreateUploaderParams = {
	dialogId: number,
	autoUpload: boolean,
	sendAsFile: boolean,
	maxParallelUploads: number,
	maxParallelLoads: number,
	fileParams?: FileParams,
	// the message the batch belongs to; without it the batch becomes a new message of its own
	messageId?: ?number,
};

type UploadCompletion = {
	promise: Promise<any>,
	resolve: () => void,
	reject: (error: Error) => void,
};

const EVENT_NAMESPACE = 'BX.Messenger.v2.Service.UploadingService';
const UPLOAD_LIMIT_ERROR_EXTENSION = 'im.v2.component.message.upload-limit-error';
const UPLOAD_LIMIT_ERROR_PRELOAD_TIMEOUT = 1500;

const PREVIEW_SESSION_MAX_PARALLEL_UPLOADS = 1;
const PREVIEW_SESSION_MAX_PARALLEL_LOADS = 10;
const PREVIEW_SESSION_SCOPE_SEPARATOR = '#';

const FAILED_UPLOADER_STATUSES: Set<string> = new Set([
	UploaderFileStatus.LOAD_FAILED,
	UploaderFileStatus.UPLOAD_FAILED,
]);

// a file stops moving read and ready or uploaded; before that the id a message is composed of has no value
const SETTLED_UPLOADER_STATUSES: Set<string> = new Set([
	UploaderFileStatus.PENDING,
	UploaderFileStatus.COMPLETE,
]);

/**
 * What stood in the way of a voice record reaching the chat. The record comes back to the panel it
 * was sent from whichever of them it was, but they are repaired in different places, so the panel
 * never names them with one text.
 */
export const VoiceSendFailure = Object.freeze({
	noSpace: 'noSpace',
	tooLarge: 'tooLarge',
	network: 'network',
	unknown: 'unknown',
});

// only the codes that name the quota itself. The publication refuses with `DISK_QUOTA_EXCEEDED`, and so
// does the upload once disk normalizes it; an older disk still answers `QUOTA_BAD` there, and the modules
// of a box are updated apart, so both codes have to be recognized. A refused write (`SAVE_FILE_FAILED`)
// answers for the rights of the directory and for a rejected file just as well, and sending the user to
// free up disk space would be wrong for either
const NO_SPACE_ERROR_CODES = new Set(['QUOTA_BAD', 'DISK_QUOTA_EXCEEDED']);

// the client stage of the recording is capped higher than the default limit of the portal, so a long
// record can be refused by size alone
const TOO_LARGE_ERROR_CODES = new Set(['MAX_FILE_SIZE_EXCEEDED']);

// a request that never reached the portal is named by the uploader and by the rest client apart
const NETWORK_ERROR_CODES = new Set(['NETWORK_ERROR', 'ERROR_NETWORK', 'BLANK_ANSWER']);

export const getVoiceSendFailure = (errorCode: ?string): string => {
	if (NO_SPACE_ERROR_CODES.has(errorCode))
	{
		return VoiceSendFailure.noSpace;
	}

	if (TOO_LARGE_ERROR_CODES.has(errorCode))
	{
		return VoiceSendFailure.tooLarge;
	}

	if (NETWORK_ERROR_CODES.has(errorCode))
	{
		return VoiceSendFailure.network;
	}

	return VoiceSendFailure.unknown;
};

export class UploadingService extends EventEmitter
{
	#store: Store;
	#restClient: RestClient;
	#isRequestingDiskFolderId: boolean = false;
	#diskFolderIdRequestPromise: { [string]: Promise } = {};
	#uploaderWrappers: Map<string, UploaderWrapper> = new Map();
	#batches: Map<string, SendBatch> = new Map();
	#batchIdsByUploaderId: Map<string, string> = new Map();
	#retryingBatchIds: Set<string> = new Set();
	// keyed by the scope of the batch (#getPreviewSessionScopeKey), not by the dialog alone
	#previewSessions: Map<string, PreviewSession> = new Map();
	// keyed the same way: the two scopes of a dialog may be composing a batch at the same time
	#previewSessionCreations: Map<string, Promise<string>> = new Map();
	#previewSessionOwners: Map<string, Set<string>> = new Map();
	// the completion of the current run, so a caller that did not create the holder can still wait for it
	#uploadCompletions: Map<string, UploadCompletion> = new Map();
	// every portion still waiting for its read, keyed by the holder that owes them the outcome
	#loadCompletions: Map<string, Set<UploadCompletion>> = new Map();
	#sendingService: SendingService;

	static event = {
		uploadStart: 'uploadStart',
		uploadComplete: 'uploadComplete',
		uploadError: 'uploadError',
		uploadCancel: 'uploadCancel',
		voiceRecordSent: 'voiceRecordSent',
		voiceRecordSendFailed: 'voiceRecordSendFailed',
	};

	#queue: Array<string> = [];
	// the holder the single queue is busy with, and the only thing that says the queue is busy at all
	#uploadingId: ?string = null;

	static instance = null;

	static getInstance(): UploadingService
	{
		if (!this.instance)
		{
			this.instance = new this();
		}

		return this.instance;
	}

	constructor()
	{
		super();
		this.setEventNamespace(EVENT_NAMESPACE);

		this.#store = Core.getStore();
		this.#restClient = Core.getRestClient();
		this.#sendingService = SendingService.getInstance();
	}

	registerSendBatch(params: RegisterSendBatchParams): ?SendBatch
	{
		const {
			id,
			dialogId,
			uploaderIds,
			diskEntries = [],
			holderUploaderIds = [],
		} = params;

		if (!Type.isArrayFilled(uploaderIds) && !Type.isArrayFilled(diskEntries))
		{
			return null;
		}

		// a voice record answers for itself in the panel it was sent from: a group would take the refusal
		// away from that panel and leave the record standing in the feed as a message nobody can repeat
		if (uploaderIds.some((uploaderId: string) => this.#isVoiceRecordUploader(uploaderId)))
		{
			return null;
		}

		this.releaseSendBatch(id);

		const tempMessageIds: Array<string> = [];
		uploaderIds.forEach((uploaderId: string) => {
			const tempMessageId: ?string = this.#uploaderWrappers.get(uploaderId)?.getCustomData('tempMessageId');
			if (Type.isStringFilled(tempMessageId))
			{
				tempMessageIds.push(tempMessageId);
			}
		});

		const batch = new SendBatch({
			id,
			dialogId,
			uploaderIds,
			tempMessageIds,
			diskEntries,
			binarySnapshot: [],
			text: '',
			replyId: null,
			state: 'uploading',
			errorCode: null,
			infoHelperCode: null,
		});

		this.#batches.set(id, batch);
		[...uploaderIds, ...holderUploaderIds].forEach((uploaderId: string) => {
			this.#batchIdsByUploaderId.set(uploaderId, id);
		});

		return batch;
	}

	getSendBatch(id: string): ?SendBatch
	{
		return this.#batches.get(id);
	}

	releaseSendBatch(id: string): ?SendBatch
	{
		const batch: ?SendBatch = this.#batches.get(id);
		if (!batch)
		{
			return null;
		}

		this.#batches.delete(id);
		this.#batchIdsByUploaderId.forEach((batchId: string, uploaderId: string) => {
			if (batchId === id)
			{
				this.#batchIdsByUploaderId.delete(uploaderId);
			}
		});

		return batch;
	}

	discardFailedSendBatch(id: string): Promise<boolean>
	{
		const batch: ?SendBatch = this.#batches.get(id);
		if (!batch || batch.getState() !== 'failed')
		{
			return Promise.resolve(false);
		}

		const currentDiscard: ?Promise<boolean> = batch.getDiscardPromise();
		if (currentDiscard)
		{
			return currentDiscard;
		}

		batch.requestDiscard();
		const discard: Promise<boolean> = this.#finalizeFailedSendBatchDiscard(batch);
		batch.setDiscardPromise(discard);

		return discard;
	}

	async #finalizeFailedSendBatchDiscard(batch: SendBatch): Promise<boolean>
	{
		if (!await this.#ensureFailedSendBatchRollback(batch))
		{
			batch.cancelDiscard();
			batch.clearDiscardPromise();

			return false;
		}

		if (this.#batches.get(batch.getId()) !== batch)
		{
			return false;
		}

		const holderIds: Array<string> = this.#getSendBatchHolderIds(batch.getId());
		batch.setBinarySnapshot([]);
		this.releaseSendBatch(batch.getId());
		holderIds.forEach((uploaderId: string) => {
			if (this.#uploaderWrappers.has(uploaderId))
			{
				this.#destroyUploader(uploaderId);
			}
		});

		return true;
	}

	#getSendBatchByUploaderId(uploaderId: string): ?SendBatch
	{
		const batchId: ?string = this.#batchIdsByUploaderId.get(uploaderId);

		return batchId ? this.#batches.get(batchId) : null;
	}

	#associateUploaderWithBatch(uploaderId: string, batchId: string)
	{
		if (this.#batches.has(batchId))
		{
			this.#batchIdsByUploaderId.set(uploaderId, batchId);
		}
	}

	// eslint-disable-next-line max-lines-per-function
	async #createUploader(params: CreateUploaderParams): Promise<{
		uploaderWrapper: UploaderWrapper,
		loadAllComplete: Promise<any>,
		uploadAllComplete: Promise<any>,
	}>
	{
		const {
			dialogId,
			autoUpload = false,
			sendAsFile = false,
			maxParallelUploads,
			maxParallelLoads,
			fileParams,
			messageId = null,
		} = params;

		const uploaderId = Utils.text.getUuidV4();
		const chatId = this.#getChatId(dialogId);
		const folderId = await this.checkDiskFolderId(dialogId);
		const isMessageEdit = messageId !== null;
		// an edit has a message already, so there is no record of its own for the batch to appear as
		const tempMessageId = isMessageEdit ? null : Utils.text.getUuidV4();

		const loadAllComplete = createDeferredPromise();
		const uploadAllComplete = createDeferredPromise();
		const uploadPreviewPromises = [];

		const uploaderWrapper = new UploaderWrapper({
			uploaderId,
			uploaderOptions: {
				autoUpload,
				maxParallelLoads,
				maxParallelUploads,
				controllerOptions: {
					folderId,
					chat: {
						chatId,
						dialogId,
					},
				},
			},
			customData: {
				chatId,
				dialogId,
				tempMessageId,
				sendAsFile,
				fileParams,
			},
			events: {
				[UploaderWrapper.Event.onFileAddStart]: (event: BaseEvent) => {
					const { file } = event.getData();
					this.#addFileToStore(file, sendAsFile, fileParams);
				},
				[UploaderWrapper.Event.onFileStatusChange]: (event: BaseEvent) => {
					const { file }: { file: UploaderFile } = event.getData();
					const target: UploaderWrapper = event.getTarget();

					// SERVER-origin files (picked from disk) settle at COMPLETE right after preload —
					// there is nothing to upload — so mirror their metadata into the store here too.
					const isLoadedFromDisk = file.getStatus() === UploaderFileStatus.COMPLETE
						&& file.getOrigin() === FileOrigin.SERVER;

					if (file.getStatus() === UploaderFileStatus.PENDING || isLoadedFromDisk)
					{
						this.#updateFileSizeInStore(file);
						this.#updateFilePreviewInStore(file, sendAsFile);

						if (this.#shouldTreatFileAsDocument(file) && !this.#isVoiceRecordUpload(target))
						{
							this.#updateFileTypeInStore(file, FileType.file);
							file.setTreatImageAsFile(true);
							file.setCustomData('sendAsFile', true);
						}
					}

					// The window of an edit reads the state of its batch from the store: the status an
					// UploaderFile keeps is outside Vue reactivity, so a change of it reaches nothing.
					if (isMessageEdit)
					{
						this.#mirrorFileStatus(file);
					}

					if (target.isAllLoadSettled())
					{
						loadAllComplete.resolve();
					}
				},
				[UploaderWrapper.Event.onFileUploadStart]: (event: BaseEvent) => {
					const { file } = event.getData();
					this.#updateFileSizeInStore(file);
					this.emit(UploadingService.event.uploadStart);
				},
				[UploaderWrapper.Event.onFileUploadProgress]: (event: BaseEvent) => {
					const { file } = event.getData();
					this.#updateFileProgress(file.getId(), file.getProgress(), FileStatus.upload);
				},
				[UploaderWrapper.Event.onFileUploadComplete]: async (event: BaseEvent) => {
					const { file } = event.getData();
					const serverFileId: number = Number(file.getServerFileId().toString().slice(1));
					const temporaryFileId: string = file.getId();
					const target: UploaderWrapper = event.getTarget();
					if (this.#isMediaFile(file) || this.#isVoiceRecordUpload(target))
					{
						this.#setFileMapping({ serverFileId, temporaryFileId });
					}

					this.#updateFileProgress(temporaryFileId, file.getProgress(), FileStatus.wait);

					uploadPreviewPromises.push(
						this.#uploadPreview(file),
					);

					this.emit(UploadingService.event.uploadComplete);
				},
				[UploaderWrapper.Event.onFileUploadError]: (event: BaseEvent) => {
					const { error, file } = event.getData();
					const target = event.getTarget();
					const batch: ?SendBatch = this.#getSendBatchByUploaderId(uploaderId);

					if (batch)
					{
						void this.#failSendBatch(batch, error);

						return;
					}

					// a record that did not reach the chat goes back to the panel it was sent from,
					// so the message shown to the sender leaves the feed instead of standing in it
					if (this.#isVoiceRecordUpload(target))
					{
						Logger.error('UploadingService: voice record upload error', error);
						this.emit(UploadingService.event.uploadError);

						this.stop(uploaderId);
						this.#failVoiceRecordSend(target, getVoiceSendFailure(error.getCode()));

						return;
					}

					// an edit has no record of its own to fail, and one bad file does not lose the batch: only that
					// file goes to the error state, and the queue keeps going so the rest still reach the chat folder
					if (isMessageEdit)
					{
						this.#reportUploadError(error, file);

						return;
					}

					this.#setMessageError(target.getCustomData('tempMessageId'));

					target.getFiles().forEach((uploaderFile: UploaderFile) => {
						this.#updateFileProgress(uploaderFile.getId(), 0, FileStatus.error);
					});

					if (this.#isMaxFileSizeExceeded(error))
					{
						Notifier.file.handleUploadError(error);
					}

					Logger.error('UploadingService: upload error', error);
					this.emit(UploadingService.event.uploadError);

					this.stop(uploaderId);
					this.#releaseQueueSlot(uploaderId);
				},
				[UploaderWrapper.Event.onFileUploadCancel]: (event: BaseEvent) => {
					const { tempFileId } = event.getData();
					this.#cancelUpload(tempMessageId, tempFileId);
					this.emit(UploadingService.event.uploadCancel);
				},
				[UploaderWrapper.Event.onUploadComplete]: async (event: BaseEvent) => {
					this.#releaseQueueSlot(uploaderId);

					const target: UploaderWrapper = event.getTarget();
					const batch: ?SendBatch = this.#getSendBatchByUploaderId(uploaderId);
					if (!target.isAllCompleted())
					{
						// the save of an edit waits for this batch, and a queue that ended with a failure never
						// reports done again: the refusal has to reach the caller here or it would wait forever
						if (isMessageEdit)
						{
							this.#settleUploadCompletion(
								uploaderId,
								new Error('UploadingService: the batch failed to upload'),
							);
						}

						return;
					}

					await Promise.all(uploadPreviewPromises);
					// a repeat sends the batch up again, and the promises just waited for must not be waited for twice
					uploadPreviewPromises.length = 0;
					uploadAllComplete.resolve();

					if (batch)
					{
						batch.markUploaderSettled(uploaderId);
						await this.#commitSendBatch(batch);

						return;
					}

					// the holder of an edit outlives its upload: its file ids go into the composition of the update
					if (isMessageEdit)
					{
						this.#settleUploadCompletion(uploaderId);

						return;
					}

					// a refused publication keeps the holder: the retry button repeats the send through it
					if (await this.commitMessage(uploaderId))
					{
						this.#destroyUploader(uploaderId);
					}
				},
			},
		});

		this.#uploadCompletions.set(uploaderId, uploadAllComplete);

		return {
			uploaderWrapper,
			loadAllComplete: loadAllComplete.promise,
			uploadAllComplete: uploadAllComplete.promise,
		};
	}

	prepareFilesOptions(
		files: Array<File | Blob | UploaderFile>,
		options: { chatId: number, dialogId: number },
		sendAsFile: boolean,
	): Array<UploaderWrapperFileOptions>
	{
		return files.map((file: UploaderWrapperFileOptions | UploaderFile) => {
			const id = Utils.text.getUuidV4();

			if (Type.isFunction(file.getBinary))
			{
				const binary = file.getBinary();

				return {
					file: binary,
					options: {
						...file.toJSON(),
						clientPreview: file.getClientPreview(),
						id,
						customData: {
							sendAsFile,
							...options,
						},
						treatImageAsFile: sendAsFile,
						// an own url per copy: toJSON() hands over the source one, which dies with its session
						downloadUrl: Type.isBlob(binary) ? URL.createObjectURL(binary) : file.getDownloadUrl(),
					},
				};
			}

			return {
				file,
				options: {
					id,
					customData: {
						sendAsFile,
						...options,
					},
					downloadUrl: URL.createObjectURL(file),
				},
			};
		});
	}

	async addFiles(params: UploadFilesParams): Promise<{
		uploaderFiles: UploaderFile[],
		uploaderId: string,
		loadAllComplete: Promise<any>,
		uploadAllComplete: Promise<any>,
	}>
	{
		const {
			files,
			dialogId,
			autoUpload,
			sendAsFile = false,
			maxParallelUploads,
			maxParallelLoads,
			fileParams,
		} = params;

		const {
			uploaderWrapper,
			loadAllComplete,
			uploadAllComplete,
		} = await this.#createUploader({
			dialogId,
			autoUpload,
			sendAsFile,
			maxParallelUploads,
			maxParallelLoads,
			fileParams,
		});
		const uploaderId: string = uploaderWrapper.getId();
		const chatId = this.#getChatId(dialogId);

		this.#uploaderWrappers.set(uploaderId, uploaderWrapper);

		const filesOptions = this.prepareFilesOptions(
			files,
			{
				chatId,
				dialogId,
			},
			sendAsFile,
		);

		const uploaderFiles = uploaderWrapper.addFiles(filesOptions);

		return {
			uploaderFiles,
			uploaderId,
			loadAllComplete,
			uploadAllComplete,
		};
	}

	async addFilesFromDisk(params: {
		files: Array<{ id: string, name: string }>,
		dialogId: string,
		sendAsFile?: boolean,
	}): Promise<{
		uploaderFiles: UploaderFile[],
		uploaderId: string,
		loadAllComplete: Promise<any>,
		uploadAllComplete: Promise<any>,
	}>
	{
		const { files, dialogId, sendAsFile = false } = params;

		const {
			uploaderWrapper,
			loadAllComplete,
			uploadAllComplete,
		} = await this.#createUploader({
			dialogId,
			autoUpload: false,
			sendAsFile,
			maxParallelUploads: 1,
			maxParallelLoads: 10,
		});
		const uploaderId: string = uploaderWrapper.getId();

		this.#uploaderWrappers.set(uploaderId, uploaderWrapper);

		const uploaderFiles = uploaderWrapper.addDiskFiles(this.#prepareDiskFileItems(files, {
			dialogId,
			sendAsFile,
		}));

		if (Type.isArrayFilled(uploaderFiles))
		{
			this.#replacePreviewSession({ dialogId, messageId: null }, { uploaderId, origin: 'disk' });
		}
		else
		{
			// nothing was taken in: an empty holder must not become the session the next pick joins
			this.#destroyUploader(uploaderId);
		}

		return {
			uploaderFiles,
			uploaderId,
			loadAllComplete,
			uploadAllComplete,
		};
	}

	/**
	 * The batch of an edit holds two sources at once, so a pick from disk joins it instead of taking its
	 * place, and it keeps the local origin the window needs to accept anything else.
	 */
	async addDiskFilesToPreviewSession(params: AddDiskFilesToPreviewSessionParams): Promise<{
		sessionId: string,
		uploaderFiles: UploaderFile[],
		loadAllComplete: Promise<any>,
	}>
	{
		const { files, dialogId, messageId = null, sendAsFile = false } = params;

		const sessionId: string = await this.createPreviewSession({ dialogId, messageId, origin: 'local' });
		const uploaderWrapper: ?UploaderWrapper = this.#uploaderWrappers.get(sessionId);
		if (!uploaderWrapper)
		{
			return { sessionId, uploaderFiles: [], loadAllComplete: Promise.resolve() };
		}

		const uploaderFiles = uploaderWrapper.addDiskFiles(this.#prepareDiskFileItems(files, {
			dialogId,
			sendAsFile,
		}));

		return {
			sessionId,
			uploaderFiles,
			loadAllComplete: this.#getFilesLoadSettled(uploaderWrapper, uploaderFiles),
		};
	}

	#prepareDiskFileItems(
		files: Array<{ id: string, name: string }>,
		options: { dialogId: string, sendAsFile: boolean },
	): Array<{ id: string, name: string, customData: { [string]: any } }>
	{
		const { dialogId, sendAsFile } = options;
		const chatId = this.#getChatId(dialogId);

		return files.map((file: { id: string, name: string }) => {
			return {
				id: file.id,
				name: file.name,
				customData: {
					diskFileId: file.id,
					sendAsFile,
					chatId,
					dialogId,
				},
			};
		});
	}

	// a holder reports the load of its own batch complete once and never again, so a later portion waits here
	#getFilesLoadSettled(uploaderWrapper: UploaderWrapper, files: UploaderFile[]): Promise<void>
	{
		const isLoadSettled = (): boolean => {
			const heldFileIds: Set<string> = new Set(uploaderWrapper.getFilesIds());

			return files
				.filter((file: UploaderFile) => heldFileIds.has(file.getId()))
				.every((file: UploaderFile) => {
					const status = file.getStatus();

					return SETTLED_UPLOADER_STATUSES.has(status) || FAILED_UPLOADER_STATUSES.has(status);
				});
		};

		if (isLoadSettled())
		{
			return Promise.resolve();
		}

		const uploaderId: string = uploaderWrapper.getId();
		const completion: UploadCompletion = createDeferredPromise();
		const onFileStatusChange = () => {
			if (isLoadSettled())
			{
				completion.resolve();
			}
		};

		const completions: Set<UploadCompletion> = this.#loadCompletions.get(uploaderId) ?? new Set();
		completions.add(completion);
		this.#loadCompletions.set(uploaderId, completions);

		uploaderWrapper.subscribe(UploaderWrapper.Event.onFileStatusChange, onFileStatusChange);

		// the wait is over either way here: with the batch read or with the holder gone from under it
		const loadSettled: Promise<void> = completion.promise.finally(() => {
			uploaderWrapper.unsubscribe(UploaderWrapper.Event.onFileStatusChange, onFileStatusChange);
			this.#forgetLoadCompletion(uploaderId, completion);
		});
		// the refusal of a read nobody waits for any more must not turn into an unhandled rejection
		loadSettled.catch(() => {});

		return loadSettled;
	}

	// the read of a portion hears nothing from a holder that is gone, so its refusal is given here instead
	#settleLoadCompletions(uploaderId: string, error: Error)
	{
		const completions: ?Set<UploadCompletion> = this.#loadCompletions.get(uploaderId);
		this.#loadCompletions.delete(uploaderId);

		completions?.forEach((completion: UploadCompletion) => completion.reject(error));
	}

	#forgetLoadCompletion(uploaderId: string, completion: UploadCompletion)
	{
		const completions: ?Set<UploadCompletion> = this.#loadCompletions.get(uploaderId);
		completions?.delete(completion);

		if (completions?.size === 0)
		{
			this.#loadCompletions.delete(uploaderId);
		}
	}

	/**
	 * Preview session - the single source of truth for a batch being composed in one scope of a
	 * dialog: the draft of a new message or the attachment set of a message being edited.
	 * Its id is the id of the holder uploader, so uploader-scoped helpers accept it as is.
	 */
	async createPreviewSession(params: CreatePreviewSessionParams): Promise<string>
	{
		const { dialogId, messageId = null, origin = 'local' } = params;
		const scope: PreviewSessionScope = { dialogId, messageId };

		const currentSessionId = this.getPreviewSessionId(scope);
		if (currentSessionId)
		{
			return currentSessionId;
		}

		const scopeKey = this.#getPreviewSessionScopeKey(scope);
		const pendingSessionId = this.#previewSessionCreations.get(scopeKey);
		if (pendingSessionId)
		{
			return pendingSessionId;
		}

		const sessionIdPromise = this.#createPreviewSessionHolder(scope, origin);
		this.#previewSessionCreations.set(scopeKey, sessionIdPromise);

		try
		{
			return await sessionIdPromise;
		}
		finally
		{
			this.#previewSessionCreations.delete(scopeKey);
		}
	}

	async #createPreviewSessionHolder(scope: PreviewSessionScope, origin: PreviewSessionOrigin): Promise<string>
	{
		// The holder is never started — composing a batch must not upload anything.
		const { uploaderWrapper } = await this.#createUploader({
			dialogId: scope.dialogId,
			autoUpload: false,
			sendAsFile: false,
			maxParallelUploads: PREVIEW_SESSION_MAX_PARALLEL_UPLOADS,
			maxParallelLoads: PREVIEW_SESSION_MAX_PARALLEL_LOADS,
			messageId: scope.messageId ?? null,
		});

		const uploaderId: string = uploaderWrapper.getId();

		this.#uploaderWrappers.set(uploaderId, uploaderWrapper);
		this.#replacePreviewSession(scope, { uploaderId, origin });

		return uploaderId;
	}

	addFilesToPreviewSession(params: AddFilesToPreviewSessionParams): UploaderFile[]
	{
		const { sessionId, files, sendAsFile = false } = params;

		const session = this.#getPreviewSession(sessionId);
		if (!session)
		{
			return [];
		}

		const uploaderWrapper: UploaderWrapper = this.#uploaderWrappers.get(session.uploaderId);
		const filesOptions = this.prepareFilesOptions(
			files,
			{
				chatId: uploaderWrapper.getCustomData('chatId'),
				dialogId: uploaderWrapper.getCustomData('dialogId'),
			},
			sendAsFile,
		);

		return uploaderWrapper.addFiles(filesOptions);
	}

	getPreviewSessionFiles(sessionId: string): UploaderFile[]
	{
		const session = this.#getPreviewSession(sessionId);

		return session ? this.getFiles(session.uploaderId) : [];
	}

	/**
	 * Uploads a batch composed while editing a message and answers with the id every file of it got in the
	 * chat folder, keyed by the temporary id the batch knows it under. Nothing is published: the message
	 * exists already. The upload starts here and not while composing, so an abandoned batch leaves nothing.
	 */
	async uploadPreviewSession(sessionId: string): Promise<Map<string, string>>
	{
		const uploaderWrapper: ?UploaderWrapper = this.#uploaderWrappers.get(sessionId);
		if (!uploaderWrapper)
		{
			throw new Error('UploadingService: the batch to upload is gone');
		}

		// a batch of nothing but files already on the server is complete as it stands
		if (!uploaderWrapper.isAllCompleted())
		{
			// the promise of this run is taken before the run starts: the verdict replaces the entry
			const completion: ?UploadCompletion = this.#uploadCompletions.get(sessionId);

			this.start(sessionId);
			await completion?.promise;
		}

		return this.#getUploadedFileIds(uploaderWrapper);
	}

	// a batch is uploaded as many times as it takes, and a save must not be met with the verdict of an older run
	#settleUploadCompletion(uploaderId: string, error: ?Error = null)
	{
		const completion: ?UploadCompletion = this.#uploadCompletions.get(uploaderId);
		if (!completion)
		{
			return;
		}

		this.#uploadCompletions.set(uploaderId, createDeferredPromise());

		if (error)
		{
			completion.reject(error);

			return;
		}

		completion.resolve();
	}

	// a file carries the id of its copy in the chat folder with the letter the Disk controller puts in front
	#getUploadedFileIds(uploaderWrapper: UploaderWrapper): Map<string, string>
	{
		const uploadedFileIds: Map<string, string> = new Map();

		uploaderWrapper.getFiles().forEach((file: UploaderFile) => {
			const serverFileId: ?(string | number) = file.getServerFileId();
			if (serverFileId)
			{
				uploadedFileIds.set(file.getId(), serverFileId.toString().slice(1));
			}
		});

		return uploadedFileIds;
	}

	// a bare dialog id addresses the draft scope - the form the send flow has always used
	getPreviewSessionId(scope: PreviewSessionScope | string): ?string
	{
		return this.#previewSessions.get(this.#getPreviewSessionScopeKey(scope))?.uploaderId;
	}

	getPreviewSessionOrigin(sessionId: string): ?PreviewSessionOrigin
	{
		return this.#getPreviewSession(sessionId)?.origin;
	}

	/**
	 * The uploader core has no repeat of its own - a file that failed stays failed - so a repeat is that
	 * file added to the same batch anew, and the caller gets it to put where the failed one stood.
	 */
	retryPreviewSessionFile(params: RemoveFileFromPreviewSessionParams): ?UploaderFile
	{
		const { sessionId, fileId } = params;

		const failedFile: ?UploaderFile = this.getPreviewSessionFiles(sessionId)
			.find((file: UploaderFile) => file.getId() === fileId);
		// a file taken from disk holds no binary of ours to send again
		if (!failedFile?.getBinary())
		{
			return null;
		}

		const [repeatedFile] = this.addFilesToPreviewSession({
			sessionId,
			files: [failedFile],
			sendAsFile: failedFile.getCustomData('sendAsFile') === true,
		});

		this.removeFileFromPreviewSession({ sessionId, fileId });

		return repeatedFile ?? null;
	}

	removeFileFromPreviewSession(params: RemoveFileFromPreviewSessionParams)
	{
		const { sessionId, fileId, removeFromServer = true } = params;

		const session = this.#getPreviewSession(sessionId);
		if (!session)
		{
			return;
		}

		this.#releasePreviewFiles(
			this.getFiles(session.uploaderId).filter((file: UploaderFile) => file.getId() === fileId),
		);

		this.removeFileFromUploader({
			uploaderId: session.uploaderId,
			filesIds: [fileId],
			restartUploading: false,
			removeFromServer,
		});
	}

	/**
	 * A batch belongs to its dialog, not to the consumer that composed it: the same dialog can be open
	 * in more than one place at once, and every consumer that took the session holds a lease on it.
	 */
	leasePreviewSession(sessionId: string, ownerId: string)
	{
		if (!this.#getPreviewSession(sessionId))
		{
			return;
		}

		const owners: Set<string> = this.#previewSessionOwners.get(sessionId) ?? new Set();
		owners.add(ownerId);
		this.#previewSessionOwners.set(sessionId, owners);
	}

	releasePreviewSession(sessionId: string, ownerId: string, options: DestroyUploaderOptions = {})
	{
		const owners: ?Set<string> = this.#previewSessionOwners.get(sessionId);
		if (!owners)
		{
			return;
		}

		owners.delete(ownerId);

		if (owners.size === 0)
		{
			this.destroyPreviewSession(sessionId, options);
		}
	}

	/**
	 * Takes the session out of the registry, keeping its holder alive.
	 * The send flow needs the holder until the last file is read, but from the moment sending starts
	 * the dialog must get a new session instead of joining the batch already on its way. The leases go
	 * with the registry entry: from here on the holder belongs to the send flow alone.
	 */
	unregisterPreviewSession(sessionId: string)
	{
		this.#previewSessionOwners.delete(sessionId);

		const scopeKey = this.#findPreviewSessionScopeKey(sessionId);
		if (scopeKey)
		{
			this.#previewSessions.delete(scopeKey);
		}
	}

	/**
	 * The copies the batch got in the chat folder stay behind by default: by the time a batch is destroyed
	 * they usually belong to a message. A caller that gave the batch up before the save asks for them to go.
	 */
	destroyPreviewSession(sessionId: string, options: DestroyUploaderOptions = {})
	{
		this.unregisterPreviewSession(sessionId);

		// The holder may be gone already — sending from disk destroys it on its own.
		if (!this.#uploaderWrappers.has(sessionId))
		{
			return;
		}

		this.#releasePreviewFiles(this.getFiles(sessionId));
		this.#destroyUploader(sessionId, options);
	}

	/**
	 * Keeps the registry to one batch per scope: the batch being replaced is released here instead of
	 * relying on the caller to do it first. Only the batch of the very same scope is replaced. A batch
	 * already handed over to the send flow is not in the registry any more, so it is never touched.
	 */
	#replacePreviewSession(scope: PreviewSessionScope, session: PreviewSession)
	{
		const scopeKey = this.#getPreviewSessionScopeKey(scope);

		const previousSession: ?PreviewSession = this.#previewSessions.get(scopeKey);
		if (previousSession && previousSession.uploaderId !== session.uploaderId)
		{
			this.destroyPreviewSession(previousSession.uploaderId);
		}

		this.#previewSessions.set(scopeKey, session);
	}

	// the message id goes first: a dialog id may carry the separator itself (an open line id does) and a
	// message id cannot, so the pair and its key map onto each other unambiguously
	#getPreviewSessionScopeKey(scope: PreviewSessionScope | string): string
	{
		const { dialogId, messageId } = Type.isString(scope) ? { dialogId: scope, messageId: null } : scope;

		return `${messageId ?? ''}${PREVIEW_SESSION_SCOPE_SEPARATOR}${dialogId}`;
	}

	#findPreviewSessionScopeKey(sessionId: string): ?string
	{
		const entry = [...this.#previewSessions.entries()].find(([, session]: [string, PreviewSession]) => {
			return session.uploaderId === sessionId;
		});

		return entry?.[0];
	}

	#getPreviewSession(sessionId: string): ?PreviewSession
	{
		const scopeKey = this.#findPreviewSessionScopeKey(sessionId);

		return scopeKey ? this.#previewSessions.get(scopeKey) : undefined;
	}

	/**
	 * Frees what a file of the batch holds outside its uploader: the store record and the object urls
	 * of its previews. Neither Uploader.destroy() nor UploaderFile.remove() releases them.
	 */
	#releasePreviewFiles(files: UploaderFile[])
	{
		files.forEach((file: UploaderFile) => {
			void this.#store.dispatch('files/delete', { id: file.getId() });

			file.revokeClientPreviewUrl();

			const downloadUrl: ?string = file.getDownloadUrl();
			// a file taken from disk carries a server url, only an own object url is ours to revoke
			if (downloadUrl?.startsWith('blob:'))
			{
				URL.revokeObjectURL(downloadUrl);
			}
		});
	}

	async sendDiskFilesFromPreview(params: {
		files: UploaderFile[],
		dialogId: string,
		text?: string,
		replyId?: number,
		sendAsFile?: boolean,
		uploadingId?: string,
		copilot?: ?Object,
	}): Promise<?string>
	{
		const { files, dialogId, text = '', replyId, sendAsFile = false, uploadingId = null } = params;
		// the page the message was sent from, not the one the user is on when the commit goes out
		const { copilot = SendingService.getCopilotParams(dialogId) } = params;
		if (!Type.isArrayFilled(files))
		{
			return null;
		}

		const chatId = this.#getDialog(dialogId).chatId;
		const holderUploaderId: ?string = this.getUploaderIdByFileId(files[0].getId());
		const diskEntries: Array<SendBatchDiskEntry> = files.map((file: UploaderFile) => {
			const diskFileId: string = file.getCustomData('diskFileId');

			return {
				temporaryFileId: file.getId(),
				realFileId: diskFileId.toString().slice(1), // 'n123' => '123'
			};
		});

		const sourceBatch: ?SendBatch = holderUploaderId
			? this.#getSendBatchByUploaderId(holderUploaderId)
			: null;
		const batch: ?SendBatch = this.#getOrCreateSendBatchForDiskFiles({
			uploadingId,
			sourceBatch,
			dialogId,
			diskEntries,
			holderUploaderId,
		});

		if (!batch)
		{
			return null;
		}

		batch.setMessageContext(text, replyId);

		try
		{
			await this.#prepareDiskMessages({
				batch,
				files,
				diskEntries,
				chatId,
				dialogId,
				text,
				replyId,
				sendAsFile,
				copilot,
			});
			await this.#commitSendBatch(batch);
		}
		catch (error)
		{
			Logger.error('UploadingService: failed to prepare disk files for a send batch', error);
			await this.#failSendBatch(batch, error);
			throw error;
		}

		return batch.getId();
	}

	#getOrCreateSendBatchForDiskFiles(params: {
		uploadingId: ?string,
		sourceBatch: ?SendBatch,
		dialogId: string,
		diskEntries: Array<SendBatchDiskEntry>,
		holderUploaderId: ?string,
	}): ?SendBatch
	{
		const { uploadingId, sourceBatch, dialogId, diskEntries, holderUploaderId } = params;
		const batch: ?SendBatch = uploadingId ? this.getSendBatch(uploadingId) : sourceBatch;

		if (batch)
		{
			if (sourceBatch && sourceBatch.getId() !== batch.getId())
			{
				this.releaseSendBatch(sourceBatch.getId());
			}

			batch.addDiskEntries(diskEntries);
			if (holderUploaderId)
			{
				this.#associateUploaderWithBatch(holderUploaderId, batch.getId());
			}

			return batch;
		}

		if (sourceBatch)
		{
			this.releaseSendBatch(sourceBatch.getId());
		}

		return this.registerSendBatch({
			id: uploadingId ?? Utils.text.getUuidV4(),
			dialogId,
			uploaderIds: [],
			diskEntries,
			holderUploaderIds: holderUploaderId ? [holderUploaderId] : [],
		});
	}

	async #prepareDiskMessages(params: {
		batch: SendBatch,
		files: UploaderFile[],
		diskEntries: Array<SendBatchDiskEntry>,
		chatId: number,
		dialogId: string,
		text: string,
		replyId: ?number,
		sendAsFile: boolean,
		copilot: ?Object,
	}): Promise<void>
	{
		const { batch, files, diskEntries, chatId, dialogId, text, replyId, sendAsFile, copilot } = params;
		for (const [index, file] of files.entries())
		{
			const temporaryFileId: string = file.getId();
			if (batch.hasDiskCommitParams(temporaryFileId))
			{
				continue;
			}

			const diskEntry: ?SendBatchDiskEntry = diskEntries.find((entry: SendBatchDiskEntry) => {
				return entry.temporaryFileId === temporaryFileId;
			});
			if (!diskEntry)
			{
				continue;
			}

			const tempMessageId: string = Utils.text.getUuidV4();
			// on this path the disk half of a mixed send is created before the local one, so the first
			// message of the group is a disk one and the caption belongs to it
			const messageText: string = index === 0 ? text : '';

			// eslint-disable-next-line no-await-in-loop
			await this.#sendingService.sendMessageWithFiles({
				tempMessageId,
				fileIds: [temporaryFileId],
				dialogId,
				text: messageText,
				replyId,
			});

			batch.setDiskCommitParams({
				chatId,
				temporaryFileId,
				tempMessageId,
				realFileId: diskEntry.realFileId,
				fromDisk: true,
				messageText,
				sendAsFile,
				replyId,
				copilot,
			});
		}
	}

	async #commitSendBatch(batch: SendBatch): Promise<void>
	{
		if (!batch.startCommitting())
		{
			return;
		}

		for (const uploaderId of batch.getUploaderIds())
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				await this.commitMessage(uploaderId, true);
				batch.markUploaderPublished(uploaderId);
			}
			catch (error)
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#failSendBatch(batch, error);

				return;
			}
		}

		for (const commitParams of batch.getDiskCommitParams())
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				await this.commitFile(commitParams, true);
				batch.markDiskEntryPublished(commitParams.temporaryFileId);
			}
			catch (error)
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#failSendBatch(batch, error);

				return;
			}
		}

		batch.markDone();
		const holderIds: Array<string> = this.#getSendBatchHolderIds(batch.getId());
		this.releaseSendBatch(batch.getId());

		holderIds.forEach((uploaderId: string) => {
			if (this.#uploaderWrappers.has(uploaderId))
			{
				this.#destroyUploader(uploaderId);
			}
		});
	}

	#failSendBatch(batch: SendBatch, error): Promise<void>
	{
		const restError = Type.isFunction(error?.error) ? error.error()?.ex : null;
		const errorCode: ?string = Type.isFunction(error?.getCode) ? error.getCode() : (restError?.error ?? null);
		const customData = Type.isFunction(error?.getCustomData) ? error.getCustomData() : restError;
		const infoHelperCode: ?string = customData?.infoHelperCode ?? null;
		if (!batch.fail(errorCode, infoHelperCode))
		{
			return batch.waitForFailureFinalization();
		}

		const failureFinalization: Promise<void> = this.#finalizeFailedSendBatch(batch, error);
		batch.setFailureFinalization(failureFinalization);

		return failureFinalization;
	}

	async #finalizeFailedSendBatch(batch: SendBatch, error): Promise<void>
	{
		const errorCode: ?string = batch.getErrorCode();

		if (NO_SPACE_ERROR_CODES.has(errorCode))
		{
			await this.#preloadQuotaErrorComponent();
			this.#setQuotaErrorMessage(batch);
		}
		else
		{
			const [firstTempMessageId, ...otherTempMessageIds] = this.#getUnpublishedSendBatchTempMessageIds(batch);
			if (firstTempMessageId)
			{
				this.#setMessageError(firstTempMessageId, batch.getId());
			}
			otherTempMessageIds.forEach((tempMessageId: string) => {
				this.#deleteLoadingMessage(tempMessageId);
			});
		}

		batch.getUnpublishedUploaderIds().forEach((uploaderId: string) => {
			this.getFiles(uploaderId).forEach((file: UploaderFile) => {
				this.#updateFileProgress(file.getId(), 0, FileStatus.error);
			});
		});

		if (errorCode === 'MAX_FILE_SIZE_EXCEEDED')
		{
			Notifier.file.handleUploadError(error);
		}

		Logger.error('UploadingService: send batch failed', error);
		this.emit(UploadingService.event.uploadError);

		const uploaderIds: Set<string> = new Set(batch.getUploaderIds());
		this.#queue = this.#queue.filter((uploaderId: string) => !uploaderIds.has(uploaderId));

		const activeUploadSettlements: Array<Promise<void>> = batch.getUploaderIds().map(async (uploaderId: string) => {
			const uploaderWrapper: ?UploaderWrapper = this.#uploaderWrappers.get(uploaderId);
			this.#settleUploadCompletion(
				uploaderId,
				new Error('UploadingService: the send batch failed'),
			);

			await (uploaderWrapper?.stopAndWaitForActiveUploads() ?? Promise.resolve());
		});

		try
		{
			await Promise.all(activeUploadSettlements);
		}
		finally
		{
			uploaderIds.forEach((uploaderId: string) => this.#releaseQueueSlot(uploaderId));
			await this.#rollbackSendBatch(batch);
		}
	}

	// the banner is the only message component loaded on demand, so the row it takes over stays
	// empty for the whole round trip unless the extension is there beforehand. The swap stays in
	// front of the rest of the finalization on purpose: deferred, it would race a retry and a
	// discard. That puts this wait in front of the single upload slot and of the "sending file"
	// indicator, so it is capped short — a slower network just gets the previous behaviour back
	async #preloadQuotaErrorComponent(): Promise<void>
	{
		let capTimeoutId = null;
		const load: Promise<mixed> = Runtime.loadExtension(UPLOAD_LIMIT_ERROR_EXTENSION)
			.catch((error) => {
				Logger.error('UploadingService: failed to preload the quota error banner', error);
			});
		const cap: Promise<void> = new Promise((resolve: () => void) => {
			capTimeoutId = setTimeout(resolve, UPLOAD_LIMIT_ERROR_PRELOAD_TIMEOUT);
		});

		try
		{
			await Promise.race([load, cap]);
		}
		finally
		{
			clearTimeout(capTimeoutId);
		}
	}

	#setQuotaErrorMessage(batch: SendBatch): void
	{
		const [firstTempMessageId, ...otherTempMessageIds] = this.#getUnpublishedSendBatchTempMessageIds(batch);
		if (!firstTempMessageId)
		{
			return;
		}

		void this.#store.dispatch('messages/update', {
			id: firstTempMessageId,
			fields: {
				error: true,
				componentId: 'UploadLimitErrorMessage',
				componentParams: {
					batchId: batch.getId(),
				},
			},
		});

		otherTempMessageIds.forEach((tempMessageId: string) => {
			this.#deleteLoadingMessage(tempMessageId);
		});
	}

	#getUnpublishedSendBatchTempMessageIds(batch: SendBatch): Array<string>
	{
		const uploaderMessageIds: Array<string> = batch.getUnpublishedUploaderIds()
			.map((uploaderId: string) => this.#uploaderWrappers.get(uploaderId)?.getCustomData('tempMessageId'))
			.filter((tempMessageId: ?string) => Type.isStringFilled(tempMessageId));
		const diskMessageIds: Array<string> = batch.getUnpublishedDiskCommitParams().map((params: FileCommitParams) => {
			return params.tempMessageId;
		});

		return [...new Set([...uploaderMessageIds, ...diskMessageIds])];
	}

	#deleteLoadingMessage(tempMessageId: string): void
	{
		void this.#store.dispatch('messages/deleteLoadingMessageByMessageId', {
			messageId: tempMessageId,
		});
	}

	async #rollbackSendBatch(batch: SendBatch): Promise<void>
	{
		const unpublishedUploaderIds: Array<string> = batch.getUnpublishedUploaderIds();
		const files: Array<UploaderFile> = unpublishedUploaderIds.flatMap((uploaderId: string) => {
			return this.getFiles(uploaderId);
		});
		const binaries: Array<File> = files
			.map((file: UploaderFile) => file.getBinary())
			.filter((binary: ?File) => Type.isFile(binary));

		batch.captureBinarySnapshot(binaries);

		const cleanupResults = await Promise.all(unpublishedUploaderIds.map((uploaderId: string) => {
			return this.#uploaderWrappers.get(uploaderId)?.removeUploadedClientFiles();
		}).map((cleanup: ?Promise<void>) => {
			return Promise.resolve(cleanup).then(
				() => ({ success: true, error: null }),
				(error) => ({ success: false, error }),
			);
		}));
		const failedCleanup = cleanupResults.find((result) => result.success === false);
		if (failedCleanup)
		{
			throw failedCleanup.error;
		}
	}

	async #ensureFailedSendBatchRollback(batch: SendBatch): Promise<boolean>
	{
		const failureFinalization = batch.waitForFailureFinalization();
		try
		{
			await failureFinalization;

			return true;
		}
		catch (error)
		{
			Logger.error('UploadingService: retrying failed send batch rollback', error);
		}

		if (batch.waitForFailureFinalization() !== failureFinalization)
		{
			return this.#ensureFailedSendBatchRollback(batch);
		}

		const rollback = this.#rollbackSendBatch(batch);
		batch.setFailureFinalization(rollback);
		try
		{
			await rollback;

			return true;
		}
		catch (error)
		{
			Logger.error('UploadingService: failed to retry send batch rollback', error);

			return false;
		}
	}

	#getSendBatchHolderIds(batchId: string): Array<string>
	{
		const holderIds: Array<string> = [];
		this.#batchIdsByUploaderId.forEach((currentBatchId: string, uploaderId: string) => {
			if (currentBatchId === batchId)
			{
				holderIds.push(uploaderId);
			}
		});

		return holderIds;
	}

	getFiles(uploaderId): UploaderFile[]
	{
		// an id can outlive its holder: a pick that took nothing in destroys the holder and still
		// hands the id back, so reading by such an id gives an empty batch instead of throwing
		return this.#uploaderWrappers.get(uploaderId)?.getFiles() ?? [];
	}

	#addToQueue(uploaderId: string)
	{
		this.#queue.push(uploaderId);
		this.#processQueue();
	}

	#releaseQueueSlot(uploaderId: string)
	{
		if (this.#uploadingId !== uploaderId)
		{
			return;
		}

		this.#uploadingId = null;
		this.#processQueue();
	}

	#processQueue()
	{
		if (this.#uploadingId !== null)
		{
			return;
		}

		// a holder destroyed while it waited its turn must not take the single queue down with it
		while (this.#queue.length > 0)
		{
			const uploaderId: string = this.#queue.shift();
			const uploaderWrapper: ?UploaderWrapper = this.#uploaderWrappers.get(uploaderId);
			if (uploaderWrapper)
			{
				this.#uploadingId = uploaderId;
				uploaderWrapper.start();

				return;
			}
		}
	}

	start(uploaderId: string)
	{
		this.getFiles(uploaderId).forEach((file: UploaderFile) => {
			// a file already in the chat folder is not uploaded again, so nothing would take its row out of progress
			if (file.getStatus() === UploaderFileStatus.COMPLETE)
			{
				return;
			}

			this.#updateFileProgress(file.getId(), 0, FileStatus.progress);
		});

		this.#addToQueue(uploaderId);
	}

	stop(uploaderId: string)
	{
		this.#uploaderWrappers.get(uploaderId).stop();
	}

	#isMediaFile(file: UploaderFile): boolean
	{
		return (
			isResizableImage(file.getBinary())
			|| (
				file.isVideo()
				&& Type.isStringFilled(file.getPreviewUrl())
			)
		);
	}

	// a video keeps its type even when the browser took no frame from it - the QuickTime container of a
	// .mov gives none - so only what is neither an image nor a video is shown and sent as a document
	#shouldTreatFileAsDocument(file: UploaderFile): boolean
	{
		return !isResizableImage(file.getBinary()) && !file.isVideo();
	}

	#setFileMapping(options: {serverFileId: number, temporaryFileId: string})
	{
		void this.#store.dispatch('files/setTemporaryFileMapping', options);
	}

	checkDiskFolderId(dialogId: string): Promise<number>
	{
		if (this.#getDiskFolderId(dialogId) > 0)
		{
			return Promise.resolve(this.#getDiskFolderId(dialogId));
		}

		if (this.#isRequestingDiskFolderId)
		{
			return this.#diskFolderIdRequestPromise[dialogId];
		}

		this.#diskFolderIdRequestPromise[dialogId] = this.#requestDiskFolderId(dialogId);

		return this.#diskFolderIdRequestPromise[dialogId];
	}

	#requestDiskFolderId(dialogId: string): Promise
	{
		return new Promise((resolve, reject) => {
			this.#isRequestingDiskFolderId = true;

			const chatId = this.#getChatId(dialogId);
			this.#restClient.callMethod(RestMethod.imDiskFolderGet, { chat_id: chatId }).then((response) => {
				const { ID: diskFolderId } = response.data();
				this.#isRequestingDiskFolderId = false;
				void this.#store.dispatch('chats/update', {
					dialogId,
					fields: {
						diskFolderId,
					},
				});
				resolve(diskFolderId);
			}).catch((error) => {
				this.#isRequestingDiskFolderId = false;
				reject(error);
			});
		});
	}

	#appendReplyId(payload: Object, replyId: ?number): Object
	{
		return replyId > 0 ? { ...payload, reply_id: replyId } : payload;
	}

	#appendCopilotParams(payload: Object, copilot: ?Object): Object
	{
		return copilot ? { ...payload, copilot } : payload;
	}

	async commitFile(params: FileCommitParams, throwOnError: boolean = false): Promise<boolean>
	{
		const {
			temporaryFileId,
			tempMessageId,
			chatId,
			realFileId,
			fromDisk,
			messageText = '',
			sendAsFile = false,
			replyId,
			copilot,
		} = params;

		const fileIdParams = {};
		if (fromDisk)
		{
			fileIdParams.disk_id = realFileId;
		}
		else
		{
			fileIdParams.upload_id = realFileId.toString().slice(1);
		}

		const payload = {
			chat_id: chatId,
			message: messageText,
			template_id: tempMessageId,
			file_template_id: temporaryFileId,
			as_file: sendAsFile ? 'Y' : 'N',
			...fileIdParams,
		};

		try
		{
			await this.#restClient.callMethod(
				RestMethod.imDiskFileCommit,
				this.#appendCopilotParams(this.#appendReplyId(payload, replyId), copilot),
			);
		}
		catch (result)
		{
			if (!throwOnError)
			{
				this.#setMessageError(tempMessageId);
				this.#updateFileProgress(temporaryFileId, 0, FileStatus.error);
				this.#notifyCommitError(result);
			}
			console.error('commitFile error', result);

			if (throwOnError)
			{
				throw result;
			}

			return false;
		}

		return true;
	}

	#notifyCommitError(result): void
	{
		const errorDescription = result?.error?.()?.ex?.error_description;
		if (errorDescription)
		{
			Notifier.file.showValidationError(errorDescription);

			return;
		}

		Notifier.onDefaultError();
	}

	/**
	 * Publishes the message of an uploaded batch. A refusal does not escape as a rejection: the message
	 * gets the error flag right here, the way the disk path does it, and the caller learns whether the
	 * batch reached the chat.
	 */
	async commitMessage(uploaderId: string, throwOnError: boolean = false): Promise<boolean>
	{
		const uploader: ?UploaderWrapper = this.#uploaderWrappers.get(uploaderId);
		// the batch was given up before the publication got here: a voice record that came back to its
		// panel takes its holder with it
		if (!uploader)
		{
			return false;
		}

		const chatId = uploader.getCustomData('chatId');
		const sendAsFile = uploader.getCustomData('sendAsFile');
		const text = uploader.getCustomData('text');
		const tempMessageId = uploader.getCustomData('tempMessageId');
		const replyId = uploader.getCustomData('replyId');
		const copilot = uploader.getCustomData('copilot');

		const fileIds = uploader.getServerFilesIds();

		const payload = {
			chat_id: chatId,
			message: text,
			template_id: tempMessageId,
			as_file: sendAsFile ? 'Y' : 'N',
			upload_id: fileIds,
			...this.#getFileParamsPayload(uploader),
		};

		try
		{
			await this.#restClient.callMethod(
				RestMethod.imDiskFileCommit,
				this.#appendCopilotParams(this.#appendReplyId(payload, replyId), copilot),
			);
		}
		catch (result)
		{
			if (!throwOnError)
			{
				this.#handleMessageCommitError(uploader, result);
			}

			if (throwOnError)
			{
				throw result;
			}

			return false;
		}

		// the sender keeps the record until its fate is known, so the send has to report both outcomes
		if (this.#isVoiceRecordUpload(uploader))
		{
			this.emit(UploadingService.event.voiceRecordSent, { uploaderId });
		}

		return true;
	}

	/**
	 * Params the server cannot read from the file itself, keyed by the upload id the commit refers to.
	 * A batch without them adds nothing to the payload: that is every upload but a voice record, and
	 * a record is always a batch of a single file.
	 */
	#getFileParamsPayload(uploader: UploaderWrapper): { file_params?: { [string]: CommitFileParams } }
	{
		const fileParams: ?FileParams = uploader.getCustomData('fileParams');
		if (!fileParams)
		{
			return {};
		}

		const commitParams = this.#toCommitFileParams(fileParams);
		const payloadByFileId = {};
		uploader.getFiles().forEach((file: UploaderFile) => {
			payloadByFileId[file.getServerFileId().toString().slice(1)] = commitParams;
		});

		return { file_params: payloadByFileId };
	}

	#toCommitFileParams(fileParams: FileParams): CommitFileParams
	{
		const commitParams = {};

		if (fileParams.isVoiceNote)
		{
			commitParams.is_voice_note = 'Y';
		}

		if (fileParams.isTranscribable)
		{
			commitParams.is_transcribable = 'Y';
		}

		if (fileParams.durationSeconds > 0)
		{
			commitParams.duration = fileParams.durationSeconds;
		}

		return commitParams;
	}

	#handleMessageCommitError(uploader: UploaderWrapper, result): void
	{
		if (this.#isVoiceRecordUpload(uploader))
		{
			Logger.error('UploadingService: voice record commit error', result);
			this.#failVoiceRecordSend(uploader, getVoiceSendFailure(this.#getRestErrorCode(result)));

			return;
		}

		this.#setMessageError(uploader.getCustomData('tempMessageId'));

		uploader.getFiles().forEach((file: UploaderFile) => {
			this.#updateFileProgress(file.getId(), 0, FileStatus.error);
		});

		this.#notifyCommitError(result);
		console.error('commitMessage error', result);
	}

	#isVoiceRecordUpload(uploader: UploaderWrapper): boolean
	{
		const fileParams: ?FileParams = uploader.getCustomData('fileParams');

		return fileParams?.isVoiceNote === true;
	}

	#isVoiceRecordUploader(uploaderId: string): boolean
	{
		const uploader: ?UploaderWrapper = this.#uploaderWrappers.get(uploaderId);

		return uploader ? this.#isVoiceRecordUpload(uploader) : false;
	}

	#getRestErrorCode(result): ?string
	{
		return result?.error?.()?.ex?.error;
	}

	/**
	 * A voice record that did not reach the chat is not left in the feed as a failed message: the panel
	 * it was sent from takes it back with the reason of the refusal, so the record is never lost and the
	 * user is never left thinking it was sent. The batch behind the record is given up here - the send
	 * starts anew from the panel.
	 */
	#failVoiceRecordSend(uploader: UploaderWrapper, failure: string): void
	{
		const uploaderId: string = uploader.getId();

		this.#releasePreviewFiles(uploader.getFiles());
		this.#removeTempMessage(uploader.getCustomData('tempMessageId'));
		this.#destroyUploader(uploaderId);

		this.emit(UploadingService.event.voiceRecordSendFailed, {
			dialogId: uploader.getCustomData('dialogId'),
			uploaderId,
			failure,
		});
	}

	async #uploadPreview(file: UploaderFile): Promise
	{
		const needPreview = this.#getFileType(file) === FileType.video || file.isAnimated();
		if (!needPreview)
		{
			return Promise.resolve();
		}

		const id = file.getServerFileId().toString().slice(1);
		const previewFile = file.getClientPreview();
		if (!previewFile)
		{
			file.setCustomData('sendAsFile', true);

			return Promise.resolve();
		}

		const formData = new FormData();
		formData.append('id', id);
		formData.append('previewFile', previewFile, `preview_${file.getName()}.jpg`);

		return runAction(RestMethod.imDiskFilePreviewUpload, { data: formData })
			.catch(([error]) => {
				console.error('imDiskFilePreviewUpload request error', error);
			});
	}

	#updateFileProgress(id: string, progress: number, status: string)
	{
		void this.#store.dispatch('files/update', {
			id,
			fields: {
				progress: (progress === 100 ? 99 : progress),
				status,
			},
		});
	}

	// the three states the save of an edit is decided by: failed, stopped moving, still on its way
	#mirrorFileStatus(file: UploaderFile)
	{
		const status: string = (() => {
			if (FAILED_UPLOADER_STATUSES.has(file.getStatus()))
			{
				return FileStatus.error;
			}

			return SETTLED_UPLOADER_STATUSES.has(file.getStatus()) ? FileStatus.wait : FileStatus.progress;
		})();

		void this.#store.dispatch('files/update', { id: file.getId(), fields: { status } });
	}

	#cancelUpload(tempMessageId: string, tempFileId)
	{
		if (!this.#store.getters['messages/getById'](tempMessageId))
		{
			return;
		}

		void this.#store.dispatch('files/delete', { id: tempFileId });
		this.#removeTempMessage(tempMessageId);
	}

	/**
	 * Takes the message shown to the sender out of the feed and leaves the recent item on the message
	 * before it - or hides the item altogether, when the chat is left with no messages at all.
	 */
	#removeTempMessage(tempMessageId: string)
	{
		const message: ImModelMessage = this.#store.getters['messages/getById'](tempMessageId);
		if (!message)
		{
			return;
		}

		void this.#store.dispatch('messages/delete', { id: tempMessageId });

		const chat: ImModelChat = this.#store.getters['chats/getByChatId'](message.chatId);
		const lastMessageId: string | number | null = this.#store.getters['messages/findLastChatMessageId'](
			message.chatId,
		);

		if (Type.isString(lastMessageId) || Type.isNumber(lastMessageId))
		{
			void this.#store.dispatch('recent/update', {
				dialogId: chat.dialogId,
				fields: { messageId: lastMessageId },
			});
		}
		else
		{
			void this.#store.dispatch('recent/hide', { dialogId: chat.dialogId });
		}
	}

	#getFileType(file: UploaderFile): string
	{
		if (isResizableImage(file.getBinary()))
		{
			return FileType.image;
		}

		if (file.isVideo())
		{
			return FileType.video;
		}

		if (file.getType().startsWith('audio'))
		{
			return FileType.audio;
		}

		return FileType.file;
	}

	#addFileToStore(file: UploaderFile, sendAsFile: boolean, fileParams: ?FileParams)
	{
		const fileType = this.#getFileType(file);
		const currentUser = this.#getCurrentUser();
		const isFile = ![FileType.image, FileType.video].includes(fileType);

		void this.#store.dispatch('files/add', {
			id: file.getId(),
			name: file.getName(),
			size: file.getSize(),
			type: fileType,
			extension: file.getExtension(),
			chatId: file.getCustomData('chatId'),
			authorId: currentUser.id,
			authorName: currentUser.name,
			status: file.isFailed() ? FileStatus.error : FileStatus.wait,
			progress: 0,
			urlDownload: file.getDownloadUrl(),
			...(() => {
				if (isFile || sendAsFile)
				{
					return { image: false };
				}

				return {};
			})(),
			...this.#toTemporaryVoiceFields(fileParams),
		});
	}

	/**
	 * The temporary file stands in for the record until the server confirms the upload. Everything
	 * that names the file outside the message - the chat list first of all - reads it from the model,
	 * and a record without these fields is treated there as a plain file for as long as it uploads.
	 */
	#toTemporaryVoiceFields(fileParams: ?FileParams): {
		isVoiceNote?: boolean,
		isTranscribable?: boolean,
		duration?: number,
	}
	{
		if (fileParams?.isVoiceNote !== true)
		{
			return {};
		}

		return {
			isVoiceNote: true,
			isTranscribable: fileParams.isTranscribable === true,
			duration: fileParams.durationSeconds,
		};
	}

	#updateFilePreviewInStore(file: UploaderFile, sendAsFile: boolean)
	{
		void this.#store.dispatch('files/update', {
			id: file.getId(),
			fields: {
				urlPreview: (() => {
					if (file.isImage())
					{
						return file.getPreviewUrl() || file.getDownloadUrl();
					}

					return file.getPreviewUrl();
				})(),
				image: this.#getFilePreviewSize(file, sendAsFile),
			},
		});
	}

	// `false` is how a file without a preview of its own is written down: a video the browser took no
	// frame from keeps its type and is drawn as a gallery item without one
	#getFilePreviewSize(file: UploaderFile, sendAsFile: boolean): { width: number, height: number } | false
	{
		const hasPreview = Type.isStringFilled(file.getPreviewUrl());
		if (sendAsFile || (file.isVideo() && !hasPreview))
		{
			return false;
		}

		return {
			width: file.getPreviewWidth(),
			height: file.getPreviewHeight(),
		};
	}

	#updateFileTypeInStore(file: UploaderFile, type: string)
	{
		void this.#store.dispatch('files/update', {
			id: file.getId(),
			fields: {
				type,
			},
		});
	}

	#updateFileSizeInStore(file: UploaderFile)
	{
		void this.#store.dispatch('files/update', {
			id: file.getId(),
			fields: {
				size: file.getSize(),
			},
		});
	}

	#getDiskFolderId(dialogId: string): number
	{
		return this.#getDialog(dialogId).diskFolderId;
	}

	#getDialog(dialogId: string): ImModelChat
	{
		return this.#store.getters['chats/get'](dialogId);
	}

	#getCurrentUser(): ImModelUser
	{
		const userId = Core.getUserId();

		return this.#store.getters['users/get'](userId);
	}

	#getChatId(dialogId: string): ?number
	{
		return this.#getDialog(dialogId)?.chatId;
	}

	#setMessagesText(uploaderId: string, text: string)
	{
		this.#uploaderWrappers.get(uploaderId).setCustomData('text', text);
	}

	#setMessagesReplyId(uploaderId: string, replyId: ?number)
	{
		if (replyId > 0)
		{
			this.#uploaderWrappers.get(uploaderId).setCustomData('replyId', replyId);
		}
	}

	// the commit goes out after the upload, when the user may be on another page already
	#setMessagesCopilotParams(uploaderId: string, sentCopilot: ?Object | void)
	{
		const uploader: UploaderWrapper = this.#uploaderWrappers.get(uploaderId);
		const copilot = sentCopilot === undefined
			? SendingService.getCopilotParams(uploader.getCustomData('dialogId'))
			: sentCopilot;
		if (copilot)
		{
			uploader.setCustomData('copilot', copilot);
		}
	}

	// a caller that awaits between the send and this call hands over the copilot params taken at the send
	sendMessageWithFiles(params: { uploaderId: string, text: string, replyId?: number, copilot?: ?Object })
	{
		const { uploaderId, text, replyId, copilot } = params;
		this.#getSendBatchByUploaderId(uploaderId)?.setMessageContext(text, replyId);

		this.#setMessagesText(uploaderId, text);
		this.#setMessagesReplyId(uploaderId, replyId);
		this.#setMessagesCopilotParams(uploaderId, copilot);
		this.#tryToSendMessage(uploaderId);
	}

	#createMessageFromFiles(uploaderId): {
		text: string,
		dialogId: string,
		tempMessageId: string,
		fileIds: [],
		replyId: ?number,
	}
	{
		const fileIds = [];
		const files = this.getFiles(uploaderId);
		files.forEach((file) => {
			if (!file.getError())
			{
				fileIds.push(file.getId());
			}
		});

		const text = this.#uploaderWrappers.get(uploaderId).getCustomData('text');
		const dialogId = this.#uploaderWrappers.get(uploaderId).getCustomData('dialogId');
		const tempMessageId = this.#uploaderWrappers.get(uploaderId).getCustomData('tempMessageId');
		const replyId = this.#uploaderWrappers.get(uploaderId).getCustomData('replyId');

		return {
			fileIds,
			tempMessageId,
			dialogId,
			text,
			replyId,
		};
	}

	#tryToSendMessage(uploaderId: string)
	{
		const message = this.#createMessageFromFiles(uploaderId);
		void this.#sendingService.sendMessageWithFiles(message);
		this.start(uploaderId);
	}

	// What a failed file reports on its own, with no message of a batch to fail along with it.
	#reportUploadError(error: UploaderError, file: ?UploaderFile)
	{
		if (file)
		{
			this.#updateFileProgress(file.getId(), 0, FileStatus.error);
		}

		if (this.#isMaxFileSizeExceeded(error))
		{
			Notifier.file.handleUploadError(error);
		}

		Logger.error('UploadingService: upload error', error);
		this.emit(UploadingService.event.uploadError);
	}

	#isMaxFileSizeExceeded(error: UploaderError): boolean
	{
		return error.getCode() === 'MAX_FILE_SIZE_EXCEEDED';
	}

	#setMessageError(tempMessageId: string, batchId: ?string = null)
	{
		void this.#store.dispatch('messages/update', {
			id: tempMessageId,
			fields: {
				error: true,
				...(batchId ? { componentParams: { batchId } } : {}),
			},
		});
	}

	getUploaderIdByFileId(fileId: string | number): ?string
	{
		const uploaderIds: Array<string> = [...this.#uploaderWrappers.keys()];

		return uploaderIds.find((uploaderId: string) => {
			return this.getFiles(uploaderId).some((file: UploaderFile) => {
				return file.getId() === fileId;
			});
		});
	}

	// The copy a file got in the chat folder goes with it by default - what the uploader core does when it
	// is asked without options. Only the window of an edit whose composition reached the server says otherwise.
	removeFileFromUploader(options: {
		uploaderId: string,
		filesIds: Array<string>,
		restartUploading: boolean,
		removeFromServer?: boolean,
	})
	{
		const { uploaderId, filesIds, restartUploading = false, removeFromServer = true } = options;

		const files = this.#uploaderWrappers.get(uploaderId).getFiles().filter((file: UploaderFile) => {
			return filesIds.includes(file.getId());
		});

		files.forEach((file: UploaderFile) => {
			// the key is the one UploaderFile.remove() reads, and it is not the one Uploader.destroy() reads
			file.remove({ removeFromServer });
			file.abort();
		});

		if (restartUploading)
		{
			const [firstFile] = this.getFiles(uploaderId);
			if (firstFile)
			{
				firstFile.upload();
			}
			else
			{
				this.#queue = this.#queue.filter((queuedId: string) => queuedId !== uploaderId);
				this.#releaseQueueSlot(uploaderId);
			}
		}

		if (this.getFiles(uploaderId).length === 0)
		{
			void this.#dropEmptiedUploaderFromSendBatch(uploaderId);
		}
	}

	/**
	 * An emptied holder never reports done again, so the group has to stop counting on it:
	 * either the rest of the group goes out now, or nothing is left of the group at all.
	 */
	async #dropEmptiedUploaderFromSendBatch(uploaderId: string): Promise<void>
	{
		const batch: ?SendBatch = this.#getSendBatchByUploaderId(uploaderId);
		// a holder of an edit is only attached to the group, never a part of it: its own panel answers for it
		if (!batch || !batch.hasUploader(uploaderId) || batch.getState() !== 'uploading')
		{
			return;
		}

		batch.dropUploader(uploaderId);
		this.#batchIdsByUploaderId.delete(uploaderId);

		if (batch.isEmpty())
		{
			this.releaseSendBatch(batch.getId());

			return;
		}

		await this.#commitSendBatch(batch);
	}

	#destroyUploader(uploaderId: string, options: DestroyUploaderOptions = {})
	{
		const batchId: ?string = this.#batchIdsByUploaderId.get(uploaderId);
		// the save of an edit waits for the verdict of the current run, and Uploader.destroy() publishes none:
		// the refusal has to be given here, before the entry goes, or the caller waits forever
		const destroyed = new Error('UploadingService: the batch was destroyed');
		this.#settleUploadCompletion(uploaderId, destroyed);
		// a portion still being read waits on the same holder, and no event of it is coming any more either
		this.#settleLoadCompletions(uploaderId, destroyed);

		this.#uploaderWrappers.get(uploaderId).destroy(options);
		this.#uploaderWrappers.delete(uploaderId);
		this.#uploadCompletions.delete(uploaderId);
		// a group that outlives this holder must not keep waiting for a verdict it will never get
		const destroyedFrom: ?SendBatch = batchId ? this.#batches.get(batchId) : null;
		if (destroyedFrom?.getState() === 'uploading')
		{
			destroyedFrom.dropUploader(uploaderId);
		}
		this.#batchIdsByUploaderId.delete(uploaderId);
		this.#queue = this.#queue.filter((queuedId: string) => queuedId !== uploaderId);

		if (batchId && this.#getSendBatchHolderIds(batchId).length === 0)
		{
			this.releaseSendBatch(batchId);
		}

		// the verdict of the destroyed run never comes, so the single queue has to be let go of here
		this.#releaseQueueSlot(uploaderId);
	}

	async retry(uploaderId: string)
	{
		const uploaderWrapper = this.#uploaderWrappers.get(uploaderId);
		if (!uploaderWrapper)
		{
			// a message of files taken from disk keeps no holder: there are no binaries of ours to send again
			Notifier.onDefaultError();
			Logger.error('UploadingService: there is no batch to repeat the send with', uploaderId);

			return;
		}

		const dialogId = uploaderWrapper.getCustomData('dialogId');
		const text = uploaderWrapper.getCustomData('text');
		const tempMessageId = uploaderWrapper.getCustomData('tempMessageId');
		const sendAsFile = uploaderWrapper.getCustomData('sendAsFile');
		const replyId = uploaderWrapper.getCustomData('replyId');
		const fileParams = uploaderWrapper.getCustomData('fileParams');

		const binaryFiles: Array<File> = uploaderWrapper.getBinaryFiles();

		const { uploaderId: newUploaderId, loadAllComplete } = await this.addFiles({
			dialogId,
			files: binaryFiles,
			sendAsFile,
			fileParams,
		});

		void this.#store.dispatch('messages/deleteLoadingMessageByMessageId', {
			messageId: tempMessageId,
		});

		await loadAllComplete;

		this.sendMessageWithFiles({
			uploaderId: newUploaderId,
			text,
			replyId,
		});

		this.#destroyUploader(uploaderId);
	}

	async retryBatch(batchId: string, upload: RetryBatchUpload): Promise<?string>
	{
		const batch: ?SendBatch = this.getSendBatch(batchId);
		if (
			!batch
			|| batch.getState() !== 'failed'
			|| batch.isDiscardRequested()
			|| this.#retryingBatchIds.has(batchId)
		)
		{
			return null;
		}

		this.#retryingBatchIds.add(batchId);
		try
		{
			if (!await this.#ensureFailedSendBatchRollback(batch))
			{
				return null;
			}

			if (batch.isDiscardRequested() || this.getSendBatch(batchId) !== batch)
			{
				return null;
			}

			return await this.#retryFailedBatch(batch, upload);
		}
		finally
		{
			this.#retryingBatchIds.delete(batchId);
		}
	}

	async #retryFailedBatch(batch: SendBatch, upload: RetryBatchUpload): Promise<?string>
	{
		const binarySnapshot: Array<File> = batch.getBinarySnapshot();
		const dialogId: string = batch.getDialogId();
		// the caption belongs to the first message of the group and must not be sent twice, while the
		// reply binds every message of the group - the way the first send does
		const text: string = batch.hasPublishedPortions() ? '' : batch.getText();
		const replyId: ?number = batch.getReplyId();
		const diskEntries: Array<SendBatchDiskEntry> = batch.getUnpublishedDiskEntries();
		const oldHolderIds: Array<string> = this.#getSendBatchHolderIds(batch.getId());
		const sendAsFile: boolean = batch.getUnpublishedUploaderIds().some((uploaderId: string) => {
			return this.#uploaderWrappers.get(uploaderId)?.getCustomData('sendAsFile') === true;
		}) || batch.getUnpublishedDiskCommitParams().some((params: FileCommitParams) => params.sendAsFile);

		const uploadResult: RetryBatchUploadResult = await this.#createRetriedUpload(upload, {
			files: binarySnapshot,
			dialogId,
			autoUpload: false,
			sendAsFile,
		});
		void uploadResult.uploadAllComplete.catch(() => {});
		if (batch.isDiscardRequested())
		{
			this.#discardRetriedSendBatch(uploadResult);

			return null;
		}

		let newBatch: ?SendBatch = null;
		try
		{
			newBatch = await this.#prepareRetriedSendBatch({
				uploadResult,
				diskEntries,
				text,
				replyId,
				sendAsFile,
				dialogId,
			});
		}
		catch (error)
		{
			this.#discardRetriedSendBatch(uploadResult);

			throw error;
		}

		if (batch.isDiscardRequested())
		{
			this.#discardRetriedSendBatch(uploadResult);

			return null;
		}

		try
		{
			await uploadResult.loadAllComplete;
		}
		catch (error)
		{
			this.#discardRetriedSendBatch(uploadResult);

			throw error;
		}

		if (batch.isDiscardRequested())
		{
			this.#discardRetriedSendBatch(uploadResult);

			return null;
		}

		this.#replaceFailedSendBatch(batch, oldHolderIds);
		await this.#startRetriedSendBatch({ batch: newBatch, uploadResult, text, replyId });

		return uploadResult.uploadingId;
	}

	async #createRetriedUpload(
		upload: RetryBatchUpload,
		params: RetryBatchUploadParams,
	): Promise<RetryBatchUploadResult>
	{
		try
		{
			return await upload(params);
		}
		catch (error)
		{
			Logger.error('UploadingService: failed to recreate a send batch', error);

			throw error;
		}
	}

	#discardRetriedSendBatch(uploadResult: RetryBatchUploadResult): void
	{
		const batch: ?SendBatch = this.getSendBatch(uploadResult.uploadingId);
		batch?.getDiskCommitParams().forEach((params: FileCommitParams) => {
			this.#deleteLoadingMessage(params.tempMessageId);
		});
		this.releaseSendBatch(uploadResult.uploadingId);
		uploadResult.uploaderIds.forEach((uploaderId: string) => {
			if (this.#uploaderWrappers.has(uploaderId))
			{
				this.#destroyUploader(uploaderId);
			}
		});
	}

	#replaceFailedSendBatch(batch: SendBatch, oldHolderIds: Array<string>): void
	{
		this.#getUnpublishedSendBatchTempMessageIds(batch).forEach((tempMessageId: string) => {
			this.#deleteLoadingMessage(tempMessageId);
		});
		this.releaseSendBatch(batch.getId());
		oldHolderIds.forEach((uploaderId: string) => {
			if (this.#uploaderWrappers.has(uploaderId))
			{
				this.#destroyUploader(uploaderId);
			}
		});
	}

	async #startRetriedSendBatch(params: {
		batch: SendBatch,
		uploadResult: RetryBatchUploadResult,
		text: string,
		replyId: ?number,
	}): Promise<void>
	{
		const { batch, uploadResult, text, replyId } = params;
		uploadResult.uploaderIds.forEach((uploaderId: string, index: number) => {
			this.sendMessageWithFiles({
				uploaderId,
				text: index === 0 ? text : '',
				replyId,
			});
		});

		if (uploadResult.uploaderIds.length === 0)
		{
			await this.#commitSendBatch(batch);
		}
	}

	async #prepareRetriedSendBatch(params: {
		uploadResult: RetryBatchUploadResult,
		diskEntries: Array<SendBatchDiskEntry>,
		text: string,
		replyId: ?number,
		sendAsFile: boolean,
		dialogId: string,
	}): Promise<SendBatch>
	{
		const { uploadResult, diskEntries, text, replyId, sendAsFile, dialogId } = params;
		let newBatch: ?SendBatch = this.getSendBatch(uploadResult.uploadingId);
		if (!newBatch && uploadResult.uploaderIds.length === 0 && Type.isArrayFilled(diskEntries))
		{
			newBatch = this.registerSendBatch({
				id: uploadResult.uploadingId,
				dialogId,
				uploaderIds: [],
				diskEntries,
			});
		}

		if (!newBatch)
		{
			throw new Error('UploadingService: the repeated send batch was not registered');
		}

		newBatch.addDiskEntries(diskEntries);
		newBatch.setMessageContext(text, replyId);
		await this.#prepareRetriedDiskMessages({ batch: newBatch, text, replyId, sendAsFile });

		return newBatch;
	}

	async #prepareRetriedDiskMessages(params: {
		batch: SendBatch,
		text: string,
		replyId: ?number,
		sendAsFile: boolean,
	}): Promise<void>
	{
		const { batch, text, replyId, sendAsFile } = params;
		const chatId: ?number = this.#getChatId(batch.getDialogId());
		if (!Type.isNumber(chatId))
		{
			throw new TypeError('UploadingService: the repeated send batch has no chat');
		}

		const copilot = SendingService.getCopilotParams(batch.getDialogId());

		for (const [index, entry] of batch.getDiskEntries().entries())
		{
			const tempMessageId: string = Utils.text.getUuidV4();
			const messageText: string = batch.getUploaderIds().length === 0 && index === 0 ? text : '';

			// eslint-disable-next-line no-await-in-loop
			await this.#sendingService.sendMessageWithFiles({
				tempMessageId,
				fileIds: [entry.temporaryFileId],
				dialogId: batch.getDialogId(),
				text: messageText,
				replyId,
			});

			batch.setDiskCommitParams({
				chatId,
				temporaryFileId: entry.temporaryFileId,
				tempMessageId,
				realFileId: entry.realFileId,
				fromDisk: true,
				messageText,
				sendAsFile,
				replyId,
				copilot,
			});
		}
	}
}
