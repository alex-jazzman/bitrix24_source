/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_notification, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_transport, disk_dockedUploader_internal_infrastructure_service_queueService, disk_dockedUploader_internal_model, disk_dockedUploader_internal_feature_uploadTransport, disk_dockedUploader_internal_feature_pickFiles, disk_dockedUploader_internal_feature_fileHandleResume, disk_dockedUploader_internal_feature_ownership, disk_dockedUploader_internal_feature_bizprocGate, disk_dockedUploader_internal_feature_bizprocParams, disk_dockedUploader_internal_feature_a11yAnnouncer, disk_dockedUploader_internal_feature_mountSingleton, disk_dockedUploader_internal_feature_analytics) {
	'use strict';

	const TERMINAL_ITEM_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Success, disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]);
	class QueueActionsManager {
		#autoHideTimers = new Map();
		#byteLessCommitFailed = new Set();
		async cancelItem(itemId) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const item = store.getItem(itemId);
			if (item !== undefined && item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.DuplicateConflict) {
				await this.resolveConflict(itemId, 'cancel');
				return;
			}
			const fileIds = disk_dockedUploader_internal_model.collectFileDescendants(store.childrenByParent, store.items, itemId).map(file => file.itemId);
			disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.abortItems([itemId, ...fileIds]);
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.cancel({
				itemId
			});
			if (error !== null || result === null) {
				this.#reportRefused('DISK_DOCKED_UPLOADER_CANCEL_FAILED');
				return;
			}
			void disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.forget(itemId);
			store.upsertQueue(result.queue);
		}
		async cancelQueue(queueId) {
			const cancelled = await this.#cancelQueue(queueId);
			if (!cancelled) {
				this.#reportRefused('DISK_DOCKED_UPLOADER_CANCEL_FAILED');
			}
		}
		async retryItem(itemId) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.retry({
				itemId
			});
			this.#applyRetried(error, result);
		}
		async retryItems(itemIds) {
			if (itemIds.length === 0) {
				return;
			}
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.retry({
				itemIds
			});
			this.#applyRetried(error, result);
		}
		startWaiting(itemIds) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const items = itemIds.map(itemId => store.getItem(itemId)).filter(item => item !== undefined);
			if (items.length > 0) {
				this.#carryOn(items);
			}
		}
		async retryAllFailed(queueId) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.retry({
				scope: 'failed',
				queueId
			});
			this.#applyRetried(error, result);
		}
		async resume(queueId) {
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.resume({
				queueId
			});
			if (error !== null || result === null) {
				return;
			}
			disk_dockedUploader_internal_model.useQueueStore().upsertQueue(result.queue);
			this.#carryOn(result.queue.items);
		}
		async resolveConflict(itemId, action, openBizProcDrawer) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			let bizProcParameters;
			if (action === 'replace' && openBizProcDrawer !== undefined) {
				const item = store.getItem(itemId);
				const storageId = item?.storageId ?? store.context.storageId;
				const outcome = await disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.ensureCollected(storageId, 'edit', openBizProcDrawer, item === undefined ? undefined : disk_dockedUploader_internal_feature_bizprocGate.bizProcTargetForItem(item));
				if (outcome === 'cancelled') {
					return;
				}
				const collected = storageId === null ? null : disk_dockedUploader_internal_feature_bizprocParams.BizProcParams.getCollected(storageId, 'edit');
				if (collected !== null) {
					bizProcParameters = collected;
				}
			}
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.resolveConflict(itemId, action, bizProcParameters);
			if (error === null && result !== null) {
				const queueId = store.queueIdByItem[itemId];
				if (action === 'replace' && queueId !== undefined && result.item.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.DuplicateConflict && result.item.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled) {
					disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.confirmReplacement(queueId);
				}
				store.applyItem(result.item);
				store.applyQueueChange(result.change);
			}
		}
		async dismiss(requestConfirm) {
			const pendingCount = this.#pendingCount();
			if (pendingCount > 0) {
				const proceed = await requestConfirm(pendingCount);
				if (!proceed) {
					return;
				}
			}
			disk_dockedUploader_internal_feature_pickFiles.PickFiles.cancelPending();
			disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.abortAll();
			this.#announceClose();
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.dismiss();
			if (error !== null || result === null || !result.ok) {
				this.#reportRefused('DISK_DOCKED_UPLOADER_DISMISS_FAILED');
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const queueIds = store.queueList.map(queue => queue.queueId);
			this.#moveFocusOffWidget();
			queueIds.forEach(queueId => {
				this.#clearAutoHide(queueId);
				disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.forget(queueId);
				store.removeQueue(queueId);
			});
		}
		scheduleAutoHide(queueId) {
			if (this.#autoHideTimers.has(queueId)) {
				return;
			}
			const timer = setTimeout(() => {
				this.#autoHideTimers.delete(queueId);
				const store = disk_dockedUploader_internal_model.useQueueStore();
				const queue = store.getQueue(queueId);
				if (queue !== undefined && queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed) {
					disk_dockedUploader_internal_feature_analytics.StartUploadAnalytics.forget(queueId);
					store.removeQueue(queueId);
				}
			}, disk_dockedUploader_internal_const_transport.Thresholds.autoHideCompletedMs);
			this.#autoHideTimers.set(queueId, timer);
		}
		async #cancelQueue(queueId) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.abortItems(store.getQueue(queueId)?.itemIds ?? []);
			const [error, result] = await disk_dockedUploader_internal_infrastructure_service_queueService.QueueService.cancel({
				queueId
			});
			if (error !== null || result === null) {
				return false;
			}
			store.upsertQueue(result.queue);
			return true;
		}
		#pendingCount() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			return store.queueList.reduce((count, queue) => {
				return count + store.getTopLevelItems(queue.queueId).filter(item => !TERMINAL_ITEM_STATUSES.has(item.displayStatus)).length;
			}, 0) + store.analyzingFolders.length;
		}
		#announceClose() {
			disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_DISMISSED') ?? '', true);
		}
		#reportRefused(messageId) {
			const text = main_core.Loc.getMessage(messageId) ?? '';
			ui_notification.Center.notify({
				content: text
			});
			disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(text, true);
		}
		#moveFocusOffWidget() {
			const container = disk_dockedUploader_internal_feature_mountSingleton.MountSingleton.getContainer();
			if (container === null || !container.contains(document.activeElement)) {
				return;
			}
			main_core.Dom.attr(container, 'tabindex', '-1');
			container.focus({
				preventScroll: true
			});
		}
		#applyRetried(error, result) {
			if (error !== null || result === null) {
				return;
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			store.applyQueueChange(result.change);
			result.items.forEach(item => store.applyItem(item));
			this.#carryOn(result.items);
		}
		#carryOn(items) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const uploadable = [];
			const recommittable = [];
			const reselectable = [];
			items.forEach(item => {
				const fresh = store.getItem(item.itemId);
				if (fresh === undefined || fresh.displayStatus !== disk_dockedUploader_internal_const_status.DisplayStatus.Queued) {
					return;
				}
				if (main_core.Type.isStringFilled(fresh.tempToken) && !this.#byteLessCommitFailed.has(fresh.itemId)) {
					recommittable.push(fresh);
					return;
				}
				if (fresh.localFile === null) {
					reselectable.push(fresh);
					return;
				}
				uploadable.push(fresh);
			});
			if (uploadable.length > 0) {
				disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.upload(uploadable);
			}
			if (recommittable.length > 0) {
				void this.recommitFromTemp(recommittable);
			}
			if (reselectable.length > 0) {
				void disk_dockedUploader_internal_feature_ownership.Ownership.handBack(reselectable);
			}
		}
		async recommitFromTemp(items) {
			const refused = await disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.commitFromTemp(items);
			refused.forEach(itemId => {
				this.#byteLessCommitFailed.add(itemId);
				void this.retryItem(itemId);
			});
		}
		#clearAutoHide(queueId) {
			const timer = this.#autoHideTimers.get(queueId);
			if (timer !== undefined) {
				clearTimeout(timer);
				this.#autoHideTimers.delete(queueId);
			}
		}
	}
	const QueueActions = new QueueActionsManager();

	exports.QueueActions = QueueActions;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.UI.Notification, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Infrastructure.Service, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=queue-actions.bundle.js.map
