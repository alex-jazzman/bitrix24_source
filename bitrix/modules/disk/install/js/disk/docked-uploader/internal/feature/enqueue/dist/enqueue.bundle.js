/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_conflictPolicy, disk_dockedUploader_internal_lib_chunk, disk_dockedUploader_internal_model, disk_dockedUploader_internal_infrastructure_service_queueService, disk_dockedUploader_internal_feature_gridRefresh, disk_dockedUploader_internal_feature_analytics) {
	'use strict';

	const NODE_BUDGET = 200;
	const CANCEL_BATCH_SIZE = 200;
	const BATCH_CEILING = 500;
	function createRowCount(picks) {
		return picks.reduce((count, pick) => count + (pick.kind === 'folder' ? 1 + pick.files.length : 1), 0);
	}
	function clientId() {
		return `cid-${main_core.Text.getRandom(20)}`;
	}
	function lastSegment(path) {
		const segments = path.split('/');
		return segments[segments.length - 1] ?? path;
	}
	function directoryOf(relativePath) {
		const segments = relativePath.split('/').filter(segment => segment.length > 0);
		segments.pop();
		return segments.join('/');
	}
	function pathNodes(relativePath) {
		const nodes = [];
		let acc = '';
		relativePath.split('/').forEach(segment => {
			if (segment.length === 0) {
				return;
			}
			acc = acc.length > 0 ? `${acc}/${segment}` : segment;
			nodes.push(acc);
		});
		return nodes;
	}
	function chunkByNodeBudget(relativePaths, budget) {
		const chunks = [];
		let current = [];
		let currentNodes = new Set();
		relativePaths.forEach(path => {
			const projected = new Set(currentNodes);
			pathNodes(path).forEach(node => projected.add(node));
			if (current.length > 0 && projected.size > budget) {
				chunks.push(current);
				current = [];
				currentNodes = new Set();
			}
			current.push(path);
			pathNodes(path).forEach(node => currentNodes.add(node));
		});
		if (current.length > 0) {
			chunks.push(current);
		}
		return chunks;
	}
	function optimisticItem(fields) {
		return {
			itemId: fields.itemId,
			parentItemId: fields.parentItemId,
			type: fields.type,
			status: 'pending',
			displayStatus: disk_dockedUploader_internal_const_status.DisplayStatus.Queued,
			availableActions: [],
			name: fields.name,
			size: fields.size,
			itemsCount: fields.itemsCount,
			readyCount: null,
			readySize: null,
			skippedCount: null,
			targetFolderId: fields.targetFolderId,
			errorCode: null,
			tempToken: null,
			ownerClientId: null,
			ownerHeartbeatAgeSeconds: null,
			infoHelperCode: null,
			restoreTempUnchecked: false,
			clientId: fields.itemId,
			storageId: fields.storageId,
			localFile: fields.localFile,
			bytesSent: 0,
			waitingForNetwork: false,
			waitingForTransfer: false
		};
	}
	function buildDraft(picks, folderId, storageId) {
		const draft = {
			createItems: [],
			optimisticItems: [],
			filesByClientId: new Map(),
			folders: [],
			totalSize: 0
		};
		picks.forEach(pick => {
			if (pick.kind === 'file') {
				const id = clientId();
				const name = pick.file.name.normalize('NFC');
				draft.createItems.push({
					type: disk_dockedUploader_internal_model.ItemType.File,
					name,
					size: pick.file.size,
					targetFolderId: folderId,
					clientId: id
				});
				draft.optimisticItems.push(optimisticItem({
					itemId: id,
					parentItemId: null,
					type: disk_dockedUploader_internal_model.ItemType.File,
					name,
					size: pick.file.size,
					storageId,
					targetFolderId: folderId,
					itemsCount: null,
					localFile: pick.file
				}));
				draft.filesByClientId.set(id, pick.file);
				draft.totalSize += pick.file.size;
				return;
			}
			const folderClientId = clientId();
			const folderSize = pick.files.reduce((sum, walked) => sum + walked.file.size, 0);
			draft.createItems.push({
				type: disk_dockedUploader_internal_model.ItemType.Folder,
				name: pick.name.normalize('NFC'),
				size: folderSize,
				targetFolderId: folderId,
				clientId: folderClientId
			});
			draft.optimisticItems.push(optimisticItem({
				itemId: folderClientId,
				parentItemId: null,
				type: disk_dockedUploader_internal_model.ItemType.Folder,
				name: pick.name.normalize('NFC'),
				size: folderSize,
				storageId,
				targetFolderId: folderId,
				itemsCount: pick.files.length,
				localFile: null
			}));
			const containerDirs = [];
			const seenDirs = new Set();
			const collectDir = dir => {
				if (dir === '' || seenDirs.has(dir)) {
					return;
				}
				seenDirs.add(dir);
				containerDirs.push(dir);
			};
			pick.files.forEach(walked => {
				const id = clientId();
				const name = lastSegment(walked.relativePath);
				draft.createItems.push({
					type: disk_dockedUploader_internal_model.ItemType.File,
					name,
					size: walked.file.size,
					relativePath: walked.relativePath,
					targetFolderId: folderId,
					clientId: id,
					parentClientId: folderClientId
				});
				draft.optimisticItems.push(optimisticItem({
					itemId: id,
					parentItemId: folderClientId,
					type: disk_dockedUploader_internal_model.ItemType.File,
					name,
					size: walked.file.size,
					storageId,
					targetFolderId: folderId,
					itemsCount: null,
					localFile: walked.file
				}));
				draft.filesByClientId.set(id, walked.file);
				draft.totalSize += walked.file.size;
				collectDir(directoryOf(walked.relativePath));
			});
			pick.directories.forEach(collectDir);
			draft.folders.push({
				folderClientId,
				relativePaths: containerDirs
			});
		});
		return draft;
	}
	async function buildOneFolderTree(target, relativePathChunks, store) {
		for (const relativePaths of relativePathChunks) {
			const [error, tree] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.createFolderTree({
				...target,
				relativePaths
			});
			if (error !== null || tree === null) {
				return error ?? {
					code: 'DISK_DOCKED_UNKNOWN',
					message: ''
				};
			}
			tree.fileItemBindings.forEach(binding => {
				store.setItemTargetFolder(binding.itemId, binding.targetFolderId);
			});
			if (main_core.Type.isStringFilled(tree.queueStatus)) {
				store.applyQueueStatus(target.queueId, tree.queueStatus, tree.queueDisplayStatus);
			}
			tree.failedItems.forEach(item => store.applyItem(item));
			store.applyQueueChange(tree.change);
			if (tree.createdFolders.length > 0) {
				disk_dockedUploader_internal_feature_gridRefresh.GridRefresh.onFoldersCreated(target.rootFolderId);
			}
		}
		return null;
	}
	async function cancelUnbuiltFolders(folderItemIds, store) {
		for (const itemIds of disk_dockedUploader_internal_lib_chunk.chunkList(folderItemIds, CANCEL_BATCH_SIZE)) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.cancel({
				itemIds
			});
			if (error !== null || result === null) {
				return;
			}
			store.upsertQueue(result.queue);
		}
	}
	function optimisticQueue(queueId, items, totalSize) {
		return {
			queueId,
			status: 'active',
			displayStatus: 'active',
			availableActions: [],
			restorable: false,
			infoHelperCode: null,
			quotaScenario: null,
			totalSize,
			uploadedSize: 0,
			storageName: null,
			targetFolderName: null,
			items
		};
	}
	class Enqueue {
		static async execute(picks, context, conflictPolicy = disk_dockedUploader_internal_const_conflictPolicy.ConflictPolicy.Skip) {
			if (picks.length === 0) {
				return [{
					code: 'DISK_DOCKED_EMPTY_BATCH',
					message: ''
				}, null];
			}
			if (context.folderId === null || context.folderId <= 0) {
				return [{
					code: 'DISK_DOCKED_ITEM_INVALID_TARGET',
					message: ''
				}, null];
			}
			if (createRowCount(picks) > BATCH_CEILING) {
				return [{
					code: 'DISK_DOCKED_LIMIT_BATCH',
					message: ''
				}, null];
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const draft = buildDraft(picks, context.folderId, context.storageId);
			const tempQueueId = `temp-${Date.now()}-${main_core.Text.getRandom(6)}`;
			const hasFolder = draft.folders.length > 0;
			const hasFile = picks.some(pick => pick.kind === 'file');
			const selectionType = hasFolder ? hasFile ? 'mixed' : 'folders' : 'files';
			store.upsertQueue(optimisticQueue(tempQueueId, draft.optimisticItems, draft.totalSize));
			const [error, mappedQueue] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.create(draft.createItems, hasFolder ? conflictPolicy : undefined);
			if (error !== null || mappedQueue === null) {
				store.removeQueue(tempQueueId);
				return [error ?? {
					code: 'DISK_DOCKED_UNKNOWN',
					message: ''
				}, null];
			}
			const acceptedItems = mappedQueue.items.filter(item => item.status === 'pending');
			if (acceptedItems.length > 0) {
				disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.remember(mappedQueue.queueId, selectionType);
				if (acceptedItems.some(item => item.type === disk_dockedUploader_internal_model.ItemType.Folder)) {
					disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.completeLive(mappedQueue.queueId);
				}
			}
			store.removeQueue(tempQueueId);
			store.upsertQueue(mappedQueue);
			const serverIdByClientId = new Map();
			mappedQueue.items.forEach(item => {
				store.setItemStorage(item.itemId, item.storageId ?? context.storageId);
				if (item.clientId !== null) {
					serverIdByClientId.set(item.clientId, item.itemId);
					const file = draft.filesByClientId.get(item.clientId);
					if (file) {
						store.setItemFile(item.itemId, file);
					}
				}
			});
			const {
				unbuiltFolderItemIds,
				error: folderTreeError
			} = await this.buildFolderTrees(draft, mappedQueue.queueId, context.folderId, serverIdByClientId, store, conflictPolicy);
			const unbuiltFolders = new Set(unbuiltFolderItemIds);
			const uploadableItems = mappedQueue.items.map(item => store.getItem(item.itemId)).filter(item => item !== undefined && item.type === disk_dockedUploader_internal_model.ItemType.File && item.localFile !== null && item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Queued && !unbuiltFolders.has(item.parentItemId));
			if (folderTreeError !== null && uploadableItems.length === 0) {
				return [folderTreeError, null];
			}
			return [null, {
				queueId: mappedQueue.queueId,
				uploadableItems
			}];
		}
		static async buildFolderTrees(draft, queueId, rootFolderId, serverIdByClientId, store, conflictPolicy) {
			const unbuiltFolderItemIds = [];
			let firstError = null;
			for (const folder of draft.folders) {
				const folderItemId = serverIdByClientId.get(folder.folderClientId);
				if (folderItemId === undefined) {
					continue;
				}
				const error = await buildOneFolderTree({
					queueId,
					rootFolderId,
					folderItemId,
					conflictPolicy
				}, chunkByNodeBudget(folder.relativePaths, NODE_BUDGET), store);
				if (error !== null) {
					firstError = firstError ?? error;
					unbuiltFolderItemIds.push(folderItemId);
				}
			}
			await cancelUnbuiltFolders(unbuiltFolderItemIds, store);
			return {
				unbuiltFolderItemIds,
				error: firstError
			};
		}
	}

	exports.BATCH_CEILING = BATCH_CEILING;
	exports.Enqueue = Enqueue;
	exports.NODE_BUDGET = NODE_BUDGET;
	exports.createRowCount = createRowCount;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=enqueue.bundle.js.map
