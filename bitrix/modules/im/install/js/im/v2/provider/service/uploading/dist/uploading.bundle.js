/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_core_events, ui_uploader_core, im_v2_application_core, im_v2_const, im_v2_lib_logger, im_v2_lib_notifier, im_v2_lib_rest, im_v2_lib_utils, im_v2_provider_service_sending, im_v2_lib_desktopApi) {
	'use strict';

	class SendBatch {
		#id;
		#dialogId;
		#uploaderIds;
		#tempMessageIds;
		#diskEntries;
		#binarySnapshot;
		#text;
		#replyId;
		#state;
		#errorCode;
		#infoHelperCode;
		#failureFinalization = Promise.resolve();
		#discardRequested = false;
		#discardPromise = null;
		#settledUploaderIds = new Set();
		#diskCommitParams = new Map();
		#publishedUploaderIds = new Set();
		#publishedDiskEntryIds = new Set();
		#binarySnapshotCaptured = false;
		constructor(params) {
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
		getId() {
			return this.#id;
		}
		getDialogId() {
			return this.#dialogId;
		}
		getUploaderIds() {
			return [...this.#uploaderIds];
		}
		getTempMessageIds() {
			return [...this.#tempMessageIds];
		}
		getDiskEntries() {
			return [...this.#diskEntries];
		}
		getBinarySnapshot() {
			return [...this.#binarySnapshot];
		}
		getText() {
			return this.#text;
		}
		getReplyId() {
			return this.#replyId;
		}
		getState() {
			return this.#state;
		}
		getErrorCode() {
			return this.#errorCode;
		}
		getInfoHelperCode() {
			return this.#infoHelperCode;
		}
		setFailureFinalization(promise) {
			this.#failureFinalization = promise;
			void promise.catch(() => {});
		}
		waitForFailureFinalization() {
			return this.#failureFinalization;
		}
		requestDiscard() {
			this.#discardRequested = true;
		}
		cancelDiscard() {
			this.#discardRequested = false;
		}
		isDiscardRequested() {
			return this.#discardRequested;
		}
		setDiscardPromise(promise) {
			this.#discardPromise = promise;
		}
		clearDiscardPromise() {
			this.#discardPromise = null;
		}
		getDiscardPromise() {
			return this.#discardPromise;
		}
		hasUploader(uploaderId) {
			return this.#uploaderIds.includes(uploaderId);
		}
		setMessageContext(text, replyId) {
			if (text !== '') {
				this.#text = text;
			}
			if (replyId > 0) {
				this.#replyId = replyId;
			}
		}
		addDiskEntries(entries) {
			const existingIds = new Set(this.#diskEntries.map(entry => entry.temporaryFileId));
			entries.forEach(entry => {
				if (!existingIds.has(entry.temporaryFileId)) {
					this.#diskEntries.push(entry);
					existingIds.add(entry.temporaryFileId);
				}
			});
		}
		setDiskCommitParams(params) {
			this.#diskCommitParams.set(params.temporaryFileId, params);
		}
		hasDiskCommitParams(temporaryFileId) {
			return this.#diskCommitParams.has(temporaryFileId);
		}
		getDiskCommitParams() {
			const params = [];
			this.#diskEntries.forEach(entry => {
				const commitParams = this.#diskCommitParams.get(entry.temporaryFileId);
				if (commitParams) {
					params.push(commitParams);
				}
			});
			return params;
		}
		markUploaderPublished(uploaderId) {
			this.#publishedUploaderIds.add(uploaderId);
		}
		getUnpublishedUploaderIds() {
			return this.#uploaderIds.filter(uploaderId => !this.#publishedUploaderIds.has(uploaderId));
		}
		markDiskEntryPublished(temporaryFileId) {
			this.#publishedDiskEntryIds.add(temporaryFileId);
		}
		getUnpublishedDiskEntries() {
			return this.#diskEntries.filter(entry => {
				return !this.#publishedDiskEntryIds.has(entry.temporaryFileId);
			});
		}
		getUnpublishedDiskCommitParams() {
			return this.getDiskCommitParams().filter(params => {
				return !this.#publishedDiskEntryIds.has(params.temporaryFileId);
			});
		}
		hasPublishedPortions() {
			return this.#publishedUploaderIds.size > 0 || this.#publishedDiskEntryIds.size > 0;
		}
		areAllDiskEntriesPrepared() {
			return this.#diskEntries.every(entry => {
				return this.#diskCommitParams.has(entry.temporaryFileId);
			});
		}

		/**
		 * Takes a holder that lost all of its files out of the group. A holder emptied by a cancel
		 * gets no completion event of its own any more, so a group left waiting for it would keep
		 * the rest of its messages unpublished forever.
		 */
		dropUploader(uploaderId) {
			this.#uploaderIds = this.#uploaderIds.filter(currentId => currentId !== uploaderId);
			this.#settledUploaderIds.delete(uploaderId);
			this.#publishedUploaderIds.delete(uploaderId);
		}
		isEmpty() {
			return this.#uploaderIds.length === 0 && this.#diskEntries.length === 0;
		}
		markUploaderSettled(uploaderId) {
			if (this.hasUploader(uploaderId)) {
				this.#settledUploaderIds.add(uploaderId);
			}
		}
		areAllUploadersSettled() {
			return this.#uploaderIds.every(uploaderId => this.#settledUploaderIds.has(uploaderId));
		}
		setBinarySnapshot(files) {
			this.#binarySnapshot = [...files];
		}
		captureBinarySnapshot(files) {
			if (this.#binarySnapshotCaptured) {
				return;
			}
			this.#binarySnapshot = [...files];
			this.#binarySnapshotCaptured = true;
		}
		fail(errorCode, infoHelperCode = null) {
			if (this.#state === 'failed' || this.#state === 'done') {
				return false;
			}
			this.#state = 'failed';
			this.#errorCode = errorCode;
			this.#infoHelperCode = infoHelperCode;
			return true;
		}
		startCommitting() {
			if (this.#state !== 'uploading' || !this.areAllUploadersSettled() || !this.areAllDiskEntriesPrepared()) {
				return false;
			}
			this.#state = 'committing';
			return true;
		}
		markDone() {
			this.#state = 'done';
		}
	}

	class UploaderVideoCompressionFilter extends ui_uploader_core.Filter {
		#store = null;
		constructor(...args) {
			super(...args);
			this.#store = im_v2_application_core.Core.getStore();
		}
		async apply(file) {
			if (file.isVideo() && !file.shouldTreatImageAsFile() && im_v2_lib_desktopApi.DesktopApi.isMediaCompressorAvailable()) {
				await this.setModelFileStatus(file.getId(), im_v2_const.FileStatus.preparing);
				const compressor = im_v2_lib_desktopApi.DesktopApi.createMediaCompressor();
				const cancelPromise = new Promise(resolve => {
					file.subscribeOnce(ui_uploader_core.FileEvent.REMOVE_COMPLETE, () => {
						compressor.cancel();
						compressor.removeCompressedFile();
						file.remove();
						resolve(null);
					});
				});
				const compressedFile = await Promise.race([compressor.compress(file.getBinary()), cancelPromise]);
				if (compressedFile) {
					file.setFile(compressedFile);
					file.setName(compressedFile.name);
					file.subscribeOnce(ui_uploader_core.FileEvent.UPLOAD_COMPLETE, () => {
						compressor.removeCompressedFile();
					});
				}
			}
		}
		setModelFileStatus(id, status) {
			return this.#store.dispatch('files/update', {
				id,
				fields: {
					status
				}
			});
		}
	}

	class UploaderWrapper extends main_core_events.EventEmitter {
		static EVENT_NAMESPACE = 'BX.Messenger.v2.Service.Uploading.UploaderWrapper';
		static CONTROLLER = 'disk.uf.integration.diskUploaderController';
		static Event = {
			onFileAddStart: 'onFileAddStart',
			onFileAdd: 'onFileAdd',
			onFileLoadComplete: 'onFileLoadComplete',
			onFileStateChange: 'onFileStateChange',
			onFileStatusChange: 'onFileStatusChange',
			onFileUploadStart: 'onFileUploadStart',
			onFileUploadProgress: 'onFileUploadProgress',
			onFileUploadComplete: 'onFileUploadComplete',
			onFileUploadError: 'onFileUploadError',
			onFileUploadCancel: 'onFileUploadCancel',
			onMaxFileCountExceeded: 'onMaxFileCountExceeded',
			onUploadComplete: 'onUploadComplete'
		};
		#id;
		#uploader;
		#customData = {};
		#pendingCleanupTokens = new Map();
		constructor({
			uploaderId,
			uploaderOptions,
			events,
			customData
		}) {
			super();
			this.setEventNamespace(UploaderWrapper.EVENT_NAMESPACE);
			this.subscribeFromOptions(events);
			this.#id = uploaderId;
			this.#uploader = new ui_uploader_core.Uploader({
				controller: UploaderWrapper.CONTROLLER,
				multiple: true,
				imageResizeWidth: 1280,
				imageResizeHeight: 1280,
				imageResizeMode: 'contain',
				imageResizeMimeType: 'image/jpeg',
				imageResizeMimeTypeMode: 'force',
				imagePreviewHeight: 720,
				imagePreviewWidth: 720,
				treatOversizeImageAsFile: true,
				ignoreUnknownImageTypes: true,
				maxFileSize: null,
				imageResizeFilter: file => {
					return !file.getCustomData('sendAsFile') && !file.isAnimated();
				},
				...uploaderOptions,
				events: {
					[ui_uploader_core.UploaderEvent.FILE_ADD_START]: event => {
						this.emit(UploaderWrapper.Event.onFileAddStart, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_ADD]: event => {
						this.emit(UploaderWrapper.Event.onFileAdd, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_LOAD_COMPLETE]: event => {
						this.emit(UploaderWrapper.Event.onFileLoadComplete, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_STATE_CHANGE]: event => {
						this.emit(UploaderWrapper.Event.onFileStateChange, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_STATUS_CHANGE]: event => {
						this.emit(UploaderWrapper.Event.onFileStatusChange, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_UPLOAD_START]: event => {
						this.emit(UploaderWrapper.Event.onFileUploadStart, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_UPLOAD_PROGRESS]: event => {
						this.emit(UploaderWrapper.Event.onFileUploadProgress, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_UPLOAD_COMPLETE]: event => {
						this.emit(UploaderWrapper.Event.onFileUploadComplete, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.ERROR]: event => {
						this.emit(UploaderWrapper.Event.onFileUploadError, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: event => {
						this.emit(UploaderWrapper.Event.onFileUploadError, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.MAX_FILE_COUNT_EXCEEDED]: event => {
						this.emit(UploaderWrapper.Event.onMaxFileCountExceeded, {
							...event.getData(),
							uploaderId
						});
					},
					[ui_uploader_core.UploaderEvent.UPLOAD_COMPLETE]: event => {
						this.emit(UploaderWrapper.Event.onUploadComplete, {
							...event.getData(),
							uploaderId
						});
					}
				},
				filters: [{
					type: ui_uploader_core.FilterType.PREPARATION,
					filter: UploaderVideoCompressionFilter
				}]
			});
			if (main_core.Type.isPlainObject(customData)) {
				this.#customData = customData;
			}
		}
		getId() {
			return this.#id;
		}
		setCustomData(key, value) {
			this.#customData[key] = value;
		}
		getCustomData(key) {
			return this.#customData[key];
		}
		addFiles(filesOptions) {
			const filesEntries = filesOptions.map(fileOption => {
				return Object.values(fileOption);
			});
			return this.#uploader.addFiles(filesEntries);
		}
		addDiskFiles(items) {
			return items.map(item => {
				return this.#uploader.addFile(item.id, {
					name: item.name,
					preload: true,
					customData: item.customData ?? {}
				});
			}).filter(Boolean);
		}
		removeFile(fileId) {
			this.#uploader.getFile(fileId)?.remove?.();
		}
		getFiles() {
			return this.#uploader.getFiles();
		}
		getFilesIds() {
			return this.getFiles().map(file => {
				return file.getId();
			});
		}
		isAllPending() {
			return this.getFiles().every(currentFile => {
				return currentFile.getStatus() === ui_uploader_core.FileStatus.PENDING;
			});
		}
		isAllLoadSettled() {
			return this.getFiles().every(currentFile => {
				const status = currentFile.getStatus();
				return status === ui_uploader_core.FileStatus.PENDING || status === ui_uploader_core.FileStatus.COMPLETE || status === ui_uploader_core.FileStatus.LOAD_FAILED || status === ui_uploader_core.FileStatus.UPLOAD_FAILED;
			});
		}
		isAllCompleted() {
			return this.getFiles().every(currentFile => {
				return currentFile.getStatus() === ui_uploader_core.FileStatus.COMPLETE;
			});
		}
		getServerFilesIds() {
			return this.getFiles().map(file => {
				return file.getServerFileId().toString().slice(1);
			});
		}
		getBinaryFiles() {
			return this.getFiles().map(file => {
				return file.getBinary();
			});
		}

		/**
		 * A parallel upload of the same holder can still land after the group has already failed, and
		 * only the response carries the proof needed to remove what it uploaded. The rollback therefore
		 * waits out this window before it collects the proofs, so a late arrival is removed too instead
		 * of being left on the server for the daily agent.
		 */
		static #CLEANUP_COLLECTION_WINDOW = 1000;
		async removeUploadedClientFiles() {
			const removableFiles = this.getFiles().filter(file => {
				return file.getOrigin() === ui_uploader_core.FileOrigin.CLIENT && file.getServerFileId() !== null;
			});
			removableFiles.forEach(file => {
				const wireId = file.getServerFileId();
				const cleanupToken = file.getCustomData('cleanupToken');
				if (main_core.Type.isStringFilled(wireId)) {
					const savedToken = this.#pendingCleanupTokens.get(wireId) ?? null;
					this.#pendingCleanupTokens.set(wireId, main_core.Type.isStringFilled(cleanupToken) ? cleanupToken : savedToken);
				}
			});
			const releaseFile = wireId => {
				this.#uploader.getFiles().find(file => file.getServerFileId() === wireId)?.remove({
					removeFromServer: false
				});
			};
			[...this.#pendingCleanupTokens].forEach(([wireId, token]) => {
				if (main_core.Type.isStringFilled(token)) {
					return;
				}

				// Without a cleanup token the server refuses to remove the file for a regular member,
				// so it is only released here and stays in the chat folder.
				releaseFile(wireId);
				this.#pendingCleanupTokens.delete(wireId);
			});
			const fileIds = [...this.#pendingCleanupTokens.keys()];
			if (fileIds.length === 0) {
				return;
			}
			const cleanupTokens = Object.fromEntries(this.#pendingCleanupTokens);
			const controllerOptions = this.#uploader.getServer().getControllerOptions();
			if (main_core.Type.isPlainObject(controllerOptions)) {
				controllerOptions.cleanupTokens = cleanupTokens;
			}
			try {
				await new Promise(resolve => {
					setTimeout(resolve, UploaderWrapper.#CLEANUP_COLLECTION_WINDOW);
				});
				const response = await main_core.ajax.runAction('ui.fileuploader.remove', {
					data: {
						fileIds,
						controllerOptions: JSON.stringify(controllerOptions)
					},
					getParameters: {
						controller: this.#uploader.getServer().getController()
					}
				});
				const successfulIds = new Set((response?.data?.files ?? []).filter(result => result?.success === true).map(result => String(result.id)));
				fileIds.forEach(fileId => {
					if (successfulIds.has(fileId)) {
						this.#pendingCleanupTokens.delete(fileId);
						releaseFile(fileId);
					}
				});
				if (fileIds.some(fileId => !successfulIds.has(fileId))) {
					throw new Error('UploaderWrapper: server cleanup was not confirmed');
				}
			} finally {
				if (main_core.Type.isPlainObject(controllerOptions) && controllerOptions.cleanupTokens === cleanupTokens) {
					delete controllerOptions.cleanupTokens;
				}
			}
		}
		stopAndWaitForActiveUploads() {
			const activeUploadSettlements = this.getFiles().filter(file => file.isPreparing() || file.isUploading()).map(file => {
				return new Promise(resolve => {
					const settle = () => resolve();
					file.subscribeOnce(ui_uploader_core.FileEvent.UPLOAD_COMPLETE, settle);
					file.subscribeOnce(ui_uploader_core.FileEvent.UPLOAD_ERROR, settle);
				});
			});
			this.stop();
			this.getFiles().filter(file => file.isLoading()).forEach(file => file.abort());
			return Promise.all(activeUploadSettlements).then(() => {});
		}
		start() {
			this.#uploader.setAutoUpload(true);
			this.#uploader.start();
		}
		stop() {
			this.#uploader.stop();
		}

		// The files uploaded by this holder keep their copies in the chat folder unless the caller says
		// otherwise: by the time a holder is destroyed they are usually part of a message already.
		destroy(options = {}) {
			const {
				removeFilesFromServer = false
			} = options;
			this.#uploader.destroy({
				removeFilesFromServer
			});
		}
	}

	function createDeferredPromise() {
		let resolve;
		let reject;
		const promise = new Promise((resolveRef, rejectRef) => {
			resolve = resolveRef;
			reject = rejectRef;
		});

		// An entry armed for the next run is often never taken, and refusing it on the way out must not
		// turn into an unhandled rejection: a real waiter still gets the refusal from its own await.
		promise.catch(() => {});
		return {
			promise,
			resolve,
			reject
		};
	}

	const EVENT_NAMESPACE = 'BX.Messenger.v2.Service.UploadingService';
	const UPLOAD_LIMIT_ERROR_EXTENSION = 'im.v2.component.message.upload-limit-error';
	const UPLOAD_LIMIT_ERROR_PRELOAD_TIMEOUT = 1500;
	const PREVIEW_SESSION_MAX_PARALLEL_UPLOADS = 1;
	const PREVIEW_SESSION_MAX_PARALLEL_LOADS = 10;
	const PREVIEW_SESSION_SCOPE_SEPARATOR = '#';
	const FAILED_UPLOADER_STATUSES = new Set([ui_uploader_core.FileStatus.LOAD_FAILED, ui_uploader_core.FileStatus.UPLOAD_FAILED]);

	// a file stops moving read and ready or uploaded; before that the id a message is composed of has no value
	const SETTLED_UPLOADER_STATUSES = new Set([ui_uploader_core.FileStatus.PENDING, ui_uploader_core.FileStatus.COMPLETE]);

	/**
	 * What stood in the way of a voice record reaching the chat. The record comes back to the panel it
	 * was sent from whichever of them it was, but they are repaired in different places, so the panel
	 * never names them with one text.
	 */
	const VoiceSendFailure = Object.freeze({
		noSpace: 'noSpace',
		tooLarge: 'tooLarge',
		network: 'network',
		unknown: 'unknown'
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
	const getVoiceSendFailure = errorCode => {
		if (NO_SPACE_ERROR_CODES.has(errorCode)) {
			return VoiceSendFailure.noSpace;
		}
		if (TOO_LARGE_ERROR_CODES.has(errorCode)) {
			return VoiceSendFailure.tooLarge;
		}
		if (NETWORK_ERROR_CODES.has(errorCode)) {
			return VoiceSendFailure.network;
		}
		return VoiceSendFailure.unknown;
	};
	class UploadingService extends main_core_events.EventEmitter {
		#store;
		#restClient;
		#isRequestingDiskFolderId = false;
		#diskFolderIdRequestPromise = {};
		#uploaderWrappers = new Map();
		#batches = new Map();
		#batchIdsByUploaderId = new Map();
		#retryingBatchIds = new Set();
		// keyed by the scope of the batch (#getPreviewSessionScopeKey), not by the dialog alone
		#previewSessions = new Map();
		// keyed the same way: the two scopes of a dialog may be composing a batch at the same time
		#previewSessionCreations = new Map();
		#previewSessionOwners = new Map();
		// the completion of the current run, so a caller that did not create the holder can still wait for it
		#uploadCompletions = new Map();
		// every portion still waiting for its read, keyed by the holder that owes them the outcome
		#loadCompletions = new Map();
		#sendingService;
		static event = {
			uploadStart: 'uploadStart',
			uploadComplete: 'uploadComplete',
			uploadError: 'uploadError',
			uploadCancel: 'uploadCancel',
			voiceRecordSent: 'voiceRecordSent',
			voiceRecordSendFailed: 'voiceRecordSendFailed'
		};
		#queue = [];
		// the holder the single queue is busy with, and the only thing that says the queue is busy at all
		#uploadingId = null;
		static instance = null;
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}
		constructor() {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			this.#store = im_v2_application_core.Core.getStore();
			this.#restClient = im_v2_application_core.Core.getRestClient();
			this.#sendingService = im_v2_provider_service_sending.SendingService.getInstance();
		}
		registerSendBatch(params) {
			const {
				id,
				dialogId,
				uploaderIds,
				diskEntries = [],
				holderUploaderIds = []
			} = params;
			if (!main_core.Type.isArrayFilled(uploaderIds) && !main_core.Type.isArrayFilled(diskEntries)) {
				return null;
			}

			// a voice record answers for itself in the panel it was sent from: a group would take the refusal
			// away from that panel and leave the record standing in the feed as a message nobody can repeat
			if (uploaderIds.some(uploaderId => this.#isVoiceRecordUploader(uploaderId))) {
				return null;
			}
			this.releaseSendBatch(id);
			const tempMessageIds = [];
			uploaderIds.forEach(uploaderId => {
				const tempMessageId = this.#uploaderWrappers.get(uploaderId)?.getCustomData('tempMessageId');
				if (main_core.Type.isStringFilled(tempMessageId)) {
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
				infoHelperCode: null
			});
			this.#batches.set(id, batch);
			[...uploaderIds, ...holderUploaderIds].forEach(uploaderId => {
				this.#batchIdsByUploaderId.set(uploaderId, id);
			});
			return batch;
		}
		getSendBatch(id) {
			return this.#batches.get(id);
		}
		releaseSendBatch(id) {
			const batch = this.#batches.get(id);
			if (!batch) {
				return null;
			}
			this.#batches.delete(id);
			this.#batchIdsByUploaderId.forEach((batchId, uploaderId) => {
				if (batchId === id) {
					this.#batchIdsByUploaderId.delete(uploaderId);
				}
			});
			return batch;
		}
		discardFailedSendBatch(id) {
			const batch = this.#batches.get(id);
			if (!batch || batch.getState() !== 'failed') {
				return Promise.resolve(false);
			}
			const currentDiscard = batch.getDiscardPromise();
			if (currentDiscard) {
				return currentDiscard;
			}
			batch.requestDiscard();
			const discard = this.#finalizeFailedSendBatchDiscard(batch);
			batch.setDiscardPromise(discard);
			return discard;
		}
		async #finalizeFailedSendBatchDiscard(batch) {
			if (!(await this.#ensureFailedSendBatchRollback(batch))) {
				batch.cancelDiscard();
				batch.clearDiscardPromise();
				return false;
			}
			if (this.#batches.get(batch.getId()) !== batch) {
				return false;
			}
			const holderIds = this.#getSendBatchHolderIds(batch.getId());
			batch.setBinarySnapshot([]);
			this.releaseSendBatch(batch.getId());
			holderIds.forEach(uploaderId => {
				if (this.#uploaderWrappers.has(uploaderId)) {
					this.#destroyUploader(uploaderId);
				}
			});
			return true;
		}
		#getSendBatchByUploaderId(uploaderId) {
			const batchId = this.#batchIdsByUploaderId.get(uploaderId);
			return batchId ? this.#batches.get(batchId) : null;
		}
		#associateUploaderWithBatch(uploaderId, batchId) {
			if (this.#batches.has(batchId)) {
				this.#batchIdsByUploaderId.set(uploaderId, batchId);
			}
		}

		// eslint-disable-next-line max-lines-per-function
		async #createUploader(params) {
			const {
				dialogId,
				autoUpload = false,
				sendAsFile = false,
				maxParallelUploads,
				maxParallelLoads,
				fileParams,
				messageId = null
			} = params;
			const uploaderId = im_v2_lib_utils.Utils.text.getUuidV4();
			const chatId = this.#getChatId(dialogId);
			const folderId = await this.checkDiskFolderId(dialogId);
			const isMessageEdit = messageId !== null;
			// an edit has a message already, so there is no record of its own for the batch to appear as
			const tempMessageId = isMessageEdit ? null : im_v2_lib_utils.Utils.text.getUuidV4();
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
							dialogId
						}
					}
				},
				customData: {
					chatId,
					dialogId,
					tempMessageId,
					sendAsFile,
					fileParams
				},
				events: {
					[UploaderWrapper.Event.onFileAddStart]: event => {
						const {
							file
						} = event.getData();
						this.#addFileToStore(file, sendAsFile, fileParams);
					},
					[UploaderWrapper.Event.onFileStatusChange]: event => {
						const {
							file
						} = event.getData();
						const target = event.getTarget();

						// SERVER-origin files (picked from disk) settle at COMPLETE right after preload —
						// there is nothing to upload — so mirror their metadata into the store here too.
						const isLoadedFromDisk = file.getStatus() === ui_uploader_core.FileStatus.COMPLETE && file.getOrigin() === ui_uploader_core.FileOrigin.SERVER;
						if (file.getStatus() === ui_uploader_core.FileStatus.PENDING || isLoadedFromDisk) {
							this.#updateFileSizeInStore(file);
							this.#updateFilePreviewInStore(file, sendAsFile);
							if (this.#shouldTreatFileAsDocument(file) && !this.#isVoiceRecordUpload(target)) {
								this.#updateFileTypeInStore(file, im_v2_const.FileType.file);
								file.setTreatImageAsFile(true);
								file.setCustomData('sendAsFile', true);
							}
						}

						// The window of an edit reads the state of its batch from the store: the status an
						// UploaderFile keeps is outside Vue reactivity, so a change of it reaches nothing.
						if (isMessageEdit) {
							this.#mirrorFileStatus(file);
						}
						if (target.isAllLoadSettled()) {
							loadAllComplete.resolve();
						}
					},
					[UploaderWrapper.Event.onFileUploadStart]: event => {
						const {
							file
						} = event.getData();
						this.#updateFileSizeInStore(file);
						this.emit(UploadingService.event.uploadStart);
					},
					[UploaderWrapper.Event.onFileUploadProgress]: event => {
						const {
							file
						} = event.getData();
						this.#updateFileProgress(file.getId(), file.getProgress(), im_v2_const.FileStatus.upload);
					},
					[UploaderWrapper.Event.onFileUploadComplete]: async event => {
						const {
							file
						} = event.getData();
						const serverFileId = Number(file.getServerFileId().toString().slice(1));
						const temporaryFileId = file.getId();
						const target = event.getTarget();
						if (this.#isMediaFile(file) || this.#isVoiceRecordUpload(target)) {
							this.#setFileMapping({
								serverFileId,
								temporaryFileId
							});
						}
						this.#updateFileProgress(temporaryFileId, file.getProgress(), im_v2_const.FileStatus.wait);
						uploadPreviewPromises.push(this.#uploadPreview(file));
						this.emit(UploadingService.event.uploadComplete);
					},
					[UploaderWrapper.Event.onFileUploadError]: event => {
						const {
							error,
							file
						} = event.getData();
						const target = event.getTarget();
						const batch = this.#getSendBatchByUploaderId(uploaderId);
						if (batch) {
							void this.#failSendBatch(batch, error);
							return;
						}

						// a record that did not reach the chat goes back to the panel it was sent from,
						// so the message shown to the sender leaves the feed instead of standing in it
						if (this.#isVoiceRecordUpload(target)) {
							im_v2_lib_logger.Logger.error('UploadingService: voice record upload error', error);
							this.emit(UploadingService.event.uploadError);
							this.stop(uploaderId);
							this.#failVoiceRecordSend(target, getVoiceSendFailure(error.getCode()));
							return;
						}

						// an edit has no record of its own to fail, and one bad file does not lose the batch: only that
						// file goes to the error state, and the queue keeps going so the rest still reach the chat folder
						if (isMessageEdit) {
							this.#reportUploadError(error, file);
							return;
						}
						this.#setMessageError(target.getCustomData('tempMessageId'));
						target.getFiles().forEach(uploaderFile => {
							this.#updateFileProgress(uploaderFile.getId(), 0, im_v2_const.FileStatus.error);
						});
						if (this.#isMaxFileSizeExceeded(error)) {
							im_v2_lib_notifier.Notifier.file.handleUploadError(error);
						}
						im_v2_lib_logger.Logger.error('UploadingService: upload error', error);
						this.emit(UploadingService.event.uploadError);
						this.stop(uploaderId);
						this.#releaseQueueSlot(uploaderId);
					},
					[UploaderWrapper.Event.onFileUploadCancel]: event => {
						const {
							tempFileId
						} = event.getData();
						this.#cancelUpload(tempMessageId, tempFileId);
						this.emit(UploadingService.event.uploadCancel);
					},
					[UploaderWrapper.Event.onUploadComplete]: async event => {
						this.#releaseQueueSlot(uploaderId);
						const target = event.getTarget();
						const batch = this.#getSendBatchByUploaderId(uploaderId);
						if (!target.isAllCompleted()) {
							// the save of an edit waits for this batch, and a queue that ended with a failure never
							// reports done again: the refusal has to reach the caller here or it would wait forever
							if (isMessageEdit) {
								this.#settleUploadCompletion(uploaderId, new Error('UploadingService: the batch failed to upload'));
							}
							return;
						}
						await Promise.all(uploadPreviewPromises);
						// a repeat sends the batch up again, and the promises just waited for must not be waited for twice
						uploadPreviewPromises.length = 0;
						uploadAllComplete.resolve();
						if (batch) {
							batch.markUploaderSettled(uploaderId);
							await this.#commitSendBatch(batch);
							return;
						}

						// the holder of an edit outlives its upload: its file ids go into the composition of the update
						if (isMessageEdit) {
							this.#settleUploadCompletion(uploaderId);
							return;
						}

						// a refused publication keeps the holder: the retry button repeats the send through it
						if (await this.commitMessage(uploaderId)) {
							this.#destroyUploader(uploaderId);
						}
					}
				}
			});
			this.#uploadCompletions.set(uploaderId, uploadAllComplete);
			return {
				uploaderWrapper,
				loadAllComplete: loadAllComplete.promise,
				uploadAllComplete: uploadAllComplete.promise
			};
		}
		prepareFilesOptions(files, options, sendAsFile) {
			return files.map(file => {
				const id = im_v2_lib_utils.Utils.text.getUuidV4();
				if (main_core.Type.isFunction(file.getBinary)) {
					const binary = file.getBinary();
					return {
						file: binary,
						options: {
							...file.toJSON(),
							clientPreview: file.getClientPreview(),
							id,
							customData: {
								sendAsFile,
								...options
							},
							treatImageAsFile: sendAsFile,
							// an own url per copy: toJSON() hands over the source one, which dies with its session
							downloadUrl: main_core.Type.isBlob(binary) ? URL.createObjectURL(binary) : file.getDownloadUrl()
						}
					};
				}
				return {
					file,
					options: {
						id,
						customData: {
							sendAsFile,
							...options
						},
						downloadUrl: URL.createObjectURL(file)
					}
				};
			});
		}
		async addFiles(params) {
			const {
				files,
				dialogId,
				autoUpload,
				sendAsFile = false,
				maxParallelUploads,
				maxParallelLoads,
				fileParams
			} = params;
			const {
				uploaderWrapper,
				loadAllComplete,
				uploadAllComplete
			} = await this.#createUploader({
				dialogId,
				autoUpload,
				sendAsFile,
				maxParallelUploads,
				maxParallelLoads,
				fileParams
			});
			const uploaderId = uploaderWrapper.getId();
			const chatId = this.#getChatId(dialogId);
			this.#uploaderWrappers.set(uploaderId, uploaderWrapper);
			const filesOptions = this.prepareFilesOptions(files, {
				chatId,
				dialogId
			}, sendAsFile);
			const uploaderFiles = uploaderWrapper.addFiles(filesOptions);
			return {
				uploaderFiles,
				uploaderId,
				loadAllComplete,
				uploadAllComplete
			};
		}
		async addFilesFromDisk(params) {
			const {
				files,
				dialogId,
				sendAsFile = false
			} = params;
			const {
				uploaderWrapper,
				loadAllComplete,
				uploadAllComplete
			} = await this.#createUploader({
				dialogId,
				autoUpload: false,
				sendAsFile,
				maxParallelUploads: 1,
				maxParallelLoads: 10
			});
			const uploaderId = uploaderWrapper.getId();
			this.#uploaderWrappers.set(uploaderId, uploaderWrapper);
			const uploaderFiles = uploaderWrapper.addDiskFiles(this.#prepareDiskFileItems(files, {
				dialogId,
				sendAsFile
			}));
			if (main_core.Type.isArrayFilled(uploaderFiles)) {
				this.#replacePreviewSession({
					dialogId,
					messageId: null
				}, {
					uploaderId,
					origin: 'disk'
				});
			} else {
				// nothing was taken in: an empty holder must not become the session the next pick joins
				this.#destroyUploader(uploaderId);
			}
			return {
				uploaderFiles,
				uploaderId,
				loadAllComplete,
				uploadAllComplete
			};
		}

		/**
		 * The batch of an edit holds two sources at once, so a pick from disk joins it instead of taking its
		 * place, and it keeps the local origin the window needs to accept anything else.
		 */
		async addDiskFilesToPreviewSession(params) {
			const {
				files,
				dialogId,
				messageId = null,
				sendAsFile = false
			} = params;
			const sessionId = await this.createPreviewSession({
				dialogId,
				messageId,
				origin: 'local'
			});
			const uploaderWrapper = this.#uploaderWrappers.get(sessionId);
			if (!uploaderWrapper) {
				return {
					sessionId,
					uploaderFiles: [],
					loadAllComplete: Promise.resolve()
				};
			}
			const uploaderFiles = uploaderWrapper.addDiskFiles(this.#prepareDiskFileItems(files, {
				dialogId,
				sendAsFile
			}));
			return {
				sessionId,
				uploaderFiles,
				loadAllComplete: this.#getFilesLoadSettled(uploaderWrapper, uploaderFiles)
			};
		}
		#prepareDiskFileItems(files, options) {
			const {
				dialogId,
				sendAsFile
			} = options;
			const chatId = this.#getChatId(dialogId);
			return files.map(file => {
				return {
					id: file.id,
					name: file.name,
					customData: {
						diskFileId: file.id,
						sendAsFile,
						chatId,
						dialogId
					}
				};
			});
		}

		// a holder reports the load of its own batch complete once and never again, so a later portion waits here
		#getFilesLoadSettled(uploaderWrapper, files) {
			const isLoadSettled = () => {
				const heldFileIds = new Set(uploaderWrapper.getFilesIds());
				return files.filter(file => heldFileIds.has(file.getId())).every(file => {
					const status = file.getStatus();
					return SETTLED_UPLOADER_STATUSES.has(status) || FAILED_UPLOADER_STATUSES.has(status);
				});
			};
			if (isLoadSettled()) {
				return Promise.resolve();
			}
			const uploaderId = uploaderWrapper.getId();
			const completion = createDeferredPromise();
			const onFileStatusChange = () => {
				if (isLoadSettled()) {
					completion.resolve();
				}
			};
			const completions = this.#loadCompletions.get(uploaderId) ?? new Set();
			completions.add(completion);
			this.#loadCompletions.set(uploaderId, completions);
			uploaderWrapper.subscribe(UploaderWrapper.Event.onFileStatusChange, onFileStatusChange);

			// the wait is over either way here: with the batch read or with the holder gone from under it
			const loadSettled = completion.promise.finally(() => {
				uploaderWrapper.unsubscribe(UploaderWrapper.Event.onFileStatusChange, onFileStatusChange);
				this.#forgetLoadCompletion(uploaderId, completion);
			});
			// the refusal of a read nobody waits for any more must not turn into an unhandled rejection
			loadSettled.catch(() => {});
			return loadSettled;
		}

		// the read of a portion hears nothing from a holder that is gone, so its refusal is given here instead
		#settleLoadCompletions(uploaderId, error) {
			const completions = this.#loadCompletions.get(uploaderId);
			this.#loadCompletions.delete(uploaderId);
			completions?.forEach(completion => completion.reject(error));
		}
		#forgetLoadCompletion(uploaderId, completion) {
			const completions = this.#loadCompletions.get(uploaderId);
			completions?.delete(completion);
			if (completions?.size === 0) {
				this.#loadCompletions.delete(uploaderId);
			}
		}

		/**
		 * Preview session - the single source of truth for a batch being composed in one scope of a
		 * dialog: the draft of a new message or the attachment set of a message being edited.
		 * Its id is the id of the holder uploader, so uploader-scoped helpers accept it as is.
		 */
		async createPreviewSession(params) {
			const {
				dialogId,
				messageId = null,
				origin = 'local'
			} = params;
			const scope = {
				dialogId,
				messageId
			};
			const currentSessionId = this.getPreviewSessionId(scope);
			if (currentSessionId) {
				return currentSessionId;
			}
			const scopeKey = this.#getPreviewSessionScopeKey(scope);
			const pendingSessionId = this.#previewSessionCreations.get(scopeKey);
			if (pendingSessionId) {
				return pendingSessionId;
			}
			const sessionIdPromise = this.#createPreviewSessionHolder(scope, origin);
			this.#previewSessionCreations.set(scopeKey, sessionIdPromise);
			try {
				return await sessionIdPromise;
			} finally {
				this.#previewSessionCreations.delete(scopeKey);
			}
		}
		async #createPreviewSessionHolder(scope, origin) {
			// The holder is never started — composing a batch must not upload anything.
			const {
				uploaderWrapper
			} = await this.#createUploader({
				dialogId: scope.dialogId,
				autoUpload: false,
				sendAsFile: false,
				maxParallelUploads: PREVIEW_SESSION_MAX_PARALLEL_UPLOADS,
				maxParallelLoads: PREVIEW_SESSION_MAX_PARALLEL_LOADS,
				messageId: scope.messageId ?? null
			});
			const uploaderId = uploaderWrapper.getId();
			this.#uploaderWrappers.set(uploaderId, uploaderWrapper);
			this.#replacePreviewSession(scope, {
				uploaderId,
				origin
			});
			return uploaderId;
		}
		addFilesToPreviewSession(params) {
			const {
				sessionId,
				files,
				sendAsFile = false
			} = params;
			const session = this.#getPreviewSession(sessionId);
			if (!session) {
				return [];
			}
			const uploaderWrapper = this.#uploaderWrappers.get(session.uploaderId);
			const filesOptions = this.prepareFilesOptions(files, {
				chatId: uploaderWrapper.getCustomData('chatId'),
				dialogId: uploaderWrapper.getCustomData('dialogId')
			}, sendAsFile);
			return uploaderWrapper.addFiles(filesOptions);
		}
		getPreviewSessionFiles(sessionId) {
			const session = this.#getPreviewSession(sessionId);
			return session ? this.getFiles(session.uploaderId) : [];
		}

		/**
		 * Uploads a batch composed while editing a message and answers with the id every file of it got in the
		 * chat folder, keyed by the temporary id the batch knows it under. Nothing is published: the message
		 * exists already. The upload starts here and not while composing, so an abandoned batch leaves nothing.
		 */
		async uploadPreviewSession(sessionId) {
			const uploaderWrapper = this.#uploaderWrappers.get(sessionId);
			if (!uploaderWrapper) {
				throw new Error('UploadingService: the batch to upload is gone');
			}

			// a batch of nothing but files already on the server is complete as it stands
			if (!uploaderWrapper.isAllCompleted()) {
				// the promise of this run is taken before the run starts: the verdict replaces the entry
				const completion = this.#uploadCompletions.get(sessionId);
				this.start(sessionId);
				await completion?.promise;
			}
			return this.#getUploadedFileIds(uploaderWrapper);
		}

		// a batch is uploaded as many times as it takes, and a save must not be met with the verdict of an older run
		#settleUploadCompletion(uploaderId, error = null) {
			const completion = this.#uploadCompletions.get(uploaderId);
			if (!completion) {
				return;
			}
			this.#uploadCompletions.set(uploaderId, createDeferredPromise());
			if (error) {
				completion.reject(error);
				return;
			}
			completion.resolve();
		}

		// a file carries the id of its copy in the chat folder with the letter the Disk controller puts in front
		#getUploadedFileIds(uploaderWrapper) {
			const uploadedFileIds = new Map();
			uploaderWrapper.getFiles().forEach(file => {
				const serverFileId = file.getServerFileId();
				if (serverFileId) {
					uploadedFileIds.set(file.getId(), serverFileId.toString().slice(1));
				}
			});
			return uploadedFileIds;
		}

		// a bare dialog id addresses the draft scope - the form the send flow has always used
		getPreviewSessionId(scope) {
			return this.#previewSessions.get(this.#getPreviewSessionScopeKey(scope))?.uploaderId;
		}
		getPreviewSessionOrigin(sessionId) {
			return this.#getPreviewSession(sessionId)?.origin;
		}

		/**
		 * The uploader core has no repeat of its own - a file that failed stays failed - so a repeat is that
		 * file added to the same batch anew, and the caller gets it to put where the failed one stood.
		 */
		retryPreviewSessionFile(params) {
			const {
				sessionId,
				fileId
			} = params;
			const failedFile = this.getPreviewSessionFiles(sessionId).find(file => file.getId() === fileId);
			// a file taken from disk holds no binary of ours to send again
			if (!failedFile?.getBinary()) {
				return null;
			}
			const [repeatedFile] = this.addFilesToPreviewSession({
				sessionId,
				files: [failedFile],
				sendAsFile: failedFile.getCustomData('sendAsFile') === true
			});
			this.removeFileFromPreviewSession({
				sessionId,
				fileId
			});
			return repeatedFile ?? null;
		}
		removeFileFromPreviewSession(params) {
			const {
				sessionId,
				fileId,
				removeFromServer = true
			} = params;
			const session = this.#getPreviewSession(sessionId);
			if (!session) {
				return;
			}
			this.#releasePreviewFiles(this.getFiles(session.uploaderId).filter(file => file.getId() === fileId));
			this.removeFileFromUploader({
				uploaderId: session.uploaderId,
				filesIds: [fileId],
				restartUploading: false,
				removeFromServer
			});
		}

		/**
		 * A batch belongs to its dialog, not to the consumer that composed it: the same dialog can be open
		 * in more than one place at once, and every consumer that took the session holds a lease on it.
		 */
		leasePreviewSession(sessionId, ownerId) {
			if (!this.#getPreviewSession(sessionId)) {
				return;
			}
			const owners = this.#previewSessionOwners.get(sessionId) ?? new Set();
			owners.add(ownerId);
			this.#previewSessionOwners.set(sessionId, owners);
		}
		releasePreviewSession(sessionId, ownerId, options = {}) {
			const owners = this.#previewSessionOwners.get(sessionId);
			if (!owners) {
				return;
			}
			owners.delete(ownerId);
			if (owners.size === 0) {
				this.destroyPreviewSession(sessionId, options);
			}
		}

		/**
		 * Takes the session out of the registry, keeping its holder alive.
		 * The send flow needs the holder until the last file is read, but from the moment sending starts
		 * the dialog must get a new session instead of joining the batch already on its way. The leases go
		 * with the registry entry: from here on the holder belongs to the send flow alone.
		 */
		unregisterPreviewSession(sessionId) {
			this.#previewSessionOwners.delete(sessionId);
			const scopeKey = this.#findPreviewSessionScopeKey(sessionId);
			if (scopeKey) {
				this.#previewSessions.delete(scopeKey);
			}
		}

		/**
		 * The copies the batch got in the chat folder stay behind by default: by the time a batch is destroyed
		 * they usually belong to a message. A caller that gave the batch up before the save asks for them to go.
		 */
		destroyPreviewSession(sessionId, options = {}) {
			this.unregisterPreviewSession(sessionId);

			// The holder may be gone already — sending from disk destroys it on its own.
			if (!this.#uploaderWrappers.has(sessionId)) {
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
		#replacePreviewSession(scope, session) {
			const scopeKey = this.#getPreviewSessionScopeKey(scope);
			const previousSession = this.#previewSessions.get(scopeKey);
			if (previousSession && previousSession.uploaderId !== session.uploaderId) {
				this.destroyPreviewSession(previousSession.uploaderId);
			}
			this.#previewSessions.set(scopeKey, session);
		}

		// the message id goes first: a dialog id may carry the separator itself (an open line id does) and a
		// message id cannot, so the pair and its key map onto each other unambiguously
		#getPreviewSessionScopeKey(scope) {
			const {
				dialogId,
				messageId
			} = main_core.Type.isString(scope) ? {
				dialogId: scope,
				messageId: null
			} : scope;
			return `${messageId ?? ''}${PREVIEW_SESSION_SCOPE_SEPARATOR}${dialogId}`;
		}
		#findPreviewSessionScopeKey(sessionId) {
			const entry = [...this.#previewSessions.entries()].find(([, session]) => {
				return session.uploaderId === sessionId;
			});
			return entry?.[0];
		}
		#getPreviewSession(sessionId) {
			const scopeKey = this.#findPreviewSessionScopeKey(sessionId);
			return scopeKey ? this.#previewSessions.get(scopeKey) : undefined;
		}

		/**
		 * Frees what a file of the batch holds outside its uploader: the store record and the object urls
		 * of its previews. Neither Uploader.destroy() nor UploaderFile.remove() releases them.
		 */
		#releasePreviewFiles(files) {
			files.forEach(file => {
				void this.#store.dispatch('files/delete', {
					id: file.getId()
				});
				file.revokeClientPreviewUrl();
				const downloadUrl = file.getDownloadUrl();
				// a file taken from disk carries a server url, only an own object url is ours to revoke
				if (downloadUrl?.startsWith('blob:')) {
					URL.revokeObjectURL(downloadUrl);
				}
			});
		}
		async sendDiskFilesFromPreview(params) {
			const {
				files,
				dialogId,
				text = '',
				replyId,
				sendAsFile = false,
				uploadingId = null
			} = params;
			// the page the message was sent from, not the one the user is on when the commit goes out
			const {
				copilot = im_v2_provider_service_sending.SendingService.getCopilotParams(dialogId)
			} = params;
			if (!main_core.Type.isArrayFilled(files)) {
				return null;
			}
			const chatId = this.#getDialog(dialogId).chatId;
			const holderUploaderId = this.getUploaderIdByFileId(files[0].getId());
			const diskEntries = files.map(file => {
				const diskFileId = file.getCustomData('diskFileId');
				return {
					temporaryFileId: file.getId(),
					realFileId: diskFileId.toString().slice(1) // 'n123' => '123'
				};
			});
			const sourceBatch = holderUploaderId ? this.#getSendBatchByUploaderId(holderUploaderId) : null;
			const batch = this.#getOrCreateSendBatchForDiskFiles({
				uploadingId,
				sourceBatch,
				dialogId,
				diskEntries,
				holderUploaderId
			});
			if (!batch) {
				return null;
			}
			batch.setMessageContext(text, replyId);
			try {
				await this.#prepareDiskMessages({
					batch,
					files,
					diskEntries,
					chatId,
					dialogId,
					text,
					replyId,
					sendAsFile,
					copilot
				});
				await this.#commitSendBatch(batch);
			} catch (error) {
				im_v2_lib_logger.Logger.error('UploadingService: failed to prepare disk files for a send batch', error);
				await this.#failSendBatch(batch, error);
				throw error;
			}
			return batch.getId();
		}
		#getOrCreateSendBatchForDiskFiles(params) {
			const {
				uploadingId,
				sourceBatch,
				dialogId,
				diskEntries,
				holderUploaderId
			} = params;
			const batch = uploadingId ? this.getSendBatch(uploadingId) : sourceBatch;
			if (batch) {
				if (sourceBatch && sourceBatch.getId() !== batch.getId()) {
					this.releaseSendBatch(sourceBatch.getId());
				}
				batch.addDiskEntries(diskEntries);
				if (holderUploaderId) {
					this.#associateUploaderWithBatch(holderUploaderId, batch.getId());
				}
				return batch;
			}
			if (sourceBatch) {
				this.releaseSendBatch(sourceBatch.getId());
			}
			return this.registerSendBatch({
				id: uploadingId ?? im_v2_lib_utils.Utils.text.getUuidV4(),
				dialogId,
				uploaderIds: [],
				diskEntries,
				holderUploaderIds: holderUploaderId ? [holderUploaderId] : []
			});
		}
		async #prepareDiskMessages(params) {
			const {
				batch,
				files,
				diskEntries,
				chatId,
				dialogId,
				text,
				replyId,
				sendAsFile,
				copilot
			} = params;
			for (const [index, file] of files.entries()) {
				const temporaryFileId = file.getId();
				if (batch.hasDiskCommitParams(temporaryFileId)) {
					continue;
				}
				const diskEntry = diskEntries.find(entry => {
					return entry.temporaryFileId === temporaryFileId;
				});
				if (!diskEntry) {
					continue;
				}
				const tempMessageId = im_v2_lib_utils.Utils.text.getUuidV4();
				// on this path the disk half of a mixed send is created before the local one, so the first
				// message of the group is a disk one and the caption belongs to it
				const messageText = index === 0 ? text : '';

				// eslint-disable-next-line no-await-in-loop
				await this.#sendingService.sendMessageWithFiles({
					tempMessageId,
					fileIds: [temporaryFileId],
					dialogId,
					text: messageText,
					replyId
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
					copilot
				});
			}
		}
		async #commitSendBatch(batch) {
			if (!batch.startCommitting()) {
				return;
			}
			for (const uploaderId of batch.getUploaderIds()) {
				try {
					// eslint-disable-next-line no-await-in-loop
					await this.commitMessage(uploaderId, true);
					batch.markUploaderPublished(uploaderId);
				} catch (error) {
					// eslint-disable-next-line no-await-in-loop
					await this.#failSendBatch(batch, error);
					return;
				}
			}
			for (const commitParams of batch.getDiskCommitParams()) {
				try {
					// eslint-disable-next-line no-await-in-loop
					await this.commitFile(commitParams, true);
					batch.markDiskEntryPublished(commitParams.temporaryFileId);
				} catch (error) {
					// eslint-disable-next-line no-await-in-loop
					await this.#failSendBatch(batch, error);
					return;
				}
			}
			batch.markDone();
			const holderIds = this.#getSendBatchHolderIds(batch.getId());
			this.releaseSendBatch(batch.getId());
			holderIds.forEach(uploaderId => {
				if (this.#uploaderWrappers.has(uploaderId)) {
					this.#destroyUploader(uploaderId);
				}
			});
		}
		#failSendBatch(batch, error) {
			const restError = main_core.Type.isFunction(error?.error) ? error.error()?.ex : null;
			const errorCode = main_core.Type.isFunction(error?.getCode) ? error.getCode() : restError?.error ?? null;
			const customData = main_core.Type.isFunction(error?.getCustomData) ? error.getCustomData() : restError;
			const infoHelperCode = customData?.infoHelperCode ?? null;
			if (!batch.fail(errorCode, infoHelperCode)) {
				return batch.waitForFailureFinalization();
			}
			const failureFinalization = this.#finalizeFailedSendBatch(batch, error);
			batch.setFailureFinalization(failureFinalization);
			return failureFinalization;
		}
		async #finalizeFailedSendBatch(batch, error) {
			const errorCode = batch.getErrorCode();
			if (NO_SPACE_ERROR_CODES.has(errorCode)) {
				await this.#preloadQuotaErrorComponent();
				this.#setQuotaErrorMessage(batch);
			} else {
				const [firstTempMessageId, ...otherTempMessageIds] = this.#getUnpublishedSendBatchTempMessageIds(batch);
				if (firstTempMessageId) {
					this.#setMessageError(firstTempMessageId, batch.getId());
				}
				otherTempMessageIds.forEach(tempMessageId => {
					this.#deleteLoadingMessage(tempMessageId);
				});
			}
			batch.getUnpublishedUploaderIds().forEach(uploaderId => {
				this.getFiles(uploaderId).forEach(file => {
					this.#updateFileProgress(file.getId(), 0, im_v2_const.FileStatus.error);
				});
			});
			if (errorCode === 'MAX_FILE_SIZE_EXCEEDED') {
				im_v2_lib_notifier.Notifier.file.handleUploadError(error);
			}
			im_v2_lib_logger.Logger.error('UploadingService: send batch failed', error);
			this.emit(UploadingService.event.uploadError);
			const uploaderIds = new Set(batch.getUploaderIds());
			this.#queue = this.#queue.filter(uploaderId => !uploaderIds.has(uploaderId));
			const activeUploadSettlements = batch.getUploaderIds().map(async uploaderId => {
				const uploaderWrapper = this.#uploaderWrappers.get(uploaderId);
				this.#settleUploadCompletion(uploaderId, new Error('UploadingService: the send batch failed'));
				await (uploaderWrapper?.stopAndWaitForActiveUploads() ?? Promise.resolve());
			});
			try {
				await Promise.all(activeUploadSettlements);
			} finally {
				uploaderIds.forEach(uploaderId => this.#releaseQueueSlot(uploaderId));
				await this.#rollbackSendBatch(batch);
			}
		}

		// the banner is the only message component loaded on demand, so the row it takes over stays
		// empty for the whole round trip unless the extension is there beforehand. The swap stays in
		// front of the rest of the finalization on purpose: deferred, it would race a retry and a
		// discard. That puts this wait in front of the single upload slot and of the "sending file"
		// indicator, so it is capped short — a slower network just gets the previous behaviour back
		async #preloadQuotaErrorComponent() {
			let capTimeoutId = null;
			const load = main_core.Runtime.loadExtension(UPLOAD_LIMIT_ERROR_EXTENSION).catch(error => {
				im_v2_lib_logger.Logger.error('UploadingService: failed to preload the quota error banner', error);
			});
			const cap = new Promise(resolve => {
				capTimeoutId = setTimeout(resolve, UPLOAD_LIMIT_ERROR_PRELOAD_TIMEOUT);
			});
			try {
				await Promise.race([load, cap]);
			} finally {
				clearTimeout(capTimeoutId);
			}
		}
		#setQuotaErrorMessage(batch) {
			const [firstTempMessageId, ...otherTempMessageIds] = this.#getUnpublishedSendBatchTempMessageIds(batch);
			if (!firstTempMessageId) {
				return;
			}
			void this.#store.dispatch('messages/update', {
				id: firstTempMessageId,
				fields: {
					error: true,
					componentId: 'UploadLimitErrorMessage',
					componentParams: {
						batchId: batch.getId()
					}
				}
			});
			otherTempMessageIds.forEach(tempMessageId => {
				this.#deleteLoadingMessage(tempMessageId);
			});
		}
		#getUnpublishedSendBatchTempMessageIds(batch) {
			const uploaderMessageIds = batch.getUnpublishedUploaderIds().map(uploaderId => this.#uploaderWrappers.get(uploaderId)?.getCustomData('tempMessageId')).filter(tempMessageId => main_core.Type.isStringFilled(tempMessageId));
			const diskMessageIds = batch.getUnpublishedDiskCommitParams().map(params => {
				return params.tempMessageId;
			});
			return [...new Set([...uploaderMessageIds, ...diskMessageIds])];
		}
		#deleteLoadingMessage(tempMessageId) {
			void this.#store.dispatch('messages/deleteLoadingMessageByMessageId', {
				messageId: tempMessageId
			});
		}
		async #rollbackSendBatch(batch) {
			const unpublishedUploaderIds = batch.getUnpublishedUploaderIds();
			const files = unpublishedUploaderIds.flatMap(uploaderId => {
				return this.getFiles(uploaderId);
			});
			const binaries = files.map(file => file.getBinary()).filter(binary => main_core.Type.isFile(binary));
			batch.captureBinarySnapshot(binaries);
			const cleanupResults = await Promise.all(unpublishedUploaderIds.map(uploaderId => {
				return this.#uploaderWrappers.get(uploaderId)?.removeUploadedClientFiles();
			}).map(cleanup => {
				return Promise.resolve(cleanup).then(() => ({
					success: true,
					error: null
				}), error => ({
					success: false,
					error
				}));
			}));
			const failedCleanup = cleanupResults.find(result => result.success === false);
			if (failedCleanup) {
				throw failedCleanup.error;
			}
		}
		async #ensureFailedSendBatchRollback(batch) {
			const failureFinalization = batch.waitForFailureFinalization();
			try {
				await failureFinalization;
				return true;
			} catch (error) {
				im_v2_lib_logger.Logger.error('UploadingService: retrying failed send batch rollback', error);
			}
			if (batch.waitForFailureFinalization() !== failureFinalization) {
				return this.#ensureFailedSendBatchRollback(batch);
			}
			const rollback = this.#rollbackSendBatch(batch);
			batch.setFailureFinalization(rollback);
			try {
				await rollback;
				return true;
			} catch (error) {
				im_v2_lib_logger.Logger.error('UploadingService: failed to retry send batch rollback', error);
				return false;
			}
		}
		#getSendBatchHolderIds(batchId) {
			const holderIds = [];
			this.#batchIdsByUploaderId.forEach((currentBatchId, uploaderId) => {
				if (currentBatchId === batchId) {
					holderIds.push(uploaderId);
				}
			});
			return holderIds;
		}
		getFiles(uploaderId) {
			// an id can outlive its holder: a pick that took nothing in destroys the holder and still
			// hands the id back, so reading by such an id gives an empty batch instead of throwing
			return this.#uploaderWrappers.get(uploaderId)?.getFiles() ?? [];
		}
		#addToQueue(uploaderId) {
			this.#queue.push(uploaderId);
			this.#processQueue();
		}
		#releaseQueueSlot(uploaderId) {
			if (this.#uploadingId !== uploaderId) {
				return;
			}
			this.#uploadingId = null;
			this.#processQueue();
		}
		#processQueue() {
			if (this.#uploadingId !== null) {
				return;
			}

			// a holder destroyed while it waited its turn must not take the single queue down with it
			while (this.#queue.length > 0) {
				const uploaderId = this.#queue.shift();
				const uploaderWrapper = this.#uploaderWrappers.get(uploaderId);
				if (uploaderWrapper) {
					this.#uploadingId = uploaderId;
					uploaderWrapper.start();
					return;
				}
			}
		}
		start(uploaderId) {
			this.getFiles(uploaderId).forEach(file => {
				// a file already in the chat folder is not uploaded again, so nothing would take its row out of progress
				if (file.getStatus() === ui_uploader_core.FileStatus.COMPLETE) {
					return;
				}
				this.#updateFileProgress(file.getId(), 0, im_v2_const.FileStatus.progress);
			});
			this.#addToQueue(uploaderId);
		}
		stop(uploaderId) {
			this.#uploaderWrappers.get(uploaderId).stop();
		}
		#isMediaFile(file) {
			return ui_uploader_core.isResizableImage(file.getBinary()) || file.isVideo() && main_core.Type.isStringFilled(file.getPreviewUrl());
		}

		// a video keeps its type even when the browser took no frame from it - the QuickTime container of a
		// .mov gives none - so only what is neither an image nor a video is shown and sent as a document
		#shouldTreatFileAsDocument(file) {
			return !ui_uploader_core.isResizableImage(file.getBinary()) && !file.isVideo();
		}
		#setFileMapping(options) {
			void this.#store.dispatch('files/setTemporaryFileMapping', options);
		}
		checkDiskFolderId(dialogId) {
			if (this.#getDiskFolderId(dialogId) > 0) {
				return Promise.resolve(this.#getDiskFolderId(dialogId));
			}
			if (this.#isRequestingDiskFolderId) {
				return this.#diskFolderIdRequestPromise[dialogId];
			}
			this.#diskFolderIdRequestPromise[dialogId] = this.#requestDiskFolderId(dialogId);
			return this.#diskFolderIdRequestPromise[dialogId];
		}
		#requestDiskFolderId(dialogId) {
			return new Promise((resolve, reject) => {
				this.#isRequestingDiskFolderId = true;
				const chatId = this.#getChatId(dialogId);
				this.#restClient.callMethod(im_v2_const.RestMethod.imDiskFolderGet, {
					chat_id: chatId
				}).then(response => {
					const {
						ID: diskFolderId
					} = response.data();
					this.#isRequestingDiskFolderId = false;
					void this.#store.dispatch('chats/update', {
						dialogId,
						fields: {
							diskFolderId
						}
					});
					resolve(diskFolderId);
				}).catch(error => {
					this.#isRequestingDiskFolderId = false;
					reject(error);
				});
			});
		}
		#appendReplyId(payload, replyId) {
			return replyId > 0 ? {
				...payload,
				reply_id: replyId
			} : payload;
		}
		#appendCopilotParams(payload, copilot) {
			return copilot ? {
				...payload,
				copilot
			} : payload;
		}
		async commitFile(params, throwOnError = false) {
			const {
				temporaryFileId,
				tempMessageId,
				chatId,
				realFileId,
				fromDisk,
				messageText = '',
				sendAsFile = false,
				replyId,
				copilot
			} = params;
			const fileIdParams = {};
			if (fromDisk) {
				fileIdParams.disk_id = realFileId;
			} else {
				fileIdParams.upload_id = realFileId.toString().slice(1);
			}
			const payload = {
				chat_id: chatId,
				message: messageText,
				template_id: tempMessageId,
				file_template_id: temporaryFileId,
				as_file: sendAsFile ? 'Y' : 'N',
				...fileIdParams
			};
			try {
				await this.#restClient.callMethod(im_v2_const.RestMethod.imDiskFileCommit, this.#appendCopilotParams(this.#appendReplyId(payload, replyId), copilot));
			} catch (result) {
				if (!throwOnError) {
					this.#setMessageError(tempMessageId);
					this.#updateFileProgress(temporaryFileId, 0, im_v2_const.FileStatus.error);
					this.#notifyCommitError(result);
				}
				console.error('commitFile error', result);
				if (throwOnError) {
					throw result;
				}
				return false;
			}
			return true;
		}
		#notifyCommitError(result) {
			const errorDescription = result?.error?.()?.ex?.error_description;
			if (errorDescription) {
				im_v2_lib_notifier.Notifier.file.showValidationError(errorDescription);
				return;
			}
			im_v2_lib_notifier.Notifier.onDefaultError();
		}

		/**
		 * Publishes the message of an uploaded batch. A refusal does not escape as a rejection: the message
		 * gets the error flag right here, the way the disk path does it, and the caller learns whether the
		 * batch reached the chat.
		 */
		async commitMessage(uploaderId, throwOnError = false) {
			const uploader = this.#uploaderWrappers.get(uploaderId);
			// the batch was given up before the publication got here: a voice record that came back to its
			// panel takes its holder with it
			if (!uploader) {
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
				...this.#getFileParamsPayload(uploader)
			};
			try {
				await this.#restClient.callMethod(im_v2_const.RestMethod.imDiskFileCommit, this.#appendCopilotParams(this.#appendReplyId(payload, replyId), copilot));
			} catch (result) {
				if (!throwOnError) {
					this.#handleMessageCommitError(uploader, result);
				}
				if (throwOnError) {
					throw result;
				}
				return false;
			}

			// the sender keeps the record until its fate is known, so the send has to report both outcomes
			if (this.#isVoiceRecordUpload(uploader)) {
				this.emit(UploadingService.event.voiceRecordSent, {
					uploaderId
				});
			}
			return true;
		}

		/**
		 * Params the server cannot read from the file itself, keyed by the upload id the commit refers to.
		 * A batch without them adds nothing to the payload: that is every upload but a voice record, and
		 * a record is always a batch of a single file.
		 */
		#getFileParamsPayload(uploader) {
			const fileParams = uploader.getCustomData('fileParams');
			if (!fileParams) {
				return {};
			}
			const commitParams = this.#toCommitFileParams(fileParams);
			const payloadByFileId = {};
			uploader.getFiles().forEach(file => {
				payloadByFileId[file.getServerFileId().toString().slice(1)] = commitParams;
			});
			return {
				file_params: payloadByFileId
			};
		}
		#toCommitFileParams(fileParams) {
			const commitParams = {};
			if (fileParams.isVoiceNote) {
				commitParams.is_voice_note = 'Y';
			}
			if (fileParams.isTranscribable) {
				commitParams.is_transcribable = 'Y';
			}
			if (fileParams.durationSeconds > 0) {
				commitParams.duration = fileParams.durationSeconds;
			}
			return commitParams;
		}
		#handleMessageCommitError(uploader, result) {
			if (this.#isVoiceRecordUpload(uploader)) {
				im_v2_lib_logger.Logger.error('UploadingService: voice record commit error', result);
				this.#failVoiceRecordSend(uploader, getVoiceSendFailure(this.#getRestErrorCode(result)));
				return;
			}
			this.#setMessageError(uploader.getCustomData('tempMessageId'));
			uploader.getFiles().forEach(file => {
				this.#updateFileProgress(file.getId(), 0, im_v2_const.FileStatus.error);
			});
			this.#notifyCommitError(result);
			console.error('commitMessage error', result);
		}
		#isVoiceRecordUpload(uploader) {
			const fileParams = uploader.getCustomData('fileParams');
			return fileParams?.isVoiceNote === true;
		}
		#isVoiceRecordUploader(uploaderId) {
			const uploader = this.#uploaderWrappers.get(uploaderId);
			return uploader ? this.#isVoiceRecordUpload(uploader) : false;
		}
		#getRestErrorCode(result) {
			return result?.error?.()?.ex?.error;
		}

		/**
		 * A voice record that did not reach the chat is not left in the feed as a failed message: the panel
		 * it was sent from takes it back with the reason of the refusal, so the record is never lost and the
		 * user is never left thinking it was sent. The batch behind the record is given up here - the send
		 * starts anew from the panel.
		 */
		#failVoiceRecordSend(uploader, failure) {
			const uploaderId = uploader.getId();
			this.#releasePreviewFiles(uploader.getFiles());
			this.#removeTempMessage(uploader.getCustomData('tempMessageId'));
			this.#destroyUploader(uploaderId);
			this.emit(UploadingService.event.voiceRecordSendFailed, {
				dialogId: uploader.getCustomData('dialogId'),
				uploaderId,
				failure
			});
		}
		async #uploadPreview(file) {
			const needPreview = this.#getFileType(file) === im_v2_const.FileType.video || file.isAnimated();
			if (!needPreview) {
				return Promise.resolve();
			}
			const id = file.getServerFileId().toString().slice(1);
			const previewFile = file.getClientPreview();
			if (!previewFile) {
				file.setCustomData('sendAsFile', true);
				return Promise.resolve();
			}
			const formData = new FormData();
			formData.append('id', id);
			formData.append('previewFile', previewFile, `preview_${file.getName()}.jpg`);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imDiskFilePreviewUpload, {
				data: formData
			}).catch(([error]) => {
				console.error('imDiskFilePreviewUpload request error', error);
			});
		}
		#updateFileProgress(id, progress, status) {
			void this.#store.dispatch('files/update', {
				id,
				fields: {
					progress: progress === 100 ? 99 : progress,
					status
				}
			});
		}

		// the three states the save of an edit is decided by: failed, stopped moving, still on its way
		#mirrorFileStatus(file) {
			const status = (() => {
				if (FAILED_UPLOADER_STATUSES.has(file.getStatus())) {
					return im_v2_const.FileStatus.error;
				}
				return SETTLED_UPLOADER_STATUSES.has(file.getStatus()) ? im_v2_const.FileStatus.wait : im_v2_const.FileStatus.progress;
			})();
			void this.#store.dispatch('files/update', {
				id: file.getId(),
				fields: {
					status
				}
			});
		}
		#cancelUpload(tempMessageId, tempFileId) {
			if (!this.#store.getters['messages/getById'](tempMessageId)) {
				return;
			}
			void this.#store.dispatch('files/delete', {
				id: tempFileId
			});
			this.#removeTempMessage(tempMessageId);
		}

		/**
		 * Takes the message shown to the sender out of the feed and leaves the recent item on the message
		 * before it - or hides the item altogether, when the chat is left with no messages at all.
		 */
		#removeTempMessage(tempMessageId) {
			const message = this.#store.getters['messages/getById'](tempMessageId);
			if (!message) {
				return;
			}
			void this.#store.dispatch('messages/delete', {
				id: tempMessageId
			});
			const chat = this.#store.getters['chats/getByChatId'](message.chatId);
			const lastMessageId = this.#store.getters['messages/findLastChatMessageId'](message.chatId);
			if (main_core.Type.isString(lastMessageId) || main_core.Type.isNumber(lastMessageId)) {
				void this.#store.dispatch('recent/update', {
					dialogId: chat.dialogId,
					fields: {
						messageId: lastMessageId
					}
				});
			} else {
				void this.#store.dispatch('recent/hide', {
					dialogId: chat.dialogId
				});
			}
		}
		#getFileType(file) {
			if (ui_uploader_core.isResizableImage(file.getBinary())) {
				return im_v2_const.FileType.image;
			}
			if (file.isVideo()) {
				return im_v2_const.FileType.video;
			}
			if (file.getType().startsWith('audio')) {
				return im_v2_const.FileType.audio;
			}
			return im_v2_const.FileType.file;
		}
		#addFileToStore(file, sendAsFile, fileParams) {
			const fileType = this.#getFileType(file);
			const currentUser = this.#getCurrentUser();
			const isFile = ![im_v2_const.FileType.image, im_v2_const.FileType.video].includes(fileType);
			void this.#store.dispatch('files/add', {
				id: file.getId(),
				name: file.getName(),
				size: file.getSize(),
				type: fileType,
				extension: file.getExtension(),
				chatId: file.getCustomData('chatId'),
				authorId: currentUser.id,
				authorName: currentUser.name,
				status: file.isFailed() ? im_v2_const.FileStatus.error : im_v2_const.FileStatus.wait,
				progress: 0,
				urlDownload: file.getDownloadUrl(),
				...(() => {
					if (isFile || sendAsFile) {
						return {
							image: false
						};
					}
					return {};
				})(),
				...this.#toTemporaryVoiceFields(fileParams)
			});
		}

		/**
		 * The temporary file stands in for the record until the server confirms the upload. Everything
		 * that names the file outside the message - the chat list first of all - reads it from the model,
		 * and a record without these fields is treated there as a plain file for as long as it uploads.
		 */
		#toTemporaryVoiceFields(fileParams) {
			if (fileParams?.isVoiceNote !== true) {
				return {};
			}
			return {
				isVoiceNote: true,
				isTranscribable: fileParams.isTranscribable === true,
				duration: fileParams.durationSeconds
			};
		}
		#updateFilePreviewInStore(file, sendAsFile) {
			void this.#store.dispatch('files/update', {
				id: file.getId(),
				fields: {
					urlPreview: (() => {
						if (file.isImage()) {
							return file.getPreviewUrl() || file.getDownloadUrl();
						}
						return file.getPreviewUrl();
					})(),
					image: this.#getFilePreviewSize(file, sendAsFile)
				}
			});
		}

		// `false` is how a file without a preview of its own is written down: a video the browser took no
		// frame from keeps its type and is drawn as a gallery item without one
		#getFilePreviewSize(file, sendAsFile) {
			const hasPreview = main_core.Type.isStringFilled(file.getPreviewUrl());
			if (sendAsFile || file.isVideo() && !hasPreview) {
				return false;
			}
			return {
				width: file.getPreviewWidth(),
				height: file.getPreviewHeight()
			};
		}
		#updateFileTypeInStore(file, type) {
			void this.#store.dispatch('files/update', {
				id: file.getId(),
				fields: {
					type
				}
			});
		}
		#updateFileSizeInStore(file) {
			void this.#store.dispatch('files/update', {
				id: file.getId(),
				fields: {
					size: file.getSize()
				}
			});
		}
		#getDiskFolderId(dialogId) {
			return this.#getDialog(dialogId).diskFolderId;
		}
		#getDialog(dialogId) {
			return this.#store.getters['chats/get'](dialogId);
		}
		#getCurrentUser() {
			const userId = im_v2_application_core.Core.getUserId();
			return this.#store.getters['users/get'](userId);
		}
		#getChatId(dialogId) {
			return this.#getDialog(dialogId)?.chatId;
		}
		#setMessagesText(uploaderId, text) {
			this.#uploaderWrappers.get(uploaderId).setCustomData('text', text);
		}
		#setMessagesReplyId(uploaderId, replyId) {
			if (replyId > 0) {
				this.#uploaderWrappers.get(uploaderId).setCustomData('replyId', replyId);
			}
		}

		// the commit goes out after the upload, when the user may be on another page already
		#setMessagesCopilotParams(uploaderId, sentCopilot) {
			const uploader = this.#uploaderWrappers.get(uploaderId);
			const copilot = sentCopilot === undefined ? im_v2_provider_service_sending.SendingService.getCopilotParams(uploader.getCustomData('dialogId')) : sentCopilot;
			if (copilot) {
				uploader.setCustomData('copilot', copilot);
			}
		}

		// a caller that awaits between the send and this call hands over the copilot params taken at the send
		sendMessageWithFiles(params) {
			const {
				uploaderId,
				text,
				replyId,
				copilot
			} = params;
			this.#getSendBatchByUploaderId(uploaderId)?.setMessageContext(text, replyId);
			this.#setMessagesText(uploaderId, text);
			this.#setMessagesReplyId(uploaderId, replyId);
			this.#setMessagesCopilotParams(uploaderId, copilot);
			this.#tryToSendMessage(uploaderId);
		}
		#createMessageFromFiles(uploaderId) {
			const fileIds = [];
			const files = this.getFiles(uploaderId);
			files.forEach(file => {
				if (!file.getError()) {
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
				replyId
			};
		}
		#tryToSendMessage(uploaderId) {
			const message = this.#createMessageFromFiles(uploaderId);
			void this.#sendingService.sendMessageWithFiles(message);
			this.start(uploaderId);
		}

		// What a failed file reports on its own, with no message of a batch to fail along with it.
		#reportUploadError(error, file) {
			if (file) {
				this.#updateFileProgress(file.getId(), 0, im_v2_const.FileStatus.error);
			}
			if (this.#isMaxFileSizeExceeded(error)) {
				im_v2_lib_notifier.Notifier.file.handleUploadError(error);
			}
			im_v2_lib_logger.Logger.error('UploadingService: upload error', error);
			this.emit(UploadingService.event.uploadError);
		}
		#isMaxFileSizeExceeded(error) {
			return error.getCode() === 'MAX_FILE_SIZE_EXCEEDED';
		}
		#setMessageError(tempMessageId, batchId = null) {
			void this.#store.dispatch('messages/update', {
				id: tempMessageId,
				fields: {
					error: true,
					...(batchId ? {
						componentParams: {
							batchId
						}
					} : {})
				}
			});
		}
		getUploaderIdByFileId(fileId) {
			const uploaderIds = [...this.#uploaderWrappers.keys()];
			return uploaderIds.find(uploaderId => {
				return this.getFiles(uploaderId).some(file => {
					return file.getId() === fileId;
				});
			});
		}

		// The copy a file got in the chat folder goes with it by default - what the uploader core does when it
		// is asked without options. Only the window of an edit whose composition reached the server says otherwise.
		removeFileFromUploader(options) {
			const {
				uploaderId,
				filesIds,
				restartUploading = false,
				removeFromServer = true
			} = options;
			const files = this.#uploaderWrappers.get(uploaderId).getFiles().filter(file => {
				return filesIds.includes(file.getId());
			});
			files.forEach(file => {
				// the key is the one UploaderFile.remove() reads, and it is not the one Uploader.destroy() reads
				file.remove({
					removeFromServer
				});
				file.abort();
			});
			if (restartUploading) {
				const [firstFile] = this.getFiles(uploaderId);
				if (firstFile) {
					firstFile.upload();
				} else {
					this.#queue = this.#queue.filter(queuedId => queuedId !== uploaderId);
					this.#releaseQueueSlot(uploaderId);
				}
			}
			if (this.getFiles(uploaderId).length === 0) {
				void this.#dropEmptiedUploaderFromSendBatch(uploaderId);
			}
		}

		/**
		 * An emptied holder never reports done again, so the group has to stop counting on it:
		 * either the rest of the group goes out now, or nothing is left of the group at all.
		 */
		async #dropEmptiedUploaderFromSendBatch(uploaderId) {
			const batch = this.#getSendBatchByUploaderId(uploaderId);
			// a holder of an edit is only attached to the group, never a part of it: its own panel answers for it
			if (!batch || !batch.hasUploader(uploaderId) || batch.getState() !== 'uploading') {
				return;
			}
			batch.dropUploader(uploaderId);
			this.#batchIdsByUploaderId.delete(uploaderId);
			if (batch.isEmpty()) {
				this.releaseSendBatch(batch.getId());
				return;
			}
			await this.#commitSendBatch(batch);
		}
		#destroyUploader(uploaderId, options = {}) {
			const batchId = this.#batchIdsByUploaderId.get(uploaderId);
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
			const destroyedFrom = batchId ? this.#batches.get(batchId) : null;
			if (destroyedFrom?.getState() === 'uploading') {
				destroyedFrom.dropUploader(uploaderId);
			}
			this.#batchIdsByUploaderId.delete(uploaderId);
			this.#queue = this.#queue.filter(queuedId => queuedId !== uploaderId);
			if (batchId && this.#getSendBatchHolderIds(batchId).length === 0) {
				this.releaseSendBatch(batchId);
			}

			// the verdict of the destroyed run never comes, so the single queue has to be let go of here
			this.#releaseQueueSlot(uploaderId);
		}
		async retry(uploaderId) {
			const uploaderWrapper = this.#uploaderWrappers.get(uploaderId);
			if (!uploaderWrapper) {
				// a message of files taken from disk keeps no holder: there are no binaries of ours to send again
				im_v2_lib_notifier.Notifier.onDefaultError();
				im_v2_lib_logger.Logger.error('UploadingService: there is no batch to repeat the send with', uploaderId);
				return;
			}
			const dialogId = uploaderWrapper.getCustomData('dialogId');
			const text = uploaderWrapper.getCustomData('text');
			const tempMessageId = uploaderWrapper.getCustomData('tempMessageId');
			const sendAsFile = uploaderWrapper.getCustomData('sendAsFile');
			const replyId = uploaderWrapper.getCustomData('replyId');
			const fileParams = uploaderWrapper.getCustomData('fileParams');
			const binaryFiles = uploaderWrapper.getBinaryFiles();
			const {
				uploaderId: newUploaderId,
				loadAllComplete
			} = await this.addFiles({
				dialogId,
				files: binaryFiles,
				sendAsFile,
				fileParams
			});
			void this.#store.dispatch('messages/deleteLoadingMessageByMessageId', {
				messageId: tempMessageId
			});
			await loadAllComplete;
			this.sendMessageWithFiles({
				uploaderId: newUploaderId,
				text,
				replyId
			});
			this.#destroyUploader(uploaderId);
		}
		async retryBatch(batchId, upload) {
			const batch = this.getSendBatch(batchId);
			if (!batch || batch.getState() !== 'failed' || batch.isDiscardRequested() || this.#retryingBatchIds.has(batchId)) {
				return null;
			}
			this.#retryingBatchIds.add(batchId);
			try {
				if (!(await this.#ensureFailedSendBatchRollback(batch))) {
					return null;
				}
				if (batch.isDiscardRequested() || this.getSendBatch(batchId) !== batch) {
					return null;
				}
				return await this.#retryFailedBatch(batch, upload);
			} finally {
				this.#retryingBatchIds.delete(batchId);
			}
		}
		async #retryFailedBatch(batch, upload) {
			const binarySnapshot = batch.getBinarySnapshot();
			const dialogId = batch.getDialogId();
			// the caption belongs to the first message of the group and must not be sent twice, while the
			// reply binds every message of the group - the way the first send does
			const text = batch.hasPublishedPortions() ? '' : batch.getText();
			const replyId = batch.getReplyId();
			const diskEntries = batch.getUnpublishedDiskEntries();
			const oldHolderIds = this.#getSendBatchHolderIds(batch.getId());
			const sendAsFile = batch.getUnpublishedUploaderIds().some(uploaderId => {
				return this.#uploaderWrappers.get(uploaderId)?.getCustomData('sendAsFile') === true;
			}) || batch.getUnpublishedDiskCommitParams().some(params => params.sendAsFile);
			const uploadResult = await this.#createRetriedUpload(upload, {
				files: binarySnapshot,
				dialogId,
				autoUpload: false,
				sendAsFile
			});
			void uploadResult.uploadAllComplete.catch(() => {});
			if (batch.isDiscardRequested()) {
				this.#discardRetriedSendBatch(uploadResult);
				return null;
			}
			let newBatch = null;
			try {
				newBatch = await this.#prepareRetriedSendBatch({
					uploadResult,
					diskEntries,
					text,
					replyId,
					sendAsFile,
					dialogId
				});
			} catch (error) {
				this.#discardRetriedSendBatch(uploadResult);
				throw error;
			}
			if (batch.isDiscardRequested()) {
				this.#discardRetriedSendBatch(uploadResult);
				return null;
			}
			try {
				await uploadResult.loadAllComplete;
			} catch (error) {
				this.#discardRetriedSendBatch(uploadResult);
				throw error;
			}
			if (batch.isDiscardRequested()) {
				this.#discardRetriedSendBatch(uploadResult);
				return null;
			}
			this.#replaceFailedSendBatch(batch, oldHolderIds);
			await this.#startRetriedSendBatch({
				batch: newBatch,
				uploadResult,
				text,
				replyId
			});
			return uploadResult.uploadingId;
		}
		async #createRetriedUpload(upload, params) {
			try {
				return await upload(params);
			} catch (error) {
				im_v2_lib_logger.Logger.error('UploadingService: failed to recreate a send batch', error);
				throw error;
			}
		}
		#discardRetriedSendBatch(uploadResult) {
			const batch = this.getSendBatch(uploadResult.uploadingId);
			batch?.getDiskCommitParams().forEach(params => {
				this.#deleteLoadingMessage(params.tempMessageId);
			});
			this.releaseSendBatch(uploadResult.uploadingId);
			uploadResult.uploaderIds.forEach(uploaderId => {
				if (this.#uploaderWrappers.has(uploaderId)) {
					this.#destroyUploader(uploaderId);
				}
			});
		}
		#replaceFailedSendBatch(batch, oldHolderIds) {
			this.#getUnpublishedSendBatchTempMessageIds(batch).forEach(tempMessageId => {
				this.#deleteLoadingMessage(tempMessageId);
			});
			this.releaseSendBatch(batch.getId());
			oldHolderIds.forEach(uploaderId => {
				if (this.#uploaderWrappers.has(uploaderId)) {
					this.#destroyUploader(uploaderId);
				}
			});
		}
		async #startRetriedSendBatch(params) {
			const {
				batch,
				uploadResult,
				text,
				replyId
			} = params;
			uploadResult.uploaderIds.forEach((uploaderId, index) => {
				this.sendMessageWithFiles({
					uploaderId,
					text: index === 0 ? text : '',
					replyId
				});
			});
			if (uploadResult.uploaderIds.length === 0) {
				await this.#commitSendBatch(batch);
			}
		}
		async #prepareRetriedSendBatch(params) {
			const {
				uploadResult,
				diskEntries,
				text,
				replyId,
				sendAsFile,
				dialogId
			} = params;
			let newBatch = this.getSendBatch(uploadResult.uploadingId);
			if (!newBatch && uploadResult.uploaderIds.length === 0 && main_core.Type.isArrayFilled(diskEntries)) {
				newBatch = this.registerSendBatch({
					id: uploadResult.uploadingId,
					dialogId,
					uploaderIds: [],
					diskEntries
				});
			}
			if (!newBatch) {
				throw new Error('UploadingService: the repeated send batch was not registered');
			}
			newBatch.addDiskEntries(diskEntries);
			newBatch.setMessageContext(text, replyId);
			await this.#prepareRetriedDiskMessages({
				batch: newBatch,
				text,
				replyId,
				sendAsFile
			});
			return newBatch;
		}
		async #prepareRetriedDiskMessages(params) {
			const {
				batch,
				text,
				replyId,
				sendAsFile
			} = params;
			const chatId = this.#getChatId(batch.getDialogId());
			if (!main_core.Type.isNumber(chatId)) {
				throw new TypeError('UploadingService: the repeated send batch has no chat');
			}
			const copilot = im_v2_provider_service_sending.SendingService.getCopilotParams(batch.getDialogId());
			for (const [index, entry] of batch.getDiskEntries().entries()) {
				const tempMessageId = im_v2_lib_utils.Utils.text.getUuidV4();
				const messageText = batch.getUploaderIds().length === 0 && index === 0 ? text : '';

				// eslint-disable-next-line no-await-in-loop
				await this.#sendingService.sendMessageWithFiles({
					tempMessageId,
					fileIds: [entry.temporaryFileId],
					dialogId: batch.getDialogId(),
					text: messageText,
					replyId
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
					copilot
				});
			}
		}
	}

	exports.UploadingService = UploadingService;
	exports.VoiceSendFailure = VoiceSendFailure;
	exports.getVoiceSendFailure = getVoiceSendFailure;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX, BX.Event, BX.UI.Uploader, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.v2.Lib);
//# sourceMappingURL=uploading.bundle.js.map
