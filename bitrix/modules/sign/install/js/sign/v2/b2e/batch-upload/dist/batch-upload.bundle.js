/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, ui_designTokens_air, ui_buttons, main_core, main_core_events, ui_uploader_core, main_popup, ui_vue3) {
	'use strict';

	const COMMIT_FAILED_ERROR_CODE = 'CLIENT_COMMIT_FAILED';
	const DOCUMENT_ADD_FAILED_ERROR_CODE = 'CLIENT_DOCUMENT_ADD_FAILED';
	const DOCUMENT_REJECTED_ERROR_CODE = 'CLIENT_DOCUMENT_REJECTED';
	const LIMIT_EXCEEDED_ERROR_CODE = 'MAX_DOCUMENT_COUNT_EXCEEDED';
	const PHRASE_BY_ERROR_CODE = new Map([[LIMIT_EXCEEDED_ERROR_CODE, 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_LIMIT'], ['TARIFF_RESTRICTED', 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_TARIFF'], ['BLANK_CREATE_FAILED', 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_BLANK'], ['DOCUMENT_REGISTER_FAILED', 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_REGISTER'], ['GROUP_CREATE_FAILED', 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_GROUP'], ['ATTACH_FAILED', 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_ATTACH'], ['B2E_NOT_AVAILABLE', 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_B2E_UNAVAILABLE'], [COMMIT_FAILED_ERROR_CODE, 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_COMMIT'], [DOCUMENT_ADD_FAILED_ERROR_CODE, 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR_ADD'], [DOCUMENT_REJECTED_ERROR_CODE, 'SIGN_B2E_BATCH_UPLOAD_FILE_ERROR']]);
	function getFileErrorText(item) {
		const phraseCode = item.errorCode === null ? undefined : PHRASE_BY_ERROR_CODE.get(item.errorCode);
		const text = phraseCode === undefined ? item.errorMessage : main_core.Loc.getMessage(phraseCode);
		return text ?? main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_FILE_ERROR') ?? '';
	}

	const BatchFileStatus = {
		pending: 'pending',
		uploading: 'uploading',
		committing: 'committing',
		done: 'done',
		error: 'error',
		rejected: 'rejected'
	};

	const UPLOAD_CONTROLLER = 'sign.upload.blankUploadController';
	const DEFAULT_ACCEPTED_FILE_TYPES = ['.pdf', '.doc', '.docx', '.rtf', '.odt'];
	const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);
	const DEFAULT_MAX_FILE_SIZE = 50 * 1024 * 1024;
	const PROGRESS_EMIT_INTERVAL = 100;
	const PENDING_STATUSES = new Set([BatchFileStatus.pending, BatchFileStatus.uploading, BatchFileStatus.committing]);
	class BatchUploadService extends main_core_events.EventEmitter {
		static events = Object.freeze({
			itemsChange: 'itemsChange',
			allUploaded: 'allUploaded',
			rejected: 'rejected',
			documentRetryRequested: 'documentRetryRequested'
		});
		#uploader;
		#limitTotal;
		#resolveLimitLeft;
		#autoDetectType;
		#isDestroyed = false;
		#selectionFiles = new Map();
		#documentIdsByFile = new Map();
		#addedSelectionId = null;
		#addedPosition = null;
		#lastPosition = 0;
		#items = new Map();
		#serverFileIds = new Map();
		#spentIds = new Set();
		#hasPlaceholdersById = new Map();
		#addedHasPlaceholders = false;
		#doneCount = 0;
		#isCommitting = false;
		#hasDeferredCommit = false;
		#emitProgressChange = main_core.Runtime.throttle(() => this.#emitItemsChange(), PROGRESS_EMIT_INTERVAL);
		constructor(options) {
			super();
			this.setEventNamespace('BX.Sign.V2.B2e.BatchUploadService');
			this.#limitTotal = options.limitTotal;
			this.#autoDetectType = options.autoDetectType === true;
			this.#resolveLimitLeft = options.resolveLimitLeft ?? null;
			this.#uploader = new ui_uploader_core.Uploader({
				id: 'sign-b2e-batch-upload',
				controller: UPLOAD_CONTROLLER,
				acceptedFileTypes: options.acceptedFileTypes ?? (this.#autoDetectType ? [...DEFAULT_ACCEPTED_FILE_TYPES, '.jpg', '.jpeg', '.png'] : DEFAULT_ACCEPTED_FILE_TYPES),
				multiple: true,
				autoUpload: true,
				maxFileSize: options.maxFileSize ?? DEFAULT_MAX_FILE_SIZE,
				events: {
					[ui_uploader_core.UploaderEvent.FILE_ADD_START]: event => this.#onFileAddStart(event),
					[ui_uploader_core.UploaderEvent.FILE_UPLOAD_START]: event => this.#onFileUploadStart(event),
					[ui_uploader_core.UploaderEvent.FILE_UPLOAD_PROGRESS]: event => this.#onFileUploadProgress(event),
					[ui_uploader_core.UploaderEvent.FILE_UPLOAD_COMPLETE]: event => this.#onFileUploadComplete(event),
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: event => this.#onFileError(event),
					[ui_uploader_core.UploaderEvent.UPLOAD_COMPLETE]: () => this.#onUploadComplete()
				}
			});
		}
		addFiles(files, limitLeft, hasPlaceholders = false, selectionId = main_core.Text.getRandom()) {
			if (this.#isDestroyed) {
				return;
			}
			const accepted = [];
			const rejected = [];
			let placesLeft = Math.max(limitLeft, 0);
			let acceptsImages = null;
			files.forEach(file => {
				const isImage = this.#autoDetectType && this.#isImage(file.name);
				if (isImage && acceptsImages !== null) {
					(acceptsImages ? accepted : rejected).push(file);
					return;
				}
				const fits = placesLeft > 0;
				(fits ? accepted : rejected).push(file);
				if (fits) {
					placesLeft--;
				}
				if (isImage) {
					acceptsImages = fits;
				}
			});
			if (accepted.length > 0) {
				this.#addToUploader(accepted, hasPlaceholders, selectionId);
			}
			if (rejected.length > 0) {
				this.emit(BatchUploadService.events.rejected, {
					names: rejected.map(file => file.name)
				});
			}
		}
		removeFile(id) {
			const item = this.#items.get(id);
			if (this.#isDestroyed || item?.status === BatchFileStatus.committing || item?.errorCode === DOCUMENT_ADD_FAILED_ERROR_CODE) {
				return;
			}
			const file = this.#uploader.getFile(id);
			if (file !== null) {
				this.#uploader.removeFile(file, {
					removeFromServer: false
				});
			}
			this.#deleteItem(id);
			this.#emitItemsChange();
			if (this.#autoDetectType) {
				this.#onUploadComplete();
			}
		}
		retryFile(id) {
			if (this.#isDestroyed || this.#autoDetectType && this.#items.get(id)?.status !== BatchFileStatus.error) {
				return;
			}
			const selection = this.#selectionFiles.get(id);
			if (this.#autoDetectType && this.#hasCreatedDocument(id)) {
				const documentId = this.#documentIdsByFile.get(id);
				if (documentId !== undefined && this.#items.get(id)?.errorCode === DOCUMENT_ADD_FAILED_ERROR_CODE) {
					this.emit(BatchUploadService.events.documentRetryRequested, {
						documentId
					});
				}
				return;
			}
			const imageIds = selection?.isImage ? this.#getSelectionImageIds(selection.selectionId) : [];
			const hasReservedPlace = imageIds.some(imageId => {
				const item = this.#items.get(imageId);
				return item !== undefined && PENDING_STATUSES.has(item.status);
			});
			if (this.#resolveLimitLeft !== null && this.#resolveLimitLeft() <= 0 && !hasReservedPlace) {
				this.#failByLimit(id);
				return;
			}
			const retryIds = imageIds.length > 0 ? imageIds.filter(imageId => this.#items.get(imageId)?.status === BatchFileStatus.error) : [id];
			retryIds.forEach(retryId => this.#retryFile(retryId));
		}
		#retryFile(id) {
			const file = this.#uploader.getFile(id);
			const binary = file === null ? null : file.getBinary();
			if (file === null || binary === null) {
				return;
			}
			const hasPlaceholders = this.#hasPlaceholders(id);
			const selection = this.#selectionFiles.get(id);
			this.#uploader.removeFile(file, {
				removeFromServer: false
			});
			this.#deleteItem(id);
			this.#addToUploader([binary], hasPlaceholders, selection?.selectionId, selection?.position);
		}
		getItems() {
			const items = [...this.#items.values()];
			if (this.#autoDetectType) {
				items.sort((left, right) => {
					return this.#selectionFiles.get(left.id).position - this.#selectionFiles.get(right.id).position;
				});
			}
			return items;
		}
		getUploadedFileIds() {
			return this.#getCommitCandidateIds().map(id => String(this.#serverFileIds.get(id)));
		}
		applyServerItems(serverItems) {
			if (this.#isDestroyed) {
				return;
			}
			const outcomeByServerFileId = new Map();
			serverItems.forEach(serverItem => {
				outcomeByServerFileId.set(String(serverItem.fileId), serverItem);
			});
			this.#items.forEach((item, id) => {
				const serverFileId = this.#serverFileIds.get(id);
				const outcome = serverFileId === undefined ? null : outcomeByServerFileId.get(serverFileId);
				if (!outcome) {
					return;
				}
				this.#spentIds.add(id);
				if (outcome.success && outcome.documentId !== null) {
					this.#documentIdsByFile.set(id, outcome.documentId);
				}
				this.#setItem({
					...item,
					status: outcome.success ? BatchFileStatus.done : BatchFileStatus.error,
					progress: outcome.success ? 100 : item.progress,
					errorMessage: null,
					errorCode: outcome.success ? null : outcome.errorCode
				});
			});
			this.#emitItemsChange();
			this.#finishCommit();
		}
		getVerifiedServerItems(serverItems, documentUids) {
			const existingUids = new Set(documentUids);
			return serverItems.map(item => {
				if (item.success !== true || item.uid !== null && existingUids.has(item.uid)) {
					return item;
				}
				return {
					...item,
					success: false,
					errorCode: DOCUMENT_REJECTED_ERROR_CODE
				};
			});
		}
		applyCommitFailure() {
			if (this.#isDestroyed) {
				return;
			}
			[...this.#spentIds].forEach(id => {
				const item = this.#items.get(id);
				if (item === undefined || item.status !== BatchFileStatus.committing) {
					return;
				}
				this.#spentIds.delete(id);
				this.#setItem({
					...item,
					status: BatchFileStatus.error,
					errorMessage: null,
					errorCode: COMMIT_FAILED_ERROR_CODE
				});
			});
			this.#emitItemsChange();
			this.#finishCommit();
		}
		applyDocumentFailure(serverFileIds) {
			if (this.#isDestroyed) {
				return;
			}
			const failedIds = new Set(serverFileIds.map(fileId => String(fileId)));
			let hasFailed = false;
			this.#items.forEach((item, id) => {
				const serverFileId = this.#serverFileIds.get(id);
				if (serverFileId === undefined || !failedIds.has(serverFileId)) {
					return;
				}
				hasFailed = true;
				this.#setItem({
					...item,
					status: BatchFileStatus.error,
					errorMessage: null,
					errorCode: DOCUMENT_ADD_FAILED_ERROR_CODE
				});
			});
			if (hasFailed) {
				this.#emitItemsChange();
			}
		}
		applyDocumentSuccess(documentId) {
			if (this.#isDestroyed) {
				return;
			}
			this.#items.forEach((item, id) => {
				if (this.#documentIdsByFile.get(id) === documentId) {
					this.#setItem({
						...item,
						status: BatchFileStatus.done,
						progress: 100,
						errorMessage: null,
						errorCode: null
					});
				}
			});
			this.#emitItemsChange();
		}
		getPendingCount() {
			const pendingItems = this.getItems().filter(item => PENDING_STATUSES.has(item.status));
			if (!this.#autoDetectType) {
				return pendingItems.length;
			}
			return new Set(pendingItems.map(item => {
				const selection = this.#selectionFiles.get(item.id);
				return selection?.isImage ? `images:${selection.selectionId}` : `file:${item.id}`;
			})).size;
		}
		hasRunningWork() {
			if (this.#isCommitting || this.#hasDeferredCommit) {
				return true;
			}
			return this.getItems().some(item => {
				return item.status === BatchFileStatus.pending || item.status === BatchFileStatus.committing || item.status === BatchFileStatus.uploading && !this.#serverFileIds.has(item.id);
			});
		}
		getPendingSize() {
			return this.getItems().filter(item => PENDING_STATUSES.has(item.status)).reduce((totalSize, item) => totalSize + item.size, 0);
		}
		getLimitTotal() {
			return this.#limitTotal;
		}
		getDoneCount() {
			return this.#doneCount;
		}
		getDocumentCount() {
			return new Set(this.#documentIdsByFile.values()).size;
		}
		destroy() {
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
		#setItem(item) {
			const wasDone = this.#items.get(item.id)?.status === BatchFileStatus.done;
			const isDone = item.status === BatchFileStatus.done;
			if (wasDone !== isDone) {
				this.#doneCount += isDone ? 1 : -1;
			}
			this.#items.set(item.id, item);
		}
		#deleteItem(id) {
			if (this.#items.get(id)?.status === BatchFileStatus.done) {
				this.#doneCount--;
			}
			this.#items.delete(id);
			this.#serverFileIds.delete(id);
			this.#spentIds.delete(id);
			this.#hasPlaceholdersById.delete(id);
			if (!this.#documentIdsByFile.has(id)) {
				this.#selectionFiles.delete(id);
			}
		}
		#addToUploader(files, hasPlaceholders, selectionId = main_core.Text.getRandom(), position = null) {
			this.#addedHasPlaceholders = hasPlaceholders;
			this.#addedSelectionId = selectionId;
			this.#addedPosition = position;
			try {
				this.#uploader.addFiles(files);
			} finally {
				this.#addedHasPlaceholders = false;
				this.#addedSelectionId = null;
				this.#addedPosition = null;
			}
			this.#emitItemsChange();
		}
		#onFileAddStart(event) {
			if (this.#isDestroyed) {
				return;
			}
			const file = event.getData().file;
			this.#hasPlaceholdersById.set(file.getId(), this.#addedHasPlaceholders);
			if (this.#autoDetectType) {
				this.#selectionFiles.set(file.getId(), {
					selectionId: this.#addedSelectionId ?? main_core.Text.getRandom(),
					position: this.#addedPosition ?? ++this.#lastPosition,
					isImage: this.#isImage(file.getName())
				});
				this.#setItem({
					id: file.getId(),
					name: file.getName(),
					size: file.getSize(),
					status: BatchFileStatus.pending,
					progress: 0,
					errorMessage: null,
					errorCode: null
				});
			}
		}
		#isImage(name) {
			return IMAGE_EXTENSIONS.has(name.slice(name.lastIndexOf('.') + 1).toLowerCase());
		}
		#getSelectionImageIds(selectionId) {
			return this.getItems().filter(item => {
				const selection = this.#selectionFiles.get(item.id);
				return selection?.isImage && selection.selectionId === selectionId;
			}).map(item => item.id);
		}
		#hasCreatedDocument(id) {
			if (this.#documentIdsByFile.has(id)) {
				return true;
			}
			const selection = this.#selectionFiles.get(id);
			return selection?.isImage === true && [...this.#documentIdsByFile.keys()].some(fileId => {
				const createdSelection = this.#selectionFiles.get(fileId);
				return createdSelection?.isImage && createdSelection.selectionId === selection.selectionId;
			});
		}
		#hasPlaceholders(id) {
			return this.#hasPlaceholdersById.get(id) === true;
		}
		#getCommitCandidateIds() {
			const blockedImageSelections = new Set();
			this.#selectionFiles.forEach((selection, id) => {
				if (selection.isImage && (this.#documentIdsByFile.has(id) || this.#items.has(id) && (!this.#serverFileIds.has(id) || this.#spentIds.has(id)))) {
					blockedImageSelections.add(selection.selectionId);
				}
			});
			const candidateIds = [];
			this.getItems().forEach(item => {
				const {
					id
				} = item;
				if (this.#serverFileIds.has(id) && !this.#spentIds.has(id)) {
					const selection = this.#selectionFiles.get(id);
					if (selection?.isImage && blockedImageSelections.has(selection.selectionId)) {
						return;
					}
					candidateIds.push(id);
				}
			});
			return candidateIds;
		}
		#failByLimit(id) {
			const item = this.#items.get(id);
			if (item === undefined) {
				return;
			}
			this.#setItem({
				...item,
				status: BatchFileStatus.error,
				errorMessage: null,
				errorCode: LIMIT_EXCEEDED_ERROR_CODE
			});
			this.#emitItemsChange();
		}
		#onFileUploadStart(event) {
			if (this.#isDestroyed) {
				return;
			}
			const file = event.getData().file;
			if (this.#autoDetectType && !this.#items.has(file.getId())) {
				return;
			}
			this.#setItem({
				id: file.getId(),
				name: file.getName(),
				size: file.getSize(),
				status: BatchFileStatus.uploading,
				progress: file.getProgress(),
				errorMessage: null,
				errorCode: null
			});
			this.#emitItemsChange();
		}
		#onFileUploadProgress(event) {
			const file = event.getData().file;
			const item = this.#items.get(file.getId());
			if (!item) {
				return;
			}
			this.#setItem({
				...item,
				status: BatchFileStatus.uploading,
				progress: file.getProgress()
			});
			this.#emitProgressChange();
		}
		#onFileUploadComplete(event) {
			const file = event.getData().file;
			const item = this.#items.get(file.getId());
			if (!item) {
				return;
			}
			const serverFileId = file.getServerFileId();
			if (serverFileId !== null) {
				this.#serverFileIds.set(file.getId(), String(serverFileId));
			}
			this.#setItem({
				...item,
				progress: 100
			});
			this.#emitItemsChange();
		}
		#onFileError(event) {
			if (this.#isDestroyed) {
				return;
			}
			const file = event.getData().file;
			const item = this.#items.get(file.getId());
			if (this.#autoDetectType && !item) {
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
				errorCode: null
			});
			this.#emitItemsChange();
		}
		#onUploadComplete() {
			if (this.#isDestroyed) {
				return;
			}
			if (this.#isCommitting) {
				this.#hasDeferredCommit = true;
				return;
			}
			this.#startCommit();
		}
		#startCommit() {
			const candidateIds = this.#getCommitCandidateIds();
			const headId = candidateIds.find(id => {
				return this.#items.get(id)?.status !== BatchFileStatus.error;
			});
			if (headId === undefined) {
				return;
			}
			const hasPlaceholders = this.#hasPlaceholders(headId);
			const selectionId = this.#selectionFiles.get(headId)?.selectionId;
			const commitIds = candidateIds.filter(id => {
				return this.#autoDetectType ? this.#selectionFiles.get(id)?.selectionId === selectionId : this.#hasPlaceholders(id) === hasPlaceholders;
			});
			if (commitIds.length < candidateIds.length) {
				this.#hasDeferredCommit = true;
			}
			const fileIds = [];
			commitIds.forEach(id => {
				const item = this.#items.get(id);
				const serverFileId = this.#serverFileIds.get(id);
				if (item === undefined || serverFileId === undefined) {
					return;
				}
				this.#spentIds.add(id);
				fileIds.push(serverFileId);
				this.#setItem({
					...item,
					status: BatchFileStatus.committing,
					progress: 100,
					errorMessage: null,
					errorCode: null
				});
			});
			this.#isCommitting = true;
			this.#emitItemsChange();
			this.emit(BatchUploadService.events.allUploaded, {
				fileIds,
				hasPlaceholders: this.#autoDetectType ? false : hasPlaceholders,
				...(this.#autoDetectType ? {
					autoDetectType: true,
					selectionId
				} : {})
			});
		}
		#finishCommit() {
			this.#isCommitting = false;
			if (this.#failLeftoverCommitting()) {
				this.#emitItemsChange();
			}
			if (!this.#hasDeferredCommit) {
				return;
			}
			this.#hasDeferredCommit = false;
			this.#startCommit();
		}
		#failLeftoverCommitting() {
			let hasLeftover = false;
			this.#items.forEach((item, id) => {
				if (item.status !== BatchFileStatus.committing) {
					return;
				}
				hasLeftover = true;
				this.#setItem({
					...item,
					status: BatchFileStatus.error,
					errorMessage: null,
					errorCode: COMMIT_FAILED_ERROR_CODE
				});
			});
			return hasLeftover;
		}
		#emitItemsChange() {
			if (this.#isDestroyed) {
				return;
			}
			this.emit(BatchUploadService.events.itemsChange, {
				items: this.getItems()
			});
		}
	}

	const FileRow = {
		name: 'BatchUploadFileRow',
		props: {
			item: {
				type: Object,
				required: true
			}
		},
		emits: ['remove', 'retry'],
		computed: {
			isFailed() {
				return this.item.status === BatchFileStatus.error;
			},
			isDone() {
				return this.item.status === BatchFileStatus.done;
			},
			isRejected() {
				return this.item.status === BatchFileStatus.rejected;
			},
			isCommitting() {
				return this.item.status === BatchFileStatus.committing;
			},
			isFinished() {
				return this.isDone || this.isFailed || this.isRejected;
			},
			statusModifier() {
				return `--${this.item.status}`;
			},
			isRemoveHidden() {
				return this.isCommitting || this.isDone || this.item.errorCode === DOCUMENT_ADD_FAILED_ERROR_CODE;
			},
			removeModifier() {
				return this.isRemoveHidden ? '--hidden' : '';
			},
			progressPercent() {
				return Math.min(Math.max(Math.round(this.item.progress), 0), 100);
			},
			fillStyle() {
				const fillPercent = this.isFinished || this.isCommitting ? 100 : this.progressPercent;
				return {
					'--sign-b2e-batch-upload-row-fill': String(fillPercent / 100)
				};
			},
			statusText() {
				if (this.isFailed) {
					return getFileErrorText(this.item);
				}
				if (this.isRejected) {
					return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_REJECTED_BY_LIMIT') ?? '';
				}
				if (this.isDone) {
					return '';
				}
				if (this.isCommitting) {
					return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_COMMITTING_FILE') ?? '';
				}
				return `${this.progressPercent}%`;
			},
			retryText() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_RETRY') ?? '';
			},
			retryLabel() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_RETRY_FILE', {
					'#NAME#': this.item.name
				}) ?? '';
			},
			removeLabel() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_REMOVE_FILE', {
					'#NAME#': this.item.name
				}) ?? '';
			},
			progressAttributes() {
				if (this.isFinished || this.isCommitting) {
					return {};
				}
				return {
					role: 'progressbar',
					'aria-label': main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_PROGRESS', {
						'#NAME#': this.item.name
					}) ?? '',
					'aria-valuemin': 0,
					'aria-valuemax': 100,
					'aria-valuenow': this.progressPercent
				};
			},
			markAttributes() {
				if (!this.isDone) {
					return {};
				}
				return {
					role: 'img',
					'aria-label': main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_DONE_MARK') ?? ''
				};
			}
		},
		template: `
		<div
			class="sign-b2e-batch-upload__row"
			:class="statusModifier"
			role="listitem"
			data-testid="sign-batch-upload-row"
		>
			<div class="sign-b2e-batch-upload__row-bar">
				<div
					class="sign-b2e-batch-upload__row-fill"
					:style="fillStyle"
					v-bind="progressAttributes"
					data-testid="sign-batch-upload-row-progress"
				></div>
				<div class="sign-b2e-batch-upload__row-body">
					<span
						v-if="isFinished"
						class="sign-b2e-batch-upload__row-mark"
						v-bind="markAttributes"
						data-testid="sign-batch-upload-row-mark"
					></span>
					<span class="sign-b2e-batch-upload__row-text">
						<span
							class="sign-b2e-batch-upload__row-name"
							:title="item.name"
							data-testid="sign-batch-upload-row-name"
						>{{ item.name }}</span>
						<span
							v-if="statusText"
							class="sign-b2e-batch-upload__row-status"
							data-testid="sign-batch-upload-row-status"
						>{{ statusText }}</span>
					</span>
				</div>
			</div>
			<button
				v-if="isFailed"
				type="button"
				class="ui-btn ui-btn-link sign-b2e-batch-upload__row-retry"
				:aria-label="retryLabel"
				data-testid="sign-batch-upload-retry-btn"
				@click="$emit('retry', item.id)"
			>{{ retryText }}</button>
			<button
				type="button"
				class="sign-b2e-batch-upload__row-remove --ui-hoverable"
				:class="removeModifier"
				:disabled="isRemoveHidden"
				:aria-label="removeLabel"
				data-testid="sign-batch-upload-remove-btn"
				@click="$emit('remove', item.id)"
			></button>
		</div>
	`
	};

	const TotalProgressMode = {
		none: 'none',
		uploading: 'uploading',
		committing: 'committing',
		done: 'done',
		partial: 'partial'
	};
	const COUNT_WEIGHT = 1;
	const RUNNING_STATUSES = new Set([BatchFileStatus.pending, BatchFileStatus.uploading]);
	function getTotalProgress(items) {
		const batch = items.filter(item => item.status !== BatchFileStatus.rejected);
		if (batch.length === 0) {
			return {
				mode: TotalProgressMode.none,
				percent: 0
			};
		}
		const useSizes = batch.every(item => item.size > 0);
		let weightTotal = 0;
		let weightUploaded = 0;
		let hasCommitting = false;
		let hasRunning = false;
		let hasFailed = false;
		batch.forEach(item => {
			const weight = useSizes ? item.size : COUNT_WEIGHT;
			weightTotal += weight;
			weightUploaded += weight * getUploadedFraction(item);
			hasCommitting = hasCommitting || item.status === BatchFileStatus.committing;
			hasRunning = hasRunning || RUNNING_STATUSES.has(item.status);
			hasFailed = hasFailed || item.status === BatchFileStatus.error;
		});
		return {
			mode: resolveMode(hasCommitting, hasRunning, hasFailed),
			percent: Math.round(weightUploaded / weightTotal * 100)
		};
	}
	function getUploadedFraction(item) {
		if (!RUNNING_STATUSES.has(item.status)) {
			return 1;
		}
		return Math.min(Math.max(item.progress, 0), 100) / 100;
	}
	function resolveMode(hasCommitting, hasRunning, hasFailed) {
		if (hasCommitting) {
			return TotalProgressMode.committing;
		}
		if (hasRunning) {
			return TotalProgressMode.uploading;
		}
		return hasFailed ? TotalProgressMode.partial : TotalProgressMode.done;
	}

	const LIMIT_NOTICE_ID_PREFIX = 'sign-b2e-batch-upload-limit-notice';
	const TOTAL_BAR_MODIFIER = new Map([[TotalProgressMode.committing, '--indeterminate'], [TotalProgressMode.done, '--done'], [TotalProgressMode.partial, '--partial']]);
	let appCount = 0;
	const BatchUploadApp = {
		name: 'BatchUploadApp',
		components: {
			FileRow
		},
		props: {
			onRemoveFile: {
				type: Function,
				required: true
			},
			onRetryFile: {
				type: Function,
				required: true
			},
			onAddMore: {
				type: Function,
				required: true
			},
			onClose: {
				type: Function,
				required: true
			},
			initialLimitTotal: {
				type: Number,
				required: true
			},
			initialLimitLeft: {
				type: Number,
				required: true
			}
		},
		setup() {
			return {
				limitNoticeId: `${LIMIT_NOTICE_ID_PREFIX}-${++appCount}`
			};
		},
		data() {
			return {
				items: [],
				doneCount: 0,
				rejectedNames: [],
				limitTotal: this.initialLimitTotal,
				limitLeft: this.initialLimitLeft
			};
		},
		computed: {
			committingCount() {
				return this.items.filter(item => {
					return item.status === BatchFileStatus.committing;
				}).length;
			},
			isCommitting() {
				return this.committingCount > 0;
			},
			counterText() {
				if (this.isCommitting) {
					return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_COMMITTING_COUNTER', {
						'#COUNT#': String(this.committingCount)
					}) ?? '';
				}
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_COUNTER', {
					'#DONE#': String(this.doneCount),
					'#TOTAL#': String(this.items.length)
				}) ?? '';
			},
			totalProgress() {
				return getTotalProgress(this.items);
			},
			hasTotalBar() {
				return this.totalProgress.mode !== TotalProgressMode.none;
			},
			isTotalIndeterminate() {
				return this.totalProgress.mode === TotalProgressMode.committing;
			},
			totalBarModifier() {
				return TOTAL_BAR_MODIFIER.get(this.totalProgress.mode) ?? '';
			},
			totalFillStyle() {
				return {
					'--sign-b2e-batch-upload-total-fill': String(this.totalProgress.percent / 100)
				};
			},
			totalPercentText() {
				if (this.totalProgress.mode !== TotalProgressMode.uploading) {
					return '';
				}
				return `${this.totalProgress.percent}%`;
			},
			totalProgressAttributes() {
				if (this.isTotalIndeterminate) {
					return {
						role: 'progressbar',
						'aria-label': main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_TOTAL_COMMITTING') ?? ''
					};
				}
				if (this.totalProgress.mode !== TotalProgressMode.uploading) {
					return {};
				}
				return {
					role: 'progressbar',
					'aria-label': main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_TOTAL_PROGRESS') ?? '',
					'aria-valuemin': 0,
					'aria-valuemax': 100,
					'aria-valuenow': this.totalProgress.percent
				};
			},
			limitHintText() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_LIMIT_HINT', {
					'#LIMIT#': String(this.limitTotal)
				}) ?? '';
			},
			rejectedText() {
				if (this.rejectedNames.length === 0) {
					return '';
				}
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_REJECTED_NOTICE', {
					'#COUNT#': String(this.rejectedNames.length),
					'#NAMES#': this.rejectedNames.join(', ')
				}) ?? '';
			},
			isLimitReached() {
				return this.limitLeft <= 0;
			},
			isAddMoreDisabled() {
				return this.isCommitting || this.isLimitReached;
			},
			limitReachedText() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_LIMIT_REACHED') ?? '';
			},
			addMoreText() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_ADD_MORE') ?? '';
			},
			closeText() {
				return main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_CLOSE') ?? '';
			}
		},
		template: `
		<div class="sign-b2e-batch-upload" data-testid="sign-batch-upload">
			<div class="sign-b2e-batch-upload__header">
				<div class="sign-b2e-batch-upload__header-line">
					<span
						class="sign-b2e-batch-upload__counter"
						role="status"
						data-testid="sign-batch-upload-counter"
					>
						{{ counterText }}
					</span>
					<span
						v-if="totalPercentText"
						class="sign-b2e-batch-upload__total-percent"
						data-testid="sign-batch-upload-total-percent"
					>{{ totalPercentText }}</span>
				</div>
				<div
					v-if="hasTotalBar"
					class="sign-b2e-batch-upload__total-bar"
					:class="totalBarModifier"
					v-bind="totalProgressAttributes"
					data-testid="sign-batch-upload-total-progress"
				>
					<div
						class="sign-b2e-batch-upload__total-fill"
						:style="totalFillStyle"
					></div>
				</div>
				<span
					class="sign-b2e-batch-upload__limit-hint"
					data-testid="sign-batch-upload-limit-hint"
				>{{ limitHintText }}</span>
			</div>
			<div
				v-if="rejectedText"
				class="sign-b2e-batch-upload__rejected-notice"
				role="alert"
				data-testid="sign-batch-upload-rejected-notice"
			>{{ rejectedText }}</div>
			<!-- A long list scrolls, and a scrollable region has to be reachable by keyboard:
				 without a tab stop of its own its content cannot be scrolled without a mouse. -->
			<div
				class="sign-b2e-batch-upload__list"
				role="list"
				tabindex="0"
				data-testid="sign-batch-upload-list"
			>
				<FileRow
					v-for="item in items"
					:key="item.id"
					:item="item"
					@remove="onRemoveFile"
					@retry="onRetryFile"
				/>
			</div>
			<div
				v-if="isLimitReached"
				class="sign-b2e-batch-upload__limit-notice"
				:id="limitNoticeId"
				role="status"
				data-testid="sign-batch-upload-limit-notice"
			>{{ limitReachedText }}</div>
			<div class="sign-b2e-batch-upload__footer">
				<button
					type="button"
					class="ui-btn ui-btn-light-border"
					:disabled="isAddMoreDisabled"
					:aria-describedby="isLimitReached ? limitNoticeId : null"
					data-testid="sign-batch-upload-add-more-btn"
					@click="onAddMore()"
				>{{ addMoreText }}</button>
				<button
					type="button"
					class="ui-btn ui-btn-primary"
					data-testid="sign-batch-upload-close-btn"
					@click="onClose()"
				>{{ closeText }}</button>
			</div>
		</div>
	`
	};

	const POPUP_WIDTH = 560;
	const POPUP_ID_PREFIX = 'sign-b2e-batch-upload-popup';
	let popupCount = 0;
	class BatchUploadPopup extends main_core_events.EventEmitter {
		static events = Object.freeze({
			addMore: 'addMore',
			close: 'close'
		});
		#service;
		#limitTotal;
		#resolveLimitLeft;
		#popup = null;
		#app = null;
		#appInstance = null;
		#container;
		#rejectedNames = [];
		#isVisible = false;
		#resizeObserver = null;
		#contentHeight = 0;
		#itemsChangeHandler;
		#rejectedHandler;
		constructor(options) {
			super();
			this.setEventNamespace('BX.Sign.V2.B2e.BatchUploadPopup');
			this.#service = options.service;
			this.#limitTotal = options.limitTotal;
			this.#resolveLimitLeft = options.resolveLimitLeft;
			this.#container = main_core.Tag.render`<div></div>`;
			this.#itemsChangeHandler = event => this.#syncFromService(event.getData().items);
			this.#rejectedHandler = event => this.#onRejected(event);
			this.#service.subscribe(BatchUploadService.events.itemsChange, this.#itemsChangeHandler);
			this.#service.subscribe(BatchUploadService.events.rejected, this.#rejectedHandler);
		}
		show() {
			if (this.#popup === null) {
				this.#mountApp();
				this.#popup = new main_popup.Popup({
					id: `${POPUP_ID_PREFIX}-${++popupCount}`,
					content: this.#container,
					titleBar: main_core.Loc.getMessage('SIGN_B2E_BATCH_UPLOAD_TITLE') ?? '',
					width: POPUP_WIDTH,
					closeIcon: true,
					closeByEsc: true,
					overlay: true,
					focusTrap: true,
					events: {
						onPopupClose: () => {
							this.#isVisible = false;
							this.emit(BatchUploadPopup.events.close);
						}
					}
				});
				this.#observeContentHeight();
			}
			this.#isVisible = true;
			this.#syncFromService();
			this.#popup.show();
		}
		close() {
			this.#popup?.close();
		}
		refreshLimitLeft() {
			if (this.#appInstance === null || !this.#isVisible) {
				return;
			}
			this.#appInstance.limitLeft = this.#resolveLimitLeft();
		}
		destroy() {
			this.#service.unsubscribe(BatchUploadService.events.itemsChange, this.#itemsChangeHandler);
			this.#service.unsubscribe(BatchUploadService.events.rejected, this.#rejectedHandler);
			this.#isVisible = false;
			this.#resizeObserver?.disconnect();
			this.#resizeObserver = null;
			this.#app?.unmount();
			this.#app = null;
			this.#appInstance = null;
			this.#popup?.destroy();
			this.#popup = null;
		}
		#observeContentHeight() {
			this.#resizeObserver = new ResizeObserver(entries => {
				const height = Math.round(entries[0].contentRect.height);
				if (!this.#isVisible || height === this.#contentHeight) {
					return;
				}
				this.#contentHeight = height;
				this.#popup?.adjustPosition();
			});
			this.#resizeObserver.observe(this.#container);
		}
		#mountApp() {
			const service = this.#service;
			this.#app = ui_vue3.BitrixVue.createApp(BatchUploadApp, {
				initialLimitTotal: this.#limitTotal,
				initialLimitLeft: this.#resolveLimitLeft(),
				onRemoveFile: id => service.removeFile(id),
				onRetryFile: id => service.retryFile(id),
				onAddMore: () => this.emit(BatchUploadPopup.events.addMore),
				onClose: () => this.close()
			});
			this.#appInstance = this.#app.mount(this.#container);
		}
		#syncFromService(items = null) {
			if (this.#appInstance === null || !this.#isVisible) {
				return;
			}
			this.#appInstance.items = items ?? this.#service.getItems();
			this.#appInstance.doneCount = this.#service.getDoneCount();
			this.#appInstance.rejectedNames = this.#rejectedNames;
			this.#appInstance.limitLeft = this.#resolveLimitLeft();
		}
		#onRejected(event) {
			this.#rejectedNames = event.getData().names ?? [];
			this.#syncFromService();
		}
	}

	exports.BatchFileStatus = BatchFileStatus;
	exports.BatchUploadPopup = BatchUploadPopup;
	exports.BatchUploadService = BatchUploadService;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, window, BX.UI, BX, BX.Event, BX.UI.Uploader, BX.Main, BX.Vue3);
//# sourceMappingURL=batch-upload.bundle.js.map
