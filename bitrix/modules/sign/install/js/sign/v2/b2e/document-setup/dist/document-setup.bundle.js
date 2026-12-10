/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_core_cache, main_core_events, main_popup, sign_featureStorage, sign_type, sign_v2_api, sign_v2_b2e_documentBlock, sign_v2_b2e_documentCounters, sign_v2_b2e_signDropdown, sign_v2_documentSetup, sign_v2_helper, sign_v2_signSettings, ui_a11y, ui_uploader_core, ui_buttons) {
	'use strict';

	class EditorIntegration {
		#api;
		#onApplied;
		#onFinished;
		constructor(api, onApplied, onFinished = () => {}) {
			this.#api = api;
			this.#onApplied = onApplied;
			this.#onFinished = onFinished;
		}
		async openEditor(documentData, options = {}) {
			try {
				return await this.#openEditorSlider(documentData, options.closePreview ?? null);
			} finally {
				options.editButton?.setWaiting(false);
			}
		}
		async #openEditorSlider(documentData, closePreview) {
			const {
				editUrl,
				diskFileId
			} = await this.#api.getEditUrl(documentData.uid);
			if (!editUrl) {
				return null;
			}
			let fileSaved = false;
			let editorClosed = false;
			let documentWasChanged = false;
			const tryApply = async () => {
				if (!fileSaved || !editorClosed) {
					if (editorClosed && !documentWasChanged) {
						unsubscribeAll();
						await this.#discardEditedFile(documentData, diskFileId);
						this.#onFinished();
					}
					return;
				}
				unsubscribeAll();
				await this.#applyEditedFile(documentData, diskFileId);
			};
			const handleSaved = event => {
				const data = event.getData();
				const object = Array.isArray(data) ? data[0] : data?.object;
				if (Number(object?.id) !== diskFileId) {
					return;
				}
				fileSaved = true;
				tryApply();
			};
			const handleClosed = event => {
				const [sliderEvent] = event.getData();
				if (sliderEvent.getEventId() !== 'Disk.OnlyOffice:onClosed') {
					return;
				}
				const eventData = sliderEvent.getData();
				if (Number(eventData?.object?.id) !== diskFileId) {
					return;
				}
				documentWasChanged = Boolean(eventData?.documentWasChanged);
			};
			const handleSliderClosed = () => {
				editorClosed = true;
				tryApply();
			};
			const unsubscribeAll = () => {
				main_core_events.EventEmitter.unsubscribe('Disk.OnlyOffice:onSaved', handleSaved);
				main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onMessage', handleClosed);
			};
			await main_core.Runtime.loadExtension('disk');
			main_core_events.EventEmitter.subscribe('Disk.OnlyOffice:onSaved', handleSaved);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', handleClosed);

			// the caller keeps its own preview on screen until the editor is ready to take its place
			await closePreview?.();
			main_core.Reflection.getClass('BX.SidePanel').Instance.open(editUrl, {
				width: '100%',
				cacheable: false,
				customLeftBoundary: 30,
				allowChangeHistory: false,
				data: {
					documentEditor: true
				},
				events: {
					onCloseComplete: handleSliderClosed
				}
			});
			return {
				diskFileId
			};
		}
		async #applyEditedFile(documentData, diskFileId) {
			try {
				const {
					blankId,
					hasPlaceholders
				} = await this.#api.applyEditedFile(documentData.uid, diskFileId);
				await this.#onApplied(documentData, blankId, hasPlaceholders);
			} catch (applyError) {
				console.error(applyError);
				window.top.BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('SIGN_V2_B2E_DOCUMENT_SETUP_EDITOR_APPLY_ERROR')
				});
			} finally {
				this.#onFinished();
			}
		}
		async #discardEditedFile(documentData, diskFileId) {
			try {
				await this.#api.discardEditedFile(documentData.uid, diskFileId);
			} catch (discardError) {
				console.error(discardError);
			}
		}
	}

	var placeholderCodeIcon = "/bitrix/js/sign/v2/b2e/document-setup/dist/assets/sign-wizard-placeholder-code-icon.svg";

	const HelpdeskCodes = Object.freeze({
		HowToWorkWithTemplates: '23174934'
	});
	const disabledClass = '--disabled';
	const replacementStateSlotClass = 'sign-b2e-document-setup__replace-state';
	class DocumentSetup extends sign_v2_documentSetup.DocumentSetup {
		#cache = new main_core_cache.MemoryCache();
		#api;
		#combinedTitleApplied = new Set();
		#region;
		#senderDocumentTypes;
		#documentSenderTypeDropdown;
		#documentTitleInput;
		documentCounters = null;
		#b2eDocumentLimitCount;
		#isOpenedFromRobot = false;
		#isOpenedFromTemplateFolder = false;
		#isOpenedAsFolder = false;
		#documentSectionRemoved = false;
		#initiatedByType;
		#replaceUploader = null;
		#replacement = null;
		#replacementBusy = false;
		#replacementError = null;
		#stepBlocked = false;
		#focusHold = null;
		#pageVersions = new Map();
		#blockByElement = new WeakMap();
		#expectedAddFileCount = 0;
		#loadingBlock = null;
		#editorFlowPending = false;
		#editorIntegration;
		#blockEditorUnavailableHintPopup = null;
		#batchUploadService = null;
		#batchGeneration = 0;
		#singleUploadReady = null;
		#completeSingleUpload = null;
		#ensureDocumentsGroupId;
		// one load of the batch upload extension shared by every selection
		#batchUploadReady = null;
		#batchUploadPopup = null;
		#batchMaxFileSize = null;
		// Documents a finished commit created: the counter of the wizard learns about them only once
		// their blocks are rendered, and until then they still hold their place in the limit. Every
		// commit holds its places under a token of its own, so overlapping handlers of two commits
		// release exactly their own places instead of the whole reserve.
		#batchReservations = new Map();
		#lastBatchReservationToken = 0;
		// Set once the window is closed while the batch behind it may still have work going: the
		// layer waits for the last of that work and goes then.
		#batchUploadClosed = false;
		// Held while the wizard takes the created documents in. The count nests: two commits and a
		// repeat of a refused document can be taken in at the same time.
		#batchAdoptionCount = 0;
		// Documents being taken off the group after a closed window. The group of the server counts
		// them until their removals come back, so their places stay held until then; the count
		// outlives the layer, because the cleanup starts with its destruction and ends after it.
		#discardedDocumentCount = 0;
		#sliderCloseHandler = null;
		// The documents group belongs to the wizard, which creates it on several paths: reading it
		// through the owner keeps a single source instead of a copy every path has to remember.
		#resolveDocumentsGroupId;
		constructor(blankSelectorConfig, resolveDocumentsGroupId, ensureDocumentsGroupId = null) {
			super(blankSelectorConfig);
			const {
				region,
				b2eDocumentLimitCount,
				isOpenedFromRobot,
				isOpenedFromTemplateFolder,
				isOpenedAsFolder,
				initiatedByType,
				uploaderOptions
			} = blankSelectorConfig;
			this.#resolveDocumentsGroupId = resolveDocumentsGroupId;
			this.#ensureDocumentsGroupId = ensureDocumentsGroupId;
			this.#batchMaxFileSize = this.#readMaxFileSize(uploaderOptions);
			this.#api = new sign_v2_api.Api();
			this.#editorIntegration = new EditorIntegration(this.#api, this.#applyNewBlank.bind(this), () => {
				this.#editorFlowPending = false;
				this.ready = true;
				this.emit('editorUnlock');
			});
			this.#region = region;
			this.#b2eDocumentLimitCount = b2eDocumentLimitCount;
			this.editMode = false;
			this.onClickShowHintPopup = this.showHintPopup.bind(this);
			this.#isOpenedFromRobot = isOpenedFromRobot;
			this.#isOpenedFromTemplateFolder = isOpenedFromTemplateFolder;
			this.#isOpenedAsFolder = isOpenedAsFolder;
			this.#senderDocumentTypes = this.#getSenderDocumentTypes();
			this.#documentTitleInput = main_core.Tag.render`
			<input
					type="text"
					class="ui-ctl-element"
					maxlength="255"
					oninput="${({
			target
		}) => this.setDocumentTitle(target.value)}"
			/>
		`;
			this.#initiatedByType = initiatedByType;
			// the selector checks a new selection against the batch, which is owned here
			this.blankSelector.setBatchStateResolver(() => this.#getBatchState());
			this.#disableDocumentInputs();
			this.#init();
			this.layout.querySelector('.--mixed.--b2e')?.setAttribute('data-testid', 'sign-document-setup-upload');
		}
		#init() {
			this.#initDocumentSenderType();
			main_core.Dom.append(this.#getDocumentSenderTypeLayout(), this.layout);
			if (!this.isTemplateMode() && sign_featureStorage.FeatureStorage.isGroupSendingEnabled()) {
				this.documentCounters = new sign_v2_b2e_documentCounters.DocumentCounters({
					documentCountersLimit: this.#b2eDocumentLimitCount
				});
				main_core.Dom.append(this.documentCounters.getLayout(), this.titleCounterSlot);
				main_core.Dom.append(this.getAddDocumentNotice(), this.noticeSlot);
			}
			sign_v2_helper.Hint.create(this.layout);
			this.#subscribeOnEvents();
		}

		/**
		 * The per-file size limit belongs to the portal; without it the uploader default applies.
		 */
		#readMaxFileSize(uploaderOptions) {
			const maxFileSize = parseInt(uploaderOptions?.maxFileSize, 10);
			return main_core.Type.isInteger(maxFileSize) && maxFileSize > 0 ? maxFileSize : null;
		}
		#getSenderDocumentTypes() {
			if (this.#isOpenedFromTemplateFolder || this.#isOpenedAsFolder) {
				return [sign_type.DocumentInitiated.company];
			}
			return Object.values(sign_type.DocumentInitiated);
		}
		#subscribeOnEvents() {
			const blankSelector = this.blankSelector;
			blankSelector.subscribe(blankSelector.events.toggleSelection, this.#onBlankSelectorToggleSelection.bind(this));
			blankSelector.subscribe(blankSelector.events.addFile, this.#onBlankSelectorAddFile.bind(this));
			blankSelector.subscribe(blankSelector.events.beforeAddFileSuccessfully, this.#onBlankSelectorBeforeAddFile.bind(this));
			blankSelector.subscribe(blankSelector.events.batchSelected, this.#onBlankSelectorBatchSelected.bind(this));
			if (!this.isTemplateMode() && sign_featureStorage.FeatureStorage.isGroupSendingEnabled()) {
				this.documentCounters.subscribe('limitNotExceeded', this.#onDocumentCountChange.bind(this));
				this.documentCounters.subscribe('limitExceeded', this.#onDocumentCountChange.bind(this));
			}
		}
		#onBlankSelectorBeforeAddFile(event) {
			const {
				files = []
			} = event.getData() ?? {};
			this.#expectedAddFileCount = files.length;
			if (files.length > 0 && !this.isTemplateMode() && this.#singleUploadReady === null) {
				this.#singleUploadReady = new Promise(resolve => {
					this.#completeSingleUpload = resolve;
				});
			}
		}

		/**
		 * The step owns the lifetime of the batch, the service owns its state.
		 */
		async #onBlankSelectorBatchSelected(event) {
			const {
				files = [],
				hasPlaceholders = false,
				selectionId
			} = event.getData() ?? {};
			if (files.length === 0) {
				return;
			}
			const generation = this.#batchGeneration;
			await this.#initBatchUpload();
			if (generation !== this.#batchGeneration || this.#batchUploadService === null) {
				return;
			}
			this.#batchUploadClosed = false;
			this.#batchUploadPopup.show();
			this.#batchUploadService.addFiles(files, this.getDocumentLimitLeft(), hasPlaceholders, selectionId);
		}

		/**
		 * The window of the batch mode is loaded on the first selection of several files and not with
		 * the wizard: a static import together with the `rel` entry of the extension would put its JS
		 * and CSS into every opening of the wizard, and most of them attach a single file.
		 *
		 * The classes come from the result of the load, not from the namespace: the batch extension
		 * shares BX.Sign.V2.B2e with this one, and a namespace read right after the load depends on the
		 * order the packed bundles ran in. Memoised, so several selections share one load.
		 */
		#initBatchUpload() {
			this.#subscribeOnSliderClose();
			this.#batchUploadReady ??= this.#createBatchUpload(this.#batchGeneration);
			return this.#batchUploadReady;
		}
		async #createBatchUpload(generation) {
			const {
				BatchUploadPopup,
				BatchUploadService
			} = await main_core.Runtime.loadExtension('sign.v2.b2e.batch-upload');
			if (this.#batchUploadService !== null || generation !== this.#batchGeneration) {
				return;
			}
			this.#batchUploadService = new BatchUploadService({
				limitTotal: this.#b2eDocumentLimitCount,
				autoDetectType: true,
				acceptedFileTypes: sign_v2_b2e_documentBlock.getAllowedReplaceExtensions(false).map(extension => `.${extension}`),
				maxFileSize: this.#batchMaxFileSize,
				resolveLimitLeft: () => this.getDocumentLimitLeft()
			});
			this.#batchUploadService.subscribe(BatchUploadService.events.allUploaded, event => {
				const {
					fileIds = [],
					hasPlaceholders = false,
					autoDetectType = false
				} = event.getData() ?? {};
				void this.#commitBatch(fileIds, hasPlaceholders, autoDetectType);
			});
			this.#batchUploadService.subscribe(BatchUploadService.events.documentRetryRequested, event => {
				this.emit('batchDocumentRetryRequested', event.getData());
			});
			this.#batchUploadPopup = new BatchUploadPopup({
				service: this.#batchUploadService,
				limitTotal: this.#b2eDocumentLimitCount,
				resolveLimitLeft: () => this.getDocumentLimitLeft()
			});
			this.#batchUploadPopup.subscribe(BatchUploadPopup.events.addMore, () => this.emit('batchAddMoreRequested'));
			this.#batchUploadPopup.subscribe(BatchUploadPopup.events.close, () => this.#onBatchUploadPopupClose());
			this.#subscribeOnSliderClose();
		}
		#onBatchUploadPopupClose() {
			this.#batchUploadClosed = true;
			this.#destroyClosedBatchUpload();
		}

		/**
		 * Nothing of the batch is on its way any more, so the layer has nothing left to do: keeping the
		 * uploader, the Vue app and the popup node alive would only pile them up on the next batch.
		 *
		 * A closed window is also a refusal of what is left inside it. The repeat of a document the
		 * wizard could not take in lives in the row of its file, and that row goes with the window, so
		 * the layer takes such a document off the group instead of holding the step for a repeat that
		 * can no longer be asked for. Work still going keeps the layer: the files of a running upload
		 * and the documents the wizard is taking in right now, the last of which comes back here. A
		 * batch that only holds places is not work: whatever it waits for was asked of the user in the
		 * window, and the window is gone.
		 */
		#destroyClosedBatchUpload() {
			if (!this.#batchUploadClosed || this.#batchUploadService === null) {
				return;
			}
			if (this.#batchUploadService.hasRunningWork() === true || this.#batchAdoptionCount > 0) {
				return;
			}
			this.destroyBatchUpload();
		}

		/**
		 * Called by the owner of the wizard state around taking the documents of a commit in: a window
		 * closed in the middle of that must not pull the batch out from under a document on its way.
		 */
		startBatchAdoption() {
			this.#batchAdoptionCount++;
		}
		finishBatchAdoption() {
			this.#batchAdoptionCount = Math.max(this.#batchAdoptionCount - 1, 0);
			this.#destroyClosedBatchUpload();
		}

		/**
		 * The wizard lives in a slider: once it is closed, an unfinished upload would keep creating
		 * documents behind the back of a user who has already left. An inner slider - the editor, the
		 * template list - closes while the wizard stays open, so only the last one counts.
		 */
		#subscribeOnSliderClose() {
			if (this.#sliderCloseHandler !== null) {
				return;
			}
			this.#sliderCloseHandler = () => {
				if ((BX.SidePanel?.Instance?.getTopSlider() ?? null) !== null) {
					return;
				}
				this.#cancelReplacement();
				this.destroyBatchUpload();
			};
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.#sliderCloseHandler);
		}
		#unsubscribeFromSliderClose() {
			if (this.#sliderCloseHandler === null) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.#sliderCloseHandler);
			this.#sliderCloseHandler = null;
		}

		/**
		 * One call per batch: the server creates a document per file and returns a per-file outcome,
		 * which is the source of truth for the final status of every file.
		 */
		async #commitBatch(fileIds, hasPlaceholders, autoDetectType) {
			if (fileIds.length === 0) {
				return;
			}
			const service = this.#batchUploadService;
			if (service === null) {
				return;
			}
			const generation = this.#batchGeneration;
			const isCurrent = () => service === this.#batchUploadService && generation === this.#batchGeneration;
			let response;
			try {
				await this.#singleUploadReady;
				if (!isCurrent()) {
					return;
				}
				const groupId = this.#ensureDocumentsGroupId ? await this.#ensureDocumentsGroupId(isCurrent) : this.#resolveDocumentsGroupId();
				if (!isCurrent()) {
					return;
				}
				response = await this.#api.addDocumentsToGroup(fileIds, groupId, hasPlaceholders, this.#initiatedByType, autoDetectType);
			} catch {
				if (!isCurrent()) {
					return;
				}
				service.applyCommitFailure();
				this.#notifyBatchCommitError();
				// the commit was the last thing the batch was waiting for, and its refusal is only
				// readable in the window: a window already closed leaves nothing to keep the layer
				this.#destroyClosedBatchUpload();
				return;
			}
			if (!isCurrent()) {
				return;
			}
			let items = response.items ?? [];
			// The owner must adopt the group before finishing this commit can start a deferred one.
			if (!this.#emitBatchDocumentsAdded(response.groupId, [], isCurrent)) {
				service.applyServerItems(service.getVerifiedServerItems(items, []));
				this.#destroyClosedBatchUpload();
				return;
			}
			items = await this.#verifyBatchItems(service, response.groupId, items, isCurrent);
			if (!isCurrent()) {
				return;
			}

			// the places of the created documents are taken from now on: the outcome below leaves
			// their files out of the pending count, while the counter has yet to be updated
			const reservationToken = this.#reserveCreatedDocuments(items);
			// The owner receives the verified result before finishing the commit can start a deferred one.
			const groupAccepted = this.#emitBatchDocumentsAdded(response.groupId, items, isCurrent, reservationToken);
			if (!isCurrent()) {
				return;
			}
			service.applyServerItems(groupAccepted ? items : service.getVerifiedServerItems(items, []));
			// an outcome that created nothing leaves no adoption to come back here, and the batch
			// behind an already closed window then waits for a decision nobody can give it
			this.#destroyClosedBatchUpload();
		}

		/**
		 * The batch endpoint answers before the signing service has checked the uploaded files, so the
		 * outcome of the commit is verified against the documents the group holds once that check is
		 * over: a draft that is gone by then is the outcome of a rejected file.
		 */
		async #verifyBatchItems(service, groupId, items, isCurrent) {
			const waitBeforeRetry = () => new Promise(resolve => setTimeout(resolve, 1000));
			while (isCurrent()) {
				try {
					// eslint-disable-next-line no-await-in-loop
					const ready = await sign_v2_signSettings.waitForGroupPlaceholderValidation(this.#api, groupId, {
						isCancelled: () => !isCurrent(),
						maxAttempts: 1
					});
					if (!isCurrent()) {
						return items;
					}
					if (!ready) {
						// eslint-disable-next-line no-await-in-loop
						await waitBeforeRetry();
						continue;
					}

					// eslint-disable-next-line no-await-in-loop
					const documents = await this.#api.getDocumentListInGroup(groupId, false);
					if (!isCurrent()) {
						return items;
					}
					return service.getVerifiedServerItems(items, documents.map(document => document.uid)) ?? items;
				} catch {
					if (!isCurrent()) {
						return items;
					}

					// eslint-disable-next-line no-await-in-loop
					await waitBeforeRetry();
				}
			}
			return items;
		}
		#emitBatchDocumentsAdded(groupId, items, isCurrent, reservationToken = null) {
			let groupAccepted = false;
			this.emit('batchDocumentsAdded', {
				groupId,
				items,
				reservationToken,
				isCurrent,
				resolveGroup: accepted => {
					groupAccepted = accepted;
				}
			});
			return groupAccepted;
		}
		#notifyBatchCommitError() {
			window.top.BX.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('SIGN_V2_B2E_DOCUMENT_SETUP_BATCH_COMMIT_ERROR')
			});
		}

		/**
		 * A batch document made of more than one file is the combined document of one image selection:
		 * the portal names it after the first file, while the wizard has always called it the combined
		 * document. The name goes through the same action a manual rename uses, so it survives a reload
		 * of the wizard; a name the user sets afterwards is written later and therefore wins.
		 */
		async applyCombinedImageDocumentTitle(documentData, fileCount) {
			const title = main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_COMBINED_IMAGE_DOCUMENT');
			if (fileCount <= 1 || !main_core.Type.isStringFilled(title) || documentData?.uid === undefined) {
				return documentData;
			}

			// written once per document: whatever the user names it afterwards is written later and stays
			if (documentData.title === title || this.#combinedTitleApplied.has(documentData.uid)) {
				return documentData;
			}
			this.#combinedTitleApplied.add(documentData.uid);
			try {
				await this.#api.modifyTitle(documentData.uid, title);
			} catch {
				return documentData;
			}
			return {
				...documentData,
				title
			};
		}

		/**
		 * The documents of these files were created by the server, but never reached the wizard: the
		 * rows of the upload window must show a failure instead of the uploaded look.
		 */
		failBatchDocuments(serverFileIds) {
			this.#batchUploadService?.applyDocumentFailure(serverFileIds);
		}
		recoverBatchDocument(documentId) {
			this.#batchUploadService?.applyDocumentSuccess(documentId);
		}

		/**
		 * Called by the owner of the wizard state around taking documents off the group: until the
		 * removal of a document comes back, the group of the server still counts it, and a selection
		 * made in the meantime would pass the limit here only to be refused there.
		 */
		holdDiscardedDocuments(count) {
			this.#discardedDocumentCount += Math.max(count, 0);
		}
		releaseDiscardedDocuments(count) {
			if (count <= 0) {
				return;
			}
			this.#discardedDocumentCount = Math.max(this.#discardedDocumentCount - count, 0);
			this.#batchUploadPopup?.refreshLimitLeft();
			this.#refreshDocumentLimitState();
		}
		getDocumentLimitLeft() {
			const currentCount = this.documentCounters?.getCount() ?? 0;
			// the counter knows only documents that already exist, but files still in the batch
			// are on their way to becoming documents and hold their place in the limit too
			const pendingCount = this.#batchUploadService?.getPendingCount() ?? 0;
			return Math.max(this.#b2eDocumentLimitCount - currentCount - pendingCount - this.#getReservedDocumentCount() - this.#discardedDocumentCount - (this.#singleUploadReady === null ? 0 : 1), 0);
		}
		#getReservedDocumentCount() {
			let reservedCount = 0;
			this.#batchReservations.forEach(count => {
				reservedCount += count;
			});
			return reservedCount;
		}

		/**
		 * A document exists for every successful file of the outcome, so it takes its place in the limit
		 * right away. The places are held under a token: the owner of the wizard state releases exactly
		 * the places of the commit it has finished with.
		 */
		#reserveCreatedDocuments(items) {
			const createdCount = new Set(items.filter(item => item.success === true && main_core.Type.isNumber(item.documentId) && item.documentId > 0).map(item => item.documentId)).size;
			if (!this.documentCounters || createdCount === 0) {
				return null;
			}
			this.#lastBatchReservationToken++;
			this.#batchReservations.set(this.#lastBatchReservationToken, createdCount);
			return this.#lastBatchReservationToken;
		}

		/**
		 * Called by the owner of the wizard state once the documents of the commit are in the group:
		 * their places are held by the counter from now on.
		 */
		releaseBatchReservation(token, count = null) {
			if (!main_core.Type.isNumber(token) || !this.#batchReservations.has(token)) {
				return;
			}
			const left = this.#batchReservations.get(token) - (count ?? this.#batchReservations.get(token));
			if (left > 0) {
				this.#batchReservations.set(token, left);
			} else {
				this.#batchReservations.delete(token);
			}
			this.#batchUploadPopup?.refreshLimitLeft();
			this.#refreshDocumentLimitState();
		}
		#onDocumentCountChange() {
			this.#batchUploadPopup?.refreshLimitLeft();
			this.#refreshDocumentLimitState();
		}

		/**
		 * The state of the batch, as the blank selector sees it: a new selection joins a running batch
		 * and goes to the server together with it, so both facts belong to a selection check.
		 */
		#getBatchState() {
			return {
				isActive: this.#batchUploadService !== null,
				totalSize: this.#batchUploadService?.getPendingSize() ?? 0
			};
		}
		destroyBatchUpload() {
			this.#batchGeneration++;
			this.emit('batchUploadDestroyed');
			this.#batchUploadReady = null;
			this.#unsubscribeFromSliderClose();
			this.#batchUploadClosed = false;
			this.#batchAdoptionCount = 0;
			this.#batchReservations.clear();
			this.#batchUploadPopup?.destroy();
			this.#batchUploadPopup = null;
			this.#batchUploadService?.destroy();
			this.#batchUploadService = null;
		}
		#refreshDocumentLimitState() {
			if (!this.documentCounters) {
				return;
			}
			if (this.#isDocumentLimitExceeded()) {
				this.#setDocumentLimitNoticeText();
				this.emit('documentsLimitExceeded');
				return;
			}
			this.#setAddDocumentNoticeText();
			this.emit('documentsLimitNotExceeded');
		}
		#onBlankSelectorAddFile(event) {
			const data = event.getData();
			this.isFileAdded = true;
			this.enableDocumentInputs();
			const isCombinedImageDocument = Boolean(data.isImage) && (data.filesCount ?? 1) > 1;
			const displayTitle = isCombinedImageDocument ? main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_COMBINED_IMAGE_DOCUMENT') : data.title;
			if (!this.isTemplateMode() || !this.isEditActionMode()) {
				this.setDocumentTitle(displayTitle);
			}
			const hasDocumentBlock = Boolean(this.layout?.querySelector('.sign-b2e-document-setup__document-block'));
			if (this.isTemplateMode() && hasDocumentBlock) {
				return;
			}
			if (this.#expectedAddFileCount > 1) {
				this.#expectedAddFileCount -= 1;
				return;
			}
			this.#expectedAddFileCount = 0;
			this.#showLoadingDocumentBlock(displayTitle, {
				isPlaceholderDocument: !data.isMixedB2eUpload
			});
			const completedHandler = () => {
				this.unsubscribe('addDocumentCompleted', completedHandler);
				this.#completeSingleUpload?.();
				this.#singleUploadReady = null;
				this.#completeSingleUpload = null;
				this.#removeLoadingDocumentBlock();
			};
			this.subscribe('addDocumentCompleted', completedHandler);
			this.emit('addDocument');
		}
		#showLoadingDocumentBlock(title, options = {}) {
			if (!this.headerLayout) {
				return;
			}
			this.#removeLoadingDocumentBlock();
			const block = new sign_v2_b2e_documentBlock.DocumentBlock({
				documentData: {
					id: 'loadingDocumentId',
					title
				},
				options: {
					isPlaceholderDocument: options.isPlaceholderDocument,
					isLoading: true
				},
				api: this.#api,
				isTemplateMode: this.isTemplateMode()
			});
			this.#loadingBlock = block;
			main_core.Dom.append(block.getLayout(), this.headerLayout);
		}
		#removeLoadingDocumentBlock() {
			if (!this.#loadingBlock) {
				return;
			}
			this.#loadingBlock.destroy();
			this.#loadingBlock = null;
		}
		#onBlankSelectorToggleSelection(event) {
			if (this.blankIsNotSelected && this.editMode) {
				return;
			}
			const data = event.getData();

			// Only a selection the user makes names the document. The same field is what the wizard
			// writes to the server when the document step is left (updateDocumentData), so a
			// programmatic selection - reopening, the file applied from the online editor, a
			// replacement - must not put the blank name, i.e. the file name, there. It restores the
			// name from the document record instead: leaving the field untouched would let it stay
			// empty, and the step refuses to be left with an empty name (validate()).
			const recordTitle = this.setupData?.title;
			if (data.extra?.isInitial !== true) {
				this.setDocumentTitle(data.title);
			} else if (main_core.Type.isStringFilled(recordTitle)) {
				this.setDocumentTitle(recordTitle);
			}
			if (data.selected) {
				this.enableDocumentInputs();
			}
		}
		#isDocumentLimitExceeded() {
			if (!this.documentCounters) {
				return false;
			}
			return this.documentCounters.getCount() >= this.#b2eDocumentLimitCount;
		}
		isRuRegion() {
			return this.#region === 'ru';
		}
		#initDocumentSenderType() {
			if (!this.isTemplateMode() || !this.isSenderTypeAvailable()) {
				return;
			}
			this.#documentSenderTypeDropdown = new sign_v2_b2e_signDropdown.SignDropdown({
				tabs: [{
					id: 'b2e-document-sender-types',
					title: ' '
				}],
				entities: [{
					id: 'b2e-document-sender-type',
					searchFields: [{
						name: 'caption',
						system: true
					}]
				}],
				className: 'sign-b2e-document-setup__sender-type-selector',
				withCaption: true,
				isEnableSearch: false,
				height: 120,
				width: 350
			});
			this.#senderDocumentTypes.forEach(item => {
				if (main_core.Type.isStringFilled(item)) {
					const langPhraseCode = `SIGN_DOCUMENT_SETUP_SENDER_TYPE_${item.toUpperCase()}`;
					this.#documentSenderTypeDropdown.addItem({
						id: item,
						title: main_core.Loc.getMessage(langPhraseCode),
						entityId: 'b2e-document-sender-type',
						tabs: 'b2e-document-sender-types',
						deselectable: false
					});
				}
			});
			const selectedKey = this.#isOpenedFromRobot ? 1 : 0;
			const selectedItem = this.#senderDocumentTypes[selectedKey] ?? null;
			if (selectedItem) {
				this.#documentSenderTypeDropdown.selectItem(selectedItem);
			}
		}
		#getDocumentSenderTypeLayout() {
			if (this.#shouldHideSenderTypeLayout()) {
				return null;
			}
			return main_core.Tag.render`
			<div class="sign-b2e-settings__item">
				<p class="sign-b2e-settings__item_title">
					<span>${main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_SENDER_TYPE_TITLE')}</span>
				</p>
				${this.#documentSenderTypeDropdown.getLayout()}
				${this.#getHelpLink()}
			</div>
		`;
		}
		#shouldHideSenderTypeLayout() {
			return !this.isTemplateMode() || !this.isSenderTypeAvailable() || this.#isOpenedFromRobot || this.#isOpenedFromTemplateFolder || this.#isOpenedAsFolder;
		}
		#getHelpLink() {
			return sign_v2_helper.Helpdesk.replaceLink(main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_SENDER_TYPE_HELP_LINK'), HelpdeskCodes.HowToWorkWithTemplates, 'detail', ['ui-link']);
		}
		getAddDocumentNotice() {
			return this.#cache.remember('addDocumentNotice', () => {
				return main_core.Tag.render`
				<p class="sign-wizard__notice">${main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_ADD_DOCUMENT_NOTICE')}</p>
			`;
			});
		}
		#setDocumentLimitNoticeText() {
			main_core.Dom.addClass(this.getAddDocumentNotice(), '--warning');
			this.getAddDocumentNotice().textContent = main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_DOCUMENT_GROUP_LIMIT_NOTICE', {
				'%limit%': this.#b2eDocumentLimitCount
			});
		}
		#setAddDocumentNoticeText() {
			main_core.Dom.removeClass(this.getAddDocumentNotice(), '--warning');
			this.getAddDocumentNotice().textContent = main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_ADD_DOCUMENT_NOTICE');
		}
		toggleDeleteBtnLoadingState(deleteButton) {
			main_core.Dom.toggleClass(deleteButton, 'ui-btn-wait');
		}
		renderDocumentBlock(documentData) {
			if (!documentData) {
				return;
			}
			const existingBlock = this.layout?.querySelector(`[data-id="document-id-${documentData.id}"]`);
			if (existingBlock) {
				this.#removeLoadingDocumentBlock();
				return;
			}
			const block = this.#createDocumentBlock(documentData);
			if (this.#loadingBlock) {
				main_core.Dom.replace(this.#loadingBlock.getLayout(), block.getLayout());
				this.#loadingBlock.destroy();
				this.#loadingBlock = null;
				return;
			}
			main_core.Dom.append(block.getLayout(), this.headerLayout);
		}
		#isPlaceholderDocumentByBlankId(blankId) {
			if (!main_core.Type.isNumber(blankId)) {
				return false;
			}
			const blank = this.blankSelector.getBlank(blankId);
			if (!blank?.getLayout) {
				return false;
			}
			const layout = blank.getLayout();
			return layout?.dataset?.hasPlaceholders === 'true';
		}
		#isPlaceholderDocument(documentData, options = {}) {
			if (main_core.Type.isBoolean(documentData?.hasPlaceholders)) {
				return documentData.hasPlaceholders;
			}
			return main_core.Type.isBoolean(options.isPlaceholderDocument) ? options.isPlaceholderDocument : this.#isPlaceholderDocumentByBlankId(documentData?.blankId);
		}
		#createDocumentBlock(documentData, options = {}) {
			const isPlaceholderDocument = this.#isPlaceholderDocument(documentData, options);
			const block = new sign_v2_b2e_documentBlock.DocumentBlock({
				documentData,
				options: {
					...options,
					isPlaceholderDocument
				},
				api: this.#api,
				isTemplateMode: this.isTemplateMode()
			});
			this.#subscribeOnDocumentBlockEvents(block);
			this.#blockByElement.set(block.getLayout(), block);
			return block;
		}
		#subscribeOnDocumentBlockEvents(block) {
			block.subscribe('delete', this.#onDocumentBlockDelete.bind(this));
			block.subscribe('replaceConfirmed', this.#onDocumentBlockReplaceConfirmed.bind(this));
			block.subscribe('titleChange', this.#onDocumentBlockTitleChange.bind(this));
			block.subscribe('edit', this.#onDocumentBlockEdit.bind(this));
		}
		updateDocumentBlock(id, title = null) {
			const editedBlock = this.layout.querySelector(`[data-id="document-id-${id}"]`);
			if (!editedBlock) {
				return;
			}
			if (main_core.Type.isStringFilled(title)) {
				const block = this.#blockByElement.get(editedBlock);
				if (block) {
					block.setTitle(title);
					return;
				}
			}
			const titleNode = editedBlock.querySelector('.sign-b2e-document-setup__document-block_title');
			if (titleNode) {
				titleNode.textContent = this.#documentTitleInput.title;
			}
		}
		replaceDocumentBlock(oldDocument, newDocument) {
			const editedBlock = this.layout.querySelector(`[data-id="document-id-${oldDocument.id}"]`);
			const block = this.#createDocumentBlock(newDocument);
			main_core.Dom.replace(editedBlock, block.getLayout());
			this.#blockByElement.get(editedBlock)?.destroy();
		}
		#onClickDeleteDocument(documentData) {
			// the condition that already protects the replacement: a running flow must not lose the
			// document it works on, and the blocked step stops the pointer only
			if (this.isEditorFlowPending) {
				return;
			}
			this.setupData = null;
			const {
				id,
				uid,
				blankId
			} = documentData;
			this.emit('deleteDocument', {
				id,
				uid,
				blankId
			});
		}
		#onDocumentBlockDelete(event) {
			this.#onClickDeleteDocument(event.getData());
		}
		#onDocumentBlockReplaceConfirmed(event) {
			this.#handleReplaceConfirmed(event.getData());
		}
		#onDocumentBlockTitleChange(event) {
			const data = event.getData();
			this.setDocumentTitle(data.title);
			this.emit('changeDocumentTitle', data);
		}
		#onDocumentBlockEdit(event) {
			const {
				documentData,
				bindElement,
				closeMenu
			} = event.getData();
			this.#handleEditDocumentClick(documentData, bindElement, closeMenu);
		}
		async #handleEditDocumentClick(documentData, bindElement = null, closeMenu = null) {
			if (this.#isPlaceholderDocument(documentData)) {
				closeMenu?.();
				await this.openOnlineEditor(documentData);
				return;
			}
			this.#showBlockEditorUnavailableHint(documentData, bindElement);
		}
		#showBlockEditorUnavailableHint(documentData, bindElement = null) {
			const message = main_core.Loc.getMessage('SIGN_V2_B2E_DOCUMENT_SETUP_BLOCK_EDITOR_UNAVAILABLE_HINT');
			// the hint is a popup without focus, so the refused editor is announced separately
			ui_a11y.LiveAnnouncer.announce(message, 'assertive');
			const anchor = bindElement ?? this.layout?.querySelector(`[data-id="document-id-${documentData.id}"]`);
			if (!anchor) {
				return;
			}
			this.#blockEditorUnavailableHintPopup?.destroy();
			this.#blockEditorUnavailableHintPopup = new main_popup.Popup({
				bindElement: anchor,
				bindOptions: {
					position: 'top',
					forceBindPosition: true
				},
				offsetTop: -10,
				darkMode: true,
				angle: {
					position: 'bottom',
					offset: anchor.offsetWidth / 2
				},
				autoHide: true,
				closeByEsc: true,
				minWidth: 340,
				content: message
			});
			main_core.Dom.attr(this.#blockEditorUnavailableHintPopup.getPopupContainer(), 'data-testid', 'sign-document-setup-block-editor-hint');
			this.#blockEditorUnavailableHintPopup.show();
		}
		async openOnlineEditor(documentData, options = {}) {
			if (this.isEditorFlowPending) {
				// early return skips EditorIntegration.finally — clear preview Edit waiting here
				options.editButton?.setWaiting(false);
				return;
			}
			this.#editorFlowPending = true;
			this.emit('editorLock');
			this.ready = false;
			try {
				const result = await this.#editorIntegration.openEditor(documentData, options);
				if (!result) {
					this.#editorFlowPending = false;
					this.ready = true;
					this.emit('editorUnlock');
				}
			} catch (error) {
				console.error(error);
				this.#editorFlowPending = false;
				this.ready = true;
				this.emit('editorUnlock');
			}
		}

		// The base class blocks the step with pointer events and opacity, which left every control of it
		// reachable and activatable from the keyboard while the state itself was never announced. The
		// regions of the step become inert for the time of the block, so the controls rendered during it
		// are covered as well, and the step announces itself as busy. The slot of the replacement state
		// stays outside the blocked regions on purpose: its announcement and its retry button have to
		// work exactly while the step is blocked.
		set ready(isReady) {
			super.ready = isReady;
			this.#toggleStepBlocked(!isReady);
		}
		#toggleStepBlocked(blocked) {
			if (!this.layout || blocked === this.#stepBlocked) {
				return;
			}
			this.#stepBlocked = blocked;
			const stateSlot = this.layout.querySelector(`.${replacementStateSlotClass}`);
			if (blocked) {
				this.#announceBusyStep();
				this.#holdFocusOutOfBlockedRegions(stateSlot);
			}
			main_core.Dom.attr(this.layout, 'aria-busy', blocked ? 'true' : null);
			[...this.layout.children].forEach(region => {
				if (!main_core.Dom.hasClass(region, replacementStateSlotClass)) {
					main_core.Dom.attr(region, 'inert', blocked ? '' : null);
				}
			});
			if (!blocked) {
				this.#returnHeldFocus(stateSlot);
			}
		}

		// An inert subtree leaves the accessibility tree, and aria-busy on it says nothing to a screen
		// reader, so the busy step is announced in words - but only to a user who stands inside it: the
		// block of the first load interrupts no one.
		#announceBusyStep() {
			if (this.layout.contains(document.activeElement)) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('SIGN_V2_B2E_DOCUMENT_SETUP_STEP_BUSY'), 'polite');
			}
		}

		/**
		 * An element that becomes inert loses the focus, and the focus of the document falls back to the
		 * body: the step then keeps neither the place of the user nor a way back to it. The focus moves
		 * to the slot of the replacement state before the regions become inert - the slot stays outside
		 * them and the next outcome of the scenario arrives right there - and the control it came from
		 * is remembered to take it back once the step is free.
		 */
		#holdFocusOutOfBlockedRegions(stateSlot) {
			const active = document.activeElement;
			const blockedRegionHoldsFocus = active && this.layout.contains(active) && stateSlot && !stateSlot.contains(active);
			if (!blockedRegionHoldsFocus) {
				return;
			}
			this.#focusHold = {
				control: active,
				documentId: active.closest('[data-id]')?.getAttribute('data-id') ?? null,
				mark: active.getAttribute('data-test-id')
			};
			stateSlot.focus();
		}
		#returnHeldFocus(stateSlot) {
			const hold = this.#focusHold;
			this.#focusHold = null;
			const active = document.activeElement;
			// a focus the user moved elsewhere during the block is theirs and stays where it is
			if (!hold || active !== stateSlot && active !== document.body && active !== null) {
				return;
			}
			const control = hold.control.isConnected ? hold.control : this.#findRenderedAnewControl(hold);
			control?.focus();
		}

		// A replaced document gets its card rendered anew, so the remembered control is gone by the time
		// the step is free: the same control of the same document takes the focus over instead.
		#findRenderedAnewControl(hold) {
			if (!hold.documentId || !hold.mark) {
				return null;
			}
			return this.layout.querySelector(`[data-id="${CSS.escape(hold.documentId)}"] [data-test-id="${CSS.escape(hold.mark)}"]`);
		}
		get isEditorFlowPending() {
			return this.#editorFlowPending || this.#replacement !== null;
		}
		cancelEditorFlow() {
			if (!this.#editorFlowPending) {
				return;
			}
			this.#editorFlowPending = false;
			this.ready = true;
			this.emit('editorUnlock');
		}
		async #applyNewBlank(documentData, newBlankId, hasPlaceholders) {
			const previousBlankId = documentData.blankId;
			await this.blankSelector.loadBlankById(newBlankId);
			this.blankSelector.enableSelectedBlank(previousBlankId);
			this.blankSelector.disableSelectedBlank(newBlankId);
			const updatedDocumentData = {
				...documentData,
				blankId: newBlankId,
				previewUrl: null,
				hasPlaceholders,
				templateUid: this.setupData?.templateUid ?? documentData?.templateUid
			};
			if (this.setupData?.uid === updatedDocumentData.uid) {
				this.setupData = updatedDocumentData;
				if (this.blankSelector.selectedBlankId !== newBlankId) {
					await this.blankSelector.selectBlank(newBlankId, {
						isInitial: true
					});
				}
			}
			const eventData = {
				documentData: updatedDocumentData,
				previewPromise: Promise.resolve()
			};
			this.emit('replaceDocument', eventData);
			await eventData.previewPromise;
		}
		#handleReplaceConfirmed(data) {
			if (this.isEditorFlowPending || !data.files?.length) {
				return;
			}
			this.#subscribeOnSliderClose();
			this.#replacement = {
				...data,
				blankId: null,
				applied: false
			};
			this.#replacementBusy = true;
			// the step is blocked before the card hides its buttons: the focus of the confirmation
			// dialog came back to one of them, and a hidden button drops it on the body on its own
			this.ready = false;
			this.#setReplacementLoading(true);
			this.emit('replaceDocumentStart', {
				documentData: data.documentData
			});
			this.emit('editorLock');
			try {
				this.#initReplaceUploader();
				this.#replaceUploader.addFiles(data.files);
			} catch {
				this.#finishReplacement(false);
			}
		}
		#setReplacementLoading(loading) {
			const id = this.#replacement?.documentData.id;
			const element = this.layout.querySelector(`[data-id="document-id-${id}"]`);
			this.#blockByElement.get(element)?.setLoading(loading);
		}
		#finishReplacement(isSuccess, errorCode = null) {
			this.#replacementBusy = false;
			this.#replaceUploader?.removeFiles({
				removeFromServer: this.#replacement?.blankId === null
			});
			this.#replaceUploader?.destroy();
			this.#replaceUploader = null;
			const stateUnavailable = this.#replacement?.applied === true && !isSuccess;
			this.#setReplacementLoading(false);
			if (!stateUnavailable) {
				this.#replacement = null;
			}
			this.ready = !stateUnavailable;
			this.emit('editorUnlock');
			this.emit('replaceDocumentFinish', {
				isSuccess,
				stateUnavailable,
				errorCode
			});
		}
		#cancelReplacement() {
			if (!this.#replacement) {
				return;
			}
			const element = this.layout.querySelector(`[data-id="document-id-${this.#replacement.documentData.id}"]`);
			const block = this.#blockByElement.get(element);
			this.#finishReplacement(false);
			this.#replacement = null;
			block?.destroy();
		}
		#isCurrentReplacement(replacement) {
			return replacement === this.#replacement && this.layout.isConnected;
		}
		#notifyReplacementError() {
			window.top.BX.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON')
			});
		}
		#showReplacementStateError() {
			this.#removeReplacementStateError();
			const retry = new ui_buttons.Button({
				text: main_core.Loc.getMessage('SIGN_V2_B2E_DOCUMENT_SETUP_REPLACE_STATE_RETRY'),
				color: ui_buttons.ButtonColor.LINK,
				size: ui_buttons.ButtonSize.SMALL,
				onclick: () => this.retryReplacement(),
				dataset: {
					testid: 'sign-document-setup-replace-state-retry'
				}
			});
			// the announcement holds the text only: inside the alert the insistent announcement would be
			// read together with the control, so the retry button stands next to it instead
			this.#replacementError = main_core.Tag.render`
			<div
				class="sign-b2e-document-setup__replace-state-error"
				data-testid="sign-document-setup-replace-state-error"
			>
				<span role="alert">${main_core.Loc.getMessage('SIGN_V2_B2E_DOCUMENT_SETUP_REPLACE_STATE_ERROR')}</span>
				${retry.render()}
			</div>
		`;
			main_core.Dom.append(this.#replacementError, this.layout.querySelector(`.${replacementStateSlotClass}`));
		}

		/**
		 * The retry button holds the focus after it was activated from the keyboard, so the focus moves
		 * to the slot of the state before the node with the button goes away: the next outcome - a new
		 * announcement of the same state or the reloaded card - then arrives inside the focused region
		 * instead of on the body.
		 */
		#removeReplacementStateError() {
			const error = this.#replacementError;
			if (!error) {
				return;
			}
			if (error.contains(document.activeElement)) {
				error.parentElement?.focus();
			}
			main_core.Dom.remove(error);
			this.#replacementError = null;
		}
		async retryReplacement() {
			if (!this.#replacement?.applied || this.#replacementBusy) {
				return;
			}
			const replacement = this.#replacement;
			this.#replacementBusy = true;
			this.#setReplacementLoading(true);
			this.#removeReplacementStateError();
			this.emit('editorLock');
			let isSuccess = false;
			try {
				await this.#loadReplacement();
				isSuccess = true;
			} catch {
				if (this.#isCurrentReplacement(replacement)) {
					this.#showReplacementStateError();
				}
			} finally {
				if (replacement === this.#replacement) {
					this.#finishReplacement(isSuccess);
				}
			}
		}
		async #loadReplacement() {
			const replacement = this.#replacement;
			const {
				documentData,
				blankId
			} = replacement;
			const [loadedData, blocks] = await Promise.all([this.#api.loadDocument(documentData.uid), this.#api.loadBlocksByDocument(documentData.uid), this.blankSelector.loadBlankById(blankId)]);
			if (!this.#isCurrentReplacement(replacement)) {
				return;
			}
			if (loadedData.blankId !== blankId || !main_core.Type.isBoolean(loadedData.hasPlaceholders)) {
				throw new Error('Replacement state is not ready');
			}
			const updatedDocumentData = {
				...documentData,
				...loadedData,
				blocks,
				previewUrl: null,
				urls: null,
				templateUid: documentData.templateUid ?? this.setupData?.templateUid
			};
			this.blankSelector.enableSelectedBlank(documentData.blankId);
			this.blankSelector.disableSelectedBlank(blankId);
			if (this.setupData?.uid === documentData.uid) {
				this.setupData = updatedDocumentData;
				await this.blankSelector.selectBlank(blankId, {
					isInitial: true
				});
			}
			if (!this.#isCurrentReplacement(replacement)) {
				return;
			}
			this.replaceDocumentBlock(documentData, updatedDocumentData);
			const eventData = {
				documentData: updatedDocumentData,
				previewPromise: Promise.resolve()
			};
			this.emit('replaceDocument', eventData);
			await eventData.previewPromise;
		}
		invalidateDocumentPages(uid) {
			this.#pageVersions.set(uid, (this.#pageVersions.get(uid) ?? 0) + 1);
		}
		async waitForPagesList(documentData, callback, preparedPages = false, isSelectBlank = true) {
			const version = this.#pageVersions.get(documentData.uid) ?? 0;
			await super.waitForPagesList(documentData, (...args) => {
				if (version === (this.#pageVersions.get(documentData.uid) ?? 0)) {
					callback?.(...args);
				}
			}, preparedPages, isSelectBlank);
		}
		getHeaderLayout() {
			const headerText = this.isTemplateMode() ? main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_TEMPLATE_HEADER') : main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_HEADER');
			const placeholdersInfoButton = main_core.Tag.render`
			<button
				type="button"
				class="sign-b2e-document-setup__placeholders-info-btn"
				aria-label="${main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_PLACEHOLDERS_BUTTON')}"
				data-hint="${main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_PLACEHOLDERS_BUTTON')}"
				data-hint-no-icon
				onclick="${() => this.#onPlaceholdersInfoClick()}"
			>
				<img src="${placeholderCodeIcon}" alt="">
			</button>
		`;
			this.headerLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__header-container">
				<div class="sign-b2e-settings__header-row">
					<h1 class="sign-b2e-settings__header">${headerText}</h1>
					${placeholdersInfoButton}
				</div>
			</div>
		`;
			return this.headerLayout;
		}
		#sendDocumentSenderType(uid) {
			if (!this.isTemplateMode() || !this.isSenderTypeAvailable()) {
				return Promise.resolve();
			}
			const senderType = this.#getDocumentSenderType();
			this.setupData.initiatedByType = senderType;
			return this.#api.changeSenderDocumentType(uid, senderType);
		}
		#getDocumentSenderType() {
			if (!this.isTemplateMode()) {
				return null;
			}
			if (!this.isSenderTypeAvailable()) {
				return this.#initiatedByType;
			}
			return this.#documentSenderTypeDropdown.getSelectedId();
		}
		setDocumentTitle(title = '') {
			this.#documentTitleInput.value = title;
			this.#documentTitleInput.title = title;
		}
		setDocumentSenderType(initiatedByType) {
			if (!this.isTemplateMode() || !this.isSenderTypeAvailable()) {
				return;
			}
			const senderType = this.#senderDocumentTypes.includes(initiatedByType) ? initiatedByType : 'employee';
			this.#documentSenderTypeDropdown.selectItem(senderType);
		}

		// The base constructor calls this before the fields of this class exist, so the slot of the
		// replacement state is found by its class instead of being remembered here.
		initLayout() {
			this.layout = main_core.Tag.render`
			<div class="sign-document-setup" data-testid="sign-document-setup">
				${this.getHeaderLayout()}
				<div class="${replacementStateSlotClass}" tabindex="-1"></div>
				${this.getDocumentSectionLayout()}
			</div>
		`;
		}
		getDocumentSectionLayout() {
			if (!this.documentSectionLayout) {
				this.documentSectionLayout = main_core.Tag.render`
				<div class="sign-b2e-settings__item">
					${this.getDocumentSectionInnerLayout()}
				</div>
			`;
				this.createHintPopup();
			}
			return this.documentSectionLayout;
		}
		getDocumentSectionInnerLayout() {
			const itemTitleText = this.isTemplateMode() ? main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_ADD_TEMPLATE_TITLE') : main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_DOWNLOAD_TITLE');
			this.titleCounterSlot = main_core.Tag.render`<span class="sign-b2e-document-setup__title-counter-slot"></span>`;
			this.noticeSlot = main_core.Tag.render`<div class="sign-b2e-document-setup__notice-slot"></div>`;
			this.documentSectionInnerLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item-inner">
				<div class="sign-b2e-settings__item_title --with-counter">
					<span>${itemTitleText}</span>
					${this.titleCounterSlot}
				</div>
				${this.blankSelector.getLayout()}
				${this.noticeSlot}
			</div>
		`;
			return this.documentSectionInnerLayout;
		}
		#onPlaceholdersInfoClick() {
			void top.BX.Runtime.loadExtension('sign.v2.grid.b2e.placeholders').then(() => {
				new top.BX.Sign.V2.Grid.B2e.Placeholders().show(this.setupData?.uid ?? null);
			});
		}
		createHintPopup() {
			this.hintPopup = new main_popup.Popup({
				content: main_core.Loc.getMessage('SIGN_DOCUMENT_SETUP_DOCUMENT_LIMIT_POPUP'),
				autoHide: true,
				darkMode: true
			});
		}
		setAvailabilityDocumentSection(isAvailable) {
			if (!this.hintPopup) {
				return;
			}
			const uploadArea = this.documentSectionInnerLayout?.querySelector('.sign-blank-selector__list.--with-buttons');
			if (isAvailable) {
				if (uploadArea) {
					main_core.Dom.removeClass(uploadArea, disabledClass);
				}
				main_core.Event.unbind(this.documentSectionLayout, 'click', this.onClickShowHintPopup);
				this.hintPopup.close();
				return;
			}
			if (uploadArea) {
				main_core.Dom.addClass(uploadArea, disabledClass);
			}
			main_core.Event.bind(this.documentSectionLayout, 'click', this.onClickShowHintPopup);
		}
		showHintPopup(event) {
			this.hintPopup.setBindElement(event);
			this.hintPopup.show();
		}
		#removeDocumentSection() {
			this.#documentSectionRemoved = true;
			main_core.Event.unbind(this.documentSectionLayout, 'click', this.onClickShowHintPopup);
			this.hintPopup?.destroy();
			this.hintPopup = null;
			main_core.Dom.remove(this.documentSectionLayout);
			this.layout.querySelectorAll('.sign-b2e-settings__counter').forEach(counter => {
				main_core.Dom.remove(counter);
			});
			sign_v2_helper.SignSettingsItemCounter.numerate(this.layout);
		}
		async setup(uid) {
			try {
				await super.setup(uid, this.isTemplateMode(), this.#getDocumentSenderType());
				if (!this.setupData || this.blankIsNotSelected) {
					this.ready = true;
					return;
				}
				if (uid) {
					const {
						title,
						initiatedByType
					} = this.setupData;
					this.setDocumentTitle(title);
					this.setDocumentSenderType(initiatedByType);
					if (this.isTemplateMode()) {
						this.#removeDocumentSection();
					}
					return;
				}
				const shouldRemoveDocumentSection = this.isTemplateMode() && this.setupData?.uid;
				this.ready = false;
				this.setupData = await this.updateDocumentData(this.setupData);
				if (shouldRemoveDocumentSection) {
					this.#removeDocumentSection();
				}
			} catch {
				const {
					blankId
				} = this.setupData;
				this.handleError(blankId);
			}
			this.ready = true;
		}
		async updateDocumentData(documentData) {
			if (!documentData) {
				return;
			}
			await Promise.all([this.#sendDocumentSenderType(documentData.uid)]);
			const {
				value: title
			} = this.#documentTitleInput;
			const {
				templateUid
			} = this.setupData;
			// The field is the only writer of the name of the document, so it writes a change made by
			// the user and nothing else: in the template mode the section of the document is removed
			// while its field stays alive, and an unchanged value would put whatever the field holds
			// over the record of the server.
			const titleIsChanged = !this.#documentSectionRemoved && title.trim() !== (documentData.title ?? '').trim();
			if (titleIsChanged) {
				const modifyDocumentTitleResponse = await this.#api.modifyTitle(documentData.uid, title);
				const {
					blankTitle
				} = modifyDocumentTitleResponse;
				if (blankTitle) {
					const {
						blankId
					} = documentData;
					this.blankSelector.modifyBlankTitle(blankId, blankTitle);
				}
			}
			return {
				...documentData,
				title: titleIsChanged ? title : documentData.title,
				templateUid
			};
		}
		#validateInput(input) {
			if (!input) {
				return true;
			}
			const {
				parentNode,
				value
			} = input;
			if (value.trim() !== '') {
				main_core.Dom.removeClass(parentNode, 'ui-ctl-warning');
				return true;
			}
			main_core.Dom.addClass(parentNode, 'ui-ctl-warning');
			input.focus();
			return false;
		}
		validate() {
			return !this.isEditorFlowPending && this.#validateInput(this.#documentTitleInput);
		}
		isSenderTypeAvailable() {
			const settings = main_core.Extension.getSettings('sign.v2.b2e.document-setup');
			return settings.get('isSenderTypeAvailable');
		}
		resetDocument() {
			this.blankSelector.resetSelectedBlank();
			this.setDocumentTitle('');
			this.isFileAdded = false;
			this.#disableDocumentInputs();
		}
		enableDocumentInputs() {
			this.#documentTitleInput.disabled = false;
			this.blankIsNotSelected = false;
		}
		#disableDocumentInputs() {
			this.#documentTitleInput.disabled = true;
			this.blankIsNotSelected = true;
		}
		#initReplaceUploader() {
			const replacement = this.#replacement;
			const acceptedFileTypes = sign_v2_b2e_documentBlock.getAllowedReplaceExtensions(false).map(extension => `.${extension}`);
			this.#replaceUploader = new ui_uploader_core.Uploader({
				id: 'sign-replace-document-uploader',
				controller: 'sign.upload.blankUploadController',
				acceptedFileTypes,
				multiple: false,
				autoUpload: true,
				maxFileSize: this.#batchMaxFileSize ?? 50 * 1024 * 1024,
				events: {
					[ui_uploader_core.UploaderEvent.UPLOAD_COMPLETE]: () => {
						if (replacement === this.#replacement) {
							void this.#onReplaceUploadComplete();
						}
					},
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: () => {
						if (replacement === this.#replacement && !replacement.uploadComplete) {
							window.top.BX.UI.Notification.Center.notify({
								content: main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON')
							});
							this.#finishReplacement(false);
						}
					}
				}
			});
		}
		#getConfirmationMode(error) {
			const errors = error?.errors;
			const confirmationError = errors?.[0];
			if (main_core.Type.isArray(errors) && errors.length === 1 && confirmationError?.code === 'BLANK_TYPE_CONFIRMATION_REQUIRED' && main_core.Type.isPlainObject(confirmationError.customData) && main_core.Type.isBoolean(confirmationError.customData.hasPlaceholders)) {
				return confirmationError.customData.hasPlaceholders;
			}
			return null;
		}

		// A refused replacement leaves the card exactly as it was, so the reason has to travel with the
		// outcome: otherwise a rejected mutation is indistinguishable from a mutation whose new state
		// was not read back.
		#getReplacementErrorCode(error) {
			const code = error?.errors?.[0]?.code;
			return main_core.Type.isStringFilled(code) ? code : null;
		}
		async #createReplacementBlank(replacement, tokens) {
			let expectedHasPlaceholders = replacement.newFileIsDocx;
			if (!main_core.Type.isBoolean(expectedHasPlaceholders)) {
				this.#notifyReplacementError();
				return null;
			}
			for (let attempt = 0; attempt < 2; attempt++) {
				let createdBlank;
				try {
					// Both attempts consume the same upload; confirmation does not create a permanent blank.
					// eslint-disable-next-line no-await-in-loop
					createdBlank = await this.#api.createBlank(tokens, sign_type.BlankScenario.b2e, this.isTemplateMode(), false, true, expectedHasPlaceholders);
				} catch (error) {
					if (!this.#isCurrentReplacement(replacement)) {
						return null;
					}
					const actualHasPlaceholders = this.#getConfirmationMode(error);
					if (actualHasPlaceholders === null) {
						throw error;
					}
					if (attempt > 0 || !main_core.Type.isFunction(replacement.confirmReplacement)) {
						this.#notifyReplacementError();
						return null;
					}
					let confirmed = false;
					try {
						// eslint-disable-next-line no-await-in-loop
						confirmed = await replacement.confirmReplacement(actualHasPlaceholders);
					} catch {
						this.#notifyReplacementError();
					}
					if (confirmed !== true || !this.#isCurrentReplacement(replacement)) {
						return null;
					}
					expectedHasPlaceholders = actualHasPlaceholders;
					continue;
				}
				if (Number.isInteger(createdBlank?.id) && createdBlank.id > 0) {
					replacement.blankId = createdBlank.id;
				}
				if (!this.#isCurrentReplacement(replacement)) {
					return null;
				}
				if (replacement.blankId === null || createdBlank.hasPlaceholders !== expectedHasPlaceholders) {
					this.#notifyReplacementError();
					return null;
				}
				return createdBlank;
			}
			return null;
		}
		async #onReplaceUploadComplete() {
			const replacement = this.#replacement;
			const files = this.#replaceUploader?.getFiles() ?? [];
			if (!replacement || replacement.uploadComplete || files.length === 0) {
				return;
			}
			replacement.uploadComplete = true;
			let isSuccess = false;
			let errorCode = null;
			try {
				const createdBlank = await this.#createReplacementBlank(replacement, files.map(file => file.getServerFileId()));
				if (createdBlank === null) {
					return;
				}
				await this.#api.changeBlank(replacement.documentData.uid, createdBlank.id, false, true);
				replacement.applied = true;
				if (!this.#isCurrentReplacement(replacement)) {
					return;
				}
				this.invalidateDocumentPages(replacement.documentData.uid);
				this.emit('replaceDocumentApplied', {
					documentData: replacement.documentData
				});
				await this.#loadReplacement();
				isSuccess = true;
			} catch (error) {
				errorCode = this.#getReplacementErrorCode(error);
				if (replacement.applied && this.#isCurrentReplacement(replacement)) {
					this.#showReplacementStateError();
				}
			} finally {
				if (replacement === this.#replacement) {
					this.#finishReplacement(isSuccess, errorCode);
				}
			}
		}
	}

	exports.DocumentSetup = DocumentSetup;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Cache, BX.Event, BX.Main, BX.Sign, BX.Sign, BX.Sign.V2, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2, BX.Sign.V2, BX.Sign.V2, BX.UI.Accessibility, BX.UI.Uploader, BX.UI);
//# sourceMappingURL=document-setup.bundle.js.map
