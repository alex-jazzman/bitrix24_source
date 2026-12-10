/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, ui_system_typography_vue, disk_dockedUploader_internal_model, disk_dockedUploader_internal_lib_formatSize, disk_dockedUploader_internal_lib_progress) {
	'use strict';

	const STATUS_LABEL_KEY = {
		completed: 'DISK_DOCKED_UPLOADER_OVERALL_DONE',
		cancelled: 'DISK_DOCKED_UPLOADER_OVERALL_CANCELLED',
		quota: 'DISK_DOCKED_UPLOADER_OVERALL_NO_SPACE',
		no_space: 'DISK_DOCKED_UPLOADER_OVERALL_NO_SPACE',
		failed: 'DISK_DOCKED_UPLOADER_OVERALL_FAILED',
		failed_active: 'DISK_DOCKED_UPLOADER_OVERALL_FAILED',
		incomplete: 'DISK_DOCKED_UPLOADER_OVERALL_INCOMPLETE',
		incomplete_active: 'DISK_DOCKED_UPLOADER_OVERALL_INCOMPLETE'
	};
	const ALERT_FILL_STATUSES = new Set(['quota', 'no_space', 'failed', 'failed_active', 'incomplete', 'incomplete_active']);
	const ALERT_TEXT_STATUSES = ALERT_FILL_STATUSES;
	const MOVING_STATUSES = new Set(['active', 'failed_active', 'incomplete_active']);
	const STOP_STATUSES = new Set(['quota', 'no_space']);
	const EDGE_GLOW_BELOW = 88;
	const EDGE_GLOW_FROM = 3;
	const OverallProgress = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderOverallProgress',
		components: {
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			overall: {
				type: Object,
				required: true
			},
			wordingInStrip: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['overallProgress']),
			percent() {
				return disk_dockedUploader_internal_lib_progress.holdUntilConfirmed(disk_dockedUploader_internal_lib_progress.computePercent(this.overallProgress), !this.isMoving);
			},
			hasAlertFill() {
				return ALERT_FILL_STATUSES.has(this.overall.status) && !this.isMoving;
			},
			hasAlertText() {
				return ALERT_TEXT_STATUSES.has(this.overall.status);
			},
			isMoving() {
				if (STOP_STATUSES.has(this.overall.status)) {
					return this.overall.running === true;
				}
				return MOVING_STATUSES.has(this.overall.status) && this.overall.running !== false;
			},
			isIndeterminate() {
				const isWorking = this.isMoving || this.overall.waiting === true;
				return isWorking && !this.hasAlertFill && this.percent === 0;
			},
			trackClass() {
				const track = 'disk-docked-uploader-progress-track';
				return this.isIndeterminate ? `${track} --indeterminate` : track;
			},
			fillClass() {
				const fill = 'disk-docked-uploader-progress-track__fill';
				if (this.hasAlertFill) {
					return `${fill} --alert`;
				}
				if (this.overall.status === 'completed' || this.overall.status === 'cancelled' && this.percent > 0) {
					return `${fill} --done`;
				}
				if (this.isMoving) {
					const edge = this.percent >= EDGE_GLOW_FROM && this.percent < EDGE_GLOW_BELOW ? ' --edge' : '';
					return `${fill} --active${edge}`;
				}
				return fill;
			},
			statusClass() {
				return this.hasAlertText ? 'disk-docked-uploader-text --error' : 'disk-docked-uploader-text --dim';
			},
			percentText() {
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_STATUS_PERCENT', {
					'#PERCENT#': String(this.percent)
				}) ?? '';
			},
			onFillClip() {
				return {
					clipPath: `inset(0 ${100 - this.percent}% 0 0)`
				};
			},
			volumeText() {
				const total = disk_dockedUploader_internal_lib_formatSize.formatSize(this.overallProgress.total);
				if (this.overall.status === 'completed') {
					return total;
				}
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_VOLUME', {
					'#UPLOADED#': disk_dockedUploader_internal_lib_formatSize.formatSize(this.overallProgress.uploaded),
					'#TOTAL#': total
				}) ?? '';
			},
			isWordingInStrip() {
				return this.wordingInStrip && this.hasAlertText;
			},
			remainingText() {
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_REMAINING', {
					'#COUNT#': String(this.overall.remaining)
				}) ?? '';
			},
			statusText() {
				const key = STATUS_LABEL_KEY[this.overall.status];
				if (key) {
					return main_core.Loc.getMessage(key) ?? '';
				}
				return this.remainingText;
			}
		},
		template: `
		<div class="disk-docked-uploader-overall" data-testid="disk-docked-uploader-overall-progress">
			<div :class="trackClass" data-testid="disk-docked-uploader-overall-track">
				<div :class="fillClass" :style="{ width: percent + '%' }" data-testid="disk-docked-uploader-overall-fill"/>
				<span
					v-if="!isIndeterminate"
					class="disk-docked-uploader-progress-track__label"
					aria-hidden="true"
					data-testid="disk-docked-uploader-overall-percent"
				>
					<TextXs className="disk-docked-uploader-text --dim">{{ percentText }}</TextXs>
				</span>
				<span
					v-if="!isIndeterminate"
					class="disk-docked-uploader-progress-track__label --on-fill"
					aria-hidden="true"
					:style="onFillClip"
				>
					<TextXs className="disk-docked-uploader-text --on-fill">{{ percentText }}</TextXs>
				</span>
			</div>
			<div class="disk-docked-uploader-overall__meta" data-testid="disk-docked-uploader-overall-meta">
				<span class="disk-docked-uploader-overall__label" data-testid="disk-docked-uploader-overall-label">
					<span class="disk-docked-uploader-overall__for-reader">{{ percentText }} </span>
					<TextXs className="disk-docked-uploader-text --dim">{{ volumeText }}</TextXs>
				</span>
				<span
					v-if="isWordingInStrip && overall.remaining > 0"
					class="disk-docked-uploader-overall__status"
					aria-hidden="true"
				>
					<TextXs className="disk-docked-uploader-text --dim">{{ remainingText }}</TextXs>
				</span>
				<span
					class="disk-docked-uploader-overall__status"
					:class="{ 'disk-docked-uploader-overall__for-reader': isWordingInStrip }"
					data-testid="disk-docked-uploader-overall-status"
				>
					<TextXs :className="statusClass">{{ statusText }}</TextXs>
				</span>
			</div>
		</div>
	`
	});

	exports.OverallProgress = OverallProgress;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.UI.System.Typography.Vue, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=overall-progress.bundle.js.map
