/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_model, disk_dockedUploader_internal_feature_mountSingleton) {
	'use strict';

	const SERIES_QUIET_DELAY = 7000;
	const FORCED_FLUSH_INTERVAL = 25000;
	class GridRefreshManager {
		#pendingFolders = new Set();
		#quietTimerId = null;
		#forcedTimerId = null;
		onCommitted(item) {
			if (item.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.Success) {
				return;
			}
			const queuedTarget = this.#queueFolder(item.targetFolderId);
			const queuedAncestors = this.#queueAncestorFolders(item);
			if (queuedTarget || queuedAncestors) {
				this.#scheduleFlush();
			}
		}
		onFoldersCreated(rootFolderId) {
			if (this.#queueFolder(rootFolderId)) {
				this.#doFlush();
			}
		}
		#queueFolder(folderId) {
			if (folderId === null || folderId <= 0) {
				return false;
			}
			this.#pendingFolders.add(folderId);
			return true;
		}
		#queueAncestorFolders(item) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const visited = new Set();
			let queued = false;
			let parentItemId = item.parentItemId;
			while (parentItemId !== null && !visited.has(parentItemId)) {
				visited.add(parentItemId);
				const parent = store.getItem(parentItemId);
				if (parent === undefined) {
					return queued;
				}
				queued = this.#queueFolder(parent.targetFolderId) || queued;
				parentItemId = parent.parentItemId;
			}
			return queued;
		}
		#scheduleFlush() {
			if (this.#quietTimerId === null) {
				this.#doFlush();
				this.#forcedTimerId = setTimeout(() => this.#flushForced(), FORCED_FLUSH_INTERVAL);
			} else {
				clearTimeout(this.#quietTimerId);
			}
			this.#quietTimerId = setTimeout(() => this.#flushQuiet(), SERIES_QUIET_DELAY);
		}
		#flushQuiet() {
			this.#quietTimerId = null;
			if (this.#forcedTimerId !== null) {
				clearTimeout(this.#forcedTimerId);
				this.#forcedTimerId = null;
			}
			this.#doFlush();
		}
		#flushForced() {
			this.#forcedTimerId = setTimeout(() => this.#flushForced(), FORCED_FLUSH_INTERVAL);
			this.#doFlush();
		}
		#doFlush() {
			const folders = [...this.#pendingFolders];
			this.#pendingFolders.clear();
			folders.forEach(folderId => {
				disk_dockedUploader_internal_feature_mountSingleton.MountSingleton.getInstancesShowingFolder(folderId).forEach(instance => this.#reload(instance));
			});
		}
		#reload(instance) {
			const grid = instance.commonGrid;
			if (main_core.Type.isObjectLike(grid) && main_core.Type.isFunction(grid.reload)) {
				grid.reload();
			}
		}
	}
	const GridRefresh = new GridRefreshManager();

	exports.GridRefresh = GridRefresh;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=grid-refresh.bundle.js.map
