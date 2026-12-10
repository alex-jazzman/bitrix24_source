/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, disk_dockedUploader_internal_model, disk_dockedUploader_internal_component_statusBanner, disk_dockedUploader_internal_component_bizprocBanner, disk_dockedUploader_internal_feature_a11yAnnouncer) {
	'use strict';

	const MAX_LAYERS = 2;
	const QUEUE_BY_QUEUE_KINDS = new Set([disk_dockedUploader_internal_model.QueueIssueKind.BizProcFill, disk_dockedUploader_internal_model.QueueIssueKind.BizProcChange]);
	const KIND_RANK = [disk_dockedUploader_internal_model.QueueIssueKind.QuotaTariff, disk_dockedUploader_internal_model.QueueIssueKind.QuotaStorage, disk_dockedUploader_internal_model.QueueIssueKind.Error, disk_dockedUploader_internal_model.QueueIssueKind.BizProcFill, disk_dockedUploader_internal_model.QueueIssueKind.BizProcChange];
	function rankOf(kind) {
		const rank = KIND_RANK.indexOf(kind);
		return rank === -1 ? KIND_RANK.length : rank;
	}
	const IssueStack = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderIssueStack',
		components: {
			StatusBanner: disk_dockedUploader_internal_component_statusBanner.StatusBanner,
			BizProcBanner: disk_dockedUploader_internal_component_bizprocBanner.BizProcBanner
		},
		emits: ['collectBizProc', 'changeBizProc'],
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['queueList', 'queuesNeedingBizProcParams', 'queuesWaitingForBizProcParams', 'queuesWithActiveBizProcParams']),
			issues() {
				return disk_dockedUploader_internal_model.collectQueueIssues(this.queueList, {
					needing: this.queuesNeedingBizProcParams,
					waiting: this.queuesWaitingForBizProcParams,
					active: this.queuesWithActiveBizProcParams
				});
			},
			blocks() {
				const blocks = [];
				const byKind = new Map();
				this.issues.forEach(issue => {
					if (QUEUE_BY_QUEUE_KINDS.has(issue.kind)) {
						blocks.push({
							key: issue.key,
							kind: issue.kind,
							issues: [issue]
						});
						return;
					}
					let block = byKind.get(issue.kind);
					if (!block) {
						block = {
							key: `kind:${issue.kind}`,
							kind: issue.kind,
							issues: []
						};
						byKind.set(issue.kind, block);
						blocks.push(block);
					}
					block.issues.push(issue);
				});
				return blocks.sort((a, b) => rankOf(a.kind) - rankOf(b.kind));
			},
			activeBlock() {
				return this.blocks[0] ?? null;
			},
			active() {
				return this.activeBlock?.issues[0] ?? null;
			},
			activeQueues() {
				return this.activeBlock ? this.activeBlock.issues.map(issue => issue.queue) : [];
			},
			queueChips() {
				if (!this.activeBlock) {
					return [];
				}
				const separator = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_TARGET', {
					'#STORAGE#': '',
					'#FOLDER#': ''
				}) ?? '';
				return this.activeBlock.issues.map(issue => {
					const caption = disk_dockedUploader_internal_model.queueCaptionAt(this.queueList, issue.position);
					const storage = issue.queue.storageName ?? '';
					const hasFolder = storage !== '' && Boolean(issue.queue.targetFolderName) && separator !== '' && caption.startsWith(storage + separator);
					return {
						caption,
						storagePart: hasFolder ? storage : undefined,
						separator: hasFolder ? separator : undefined,
						folderPart: hasFolder ? caption.slice(storage.length + separator.length) : undefined,
						storageName: issue.queue.storageName,
						storageKind: issue.queue.storageKind ?? null,
						storageImageSrc: issue.queue.storageImageSrc ?? null
					};
				});
			},
			layerCount() {
				return Math.min(Math.max(this.blocks.length - 1, 0), MAX_LAYERS);
			},
			isBizProcIssue() {
				return this.active !== null && (this.active.kind === disk_dockedUploader_internal_model.QueueIssueKind.BizProcFill || this.active.kind === disk_dockedUploader_internal_model.QueueIssueKind.BizProcChange);
			},
			bizProcMode() {
				return this.active !== null && this.active.kind === disk_dockedUploader_internal_model.QueueIssueKind.BizProcChange ? 'change' : 'fill';
			},
			innerClass() {
				return this.layerCount > 0 ? 'disk-docked-uploader-issue-stack__inner --stacked' : 'disk-docked-uploader-issue-stack__inner';
			},
			caption() {
				return this.active === null ? '' : disk_dockedUploader_internal_model.queueCaptionAt(this.queueList, this.active.position);
			},
			isCaptionForReader() {
				return true;
			},
			activeQueueId() {
				return this.active === null ? '' : this.active.queue.queueId;
			}
		},
		watch: {
			activeQueueId(next, previous) {
				if (next === '' || previous === '') {
					return;
				}
				disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_ISSUE_SWITCHED', {
					'#QUEUE#': this.caption
				}) ?? '');
			}
		},
		template: `
		<div
			v-if="active"
			class="disk-docked-uploader-issue-stack"
			data-testid="disk-docked-uploader-issue-stack-wrap"
		>
			<div :class="innerClass" data-testid="disk-docked-uploader-issue-stack-inner">
				<div
					v-if="layerCount > 1"
					class="disk-docked-uploader-issue-stack__layer --back"
					aria-hidden="true"
					data-testid="disk-docked-uploader-issue-stack-layer-back"
				/>
				<div
					v-if="layerCount > 0"
					class="disk-docked-uploader-issue-stack__layer --mid"
					aria-hidden="true"
					data-testid="disk-docked-uploader-issue-stack-layer-mid"
				/>
				<div
					class="disk-docked-uploader-issue-stack__active"
					data-testid="disk-docked-uploader-issue-active-card"
				>
					<BizProcBanner
						v-if="isBizProcIssue"
						:key="active.queue.queueId"
						:mode="bizProcMode"
						:meta="caption"
						:metaForReader="isCaptionForReader"
						:queueChips="queueChips"
						@collect="(done) => $emit('collectBizProc', { queueId: active.queue.queueId, done })"
						@change="(done) => $emit('changeBizProc', { queueId: active.queue.queueId, done })"
					/>
					<StatusBanner
						v-else
						:queue="active.queue"
						:queues="activeQueues"
						:queueChips="queueChips"
						:meta="caption"
						:metaForReader="isCaptionForReader"
					/>
				</div>
			</div>
		</div>
	`
	});

	exports.IssueStack = IssueStack;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=issue-stack.bundle.js.map
