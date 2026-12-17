/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, disk_dockedUploader_internal_model, disk_dockedUploader_internal_infrastructure_service_queueService, disk_dockedUploader_internal_feature_analytics, main_core, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_ownership, disk_dockedUploader_internal_lib_tabId, disk_dockedUploader_internal_feature_queueActions) {
	'use strict';

	class Restore {
		static async run(pinia) {
			const storedQueueIds = disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.storedQueueIds();
			const [error, data] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.restore();
			if (error !== null || data === null) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore(pinia);
			disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.forgetMissing(storedQueueIds, data.queues.map(queue => queue.queueId));
			data.queues.forEach(queueDto => {
				store.upsertQueue(disk_dockedUploader_internal_infrastructure_service_queueService.mapDtoToModel(queueDto));
			});
		}
	}

	function hasLiveOwner(item) {
		return item.ownerClientId !== null && item.ownerClientId !== disk_dockedUploader_internal_lib_tabId.getTabId() && item.ownerHeartbeatAgeSeconds !== null && item.ownerHeartbeatAgeSeconds < disk_dockedUploader_internal_const_ownership.OwnershipThresholds.serverOwnerStaleSeconds;
	}
	function isStrandedCommit(item) {
		return item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading && main_core.Type.isStringFilled(item.tempToken) && !item.restoreTempUnchecked && item.localFile === null && !hasLiveOwner(item);
	}
	class CommitRestoredTemp {
		static run(pinia) {
			const stranded = Object.values(disk_dockedUploader_internal_model.useQueueStore(pinia).items).filter(item => isStrandedCommit(item));
			if (stranded.length > 0) {
				void disk_dockedUploader_internal_feature_queueActions.QueueActions.recommitFromTemp(stranded);
			}
		}
	}

	exports.CommitRestoredTemp = CommitRestoredTemp;
	exports.Restore = Restore;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal.Feature, BX, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=restore.bundle.js.map
