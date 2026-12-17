/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_model, disk_dockedUploader_internal_infrastructure_service_queueService, disk_dockedUploader_internal_feature_gridRefresh, disk_dockedUploader_internal_feature_mountSingleton, disk_dockedUploader_internal_feature_analytics) {
	'use strict';

	class ApplyFromPull {
		static apply(payload) {
			if (!disk_dockedUploader_internal_feature_mountSingleton.MountSingleton.isMounted()) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			if (payload.queueStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Dismissed) {
				disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.forget(payload.queueId);
				store.removeQueue(payload.queueId);
				return;
			}
			const changed = Array.isArray(payload.changedItems) ? payload.changedItems : [];
			changed.forEach(dto => {
				const existing = store.getItem(dto.itemId);
				if (existing === undefined) {
					return;
				}
				const before = existing.displayStatus;
				store.applyItem(disk_dockedUploader_internal_infrastructure_service_queueService.mapItemDtoToModel(dto));
				if (dto.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Success && before !== disk_dockedUploader_internal_const_status.DisplayStatus.Success) {
					const committed = store.getItem(dto.itemId);
					if (committed !== undefined) {
						disk_dockedUploader_internal_feature_gridRefresh.GridRefresh.onCommitted(committed);
					}
				}
			});
			if (main_core.Type.isPlainObject(payload.queueQuota)) {
				store.applyQueueQuota(payload.queueId, payload.queueQuota);
			}
			if (main_core.Type.isStringFilled(payload.queueStatus)) {
				store.applyQueueStatus(payload.queueId, payload.queueStatus, payload.queueDisplayStatus);
			}
			if (Array.isArray(payload.queueActions)) {
				store.applyQueueActions(payload.queueId, payload.queueActions);
			}
		}
	}

	exports.ApplyFromPull = ApplyFromPull;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=apply-from-pull.bundle.js.map
