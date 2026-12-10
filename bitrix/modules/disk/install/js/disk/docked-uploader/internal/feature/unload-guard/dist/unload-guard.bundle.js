/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_model) {
	'use strict';

	const ACTIVE_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Queued, disk_dockedUploader_internal_const_status.DisplayStatus.Uploading]);
	class UnloadGuardManager {
		#started = false;
		start() {
			if (this.#started) {
				return;
			}
			this.#started = true;
			window.addEventListener('beforeunload', this.#onBeforeUnload);
		}
		#hasActiveWork() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			if (store.isAnalyzing) {
				return true;
			}
			return store.itemList.some(item => item.localFile !== null && ACTIVE_STATUSES.has(item.displayStatus));
		}
		#onBeforeUnload = event => {
			if (!this.#hasActiveWork()) {
				return;
			}
			event.preventDefault();
			event.returnValue = true;
		};
	}
	const UnloadGuard = new UnloadGuardManager();

	exports.UnloadGuard = UnloadGuard;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal);
//# sourceMappingURL=unload-guard.bundle.js.map
