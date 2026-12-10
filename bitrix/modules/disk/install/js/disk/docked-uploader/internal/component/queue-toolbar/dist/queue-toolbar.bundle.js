/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3_components_avatar, ui_vue3_components_button, ui_system_typography_vue, disk_dockedUploader_internal_model, disk_dockedUploader_internal_const_action, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_lib_progress, disk_dockedUploader_internal_lib_ariaLabel) {
	'use strict';

	const CAPTION_CLASS = 'disk-docked-uploader-queue-toolbar__label-text';
	const RUNNING_STATUSES = new Set([disk_dockedUploader_internal_const_status.DisplayStatus.Queued, disk_dockedUploader_internal_const_status.DisplayStatus.Uploading, disk_dockedUploader_internal_const_status.DisplayStatus.Blocked]);
	const EDGE_GLOW_BELOW = 88;
	const EDGE_GLOW_FROM = 3;
	const STORAGE_AVATAR_SIZE = 20;
	const STORAGE_AVATAR_TYPE = {
		user: 'round',
		group: 'hexagon'
	};
	const STORAGE_AVATAR_TYPE_DEFAULT = 'square';
	const QueueToolbar = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderQueueToolbar',
		components: {
			Avatar: ui_vue3_components_avatar.Avatar,
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			queue: {
				type: Object,
				default: null
			},
			fallbackLabel: {
				type: String,
				default: ''
			},
			awaitingParams: {
				type: Boolean,
				default: false
			},
			caption: {
				type: String,
				default: ''
			},
			rowsCollapsed: {
				type: Boolean,
				default: null
			},
			rowsLabel: {
				type: String,
				default: ''
			}
		},
		emits: ['cancelQueue', 'cancelPending', 'toggleRows'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CAPTION_CLASS
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['queueProgress', 'getTopLevelItems']),
			canCancel() {
				return this.queue !== null && this.queue.availableActions.includes(disk_dockedUploader_internal_const_action.QueueAction.CancelAll);
			},
			sectionCaption() {
				return this.caption || disk_dockedUploader_internal_model.queueCaption(this.queue, this.fallbackLabel);
			},
			hasStorageAvatar() {
				return this.queue !== null && Boolean(this.queue.storageName);
			},
			storageAvatarType() {
				return STORAGE_AVATAR_TYPE[this.queue?.storageKind ?? ''] ?? STORAGE_AVATAR_TYPE_DEFAULT;
			},
			storageAvatarOptions() {
				const options = {
					size: STORAGE_AVATAR_SIZE
				};
				if (this.queue?.storageImageSrc) {
					options.picPath = this.queue.storageImageSrc;
				} else if (this.storageAvatarType !== STORAGE_AVATAR_TYPE.user) {
					options.title = this.queue?.storageName ?? '';
				}
				return options;
			},
			storageAvatarKey() {
				return `${this.storageAvatarType}:${this.queue?.storageImageSrc ?? ''}:${this.queue?.storageName ?? ''}`;
			},
			hasFold() {
				return this.hasRowsToggle && this.sectionCaption !== '';
			},
			foldAttrs() {
				if (!this.hasFold) {
					return {};
				}
				return {
					type: 'button',
					'aria-expanded': this.rowsCollapsed === true ? 'false' : 'true',
					'aria-label': this.rowsLabel === '' ? null : this.rowsLabel,
					'data-testid': this.testId('toggle-btn')
				};
			},
			hasRowsToggle() {
				return this.queue !== null && this.rowsCollapsed !== null;
			},
			percent() {
				if (this.queue === null) {
					return 0;
				}
				const isWorking = this.queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Active || this.queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Pending;
				return disk_dockedUploader_internal_lib_progress.holdUntilConfirmed(disk_dockedUploader_internal_lib_progress.computePercent(this.queueProgress(this.queue.queueId)), !isWorking);
			},
			isStoppedForSpace() {
				return disk_dockedUploader_internal_model.isQueueStoppedForSpace(this.queue);
			},
			hasProblem() {
				return disk_dockedUploader_internal_model.hasQueueProblem(this.queue);
			},
			statusText() {
				if (this.queue === null || this.queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed) {
					return '';
				}
				if (this.isStoppedForSpace) {
					return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_NO_SPACE') ?? '';
				}
				if (this.awaitingParams) {
					return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_STATUS_BIZPROC_WAIT') ?? '';
				}
				if (this.hasProblem) {
					return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_FAILED') ?? '';
				}
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_STATUS_PERCENT', {
					'#PERCENT#': String(this.percent)
				}) ?? '';
			},
			statusClass() {
				return this.hasProblem ? 'disk-docked-uploader-text --error' : 'disk-docked-uploader-text --muted';
			},
			isPercentOnBar() {
				return this.showProgress && !this.isStoppedForSpace && !this.awaitingParams && !this.hasProblem;
			},
			isStatusOnlyForReader() {
				return this.isStoppedForSpace || !this.awaitingParams && this.hasProblem;
			},
			onFillClip() {
				return {
					clipPath: `inset(0 ${100 - this.percent}% 0 0)`
				};
			},
			isMoving() {
				return this.queue !== null && this.queue.displayStatus === disk_dockedUploader_internal_const_status.QueueDisplayStatus.Active && !this.awaitingParams && this.getTopLevelItems(this.queue.queueId).some(item => {
					return RUNNING_STATUSES.has(item.displayStatus) && !item.waitingForNetwork;
				});
			},
			fillClass() {
				const fill = 'disk-docked-uploader-progress-track__fill';
				if (this.hasProblem) {
					return `${fill} --alert`;
				}
				if (this.isMoving) {
					const edge = this.percent >= EDGE_GLOW_FROM && this.percent < EDGE_GLOW_BELOW ? ' --edge' : '';
					return `${fill} --active${edge}`;
				}
				return fill;
			},
			showProgress() {
				return this.queue !== null && this.queue.totalSize > 0 && this.queue.displayStatus !== disk_dockedUploader_internal_const_status.QueueDisplayStatus.Completed && this.queue.displayStatus !== disk_dockedUploader_internal_const_status.QueueDisplayStatus.Dismissed;
			},
			cancelAriaLabel() {
				if (this.sectionCaption === '') {
					return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_ACTION_CANCEL_QUEUE') ?? '';
				}
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_CANCEL_QUEUE', {
					'#QUEUE#': this.sectionCaption
				}) ?? '';
			}
		},
		mounted() {
			this.applyCancelAriaLabel();
		},
		updated() {
			this.applyCancelAriaLabel();
		},
		methods: {
			testId(suffix) {
				return this.queue === null ? `disk-docked-uploader-pending-${suffix}` : `disk-docked-uploader-queue-${suffix}-${this.queue.queueId}`;
			},
			applyCancelAriaLabel() {
				disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(this.$refs.cancelBtn, this.cancelAriaLabel);
			}
		},
		template: `
		<div class="disk-docked-uploader-queue-toolbar" :data-testid="testId('toolbar')">
			<div class="disk-docked-uploader-queue-toolbar__head">
				<component
					:is="hasFold ? 'button' : 'span'"
					v-if="sectionCaption"
					class="disk-docked-uploader-queue-toolbar__caption"
					:class="{ '--fold': hasFold }"
					v-bind="foldAttrs"
					@click="hasFold && $emit('toggleRows', queue.queueId)"
				>
					<span
						v-if="hasStorageAvatar"
						class="disk-docked-uploader-queue-toolbar__avatar"
						aria-hidden="true"
						:data-testid="testId('avatar')"
					>
						<Avatar :key="storageAvatarKey" :type="storageAvatarType" :options="storageAvatarOptions"/>
					</span>
					<span class="disk-docked-uploader-queue-toolbar__label" :data-testid="testId('label')">
						<HeadlineXs wrap="truncate" :className="CAPTION_CLASS">{{ sectionCaption }}</HeadlineXs>
					</span>
					<BIcon
						v-if="hasFold"
						class="disk-docked-uploader-queue-toolbar__chevron"
						:name="rowsCollapsed ? Outline.CHEVRON_DOWN_M : Outline.CHEVRON_TOP_M"
						:size="20"
						color="var(--ui-color-base-4)"
					/>
				</component>
				<span
					v-if="statusText && !isPercentOnBar"
					class="disk-docked-uploader-queue-toolbar__status"
					:class="{ '--for-reader': isStatusOnlyForReader }"
					:data-testid="testId('status')"
				>
					<TextXs :className="statusClass">{{ statusText }}</TextXs>
				</span>
				<UiButton
					v-if="queue === null"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc('DISK_DOCKED_UPLOADER_ACTION_CANCEL_PENDING')"
					:dataset="{ testid: testId('cancel-btn') }"
					@click="$emit('cancelPending')"
				/>
				<span v-else-if="canCancel" class="disk-docked-uploader-queue-toolbar__cancel">
					<UiButton
						ref="cancelBtn"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:size="ButtonSize.SMALL"
						:leftIcon="Outline.CROSS_M"
						:dataset="{ testid: testId('cancel-all-btn') }"
						collapsed
						@click="$emit('cancelQueue', queue.queueId)"
					/>
				</span>
			</div>
			<div v-if="showProgress" class="disk-docked-uploader-queue-toolbar__progress">
				<div class="disk-docked-uploader-progress-track" :data-testid="testId('mini-progress-track')">
					<div :class="fillClass" :style="{ width: percent + '%' }" :data-testid="testId('mini-progress-fill')"/>
					<span
						v-if="isPercentOnBar"
						class="disk-docked-uploader-progress-track__label"
						:data-testid="testId('status')"
					>
						<TextXs className="disk-docked-uploader-text --dim">{{ statusText }}</TextXs>
					</span>
					<span
						v-if="isPercentOnBar"
						class="disk-docked-uploader-progress-track__label --on-fill"
						aria-hidden="true"
						:style="onFillClip"
					>
						<TextXs className="disk-docked-uploader-text --on-fill">{{ statusText }}</TextXs>
					</span>
				</div>
			</div>
		</div>
	`
	});

	exports.QueueToolbar = QueueToolbar;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.UI.IconSet, window, BX.UI.Vue3.Components, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=queue-toolbar.bundle.js.map
