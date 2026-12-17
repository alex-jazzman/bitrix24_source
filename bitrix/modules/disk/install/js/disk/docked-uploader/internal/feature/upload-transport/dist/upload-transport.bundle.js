/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_notification, disk_dockedUploader_internal_const_transport, disk_dockedUploader_internal_const_ownership, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_lib_chunk, disk_dockedUploader_internal_model, disk_dockedUploader_internal_infrastructure_service_queueService, disk_dockedUploader_internal_feature_a11yAnnouncer, disk_dockedUploader_internal_feature_gridRefresh, disk_dockedUploader_internal_feature_ownership, disk_dockedUploader_internal_feature_fileHandleResume, disk_dockedUploader_internal_feature_bizprocParams, disk_dockedUploader_internal_feature_bizprocGate, disk_dockedUploader_internal_feature_analytics) {
	'use strict';

	const TRANSPORT_CONTROLLER = 'disk.controller.dockedUploader.transport';
	const FALLBACK_ERROR_CODE = 'transport_failed';
	const REFUSED_ERROR_CODE = 'transport_refused';
	const CORE_UNAVAILABLE_ERROR_CODE = 'transport_core_unavailable';
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const ABORT_ERROR_CODES = new Set(['FILE_UPLOAD_ABORTED', 'FILE_LOAD_ABORTED']);
	const NAME_CHECKED_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Success, disk_dockedUploader_internal_const_status.DisplayStatus.Error, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorEmpty, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorFormat]);
	const TERMINAL_REFUSAL_CODES = new Set(['DISK_DOCKED_ITEM_NOT_FOUND', 'DISK_DOCKED_ITEM_TERMINAL', 'DISK_DOCKED_ITEM_STATUS_FORBIDDEN', 'DISK_DOCKED_ITEM_TRANSITION_INVALID']);
	const RATE_LIMIT_ERROR_CODE = 'DISK_DOCKED_RATE_LIMIT';
	const CORE_PARALLEL_UPLOADS = 2;
	const QUEUE_STATUSES_TAKING_WORK = new Set([disk_dockedUploader_internal_const_status.QueueDisplayStatus.Pending, disk_dockedUploader_internal_const_status.QueueDisplayStatus.Active]);
	class UploadTransportManager {
		#uploader = null;
		#uploaderPromise = null;
		#modulePromise = null;
		#coreUnavailable = false;
		#itemIdByFileId = new Map();
		#fileIdByItemId = new Map();
		#frameItemIds = new Set();
		#escalationTimers = new Map();
		#escalationCodes = new Map();
		#escalationDueAt = new Map();
		#pendingReports = new Map();
		#reportFlushInFlight = false;
		#reportFlushAgain = false;
		#reportFlowGeneration = 0;
		#pendingCommits = new Map();
		#joinedCommits = new Map();
		#commitWindowTimer = null;
		#rateLimitRetryTimer = null;
		#rateLimitAttempts = 0;
		#onlineBound = false;
		#onlineWaveTimer = null;
		#escalationGrantedDelay = new Map();
		#random;
		#now;
		#backlog = [];
		#pendingMarks = [];
		#inFlight = new Set();
		#marked = new Set();
		#cancelled = new Set();
		constructor(options = {}) {
			this.#random = options.random ?? Math.random;
			this.#now = options.now ?? (() => performance.now());
		}
		upload(items) {
			if (items.length === 0) {
				return;
			}
			this.#bindConnectivityListeners();
			this.#flushPendingReports();
			this.#flushPendingCommits();
			const transferable = items.filter(item => item.localFile !== null);
			if (transferable.length > 0) {
				void this.#startItems(transferable);
			}
		}
		async commitFromTemp(items) {
			if (items.length === 0) {
				return [];
			}
			this.#bindConnectivityListeners();
			this.#flushPendingReports();
			this.#flushPendingCommits();
			const needBytes = [];
			const waits = [];
			items.forEach(item => {
				if (!main_core.Type.isStringFilled(item.tempToken)) {
					needBytes.push(item.itemId);
					return;
				}
				const wait = this.#joinCommit(item.itemId, this.#buildCommit(item.itemId, item.tempToken)).then(committed => {
					if (committed !== null && committed.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Error) {
						needBytes.push(item.itemId);
					}
				});
				waits.push(wait);
			});
			this.#fireCommitFlush();
			await Promise.all(waits);
			return needBytes;
		}
		abortItems(itemIds) {
			if (itemIds.length === 0) {
				return;
			}
			const dropped = new Set(itemIds);
			this.#backlog = this.#backlog.filter(itemId => !dropped.has(itemId));
			this.#pendingMarks = this.#pendingMarks.filter(itemId => !dropped.has(itemId));
			dropped.forEach(itemId => this.#abortItem(itemId));
			this.#resumeCore();
			this.#scheduleCommitFlush();
		}
		abortAll() {
			const carried = new Set([...this.#backlog, ...this.#pendingMarks, ...this.#inFlight, ...this.#marked, ...this.#fileIdByItemId.keys(), ...this.#joinedCommits.keys(), ...this.#pendingCommits.keys(), ...this.#pendingReports.keys(), ...this.#escalationTimers.keys()]);
			this.#backlog = [];
			this.#pendingMarks = [];
			disk_dockedUploader_internal_model.useQueueStore().itemList.forEach(item => this.#cancelled.add(item.itemId));
			carried.forEach(itemId => this.#abortItem(itemId));
			this.#resumeCore();
			this.#clearOnlineWave();
			this.#clearRateLimitRetry();
			this.#reportFlowGeneration += 1;
			this.#reportFlushInFlight = false;
			this.#reportFlushAgain = false;
		}
		#abortItem(itemId) {
			this.#clearEscalation(itemId);
			this.#pendingCommits.delete(itemId);
			this.#pendingReports.delete(itemId);
			const joined = this.#joinedCommits.get(itemId);
			if (joined !== undefined) {
				this.#joinedCommits.delete(itemId);
				joined.resolvers.forEach(resolve => resolve(null));
			}
			this.#inFlight.delete(itemId);
			this.#marked.delete(itemId);
			this.#cancelled.add(itemId);
			const store = disk_dockedUploader_internal_model.useQueueStore();
			store.setItemWaitingForTransfer(itemId, false);
			store.setItemWaitingForNetwork(itemId, false);
			this.#stopBytes(itemId);
			this.#untrack(itemId);
			disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
		}
		#stopBytes(itemId) {
			const uploader = this.#uploader;
			const fileId = this.#fileIdByItemId.get(itemId);
			const file = uploader === null || fileId === undefined ? null : uploader.getFile(fileId);
			if (uploader === null || file === null) {
				return;
			}
			file.abort();
			uploader.removeFile(file, {
				removeFromServer: false
			});
		}
		#sendVideoFrame(item) {
			const file = item.localFile;
			const diskObjectId = item.diskObjectId ?? null;
			if (item.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.Success || file === null || !main_core.Type.isInteger(diskObjectId) || diskObjectId <= 0 || this.#frameItemIds.has(item.itemId)) {
				return;
			}
			this.#frameItemIds.add(item.itemId);
			this.#loadModule().then(core => {
				if (!core.isSupportedVideo(item.name, main_core.Type.isStringFilled(file.type) ? file.type : null)) {
					return null;
				}
				return main_core.Runtime.loadExtension('disk.thumbnail');
			}).then(thumbnail => {
				void thumbnail?.VideoFrameSender.send(file, item.name, diskObjectId);
			}).catch(error => {
				console.warn('DockedUploader: the video frame was not sent', error);
			});
		}
		#resumeCore() {
			const uploader = this.#uploader;
			if (uploader === null || uploader.getUploadingFileCount() >= uploader.getMaxParallelUploads()) {
				return;
			}
			uploader.stop();
			uploader.start();
		}
		#releaseTransferredFile(itemId, item) {
			const fileId = this.#fileIdByItemId.get(itemId);
			if (this.#uploader !== null && fileId !== undefined) {
				this.#uploader.removeFile(fileId, {
					removeFromServer: false
				});
			}
			this.#untrack(itemId);
			if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Success) {
				disk_dockedUploader_internal_model.useQueueStore().setItemFile(itemId, null);
			}
		}
		#ensureUploader() {
			if (this.#uploaderPromise === null) {
				this.#uploaderPromise = this.#createUploader();
			}
			return this.#uploaderPromise;
		}
		#loadModule() {
			if (this.#modulePromise === null) {
				this.#modulePromise = main_core.Runtime.loadExtension('ui.uploader.core');
			}
			return this.#modulePromise;
		}
		async #createUploader() {
			const core = await this.#loadModule();
			const uploader = new core.Uploader({
				autoUpload: false,
				multiple: true,
				controller: TRANSPORT_CONTROLLER,
				controllerOptions: {},
				maxFileSize: Number.MAX_SAFE_INTEGER,
				imagePreviewFilter: () => false,
				ignoreUnknownImageTypes: true,
				treatOversizeImageAsFile: true
			});
			uploader.subscribe(core.UploaderEvent.FILE_UPLOAD_START, event => this.#onUploadStart(event));
			uploader.subscribe(core.UploaderEvent.FILE_UPLOAD_PROGRESS, event => this.#onProgress(event));
			uploader.subscribe(core.UploaderEvent.FILE_UPLOAD_COMPLETE, event => {
				void this.#onComplete(event);
			});
			uploader.subscribe(core.UploaderEvent.FILE_ERROR, event => {
				void this.#onError(event);
			});
			uploader.subscribe(core.UploaderEvent.FILE_LOAD_COMPLETE, () => this.#resumeCore());
			this.#uploader = uploader;
			return uploader;
		}
		async #startItems(items) {
			items.forEach(item => this.#cancelled.delete(item.itemId));
			const carried = this.#carriedIds();
			const fresh = items.filter(item => {
				if (carried.has(item.itemId)) {
					return false;
				}
				carried.add(item.itemId);
				return true;
			});
			if (fresh.length === 0) {
				this.#scheduleCommitFlush();
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const admissionSize = Math.min(fresh.length, disk_dockedUploader_internal_const_transport.Thresholds.initialAdmission);
			fresh.slice(0, admissionSize).forEach(item => store.setItemWaitingForTransfer(item.itemId, true));
			const outcomes = await disk_dockedUploader_internal_feature_ownership.Ownership.acquireForTransferBatch(fresh, admissionSize);
			const admitted = [];
			outcomes.forEach((owned, index) => {
				const itemId = fresh[index].itemId;
				const cancelled = this.#dropCancelled(itemId);
				if (owned === null || cancelled) {
					store.setItemWaitingForTransfer(itemId, false);
					return;
				}
				if (index < admissionSize) {
					admitted.push(itemId);
					return;
				}
				this.#backlog.push(itemId);
			});
			await this.#handToCore(admitted);
			this.#scheduleCommitFlush();
		}
		async #handToCore(itemIds) {
			const admitted = itemIds.filter(itemId => !this.#dropCancelled(itemId));
			if (admitted.length === 0) {
				return;
			}
			admitted.forEach(itemId => {
				this.#inFlight.add(itemId);
				this.#marked.add(itemId);
			});
			const uploader = await this.#loadCore();
			if (uploader === null) {
				await this.#failWithoutCore(admitted);
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			for (const itemId of admitted) {
				if (!this.#marked.has(itemId)) {
					continue;
				}
				if (this.#fileIdByItemId.has(itemId)) {
					continue;
				}
				const localFile = store.getItem(itemId)?.localFile ?? null;
				const uploaderFile = localFile === null ? null : uploader.addFile(localFile);
				if (uploaderFile === null || uploaderFile === undefined) {
					await this.#reportTransportError(itemId, undefined, REFUSED_ERROR_CODE);
					continue;
				}
				this.#track(itemId, uploaderFile.getId());
			}
			uploader.start();
		}
		#dropCancelled(itemId) {
			if (!this.#cancelled.delete(itemId)) {
				return false;
			}
			disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
			return true;
		}
		async #loadCore() {
			if (this.#coreUnavailable) {
				return null;
			}
			try {
				return await this.#withCoreLoadTimeout(this.#ensureUploader());
			} catch (error) {
				console.error('DockedUploader: ui.uploader.core is unavailable', error);
				this.#coreUnavailable = true;
				this.#notifyCoreUnavailable();
				return null;
			}
		}
		#withCoreLoadTimeout(load) {
			let timer = null;
			const expiry = new Promise((resolve, reject) => {
				timer = setTimeout(() => reject(new Error('DockedUploader: ui.uploader.core did not arrive in time')), disk_dockedUploader_internal_const_transport.Thresholds.coreLoadTimeout);
			});
			return Promise.race([load, expiry]).finally(() => {
				if (timer !== null) {
					clearTimeout(timer);
				}
			});
		}
		async #failWithoutCore(itemIds) {
			this.#releaseBacklog();
			const store = disk_dockedUploader_internal_model.useQueueStore();
			for (const itemId of itemIds) {
				if (!this.#marked.has(itemId)) {
					continue;
				}
				this.#marked.delete(itemId);
				store.setItemWaitingForTransfer(itemId, false);
				await this.#reportTransportError(itemId, undefined, CORE_UNAVAILABLE_ERROR_CODE);
			}
		}
		#releaseBacklog() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			[...this.#backlog, ...this.#pendingMarks].forEach(itemId => {
				store.setItemWaitingForTransfer(itemId, false);
			});
			this.#backlog = [];
			this.#pendingMarks = [];
		}
		#notifyCoreUnavailable() {
			const text = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_TRANSPORT_UNAVAILABLE') ?? '';
			ui_notification.Center.notify({
				content: text
			});
			disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(text, true);
		}
		#promoteFromBacklog() {
			const marked = this.#countMarked();
			const settling = [...this.#marked].filter(itemId => this.#joinedCommits.has(itemId)).length;
			let room = disk_dockedUploader_internal_const_transport.Thresholds.initialAdmission - (marked - settling) - this.#pendingMarks.length;
			if (room <= 0 || this.#backlog.length === 0) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const takingWork = this.#itemsOfQueuesTakingWork();
			const kept = [];
			this.#backlog.forEach(itemId => {
				const item = store.getItem(itemId);
				if (item === undefined || item.localFile === null || item.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.Queued) {
					return;
				}
				if (room === 0 || !takingWork.has(itemId)) {
					kept.push(itemId);
					return;
				}
				room -= 1;
				this.#pendingMarks.push(itemId);
				store.setItemWaitingForTransfer(itemId, true);
			});
			this.#backlog = kept;
		}
		#itemsOfQueuesTakingWork() {
			const taking = new Set();
			disk_dockedUploader_internal_model.useQueueStore().queueList.forEach(queue => {
				if (QUEUE_STATUSES_TAKING_WORK.has(queue.status)) {
					queue.itemIds.forEach(itemId => taking.add(itemId));
				}
			});
			return taking;
		}
		#countInFlight() {
			return this.#pruneEnded(this.#inFlight);
		}
		#countMarked() {
			return this.#pruneEnded(this.#marked);
		}
		#pruneEnded(itemIds) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			[...itemIds].forEach(itemId => {
				const item = store.getItem(itemId);
				if (item === undefined || item.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.Uploading) {
					itemIds.delete(itemId);
				}
			});
			return itemIds.size;
		}
		#carriedIds() {
			this.#pruneEnded(this.#inFlight);
			this.#pruneEnded(this.#marked);
			return new Set([...this.#backlog, ...this.#pendingMarks, ...this.#inFlight, ...this.#marked]);
		}
		#isPipelineDraining() {
			if (this.#countInFlight() >= CORE_PARALLEL_UPLOADS) {
				return false;
			}
			this.#promoteFromBacklog();
			return this.#pendingMarks.length > 0;
		}
		#returnToBacklog(itemIds) {
			if (itemIds.length === 0) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			itemIds.forEach(itemId => store.setItemWaitingForTransfer(itemId, false));
			const returned = [...new Set(itemIds)].filter(itemId => !this.#backlog.includes(itemId));
			this.#backlog = [...returned, ...this.#backlog];
		}
		#onUploadStart(event) {
			const {
				file
			} = event.getData();
			const itemId = this.#itemFor(file);
			if (itemId !== null) {
				disk_dockedUploader_internal_model.useQueueStore().setItemWaitingForTransfer(itemId, false);
			}
		}
		#onProgress(event) {
			const {
				file,
				progress
			} = event.getData();
			const itemId = this.#itemFor(file);
			if (itemId === null) {
				return;
			}
			const percent = main_core.Type.isNumber(progress) ? progress : file.getProgress();
			disk_dockedUploader_internal_model.useQueueStore().setItemProgress(itemId, Math.round(file.getSize() * (percent / 100)));
		}
		async #onComplete(event) {
			const {
				file
			} = event.getData();
			const itemId = this.#itemFor(file);
			if (itemId === null) {
				return;
			}
			const tempToken = file.getServerFileId();
			if (tempToken === null || String(tempToken).length === 0) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			this.#inFlight.delete(itemId);
			store.setItemWaitingForNetwork(itemId, false);
			this.#clearEscalation(itemId);
			await this.#deliverCommit(itemId, {
				...this.#buildCommit(itemId, String(tempToken)),
				trackStart: true
			});
		}
		#buildCommit(itemId, tempToken) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const item = store.getItem(itemId);
			const scenario = item === undefined ? disk_dockedUploader_internal_feature_bizprocGate.bizProcScenario() : disk_dockedUploader_internal_feature_bizprocGate.bizProcScenarioForItem(item);
			const storageId = item?.storageId ?? store.context.storageId;
			const collected = storageId === null ? null : disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getCollected(storageId, scenario);
			return {
				tempToken,
				...(collected === null ? {} : {
					bizProcParameters: collected
				})
			};
		}
		#deliverCommit(itemId, commit) {
			const answer = this.#joinCommit(itemId, commit);
			this.#scheduleCommitFlush();
			return answer;
		}
		#joinCommit(itemId, commit) {
			disk_dockedUploader_internal_feature_ownership.Ownership.noteTempToken(itemId, commit.tempToken);
			return new Promise(resolve => {
				const joined = this.#joinedCommits.get(itemId);
				if (joined === undefined) {
					this.#joinedCommits.set(itemId, {
						commit,
						resolvers: [resolve]
					});
				} else {
					joined.commit = {
						...commit,
						trackStart: joined.commit.trackStart || commit.trackStart
					};
					joined.resolvers.push(resolve);
				}
			});
		}
		#scheduleCommitFlush() {
			const draining = this.#isPipelineDraining();
			if (this.#joinedCommits.size === 0 && this.#pendingMarks.length === 0) {
				return;
			}
			if (this.#commitWindowTimer === null || draining || this.#joinedCommits.size >= disk_dockedUploader_internal_const_transport.Thresholds.commitBatchSize) {
				this.#forceCommitFlush();
			}
		}
		#forceCommitFlush() {
			if (this.#commitWindowTimer !== null) {
				clearTimeout(this.#commitWindowTimer);
			}
			this.#armCommitWindow();
			this.#fireCommitFlush();
		}
		#fireCommitFlush() {
			this.#flushJoinedCommits().catch(flushError => {
				console.error('DockedUploader: the commit flush failed', flushError);
			});
		}
		#armCommitWindow() {
			this.#commitWindowTimer = setTimeout(() => this.#onCommitWindowElapsed(), disk_dockedUploader_internal_const_transport.Thresholds.commitJoinWindow);
		}
		#onCommitWindowElapsed() {
			this.#promoteFromBacklog();
			if (this.#joinedCommits.size === 0 && this.#pendingMarks.length === 0) {
				this.#commitWindowTimer = null;
				return;
			}
			this.#armCommitWindow();
			this.#fireCommitFlush();
		}
		async #flushJoinedCommits() {
			this.#promoteFromBacklog();
			const marks = this.#pendingMarks;
			this.#pendingMarks = [];
			const commits = [...this.#joinedCommits.entries()];
			this.#joinedCommits.clear();
			if (marks.length === 0 && commits.length === 0) {
				return;
			}
			const head = commits.splice(0, Math.max(disk_dockedUploader_internal_const_transport.Thresholds.commitBatchSize - marks.length, 0));
			const unsent = [{
				markIds: marks,
				entries: head
			}];
			disk_dockedUploader_internal_lib_chunk.chunkList(commits, disk_dockedUploader_internal_const_transport.Thresholds.commitBatchSize).forEach(chunk => {
				unsent.push({
					markIds: [],
					entries: chunk
				});
			});
			while (unsent.length > 0) {
				try {
					await this.#sendCommitChunk(unsent[0].markIds, unsent[0].entries);
				} catch (chunkError) {
					console.error('DockedUploader: a commit chunk was not sent', chunkError);
					unsent.forEach(chunk => this.#keepUndelivered(chunk.markIds, chunk.entries, ''));
					return;
				}
				unsent.shift();
			}
		}
		#keepUndelivered(markIds, entries, code) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			this.#returnToBacklog(markIds.filter(itemId => store.getItem(itemId) !== undefined));
			entries.forEach(([itemId, joined]) => {
				this.#pendingCommits.set(itemId, joined.commit);
				this.#armCommitRetry(itemId, code);
				joined.resolvers.forEach(resolve => resolve(null));
			});
		}
		async #sendCommitChunk(markIds, entries) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const marks = markIds.map(itemId => store.getItem(itemId)).filter(item => item !== undefined);
			const admission = disk_dockedUploader_internal_feature_ownership.Ownership.prepareTransferMarks(marks);
			const commitRows = entries.map(([itemId, joined]) => ({
				itemId,
				status: 'uploaded_to_temp',
				tempToken: joined.commit.tempToken,
				...(joined.commit.bizProcParameters === undefined ? {} : {
					bizProcParameters: joined.commit.bizProcParameters
				})
			}));
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItems([...admission.rows, ...commitRows]);
			const returnedMarkIds = marks.map(item => item.itemId);
			if (error !== null || result === null) {
				this.#keepUndelivered(returnedMarkIds, entries, error === null ? '' : error.code);
				return;
			}
			this.#rateLimitAttempts = 0;
			const unsettled = new Map(entries);
			let admissionApplied = false;
			try {
				this.#applyAdmission(marks, admission.apply(result.results.slice(0, admission.rows.length)));
				admissionApplied = true;
				const commitResults = result.results.slice(admission.rows.length);
				entries.forEach(([itemId, joined], index) => {
					this.#applyCommitRow(itemId, joined, commitResults[index]);
					unsettled.delete(itemId);
				});
				store.applyQueueChange(result.change);
			} catch (applyError) {
				console.error('DockedUploader: the answer of a commit chunk could not be applied', applyError);
				this.#keepUndelivered(admissionApplied ? [] : returnedMarkIds, [...unsettled], '');
			}
		}
		#applyCommitRow(itemId, joined, row) {
			if (row === undefined || row.error !== null || row.item === null) {
				this.#keepUndelivered([], [[itemId, joined]], row?.error?.code ?? '');
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			this.#pendingCommits.delete(itemId);
			this.#clearEscalation(itemId);
			store.setItemWaitingForNetwork(itemId, false);
			store.applyItem(row.item);
			disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
			void disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.forget(itemId);
			this.#sendVideoFrame(store.getItem(itemId) ?? row.item);
			this.#releaseTransferredFile(itemId, row.item);
			disk_dockedUploader_internal_feature_gridRefresh.GridRefresh.onCommitted(row.item);
			const queueId = store.queueIdByItem[itemId];
			if (joined.commit.trackStart && queueId !== undefined && NAME_CHECKED_STATUSES.has(row.item.displayStatus)) {
				disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.completeLive(queueId);
			}
			joined.resolvers.forEach(resolve => resolve(row.item));
		}
		#applyAdmission(marks, outcomes) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const admitted = [];
			outcomes.forEach((owned, index) => {
				const itemId = marks[index].itemId;
				if (owned === null) {
					this.#dropCancelled(itemId);
					store.setItemWaitingForTransfer(itemId, false);
					return;
				}
				admitted.push(itemId);
			});
			void this.#handToCore(admitted);
		}
		#armCommitRetry(itemId, rawCode) {
			if (TERMINAL_REFUSAL_CODES.has(rawCode)) {
				this.#pendingCommits.delete(itemId);
				this.#clearEscalation(itemId);
				disk_dockedUploader_internal_model.useQueueStore().setItemWaitingForNetwork(itemId, false);
				disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
				return;
			}
			if (rawCode === RATE_LIMIT_ERROR_CODE) {
				this.#clearEscalation(itemId);
				disk_dockedUploader_internal_model.useQueueStore().setItemWaitingForNetwork(itemId, false);
				this.#scheduleRateLimitRetry();
				return;
			}
			if (this.#isNetworkLoss(rawCode)) {
				this.#waitForNetwork(itemId);
				return;
			}
			this.#armEscalation(itemId, FALLBACK_ERROR_CODE);
		}
		#scheduleRateLimitRetry() {
			if (this.#rateLimitRetryTimer !== null) {
				return;
			}
			const backoff = Math.min(disk_dockedUploader_internal_const_transport.Thresholds.rateLimitRetryMaxDelay, disk_dockedUploader_internal_const_transport.Thresholds.rateLimitRetryDelay * 2 ** this.#rateLimitAttempts);
			const jitter = Math.floor(this.#random() * disk_dockedUploader_internal_const_transport.Thresholds.rateLimitRetryDelay);
			this.#rateLimitRetryTimer = setTimeout(() => {
				this.#rateLimitRetryTimer = null;
				this.#rateLimitAttempts += 1;
				this.#flushPendingCommits();
			}, backoff + jitter);
		}
		#clearRateLimitRetry() {
			if (this.#rateLimitRetryTimer !== null) {
				clearTimeout(this.#rateLimitRetryTimer);
				this.#rateLimitRetryTimer = null;
			}
			this.#rateLimitAttempts = 0;
		}
		#flushPendingCommits() {
			[...this.#pendingCommits.entries()].forEach(([itemId, commit]) => {
				void this.#joinCommit(itemId, commit);
			});
			this.#fireCommitFlush();
		}
		async #onError(event) {
			const {
				file,
				error
			} = event.getData();
			const itemId = this.#itemFor(file);
			if (itemId === null) {
				return;
			}
			this.#inFlight.delete(itemId);
			this.#scheduleCommitFlush();
			const rawCode = this.#rawCode(error);
			if (ABORT_ERROR_CODES.has(rawCode)) {
				return;
			}
			if (this.#isNetworkLoss(rawCode)) {
				this.#waitForNetwork(itemId, error);
				return;
			}
			await this.#reportTransportError(itemId, error);
		}
		#waitForNetwork(itemId, error) {
			disk_dockedUploader_internal_model.useQueueStore().setItemWaitingForNetwork(itemId, true);
			this.#armEscalation(itemId, this.#networkErrorCode(error));
		}
		#networkErrorCode(error) {
			const code = this.#rawCode(error);
			return main_core.Type.isStringFilled(code) ? code : NETWORK_ERROR_CODE;
		}
		#armEscalation(itemId, code) {
			if (this.#escalationTimers.has(itemId)) {
				return;
			}
			this.#escalationCodes.set(itemId, code);
			this.#scheduleEscalation(itemId, code, this.#now() + disk_dockedUploader_internal_const_transport.Thresholds.offlineEscalationThreshold);
		}
		#scheduleEscalation(itemId, code, dueAt) {
			this.#escalationDueAt.set(itemId, dueAt);
			const timer = setTimeout(() => {
				this.#escalationTimers.delete(itemId);
				this.#escalationDueAt.delete(itemId);
				this.#escalationGrantedDelay.delete(itemId);
				void this.#reportTransportError(itemId, undefined, code);
			}, Math.max(0, dueAt - this.#now()));
			this.#escalationTimers.set(itemId, timer);
		}
		async #reportTransportError(itemId, error, precomputedCode) {
			this.#clearEscalation(itemId);
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const queueId = store.queueIdByItem[itemId];
			if (queueId !== undefined && !this.#pendingCommits.has(itemId) && !this.#cancelled.has(itemId)) {
				disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.completeLive(queueId);
			}
			this.#pendingCommits.delete(itemId);
			this.#inFlight.delete(itemId);
			this.#stopBytes(itemId);
			this.#untrack(itemId);
			store.setItemWaitingForNetwork(itemId, false);
			await this.#deliverTransportError(itemId, precomputedCode ?? this.#errorCode(error));
			this.#scheduleCommitFlush();
		}
		#errorCode(error) {
			const code = this.#rawCode(error);
			return main_core.Type.isStringFilled(code) ? code : FALLBACK_ERROR_CODE;
		}
		async #deliverTransportError(itemId, code) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItem({
				itemId,
				transportError: {
					code
				}
			});
			if (error !== null || result === null) {
				if (error !== null && TERMINAL_REFUSAL_CODES.has(error.code)) {
					this.#pendingReports.delete(itemId);
					disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
					return;
				}
				this.#pendingReports.set(itemId, code);
				return;
			}
			this.#pendingReports.delete(itemId);
			disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
			const store = disk_dockedUploader_internal_model.useQueueStore();
			store.applyItem(result.item);
			store.applyQueueChange(result.change);
		}
		#flushPendingReports() {
			if (this.#pendingReports.size === 0) {
				return;
			}
			if (this.#reportFlushInFlight) {
				this.#reportFlushAgain = true;
				return;
			}
			this.#reportFlushInFlight = true;
			void this.#runReportFlush(this.#reportFlowGeneration);
		}
		async #runReportFlush(generation) {
			try {
				await this.#flushReportChunks([...this.#pendingReports.entries()]);
			} catch (flushError) {
				console.error('DockedUploader: the transport report flush failed', flushError);
			} finally {
				if (generation === this.#reportFlowGeneration) {
					this.#reportFlushInFlight = false;
				}
			}
			if (generation === this.#reportFlowGeneration && this.#reportFlushAgain) {
				this.#reportFlushAgain = false;
				this.#flushPendingReports();
			}
		}
		async #flushReportChunks(entries) {
			for (const chunk of disk_dockedUploader_internal_lib_chunk.chunkList(entries, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverBatchSize)) {
				await this.#sendReportChunk(chunk);
			}
		}
		async #sendReportChunk(entries) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItems(entries.map(([itemId, code]) => ({
				itemId,
				transportError: {
					code
				}
			})));
			if (error !== null || result === null) {
				entries.forEach(([itemId]) => this.#dropUnlandableReport(itemId, error === null ? '' : error.code));
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			entries.forEach(([itemId], index) => {
				const row = result.results[index];
				if (row === undefined || row.error !== null || row.item === null) {
					this.#dropUnlandableReport(itemId, row?.error?.code ?? '');
					return;
				}
				this.#settleDeliveredReport(itemId);
				store.applyItem(row.item);
			});
			store.applyQueueChange(result.change);
		}
		#dropUnlandableReport(itemId, code) {
			if (TERMINAL_REFUSAL_CODES.has(code)) {
				this.#settleDeliveredReport(itemId);
			}
		}
		#settleDeliveredReport(itemId) {
			this.#pendingReports.delete(itemId);
			disk_dockedUploader_internal_feature_ownership.Ownership.untrack(itemId);
		}
		#bindConnectivityListeners() {
			if (this.#onlineBound) {
				return;
			}
			this.#onlineBound = true;
			main_core.Event.bind(window, 'online', () => this.#onOnline());
			main_core.Event.bind(window, 'offline', () => this.#clearOnlineWave());
		}
		#onOnline() {
			if (this.#onlineWaveTimer !== null) {
				return;
			}
			const delay = Math.floor(this.#random() * disk_dockedUploader_internal_const_transport.Thresholds.onlineResumeJitter);
			this.#postponeEscalations(delay);
			this.#onlineWaveTimer = setTimeout(() => {
				this.#onlineWaveTimer = null;
				this.#escalationGrantedDelay.clear();
				this.#runOnlineWave();
			}, delay);
		}
		#clearOnlineWave() {
			if (this.#onlineWaveTimer === null) {
				return;
			}
			clearTimeout(this.#onlineWaveTimer);
			this.#onlineWaveTimer = null;
			this.#takeBackWaveGrant();
		}
		#takeBackWaveGrant() {
			const granted = [...this.#escalationGrantedDelay.entries()];
			this.#escalationGrantedDelay.clear();
			granted.forEach(([itemId, delay]) => {
				const timer = this.#escalationTimers.get(itemId);
				const dueAt = this.#escalationDueAt.get(itemId);
				if (timer === undefined || dueAt === undefined) {
					return;
				}
				clearTimeout(timer);
				const code = this.#escalationCodes.get(itemId) ?? FALLBACK_ERROR_CODE;
				this.#scheduleEscalation(itemId, code, dueAt - delay);
			});
		}
		#postponeEscalations(delay) {
			[...this.#escalationTimers.entries()].forEach(([itemId, timer]) => {
				clearTimeout(timer);
				const code = this.#escalationCodes.get(itemId) ?? FALLBACK_ERROR_CODE;
				const dueAt = (this.#escalationDueAt.get(itemId) ?? this.#now()) + delay;
				this.#scheduleEscalation(itemId, code, dueAt);
				this.#escalationGrantedDelay.set(itemId, delay);
			});
		}
		#runOnlineWave() {
			this.#flushPendingReports();
			this.#flushPendingCommits();
			[...this.#escalationTimers.keys()].forEach(itemId => this.#resumeWaitingItem(itemId));
			this.#uploader?.start();
		}
		#resumeWaitingItem(itemId) {
			if (this.#pendingCommits.has(itemId)) {
				return;
			}
			if (this.#restartTransfer(itemId)) {
				this.#clearEscalation(itemId);
				disk_dockedUploader_internal_model.useQueueStore().setItemWaitingForNetwork(itemId, false);
				return;
			}
			void this.#reportTransportError(itemId, undefined, this.#escalationCodes.get(itemId));
		}
		#restartTransfer(itemId) {
			const uploader = this.#uploader;
			const fileId = this.#fileIdByItemId.get(itemId);
			const file = uploader === null || fileId === undefined ? null : uploader.getFile(fileId);
			if (uploader === null || file === null) {
				return false;
			}
			if (!file.isUploadFailed()) {
				return true;
			}
			const localFile = disk_dockedUploader_internal_model.useQueueStore().getItem(itemId)?.localFile ?? null;
			if (localFile === null) {
				return false;
			}
			uploader.removeFile(file, {
				removeFromServer: false
			});
			this.#untrack(itemId);
			const restarted = uploader.addFile(localFile);
			if (restarted === null || restarted === undefined) {
				return false;
			}
			this.#track(itemId, restarted.getId());
			this.#inFlight.add(itemId);
			const store = disk_dockedUploader_internal_model.useQueueStore();
			store.setItemProgress(itemId, 0);
			store.setItemWaitingForTransfer(itemId, true);
			return true;
		}
		#track(itemId, fileId) {
			this.#itemIdByFileId.set(fileId, itemId);
			this.#fileIdByItemId.set(itemId, fileId);
		}
		#untrack(itemId) {
			const fileId = this.#fileIdByItemId.get(itemId);
			if (fileId !== undefined) {
				this.#itemIdByFileId.delete(fileId);
				this.#fileIdByItemId.delete(itemId);
			}
		}
		#clearEscalation(itemId) {
			this.#escalationCodes.delete(itemId);
			this.#escalationDueAt.delete(itemId);
			this.#escalationGrantedDelay.delete(itemId);
			const timer = this.#escalationTimers.get(itemId);
			if (timer !== undefined) {
				clearTimeout(timer);
				this.#escalationTimers.delete(itemId);
			}
		}
		#rawCode(error) {
			return error !== undefined && main_core.Type.isFunction(error.getCode) ? error.getCode() ?? '' : '';
		}
		#isNetworkLoss(rawCode) {
			return rawCode === NETWORK_ERROR_CODE || this.#isOffline();
		}
		#isOffline() {
			return main_core.Type.isObject(window.navigator) && window.navigator.onLine === false;
		}
		#itemFor(file) {
			return this.#itemIdByFileId.get(file.getId()) ?? null;
		}
	}
	const UploadTransport = new UploadTransportManager();

	exports.UploadTransport = UploadTransport;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.UI.Notification, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=upload-transport.bundle.js.map
