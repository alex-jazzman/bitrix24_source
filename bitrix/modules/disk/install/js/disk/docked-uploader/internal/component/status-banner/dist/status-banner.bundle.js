/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_components_button, ui_system_typography_vue, ui_system_illustration_vue, disk_dockedUploader_internal_model, disk_dockedUploader_internal_const_action, disk_dockedUploader_internal_component_issueCard, disk_dockedUploader_internal_feature_limitPopup, disk_dockedUploader_internal_feature_queueActions) {
	'use strict';

	const PRESENTATION = {
		[disk_dockedUploader_internal_model.QueueIssueKind.QuotaTariff]: {
			tone: 'error',
			illustration: ui_system_illustration_vue.IllustrationName.STORAGE__ALERT,
			titleKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_CLOUD_TITLE',
			textKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_CLOUD_TEXT'
		},
		[disk_dockedUploader_internal_model.QueueIssueKind.QuotaStorage]: {
			tone: 'error',
			illustration: ui_system_illustration_vue.IllustrationName.STORAGE__ALERT,
			titleKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_BOX_TITLE',
			textKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_BOX_TEXT'
		},
		[disk_dockedUploader_internal_model.QueueIssueKind.Error]: {
			tone: 'error',
			illustration: ui_system_illustration_vue.IllustrationName.CLOUD__ALERT,
			titleKey: 'DISK_DOCKED_UPLOADER_BANNER_ERROR_TITLE',
			textKey: 'DISK_DOCKED_UPLOADER_BANNER_ERROR_OTHER_TEXT'
		}
	};
	const StatusBanner = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderStatusBanner',
		components: {
			IssueCard: disk_dockedUploader_internal_component_issueCard.IssueCard,
			UiButton: ui_vue3_components_button.Button,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			queue: {
				type: Object,
				required: true
			},
			queues: {
				type: Array,
				default: () => []
			},
			queueChips: {
				type: Array,
				default: () => []
			},
			meta: {
				type: String,
				default: ''
			},
			metaForReader: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			presentation() {
				const kind = disk_dockedUploader_internal_model.queueStatusIssueKind(this.queue);
				return kind === null ? null : PRESENTATION[kind];
			},
			textKey() {
				return this.presentation ? this.presentation.textKey : '';
			},
			showDetails() {
				return disk_dockedUploader_internal_model.queueStatusIssueKind(this.queue) === disk_dockedUploader_internal_model.QueueIssueKind.QuotaTariff;
			},
			showRetryAll() {
				return disk_dockedUploader_internal_model.queueStatusIssueKind(this.queue) === disk_dockedUploader_internal_model.QueueIssueKind.Error;
			},
			showResume() {
				return this.blockQueues.some(queue => queue.availableActions.includes(disk_dockedUploader_internal_const_action.QueueAction.Resume));
			},
			blockQueues() {
				return this.queues.length > 0 ? this.queues : [this.queue];
			},
			hasActions() {
				return this.showRetryAll || this.showResume;
			}
		},
		methods: {
			onDetails() {
				disk_dockedUploader_internal_feature_limitPopup.LimitPopup.openForQueue(this.queue, this.$refs.detailsLink);
			},
			onRetryAll() {
				this.blockQueues.filter(queue => queue.availableActions.includes(disk_dockedUploader_internal_const_action.QueueAction.RetryFailed)).forEach(queue => {
					void disk_dockedUploader_internal_feature_queueActions.QueueActions.retryAllFailed(queue.queueId);
				});
			},
			onResume() {
				this.blockQueues.filter(queue => queue.availableActions.includes(disk_dockedUploader_internal_const_action.QueueAction.Resume)).forEach(queue => {
					void disk_dockedUploader_internal_feature_queueActions.QueueActions.resume(queue.queueId);
				});
			}
		},
		template: `
		<IssueCard
			v-if="presentation"
			testId="disk-docked-uploader-status-banner"
			nodePrefix="disk-docked-uploader-banner"
			:illustration="presentation.illustration"
			:title="loc(presentation.titleKey)"
			:text="textKey ? loc(textKey) : ''"
			:meta="meta"
			:metaForReader="metaForReader"
			:queueChips="queueChips"
		>
			<template v-if="showDetails" #textAfter>
				<button
					ref="detailsLink"
					type="button"
					class="disk-docked-uploader-status-banner__link"
					aria-haspopup="dialog"
					data-testid="disk-docked-uploader-banner-details-link"
					@click="onDetails"
				>
					<TextSm className="disk-docked-uploader-status-banner__link-text">
						{{ loc('DISK_DOCKED_UPLOADER_BANNER_DETAILS') }}
					</TextSm>
				</button>
			</template>
			<template v-if="hasActions" #actions>
				<UiButton
					v-if="showResume"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc('DISK_DOCKED_UPLOADER_ACTION_RESUME')"
					:dataset="{ testid: 'disk-docked-uploader-banner-resume-btn' }"
					@click="onResume"
				/>
				<UiButton
					v-if="showRetryAll"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc('DISK_DOCKED_UPLOADER_ACTION_RETRY_ALL')"
					:dataset="{ testid: 'disk-docked-uploader-banner-retry-all-btn' }"
					@click="onRetryAll"
				/>
			</template>
		</IssueCard>
	`
	});

	exports.StatusBanner = StatusBanner;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=status-banner.bundle.js.map
