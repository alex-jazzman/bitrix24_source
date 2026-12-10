/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_ownership, disk_dockedUploader_internal_lib_tabId, disk_dockedUploader_internal_lib_chunk, disk_dockedUploader_internal_lib_broadcast, disk_dockedUploader_internal_model, disk_dockedUploader_internal_infrastructure_service_queueService) {
	'use strict';

	const APPLIED_DISPLAY = {
		uploading: disk_dockedUploader_internal_const_status.DisplayStatus.Uploading,
		pending: disk_dockedUploader_internal_const_status.DisplayStatus.Queued
	};
	class OwnershipManager {
		#started = false;
		#broadcast = null;
		#ownedItemIds = new Set();
		#lastServerBeatAt = new Map();
		#peerLastSeen = new Map();
		#tempTokenByItemId = new Map();
		#heartbeatTimer = null;
		#unloadDone = false;
		start(broadcast) {
			if (this.#started) {
				return;
			}
			this.#started = true;
			this.#broadcast = broadcast ?? disk_dockedUploader_internal_lib_broadcast.getSharedBroadcast();
			this.#broadcast.subscribe(this.#onBroadcastMessage);
			this.#heartbeatTimer = setInterval(() => {
				void this.#tick();
			}, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.heartbeatInterval);
			window.addEventListener('pagehide', this.#onUnload);
			window.addEventListener('pageshow', this.#onRestore);
		}
		async acquire(item, staleTabId = null) {
			const params = {
				itemId: item.itemId,
				ownerClientId: disk_dockedUploader_internal_lib_tabId.getTabId()
			};
			if (main_core.Type.isStringFilled(staleTabId)) {
				params.knownStaleClientId = staleTabId;
			}
			return this.#capture(params);
		}
		async acquireForTransfer(item) {
			const [owned] = await this.acquireForTransferBatch([item]);
			return owned ?? null;
		}
		async acquireForTransferBatch(items, markedCount = items.length) {
			const rows = items.map((item, index) => this.#transferRow(item, index < markedCount));
			const outcomes = [];
			for (const chunk of disk_dockedUploader_internal_lib_chunk.chunkList(rows, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverBatchSize)) {
				const captured = await this.#captureBatch(chunk);
				captured.forEach(owned => outcomes.push(owned));
			}
			return outcomes;
		}
		prepareTransferMarks(items) {
			const rows = items.map(item => this.#transferRow(item, true));
			return {
				rows,
				apply: results => {
					return rows.map((params, index) => this.#judgeRow(params, results[index]));
				}
			};
		}
		#transferRow(item, marked) {
			const row = this.#acquireRow(item);
			if (marked) {
				row.status = 'uploading';
			} else if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.InterruptedNeedsFile) {
				row.status = 'pending';
			}
			return row;
		}
		#acquireRow(item) {
			return {
				itemId: item.itemId,
				ownerClientId: disk_dockedUploader_internal_lib_tabId.getTabId()
			};
		}
		async #capture(params) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItem(params);
			if (error !== null || result === null) {
				return null;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			store.applyItem(result.item);
			store.applyQueueChange(result.change);
			if (result.item.ownerClientId !== disk_dockedUploader_internal_lib_tabId.getTabId()) {
				return null;
			}
			this.#ownedItemIds.add(params.itemId);
			this.#lastServerBeatAt.set(params.itemId, performance.now());
			return result.item;
		}
		async #captureBatch(paramsRows) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItems(paramsRows);
			if (error !== null || result === null) {
				return paramsRows.map(() => null);
			}
			const outcomes = paramsRows.map((params, index) => this.#judgeRow(params, result.results[index]));
			disk_dockedUploader_internal_model.useQueueStore().applyQueueChange(result.change);
			return outcomes;
		}
		#judgeRow(params, row) {
			if (row === undefined || row.error !== null || row.item === null) {
				return null;
			}
			disk_dockedUploader_internal_model.useQueueStore().applyItem(row.item);
			if (row.item.ownerClientId !== disk_dockedUploader_internal_lib_tabId.getTabId()) {
				return null;
			}
			this.#ownedItemIds.add(params.itemId);
			this.#lastServerBeatAt.set(params.itemId, performance.now());
			const applied = params.status === undefined ? null : APPLIED_DISPLAY[params.status] ?? null;
			if (applied !== null && row.item.displayStatus !== applied) {
				this.untrack(params.itemId);
				return null;
			}
			return row.item;
		}
		#releaseRow(itemId, myTabId) {
			const row = {
				itemId,
				ownerClientId: myTabId,
				ownerAction: 'release'
			};
			const tempToken = this.#tempTokenByItemId.get(itemId);
			if (main_core.Type.isStringFilled(tempToken)) {
				row.tempToken = tempToken;
			}
			return row;
		}
		async release(item) {
			const params = this.#releaseRow(item.itemId, disk_dockedUploader_internal_lib_tabId.getTabId());
			this.untrack(item.itemId);
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItem(params);
			if (error === null && result !== null) {
				const store = disk_dockedUploader_internal_model.useQueueStore();
				store.applyItem(result.item);
				store.applyQueueChange(result.change);
			}
		}
		async handBack(items) {
			const owned = await this.#captureWave(items.map(item => this.#acquireRow(item)));
			await this.#releaseBatch(owned);
		}
		async #captureWave(rows) {
			const owned = [];
			for (const chunk of disk_dockedUploader_internal_lib_chunk.chunkList(rows, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverBatchSize)) {
				const captured = await this.#captureBatch(chunk);
				captured.forEach(item => {
					if (item !== null) {
						owned.push(item);
					}
				});
			}
			return owned;
		}
		async #releaseBatch(items) {
			const myTabId = disk_dockedUploader_internal_lib_tabId.getTabId();
			const rows = items.map(item => this.#releaseRow(item.itemId, myTabId));
			items.forEach(item => this.untrack(item.itemId));
			for (const chunk of disk_dockedUploader_internal_lib_chunk.chunkList(rows, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverBatchSize)) {
				const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItems(chunk);
				if (error !== null || result === null) {
					continue;
				}
				const store = disk_dockedUploader_internal_model.useQueueStore();
				result.results.forEach(row => {
					if (row.error === null && row.item !== null) {
						store.applyItem(row.item);
					}
				});
				store.applyQueueChange(result.change);
			}
		}
		noteTempToken(itemId, tempToken) {
			if (main_core.Type.isStringFilled(tempToken)) {
				this.#tempTokenByItemId.set(itemId, tempToken);
			}
		}
		untrack(itemId) {
			this.#ownedItemIds.delete(itemId);
			this.#lastServerBeatAt.delete(itemId);
			this.#tempTokenByItemId.delete(itemId);
		}
		async evaluatePeers() {
			const myTabId = disk_dockedUploader_internal_lib_tabId.getTabId();
			const now = performance.now();
			const candidates = disk_dockedUploader_internal_model.useQueueStore().itemList.filter(item => {
				const owner = item.ownerClientId;
				if (owner === null || owner === myTabId || !this.#isHeldByTransport(item)) {
					return false;
				}
				const lastSeen = this.#peerLastSeen.get(owner);
				return lastSeen !== undefined && now - lastSeen > disk_dockedUploader_internal_const_ownership.OwnershipThresholds.ownerDeadThreshold;
			});
			const owned = await this.#captureWave(candidates.map(item => this.#takeoverRow(item, myTabId)));
			await this.#releaseBatch(owned);
		}
		#takeoverRow(item, myTabId) {
			const row = {
				itemId: item.itemId,
				ownerClientId: myTabId
			};
			if (item.ownerClientId !== null) {
				row.knownStaleClientId = item.ownerClientId;
			}
			return row;
		}
		async #reclaimAnnounced(tabId, itemIds) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const orphaned = itemIds.map(itemId => main_core.Type.isStringFilled(itemId) ? store.getItem(itemId) : undefined).filter(item => item !== undefined && item.ownerClientId === tabId && this.#isHeldByTransport(item));
			if (orphaned.length === 0) {
				return;
			}
			const myTabId = disk_dockedUploader_internal_lib_tabId.getTabId();
			const owned = await this.#captureWave(orphaned.map(item => this.#takeoverRow(item, myTabId)));
			await this.#releaseBatch(owned);
		}
		releaseOwnedOnUnload() {
			if (this.#unloadDone) {
				return;
			}
			this.#unloadDone = true;
			const myTabId = disk_dockedUploader_internal_lib_tabId.getTabId();
			const owned = [...this.#ownedItemIds];
			this.#broadcast?.post({
				type: 'release',
				tabId: myTabId,
				items: owned
			});
			for (const chunk of disk_dockedUploader_internal_lib_chunk.chunkList(owned, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverBatchSize)) {
				const rows = chunk.map(itemId => this.#releaseRow(itemId, myTabId));
				if (disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.releaseItemsOnUnload(rows, myTabId)) {
					continue;
				}
				void disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItems(rows);
			}
		}
		async #tick() {
			const myTabId = disk_dockedUploader_internal_lib_tabId.getTabId();
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const now = performance.now();
			const dueItemIds = [];
			this.#ownedItemIds.forEach(itemId => {
				const item = store.getItem(itemId);
				if (item === undefined || !this.#isHeldByThisTab(item, myTabId)) {
					this.#ownedItemIds.delete(itemId);
					this.#lastServerBeatAt.delete(itemId);
					return;
				}
				const lastBeat = this.#lastServerBeatAt.get(itemId) ?? 0;
				if (now - lastBeat < disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverKeepaliveInterval) {
					return;
				}
				this.#lastServerBeatAt.set(itemId, now);
				dueItemIds.push(itemId);
			});
			if (dueItemIds.length > 0) {
				void this.#sendKeepalive(dueItemIds, myTabId);
			}
			this.#broadcast?.post({
				type: 'heartbeat',
				tabId: myTabId,
				at: Date.now()
			});
			await this.evaluatePeers();
		}
		#isHeldByThisTab(item, myTabId) {
			if (item.ownerClientId !== myTabId) {
				return false;
			}
			return this.#isHeldByTransport(item);
		}
		#isHeldByTransport(item) {
			return item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading || item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Queued;
		}
		async #sendKeepalive(itemIds, myTabId) {
			for (const chunk of disk_dockedUploader_internal_lib_chunk.chunkList(itemIds, disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverBatchSize)) {
				const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.updateItems(chunk.map(itemId => ({
					itemId,
					ownerClientId: myTabId
				})));
				if (error !== null || result === null) {
					continue;
				}
				const store = disk_dockedUploader_internal_model.useQueueStore();
				result.results.forEach(row => {
					if (row.error !== null || row.item === null) {
						this.untrack(row.itemId);
						return;
					}
					store.applyItem(row.item);
					if (row.item.ownerClientId !== myTabId) {
						this.untrack(row.itemId);
					}
				});
				store.applyQueueChange(result.change);
			}
		}
		#onBroadcastMessage = message => {
			if (!main_core.Type.isPlainObject(message) || !main_core.Type.isStringFilled(message.tabId)) {
				return;
			}
			if (message.tabId === disk_dockedUploader_internal_lib_tabId.getTabId()) {
				return;
			}
			if (message.type === 'heartbeat') {
				this.#peerLastSeen.set(message.tabId, performance.now());
				return;
			}
			if (message.type === 'release') {
				this.#peerLastSeen.delete(message.tabId);
				if (main_core.Type.isArray(message.items)) {
					void this.#reclaimAnnounced(message.tabId, message.items);
				}
			}
		};
		#onUnload = () => {
			this.releaseOwnedOnUnload();
		};
		#onRestore = event => {
			if (!event.persisted) {
				return;
			}
			this.#unloadDone = false;
			this.#ownedItemIds.clear();
			this.#lastServerBeatAt.clear();
			this.#peerLastSeen.clear();
			this.#tempTokenByItemId.clear();
		};
	}
	const Ownership = new OwnershipManager();

	exports.Ownership = Ownership;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Infrastructure.Service);
//# sourceMappingURL=ownership.bundle.js.map
