/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, main_core, ui_vue3_components_button, ui_system_typography_vue, ui_system_illustration_vue, disk_dockedUploader_internal_component_issueCard, disk_dockedUploader_internal_feature_a11yAnnouncer) {
	'use strict';

	const BizProcBanner = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderBizProcBanner',
		components: {
			IssueCard: disk_dockedUploader_internal_component_issueCard.IssueCard,
			UiButton: ui_vue3_components_button.Button,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			errors: {
				type: Array,
				default: () => []
			},
			mode: {
				type: String,
				default: 'fill'
			},
			meta: {
				type: String,
				default: ''
			},
			queueChips: {
				type: Array,
				default: () => []
			},
			metaForReader: {
				type: Boolean,
				default: false
			}
		},
		emits: ['collect', 'change'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				collecting: false
			};
		},
		computed: {
			isChange() {
				return this.mode === 'change';
			},
			illustration() {
				return this.isChange ? ui_system_illustration_vue.IllustrationName.FORM__SUCCESS : ui_system_illustration_vue.IllustrationName.AUTOMATION__WARNING;
			},
			tone() {
				return this.isChange ? 'neutral' : 'alert';
			},
			titleKey() {
				return this.isChange ? 'DISK_DOCKED_UPLOADER_BIZPROC_CHANGE_TITLE' : 'DISK_DOCKED_UPLOADER_BIZPROC_TITLE';
			},
			textKey() {
				return this.isChange ? 'DISK_DOCKED_UPLOADER_BIZPROC_CHANGE_TEXT' : 'DISK_DOCKED_UPLOADER_BIZPROC_TEXT';
			},
			buttonTextKey() {
				return this.isChange ? 'DISK_DOCKED_UPLOADER_BIZPROC_CHANGE' : 'DISK_DOCKED_UPLOADER_BIZPROC_FILL';
			},
			buttonTestId() {
				return this.isChange ? 'disk-docked-uploader-bizproc-change-btn' : 'disk-docked-uploader-bizproc-fill-btn';
			},
			hasErrors() {
				return this.errors.length > 0;
			}
		},
		watch: {
			mode(next, previous) {
				if (next === 'change' && previous === 'fill') {
					disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_BIZPROC_FILLED') ?? '');
				}
			}
		},
		methods: {
			handleCollect() {
				if (this.collecting) {
					return;
				}
				this.collecting = true;
				this.$emit(this.isChange ? 'change' : 'collect', () => {
					this.collecting = false;
				});
			}
		},
		template: `
		<IssueCard
			testId="disk-docked-uploader-bizproc-banner"
			nodePrefix="disk-docked-uploader-bizproc"
			:illustration="illustration"
			:tone="tone"
			:title="loc(titleKey)"
			:text="loc(textKey)"
			:meta="meta"
			:queueChips="queueChips"
			:metaForReader="metaForReader"
		>
			<template v-if="hasErrors" #extra>
				<span
					v-for="(error, index) in errors"
					:key="index"
					:data-testid="'disk-docked-uploader-bizproc-error-' + index"
				>
					<TextXs className="disk-docked-uploader-text --error">{{ error.message }}</TextXs>
				</span>
			</template>
			<template #actions>
				<UiButton
					:key="mode"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc(buttonTextKey)"
					:disabled="collecting"
					:dataset="{ testid: buttonTestId }"
					@click="handleCollect"
				/>
			</template>
		</IssueCard>
	`
	});

	exports.BizProcBanner = BizProcBanner;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=bizproc-banner.bundle.js.map
