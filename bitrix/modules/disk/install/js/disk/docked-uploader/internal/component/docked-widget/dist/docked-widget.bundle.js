/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, disk_dockedUploader_internal_model, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_const_action, disk_dockedUploader_internal_component_collapsedBar, disk_dockedUploader_internal_component_dockedHeader, disk_dockedUploader_internal_component_overallProgress, disk_dockedUploader_internal_component_issueStack, disk_dockedUploader_internal_component_queuePanel, disk_dockedUploader_internal_component_liveRegion, disk_dockedUploader_internal_feature_queueActions, disk_dockedUploader_internal_feature_pickFiles, disk_dockedUploader_internal_feature_bizprocGate, disk_dockedUploader_internal_component_dismissConfirm, disk_dockedUploader_internal_component_replaceConfirm, disk_dockedUploader_internal_component_bizprocDrawer) {
	'use strict';

	const ERROR_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Error, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorConnection, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaCloud, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorQuotaBox, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorPermission, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorSize, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorEmpty, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorFormat, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBlocked, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorRestriction, disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams]);
	const TERMINAL_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Success, disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled]);
	const RUNNING_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Queued, disk_dockedUploader_internal_const_status.DisplayStatus.Uploading, disk_dockedUploader_internal_const_status.DisplayStatus.Blocked]);
	const DockedWidget = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderWidget',
		components: {
			CollapsedBar: disk_dockedUploader_internal_component_collapsedBar.CollapsedBar,
			DockedHeader: disk_dockedUploader_internal_component_dockedHeader.DockedHeader,
			OverallProgress: disk_dockedUploader_internal_component_overallProgress.OverallProgress,
			IssueStack: disk_dockedUploader_internal_component_issueStack.IssueStack,
			QueuePanel: disk_dockedUploader_internal_component_queuePanel.QueuePanel,
			LiveRegion: disk_dockedUploader_internal_component_liveRegion.LiveRegion
		},
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['collapsed', 'queueList', 'itemList', 'getTopLevelItems', 'analyzingRows', 'queuesNeedingBizProcParams', 'queuesWaitingForBizProcParams', 'queuesWithActiveBizProcParams']),
			hasStatusStrip() {
				const kinds = new Set(disk_dockedUploader_internal_model.collectQueueIssues(this.queueList, {
					needing: this.queuesNeedingBizProcParams,
					waiting: this.queuesWaitingForBizProcParams,
					active: this.queuesWithActiveBizProcParams
				}).map(issue => issue.kind));
				if (this.overallStatus === 'quota') {
					return kinds.has(disk_dockedUploader_internal_model.QueueIssueKind.QuotaTariff);
				}
				if (this.overallStatus === 'no_space') {
					return kinds.has(disk_dockedUploader_internal_model.QueueIssueKind.QuotaStorage);
				}
				const failed = this.itemList.filter(item => ERROR_STATUSES.has(item.displayStatus));
				return failed.length > 0 && failed.every(item => {
					if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams) {
						return kinds.has(disk_dockedUploader_internal_model.QueueIssueKind.BizProcFill);
					}
					return item.availableActions.includes(disk_dockedUploader_internal_const_action.ItemAction.Retry) && kinds.has(disk_dockedUploader_internal_model.QueueIssueKind.Error);
				});
			},
			rows() {
				return [...this.queueList.flatMap(queue => this.getTopLevelItems(queue.queueId)), ...this.analyzingRows];
			},
			overall() {
				let total = 0;
				let uploaded = 0;
				this.queueList.forEach(queue => {
					total += queue.totalSize;
					uploaded += queue.uploadedSize;
				});
				const remaining = this.rows.filter(item => !TERMINAL_STATUSES.has(item.displayStatus)).length;
				return {
					total,
					uploaded,
					remaining,
					status: this.overallStatus,
					running: this.isTransferring,
					waiting: this.isWaitingForNetwork
				};
			},
			isWaitingForNetwork() {
				return this.itemList.some(item => {
					return RUNNING_STATUSES.has(item.displayStatus) && item.waitingForNetwork;
				});
			},
			isTransferring() {
				return this.analyzingRows.length > 0 || this.itemList.some(item => {
					return RUNNING_STATUSES.has(item.displayStatus) && !item.waitingForNetwork;
				});
			},
			hasRunningWork() {
				return this.analyzingRows.length > 0 || this.itemList.some(item => RUNNING_STATUSES.has(item.displayStatus));
			},
			overallStatus() {
				if (this.queueList.some(queue => disk_dockedUploader_internal_model.queueStatusIssueKind(queue) === disk_dockedUploader_internal_model.QueueIssueKind.QuotaTariff)) {
					return 'quota';
				}
				if (this.queueList.some(queue => disk_dockedUploader_internal_model.queueStatusIssueKind(queue) === disk_dockedUploader_internal_model.QueueIssueKind.QuotaStorage)) {
					return 'no_space';
				}
				const failed = this.itemList.filter(item => ERROR_STATUSES.has(item.displayStatus));
				if (failed.length > 0) {
					const retriable = failed.some(item => item.availableActions.includes(disk_dockedUploader_internal_const_action.ItemAction.Retry));
					const stem = retriable ? 'failed' : 'incomplete';
					return this.hasRunningWork ? `${stem}_active` : stem;
				}
				if (this.queueList.length > 0 && this.queueList.every(queue => queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed)) {
					return this.itemList.some(item => item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Cancelled) ? 'cancelled' : 'completed';
				}
				return 'active';
			},
			completedQueueIds() {
				return this.queueList.filter(queue => queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed).map(queue => queue.queueId);
			},
			sessionSignature() {
				const store = disk_dockedUploader_internal_model.useQueueStore();
				return `${store.sessionSeq}:${store.sessionOpen ? 'open' : 'closed'}`;
			},
			widgetLabel() {
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_TITLE') ?? '';
			}
		},
		watch: {
			completedQueueIds: {
				handler(ids) {
					ids.forEach(queueId => disk_dockedUploader_internal_feature_queueActions.QueueActions.scheduleAutoHide(queueId));
				},
				immediate: true
			},
			sessionSignature: {
				handler() {
					disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.syncSession();
				},
				immediate: true
			}
		},
		methods: {
			onRowAction({
				action,
				itemId
			}) {
				switch (action) {
					case disk_dockedUploader_internal_const_action.ItemAction.Retry:
						void disk_dockedUploader_internal_feature_queueActions.QueueActions.retryItem(itemId);
						break;
					case disk_dockedUploader_internal_const_action.ItemAction.Cancel:
						void disk_dockedUploader_internal_feature_queueActions.QueueActions.cancelItem(itemId);
						break;
					case disk_dockedUploader_internal_const_action.ItemAction.Replace:
						void this.replaceConflicting(itemId);
						break;
				}
			},
			async replaceConflicting(itemId) {
				const item = disk_dockedUploader_internal_model.useQueueStore().getItem(itemId);
				if (item === undefined || !(await disk_dockedUploader_internal_component_replaceConfirm.showReplaceConfirm(item.name))) {
					return;
				}
				await disk_dockedUploader_internal_feature_queueActions.QueueActions.resolveConflict(itemId, 'replace', disk_dockedUploader_internal_component_bizprocDrawer.openBizProcDrawer);
			},
			onCancelQueue(queueId) {
				void disk_dockedUploader_internal_feature_queueActions.QueueActions.cancelQueue(queueId);
			},
			onClose() {
				void disk_dockedUploader_internal_feature_queueActions.QueueActions.dismiss(count => disk_dockedUploader_internal_component_dismissConfirm.showDismissConfirm(count));
			},
			onCancelPending() {
				disk_dockedUploader_internal_feature_pickFiles.PickFiles.cancelPending();
			},
			async onCollectBizProc({
				queueId,
				done
			}) {
				try {
					const rowsByPair = this.collectRowsByPair(queueId);
					for (const {
						storageId,
						scenario,
						target,
						failedItemIds,
						waitingItemIds
					} of rowsByPair) {
						const outcome = await disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.ensureCollected(storageId, scenario, disk_dockedUploader_internal_component_bizprocDrawer.openBizProcDrawer, target);
						if (outcome === 'cancelled') {
							continue;
						}
						if (failedItemIds.length > 0) {
							await disk_dockedUploader_internal_feature_queueActions.QueueActions.retryItems(failedItemIds);
						}
						disk_dockedUploader_internal_feature_queueActions.QueueActions.startWaiting(waitingItemIds);
					}
				} finally {
					done?.();
				}
			},
			async onChangeBizProc({
				queueId,
				done
			}) {
				try {
					for (const {
						storageId,
						scenario,
						target
					} of disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.pairsOfQueue(queueId)) {
						await disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.changeParameters(storageId, scenario, disk_dockedUploader_internal_component_bizprocDrawer.openBizProcDrawer, target);
					}
				} finally {
					done?.();
				}
			},
			collectRowsByPair(queueId) {
				const store = disk_dockedUploader_internal_model.useQueueStore();
				const queue = store.getQueue(queueId);
				if (queue === undefined) {
					return [];
				}
				const byPair = new Map();
				queue.itemIds.forEach(itemId => {
					const item = store.getItem(itemId);
					if (item === undefined) {
						return;
					}
					const storageId = item.storageId ?? store.context.storageId;
					const scenario = disk_dockedUploader_internal_feature_bizprocGate.bizProcScenarioForItem(item);
					const failed = item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.ErrorBizprocParams;
					const waiting = item.type === disk_dockedUploader_internal_model.ItemType.File && item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Queued && disk_dockedUploader_internal_feature_bizprocGate.BizProcGate.isWaiting(storageId, scenario);
					if (!failed && !waiting) {
						return;
					}
					const key = `${storageId}:${scenario}`;
					const pair = byPair.get(key) ?? {
						storageId,
						scenario,
						target: disk_dockedUploader_internal_feature_bizprocGate.bizProcTargetForItem(item),
						failedItemIds: [],
						waitingItemIds: []
					};
					if (failed) {
						pair.failedItemIds.push(itemId);
					} else {
						pair.waitingItemIds.push(itemId);
					}
					byPair.set(key, pair);
				});
				return [...byPair.values()];
			}
		},
		template: `
		<div
			class="disk-docked-uploader-widget"
			role="region"
			:aria-label="widgetLabel"
			data-testid="disk-docked-uploader-root"
		>
			<LiveRegion/>
			<CollapsedBar
				v-if="collapsed"
				:overall="overall"
				@close="onClose"
			/>
			<template v-else>
				<div class="disk-docked-uploader-widget__header">
					<DockedHeader @close="onClose"/>
					<div class="disk-docked-uploader-widget__issues" data-testid="disk-docked-uploader-widget-issues">
						<IssueStack @collectBizProc="onCollectBizProc" @changeBizProc="onChangeBizProc"/>
					</div>
					<OverallProgress :overall="overall" :wordingInStrip="hasStatusStrip"/>
				</div>
				<div class="disk-docked-uploader-widget__body">
					<QueuePanel
						:queues="queueList"
						@action="onRowAction"
						@cancelQueue="onCancelQueue"
						@cancelPending="onCancelPending"
					/>
				</div>
			</template>
		</div>
	`
	});

	exports.DockedWidget = DockedWidget;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component);
//# sourceMappingURL=docked-widget.bundle.js.map
