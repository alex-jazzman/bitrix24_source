/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, disk_dockedUploader_internal_lib_directoryWalk, disk_dockedUploader_internal_feature_enqueue, disk_dockedUploader_internal_feature_uploadTransport, disk_dockedUploader_internal_feature_ownership, disk_dockedUploader_internal_feature_bizprocGate, disk_dockedUploader_internal_const_transport, disk_dockedUploader_internal_const_conflictPolicy, disk_dockedUploader_internal_model) {
	'use strict';

	const pendingEnqueues = new Set();
	function publishAnalyzing() {
		const names = [];
		pendingEnqueues.forEach(pending => {
			names.push(...pending.analyzingFolders());
		});
		disk_dockedUploader_internal_model.useQueueStore().setAnalyzingFolders(names);
	}
	function beginEnqueue() {
		let cancelled = false;
		let closeDialog = null;
		let analyzing = [];
		const releaseAnalyzing = () => {
			if (analyzing.length === 0) {
				return;
			}
			analyzing = [];
			publishAnalyzing();
		};
		const pending = {
			isCancelled: () => cancelled,
			holdDialog: close => {
				closeDialog = close;
			},
			cancel: () => {
				cancelled = true;
				closeDialog?.();
				closeDialog = null;
				releaseAnalyzing();
			},
			analyzingFolders: () => analyzing,
			showAnalyzing: names => {
				analyzing = [...names];
				publishAnalyzing();
			},
			releaseAnalyzing
		};
		pendingEnqueues.add(pending);
		return pending;
	}
	function entryToFile(entry) {
		return new Promise((resolve, reject) => {
			entry.file(resolve, reject);
		});
	}
	function transferFiles(files) {
		return files.map(file => ({
			kind: 'file',
			file
		}));
	}
	function fromFiles(files) {
		const flat = [];
		const folders = new Map();
		files.forEach(file => {
			if (disk_dockedUploader_internal_const_transport.isIgnoredFileName(file.name)) {
				return;
			}
			const relativePath = file.webkitRelativePath ?? '';
			if (relativePath.includes('/')) {
				const rootName = relativePath.split('/')[0];
				const list = folders.get(rootName) ?? [];
				list.push({
					file,
					relativePath: relativePath.normalize('NFC')
				});
				folders.set(rootName, list);
				return;
			}
			flat.push({
				kind: 'file',
				file
			});
		});
		const folderPicks = [...folders.entries()].map(([name, folderFiles]) => ({
			kind: 'folder',
			name: name.normalize('NFC'),
			files: folderFiles,
			directories: []
		}));
		return [...flat, ...folderPicks];
	}
	async function createFromPicks(picks, context, askConflictPolicy, openBizProcDrawer, pending) {
		if (pending.isCancelled()) {
			return null;
		}
		if (picks.length === 0) {
			return null;
		}
		if (disk_dockedUploader_internal_feature_enqueue.createRowCount(picks) > disk_dockedUploader_internal_feature_enqueue.BATCH_CEILING) {
			pending.releaseAnalyzing();
			return 'DISK_DOCKED_LIMIT_BATCH';
		}
		const folderNames = picks.filter(pick => pick.kind === 'folder').map(folder => folder.name);
		let conflictPolicy = disk_dockedUploader_internal_const_conflictPolicy.ConflictPolicy.Skip;
		if (folderNames.length > 0) {
			const request = askConflictPolicy(folderNames);
			pending.holdDialog(request.close);
			const chosen = await request.choice;
			pending.holdDialog(null);
			pending.releaseAnalyzing();
			if (chosen === null || pending.isCancelled()) {
				return null;
			}
			conflictPolicy = chosen;
		}
		const [error, result] = await disk_dockedUploader_internal_feature_enqueue.Enqueue.execute(picks, context, conflictPolicy);
		if (error !== null || result === null) {
			return error ? error.code : 'DISK_DOCKED_UNKNOWN';
		}
		if (openBizProcDrawer !== undefined) {
			await disk_dockedUploader_internal_feature_ownership.Ownership.acquireForTransferBatch(result.uploadableItems, 0);
			const outcome = await disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.ensureCollected(context.storageId, disk_dockedUploader_internal_feature_bizprocGate.bizProcScenario(), openBizProcDrawer, {
				targetFolderId: context.folderId
			});
			if (outcome === 'cancelled') {
				return null;
			}
		}
		disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.upload(result.uploadableItems);
		return null;
	}
	class PickFiles {
		static fromFileList(fileList) {
			return fromFiles(disk_dockedUploader_internal_lib_directoryWalk.captureFileList(fileList));
		}
		static readEntries(dataTransfer) {
			return disk_dockedUploader_internal_lib_directoryWalk.captureDrop(dataTransfer).entries;
		}
		static async fromEntries(entries) {
			const picks = [];
			const countsTowardLimit = name => !disk_dockedUploader_internal_const_transport.isIgnoredFileName(name);
			let rows = 0;
			for (const entry of entries) {
				if (rows > disk_dockedUploader_internal_feature_enqueue.BATCH_CEILING) {
					break;
				}
				if (entry.isDirectory) {
					const walked = await disk_dockedUploader_internal_lib_directoryWalk.walkFolder(entry, Math.max(0, disk_dockedUploader_internal_feature_enqueue.BATCH_CEILING - rows), countsTowardLimit);
					const folder = {
						kind: 'folder',
						name: entry.name.normalize('NFC'),
						files: walked.files.filter(walkedFile => countsTowardLimit(walkedFile.file.name)),
						directories: walked.directories
					};
					picks.push(folder);
					rows += disk_dockedUploader_internal_feature_enqueue.createRowCount([folder]);
				} else if (entry.isFile) {
					if (disk_dockedUploader_internal_const_transport.isIgnoredFileName(entry.name)) {
						continue;
					}
					picks.push({
						kind: 'file',
						file: await entryToFile(entry)
					});
					rows += 1;
				}
			}
			return picks;
		}
		static async enqueue(picks, context, askConflictPolicy, openBizProcDrawer) {
			const pending = beginEnqueue();
			try {
				return await createFromPicks(picks, context, askConflictPolicy, openBizProcDrawer, pending);
			} finally {
				pendingEnqueues.delete(pending);
			}
		}
		static cancelPending() {
			pendingEnqueues.forEach(pending => pending.cancel());
		}
		static async handleFiles(files, context, askConflictPolicy, openBizProcDrawer) {
			return this.enqueue(fromFiles(files), context, askConflictPolicy, openBizProcDrawer);
		}
		static async handleInput(fileList, context, askConflictPolicy, openBizProcDrawer) {
			return this.handleFiles(disk_dockedUploader_internal_lib_directoryWalk.captureFileList(fileList), context, askConflictPolicy, openBizProcDrawer);
		}
		static async handleCapture(capture, context, askConflictPolicy, openBizProcDrawer) {
			const {
				entries,
				files
			} = capture;
			const pending = beginEnqueue();
			pending.showAnalyzing(entries.filter(entry => entry.isDirectory).map(entry => entry.name.normalize('NFC')));
			try {
				const picks = entries.length > 0 ? await this.fromEntries(entries) : transferFiles(files);
				return await createFromPicks(picks, context, askConflictPolicy, openBizProcDrawer, pending);
			} finally {
				pendingEnqueues.delete(pending);
				pending.releaseAnalyzing();
			}
		}
		static async handleDrop(dataTransfer, context, askConflictPolicy, openBizProcDrawer) {
			return this.handleCapture(disk_dockedUploader_internal_lib_directoryWalk.captureDrop(dataTransfer), context, askConflictPolicy, openBizProcDrawer);
		}
	}

	exports.PickFiles = PickFiles;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal);
//# sourceMappingURL=pick-files.bundle.js.map
