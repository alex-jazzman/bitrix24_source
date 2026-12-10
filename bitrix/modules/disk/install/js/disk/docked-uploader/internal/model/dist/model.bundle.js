/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, ui_vue3, ui_vue3_pinia, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_action) {
	'use strict';

	let widgetPinia = null;
	function setWidgetPinia(pinia) {
		widgetPinia = pinia;
	}
	function getWidgetPinia() {
		return widgetPinia;
	}

	const ItemType = Object.freeze({
		File: 'file',
		Folder: 'folder'
	});

	const FINISHED_QUEUE_STATUSES = new Set([disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed, disk_dockedUploader_internal_const_status.QueueDisplayStatus.Dismissed]);
	const COMPOSABLE_QUEUE_STATUSES = new Set([disk_dockedUploader_internal_const_status.QueueDisplayStatus.Pending, disk_dockedUploader_internal_const_status.QueueDisplayStatus.Active]);
	const STATUS_JOURNAL_LIMIT = 5000;
	const COLLAPSED_STORAGE_KEY = 'bx-disk-docked-uploader-collapsed';
	function readSavedCollapsed() {
		try {
			return globalThis.sessionStorage?.getItem(COLLAPSED_STORAGE_KEY) === '1';
		} catch {
			return false;
		}
	}
	function saveCollapsed(collapsed) {
		try {
			globalThis.sessionStorage?.setItem(COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
		} catch {
		}
	}
	function movedInStatusStream(previous, next) {
		return previous === undefined || previous.displayStatus !== next.displayStatus || previous.waitingForTransfer !== next.waitingForTransfer || previous.parentItemId !== next.parentItemId;
	}
	function leafProgress(item) {
		const total = item.size ?? 0;
		if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Success) {
			return {
				uploaded: total,
				total
			};
		}
		if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading) {
			return {
				uploaded: total > 0 ? Math.min(item.bytesSent, total) : item.bytesSent,
				total
			};
		}
		if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled) {
			return {
				uploaded: 0,
				total: 0
			};
		}
		return {
			uploaded: 0,
			total
		};
	}
	function analyzingRow(name, index) {
		return {
			itemId: `analyzing-${index}`,
			parentItemId: null,
			type: ItemType.Folder,
			status: '',
			displayStatus: disk_dockedUploader_internal_const_status.ClientStatus.Analyzing,
			availableActions: [],
			name,
			size: null,
			itemsCount: null,
			readyCount: null,
			readySize: null,
			skippedCount: null,
			targetFolderId: null,
			errorCode: null,
			tempToken: null,
			ownerClientId: null,
			ownerHeartbeatAgeSeconds: null,
			infoHelperCode: null,
			restoreTempUnchecked: false,
			clientId: null,
			storageId: null,
			localFile: null,
			bytesSent: 0,
			waitingForNetwork: false,
			waitingForTransfer: false
		};
	}
	function resolveQueueNames(incoming, previous) {
		if (main_core.Type.isStringFilled(incoming.storageName)) {
			return {
				storageName: incoming.storageName,
				targetFolderName: incoming.targetFolderName ?? null,
				storageImageSrc: incoming.storageImageSrc ?? null,
				storageKind: incoming.storageKind ?? null
			};
		}
		return {
			storageName: previous?.storageName ?? null,
			targetFolderName: previous?.targetFolderName ?? null,
			storageImageSrc: previous?.storageImageSrc ?? null,
			storageKind: previous?.storageKind ?? null
		};
	}
	function collectFileDescendants(childrenByParent, items, rootId) {
		const result = [];
		const stack = [rootId];
		while (stack.length > 0) {
			const parentId = stack.pop();
			const childIds = childrenByParent[parentId] ?? [];
			childIds.forEach(childId => {
				const item = items[childId];
				if (!item) {
					return;
				}
				if (item.type === ItemType.File) {
					result.push(item);
				} else {
					stack.push(item.itemId);
				}
			});
		}
		return result;
	}
	function itemContribution(item) {
		return item.type === ItemType.File ? leafProgress(item) : {
			uploaded: 0,
			total: 0
		};
	}
	const queueStoreDefinition = ui_vue3_pinia.defineStore('diskDockedUploadQueue', {
		state: () => ({
			queues: {},
			items: {},
			childrenByParent: {},
			overall: {
				uploaded: 0,
				total: 0
			},
			queueTotals: {},
			queueIdByItem: {},
			analyzingFolders: [],
			collapsed: readSavedCollapsed(),
			context: {
				storageId: null,
				folderId: null,
				componentId: null
			},
			surface: null,
			session: {
				queueIds: [],
				open: false,
				seq: 0
			},
			bizProcWaitingQueueIds: [],
			bizProcActiveQueueIds: [],
			statusRevision: 0,
			changedItemIds: [],
			changedQueueIds: [],
			statusJournalOverflow: false
		}),
		getters: {
			queueList: state => Object.values(state.queues),
			itemList: state => Object.values(state.items),
			hasQueues: state => Object.keys(state.queues).length > 0,
			isAnalyzing: state => state.analyzingFolders.length > 0,
			analyzingRows: state => {
				return state.analyzingFolders.map((name, index) => analyzingRow(name, index));
			},
			getQueue: state => queueId => state.queues[queueId],
			getItem: state => itemId => state.items[itemId],
			getTopLevelItems: state => queueId => {
				const queue = state.queues[queueId];
				if (!queue) {
					return [];
				}
				return queue.itemIds.map(itemId => state.items[itemId]).filter(item => Boolean(item) && item.parentItemId === null);
			},
			overallProgress: state => state.overall,
			folderProgress: state => folderItemId => {
				const items = state.items;
				const childrenByParent = state.childrenByParent;
				const local = {
					uploaded: 0,
					total: 0
				};
				const stack = [folderItemId];
				while (stack.length > 0) {
					const childIds = childrenByParent[stack.pop()] ?? [];
					childIds.forEach(childId => {
						const item = items[childId];
						if (!item) {
							return;
						}
						if (item.type !== ItemType.File) {
							stack.push(item.itemId);
							return;
						}
						const size = item.size ?? 0;
						const status = item.displayStatus;
						if (status === disk_dockedUploader_internal_const_status.DisplayStatus.Success) {
							local.uploaded += size;
							local.total += size;
						} else if (status === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading) {
							local.uploaded += size > 0 ? Math.min(item.bytesSent, size) : item.bytesSent;
							local.total += size;
						} else if (status !== disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled) {
							local.total += size;
						}
					});
				}
				const folder = items[folderItemId];
				const contractTotal = folder?.size ?? 0;
				return {
					uploaded: Math.max(local.uploaded, folder?.readySize ?? 0),
					total: contractTotal > 0 ? contractTotal : local.total
				};
			},
			queueProgress: state => queueId => {
				const queue = state.queues[queueId];
				if (!queue) {
					return {
						uploaded: 0,
						total: 0
					};
				}
				const local = state.queueTotals[queueId] ?? {
					uploaded: 0,
					total: 0
				};
				return {
					uploaded: Math.max(local.uploaded, queue.uploadedSize),
					total: queue.totalSize > 0 ? queue.totalSize : local.total
				};
			},
			queuesNeedingBizProcParams: state => {
				const result = new Set();
				Object.values(state.queues).forEach(queue => {
					const failed = queue.itemIds.some(itemId => state.items[itemId]?.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams);
					if (failed) {
						result.add(queue.queueId);
					}
				});
				return result;
			},
			sessionQueueIds: state => state.session.queueIds,
			sessionOpen: state => state.session.open,
			sessionSeq: state => state.session.seq,
			queuesWaitingForBizProcParams: state => new Set(state.bizProcWaitingQueueIds),
			queuesWithActiveBizProcParams: state => new Set(state.bizProcActiveQueueIds)
		},
		actions: {
			upsertQueue(mapped) {
				const {
					items,
					...queueFields
				} = mapped;
				const queueId = queueFields.queueId;
				const previous = this.queues[queueId];
				const itemIds = items.map(item => item.itemId);
				this.queues[queueId] = {
					...queueFields,
					...resolveQueueNames(queueFields, previous),
					itemIds
				};
				if (previous === undefined || previous.displayStatus !== queueFields.displayStatus) {
					this.noteQueueStatusChange(queueId);
				}
				this.reindexQueueItems(queueId, previous ? previous.itemIds : [], itemIds);
				items.forEach(item => this.upsertItem(item));
				this.noteSessionQueue(queueId);
			},
			reindexQueueItems(queueId, previousItemIds, itemIds) {
				previousItemIds.forEach(itemId => {
					if (this.queueIdByItem[itemId] === queueId) {
						delete this.queueIdByItem[itemId];
					}
				});
				const total = {
					uploaded: 0,
					total: 0
				};
				itemIds.forEach(itemId => {
					this.queueIdByItem[itemId] = queueId;
					const item = this.items[itemId];
					if (item) {
						const contribution = itemContribution(item);
						total.uploaded += contribution.uploaded;
						total.total += contribution.total;
					}
				});
				this.queueTotals[queueId] = total;
			},
			noteSessionQueue(queueId) {
				if (!this.session.open) {
					this.session = {
						queueIds: [],
						open: true,
						seq: this.session.seq + 1
					};
				}
				if (!this.session.queueIds.includes(queueId)) {
					this.session.queueIds.push(queueId);
				}
				this.refreshSession();
			},
			refreshSession() {
				if (!this.session.open) {
					return;
				}
				const running = this.session.queueIds.some(queueId => {
					const queue = this.queues[queueId];
					return queue !== undefined && !FINISHED_QUEUE_STATUSES.has(queue.displayStatus);
				});
				if (!running) {
					this.session.open = false;
				}
			},
			setBizProcQueueState(waitingQueueIds, activeQueueIds) {
				this.bizProcWaitingQueueIds = [...waitingQueueIds];
				this.bizProcActiveQueueIds = [...activeQueueIds];
			},
			upsertItem(item) {
				const previous = this.items[item.itemId];
				const merged = {
					...item,
					storageId: item.storageId ?? (previous ? previous.storageId : null),
					bytesSent: previous ? previous.bytesSent : item.bytesSent,
					localFile: previous ? previous.localFile : item.localFile,
					waitingForNetwork: previous ? previous.waitingForNetwork : item.waitingForNetwork,
					waitingForTransfer: previous ? previous.waitingForTransfer : item.waitingForTransfer
				};
				this.items[item.itemId] = merged;
				this.syncAggregates(previous, merged);
			},
			applyItem(item) {
				const previous = this.items[item.itemId];
				const merged = {
					...item,
					storageId: item.storageId ?? (previous ? previous.storageId : null),
					bytesSent: previous ? previous.bytesSent : item.bytesSent,
					localFile: previous ? previous.localFile : item.localFile,
					waitingForTransfer: previous ? previous.waitingForTransfer : item.waitingForTransfer
				};
				this.items[item.itemId] = merged;
				this.syncAggregates(previous, merged);
			},
			syncAggregates(previous, next) {
				const before = previous ? itemContribution(previous) : {
					uploaded: 0,
					total: 0
				};
				const after = itemContribution(next);
				this.shiftAggregates(next.itemId, after.uploaded - before.uploaded, after.total - before.total);
				this.relinkParent(previous, next);
				if (movedInStatusStream(previous, next)) {
					this.noteItemStatusChange(next.itemId);
				}
			},
			relinkParent(previous, next) {
				if (previous && previous.parentItemId === next.parentItemId) {
					return;
				}
				if (previous && previous.parentItemId !== null) {
					const oldSiblings = this.childrenByParent[previous.parentItemId];
					if (oldSiblings) {
						this.childrenByParent[previous.parentItemId] = oldSiblings.filter(id => id !== next.itemId);
					}
				}
				if (next.parentItemId !== null) {
					const siblings = this.childrenByParent[next.parentItemId];
					if (siblings) {
						siblings.push(next.itemId);
					} else {
						this.childrenByParent[next.parentItemId] = [next.itemId];
					}
				}
			},
			shiftAggregates(itemId, uploadedDelta, totalDelta) {
				this.overall.uploaded += uploadedDelta;
				this.overall.total += totalDelta;
				const queueId = this.queueIdByItem[itemId];
				const queueTotal = queueId === undefined ? undefined : this.queueTotals[queueId];
				if (queueTotal) {
					queueTotal.uploaded += uploadedDelta;
					queueTotal.total += totalDelta;
				}
			},
			noteItemStatusChange(itemId) {
				this.changedItemIds.push(itemId);
				this.bumpStatusRevision();
			},
			noteQueueStatusChange(queueId) {
				this.changedQueueIds.push(queueId);
				this.bumpStatusRevision();
			},
			bumpStatusRevision() {
				if (this.changedItemIds.length + this.changedQueueIds.length > STATUS_JOURNAL_LIMIT) {
					this.changedItemIds = [];
					this.changedQueueIds = [];
					this.statusJournalOverflow = true;
				}
				this.statusRevision += 1;
			},
			takeStatusChanges() {
				const changes = {
					itemIds: [...this.changedItemIds],
					queueIds: [...this.changedQueueIds],
					overflow: this.statusJournalOverflow
				};
				this.changedItemIds = [];
				this.changedQueueIds = [];
				this.statusJournalOverflow = false;
				return changes;
			},
			applyQueueStatus(queueId, status, displayStatus) {
				const queue = this.queues[queueId];
				if (queue) {
					const displayedBefore = queue.displayStatus;
					queue.status = status;
					if (main_core.Type.isStringFilled(displayStatus)) {
						queue.displayStatus = displayStatus;
					} else if (!COMPOSABLE_QUEUE_STATUSES.has(status)) {
						queue.displayStatus = status;
					}
					if (status === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed) {
						queue.availableActions = [];
					}
					if (queue.displayStatus !== displayedBefore) {
						this.noteQueueStatusChange(queueId);
					}
					this.refreshSession();
				}
			},
			applyQueueActions(queueId, actions) {
				const queue = this.queues[queueId];
				if (queue) {
					queue.availableActions = [...actions];
				}
			},
			applyQueueQuota(queueId, quota) {
				const queue = this.queues[queueId];
				if (!queue || quota.quotaScenario === undefined) {
					return;
				}
				const scenario = main_core.Type.isStringFilled(quota.quotaScenario) ? quota.quotaScenario : null;
				queue.quotaScenario = scenario;
				queue.infoHelperCode = scenario === null ? null : quota.infoHelperCode ?? null;
			},
			applyQueueChange(change) {
				change.folderItems.forEach(item => this.applyItem(item));
				Object.entries(change.queueQuota).forEach(([queueId, quota]) => {
					this.applyQueueQuota(queueId, quota);
				});
				Object.entries(change.queueStatuses ?? {}).forEach(([queueId, queueStatus]) => {
					this.applyQueueStatus(queueId, queueStatus.status, queueStatus.displayStatus);
				});
				Object.entries(change.queueActions).forEach(([queueId, actions]) => {
					this.applyQueueActions(queueId, actions);
				});
			},
			removeQueue(queueId) {
				const queue = this.queues[queueId];
				if (queue) {
					queue.itemIds.forEach(itemId => {
						const item = this.items[itemId];
						if (item) {
							const contribution = itemContribution(item);
							this.shiftAggregates(itemId, -contribution.uploaded, -contribution.total);
						}
						delete this.items[itemId];
						delete this.childrenByParent[itemId];
						delete this.queueIdByItem[itemId];
						this.noteItemStatusChange(itemId);
					});
				}
				delete this.queues[queueId];
				delete this.queueTotals[queueId];
				this.noteQueueStatusChange(queueId);
				this.refreshSession();
			},
			setItemProgress(itemId, bytesSent) {
				const item = this.items[itemId];
				if (item) {
					const before = itemContribution(item);
					item.bytesSent = bytesSent;
					const after = itemContribution(item);
					this.shiftAggregates(itemId, after.uploaded - before.uploaded, after.total - before.total);
				}
			},
			setItemFile(itemId, file) {
				const item = this.items[itemId];
				if (item) {
					item.localFile = file === null ? null : ui_vue3.markRaw(file);
				}
			},
			setItemStorage(itemId, storageId) {
				const item = this.items[itemId];
				if (item) {
					item.storageId = storageId;
				}
			},
			setItemTargetFolder(itemId, targetFolderId) {
				const item = this.items[itemId];
				if (item) {
					item.targetFolderId = targetFolderId;
				}
			},
			setItemWaitingForNetwork(itemId, waiting) {
				const item = this.items[itemId];
				if (item) {
					item.waitingForNetwork = waiting;
				}
			},
			setItemWaitingForTransfer(itemId, waiting) {
				const item = this.items[itemId];
				if (item && item.waitingForTransfer !== waiting) {
					item.waitingForTransfer = waiting;
					this.noteItemStatusChange(itemId);
				}
			},
			setAnalyzingFolders(names) {
				this.analyzingFolders = [...names];
			},
			setCollapsed(collapsed) {
				this.collapsed = collapsed;
				saveCollapsed(collapsed);
			},
			expandForPick() {
				this.collapsed = false;
			},
			setContext(context) {
				this.context = {
					...context
				};
			},
			setSurface(surface) {
				if (this.surface === 'disk') {
					return;
				}
				this.surface = surface;
			}
		}
	});
	const useQueueStore = Object.assign((pinia, hot) => {
		const bound = pinia ? null : getWidgetPinia();
		if (!bound) {
			return queueStoreDefinition(pinia, hot);
		}
		const active = ui_vue3_pinia.getActivePinia();
		try {
			return queueStoreDefinition(bound, hot);
		} finally {
			ui_vue3_pinia.setActivePinia(active);
		}
	}, {
		$id: queueStoreDefinition.$id
	});

	const QueueIssueKind = Object.freeze({
		QuotaTariff: 'quota_tariff',
		QuotaStorage: 'quota_storage',
		Error: 'error',
		BizProcFill: 'bizproc_fill',
		BizProcChange: 'bizproc_change'
	});
	function isQueueStoppedForSpace(queue) {
		if (queue === null) {
			return false;
		}
		return queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.StoppedByQuota || queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.RequiresAction && main_core.Type.isStringFilled(queue.quotaScenario);
	}
	function queueStatusIssueKind(queue) {
		if (queue === null) {
			return null;
		}
		if (queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.StoppedByQuota) {
			return QueueIssueKind.QuotaTariff;
		}
		if (queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.RequiresAction && main_core.Type.isStringFilled(queue.quotaScenario)) {
			return QueueIssueKind.QuotaStorage;
		}
		if (queue.availableActions.includes(disk_dockedUploader_internal_const_action.QueueAction.RetryFailed)) {
			return QueueIssueKind.Error;
		}
		return null;
	}
	function hasQueueProblem(queue) {
		return queueStatusIssueKind(queue) !== null;
	}
	function needsBizProcParams(queueId, needing, waiting) {
		return needing.has(queueId) || waiting.has(queueId);
	}
	function collectQueueIssues(queues, bizProc) {
		const issues = [];
		queues.forEach((queue, position) => {
			const statusKind = queueStatusIssueKind(queue);
			if (statusKind !== null) {
				issues.push({
					key: `${queue.queueId}:${statusKind}`,
					kind: statusKind,
					queue,
					position
				});
			}
			const bizProcKind = resolveBizProcIssueKind(queue.queueId, bizProc);
			if (bizProcKind !== null) {
				issues.push({
					key: `${queue.queueId}:${bizProcKind}`,
					kind: bizProcKind,
					queue,
					position
				});
			}
		});
		return issues;
	}
	function resolveBizProcIssueKind(queueId, bizProc) {
		if (needsBizProcParams(queueId, bizProc.needing, bizProc.waiting)) {
			return QueueIssueKind.BizProcFill;
		}
		return bizProc.active.has(queueId) ? QueueIssueKind.BizProcChange : null;
	}

	function queueCaption(queue, fallbackLabel) {
		if (queue === null || !main_core.Type.isStringFilled(queue.storageName)) {
			return fallbackLabel;
		}
		if (!main_core.Type.isStringFilled(queue.targetFolderName)) {
			return queue.storageName;
		}
		return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_TARGET', {
			'#STORAGE#': queue.storageName,
			'#FOLDER#': queue.targetFolderName
		}) ?? queue.storageName;
	}
	function queuePositionLabel(position) {
		return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_LABEL', {
			'#NUMBER#': String(position + 1)
		}) ?? '';
	}
	function queueCaptionAt(queues, position) {
		const caption = queueCaption(queues[position] ?? null, queuePositionLabel(position));
		let number = 1;
		for (let index = 0; index < position; index++) {
			if (queueCaption(queues[index], queuePositionLabel(index)) === caption) {
				number++;
			}
		}
		if (number === 1) {
			return caption;
		}
		return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_CAPTION_REPEAT', {
			'#CAPTION#': caption,
			'#NUMBER#': String(number)
		}) ?? caption;
	}

	exports.ItemType = ItemType;
	exports.QueueIssueKind = QueueIssueKind;
	exports.collectFileDescendants = collectFileDescendants;
	exports.collectQueueIssues = collectQueueIssues;
	exports.hasQueueProblem = hasQueueProblem;
	exports.isQueueStoppedForSpace = isQueueStoppedForSpace;
	exports.needsBizProcParams = needsBizProcParams;
	exports.queueCaption = queueCaption;
	exports.queueCaptionAt = queueCaptionAt;
	exports.queuePositionLabel = queuePositionLabel;
	exports.queueStatusIssueKind = queueStatusIssueKind;
	exports.setWidgetPinia = setWidgetPinia;
	exports.useQueueStore = useQueueStore;

})(this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {}, BX, BX.Vue3, BX.Vue3.Pinia, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const);
//# sourceMappingURL=model.bundle.js.map
