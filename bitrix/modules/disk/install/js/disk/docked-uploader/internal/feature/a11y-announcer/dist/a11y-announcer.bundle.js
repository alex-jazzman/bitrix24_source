/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_vue3, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_model) {
	'use strict';

	const ITEM_ANNOUNCEMENTS = {
		[disk_dockedUploader_internal_const_status.DisplayStatus.Uploading]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_UPLOADING',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Success]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_SUCCESS',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_CANCELLED',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.InterruptedNeedsFile]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_INTERRUPTED',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.DuplicateConflict]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_DUPLICATE',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Error]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorConnection]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR_CONNECTION',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaCloud]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaBox]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorPermission]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorSize]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorEmpty]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorFormat]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBlocked]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorRestriction]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Blocked]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR',
			assertive: true
		}
	};
	const FOLDER_ANNOUNCEMENTS = {
		[disk_dockedUploader_internal_const_status.DisplayStatus.Uploading]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_UPLOADING',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Success]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_SUCCESS',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_CANCELLED',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.InterruptedNeedsFile]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_INTERRUPTED',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.DuplicateConflict]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_DUPLICATE',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Error]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorConnection]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR_CONNECTION',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaCloud]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaBox]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorPermission]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorSize]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorEmpty]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorFormat]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBlocked]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorRestriction]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.DisplayStatus.Blocked]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR',
			assertive: true
		}
	};
	function effectiveStatus(item) {
		return item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading && item.waitingForTransfer ? disk_dockedUploader_internal_const_status.DisplayStatus.Queued : item.displayStatus;
	}
	function isNested(item) {
		return item.parentItemId !== null;
	}
	const QUEUE_ANNOUNCEMENTS = {
		[disk_dockedUploader_internal_const_status.QueueDisplayStatus.Pending]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_PENDING',
			assertive: false
		},
		[disk_dockedUploader_internal_const_status.QueueDisplayStatus.StoppedByQuota]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_QUOTA',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.QueueDisplayStatus.RequiresAction]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_REQUIRES_ACTION',
			assertive: true
		},
		[disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed]: {
			key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_COMPLETED',
			assertive: false
		}
	};
	const QUEUE_STORAGE_STOP = {
		key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_QUOTA_STORAGE',
		assertive: true
	};
	function queuePresentation(queue) {
		if (queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.RequiresAction && main_core.Type.isStringFilled(queue.quotaScenario)) {
			return QUEUE_STORAGE_STOP;
		}
		return QUEUE_ANNOUNCEMENTS[queue.displayStatus];
	}
	class A11yAnnouncerManager {
		#started = false;
		#itemStatuses = new Map();
		#queueStatuses = new Map();
		#listeners = new Set();
		start() {
			if (this.#started) {
				return;
			}
			this.#started = true;
			const store = disk_dockedUploader_internal_model.useQueueStore();
			this.#reconcile(store.itemList, store.queueList);
			store.takeStatusChanges();
			ui_vue3.watch(() => store.statusRevision, () => this.#onChange(), {
				flush: 'sync'
			});
		}
		subscribe(listener) {
			this.#listeners.add(listener);
		}
		unsubscribe(listener) {
			this.#listeners.delete(listener);
		}
		announce(text, assertive = false) {
			if (text !== '') {
				this.#emit({
					text,
					assertive
				});
			}
		}
		#onChange() {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const changes = store.takeStatusChanges();
			if (changes.overflow) {
				this.#reconcile(store.itemList, store.queueList);
				return;
			}
			changes.itemIds.forEach(itemId => this.#trackItem(itemId));
			changes.queueIds.forEach(queueId => this.#trackQueue(queueId));
		}
		#trackItem(itemId) {
			const item = disk_dockedUploader_internal_model.useQueueStore().getItem(itemId);
			if (item === undefined || isNested(item)) {
				this.#itemStatuses.delete(itemId);
				return;
			}
			const status = effectiveStatus(item);
			const previous = this.#itemStatuses.get(itemId);
			if (previous !== undefined && previous !== status) {
				this.#announceItem(item, status);
			}
			this.#itemStatuses.set(itemId, status);
		}
		#trackQueue(queueId) {
			const queue = disk_dockedUploader_internal_model.useQueueStore().getQueue(queueId);
			if (queue === undefined) {
				this.#queueStatuses.delete(queueId);
				return;
			}
			const previous = this.#queueStatuses.get(queueId);
			if (previous !== undefined && previous !== queue.displayStatus) {
				this.#announceQueue(queue);
			}
			this.#queueStatuses.set(queueId, queue.displayStatus);
		}
		#reconcile(items, queues) {
			const nextItems = new Map();
			items.forEach(item => {
				if (isNested(item)) {
					return;
				}
				const status = effectiveStatus(item);
				const previous = this.#itemStatuses.get(item.itemId);
				if (previous !== undefined && previous !== status) {
					this.#announceItem(item, status);
				}
				nextItems.set(item.itemId, status);
			});
			this.#itemStatuses = nextItems;
			const nextQueues = new Map();
			queues.forEach(queue => {
				const previous = this.#queueStatuses.get(queue.queueId);
				if (previous !== undefined && previous !== queue.displayStatus) {
					this.#announceQueue(queue);
				}
				nextQueues.set(queue.queueId, queue.displayStatus);
			});
			this.#queueStatuses = nextQueues;
		}
		#announceItem(item, status) {
			const presentation = item.type === disk_dockedUploader_internal_model.ItemType.Folder ? FOLDER_ANNOUNCEMENTS[status] : ITEM_ANNOUNCEMENTS[status];
			if (presentation === undefined) {
				return;
			}
			const text = main_core.Loc.getMessage(presentation.key, {
				'#NAME#': item.name
			}) ?? '';
			this.#emit({
				text,
				assertive: presentation.assertive
			});
		}
		#announceQueue(queue) {
			const presentation = queuePresentation(queue);
			if (presentation === undefined) {
				return;
			}
			const text = main_core.Loc.getMessage(presentation.key) ?? '';
			this.#emit({
				text,
				assertive: presentation.assertive
			});
		}
		#emit(announcement) {
			if (announcement.text === '') {
				return;
			}
			this.#listeners.forEach(listener => listener(announcement));
		}
	}
	const A11yAnnouncer = new A11yAnnouncerManager();

	exports.A11yAnnouncer = A11yAnnouncer;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Vue3, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal);
//# sourceMappingURL=a11y-announcer.bundle.js.map
