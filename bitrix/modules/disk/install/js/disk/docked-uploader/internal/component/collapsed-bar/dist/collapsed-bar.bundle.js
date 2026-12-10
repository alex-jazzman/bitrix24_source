/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3_components_button, ui_system_typography_vue, disk_dockedUploader_internal_model, disk_dockedUploader_internal_lib_ariaLabel, disk_dockedUploader_internal_component_overallProgress) {
	'use strict';

	const STATUS_ICON = {
		completed: ui_iconSet_api_vue.Outline.CIRCLE_CHECK,
		cancelled: ui_iconSet_api_vue.Outline.CIRCLE_CROSS,
		quota: ui_iconSet_api_vue.Outline.STORAGE,
		no_space: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
		failed: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
		failed_active: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
		incomplete: ui_iconSet_api_vue.Outline.ALERT_ACCENT,
		incomplete_active: ui_iconSet_api_vue.Outline.ALERT_ACCENT
	};
	const STATUS_ICON_COLOR = {
		completed: 'var(--ui-color-accent-main-primary)',
		cancelled: 'var(--ui-color-base-4)',
		quota: 'var(--ui-color-accent-main-alert)',
		no_space: 'var(--ui-color-accent-main-alert)',
		failed: 'var(--ui-color-accent-main-alert)',
		failed_active: 'var(--ui-color-accent-main-alert)',
		incomplete: 'var(--ui-color-accent-main-alert)',
		incomplete_active: 'var(--ui-color-accent-main-alert)'
	};
	const CollapsedBar = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderCollapsedBar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			OverallProgress: disk_dockedUploader_internal_component_overallProgress.OverallProgress
		},
		props: {
			overall: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			statusIcon() {
				return STATUS_ICON[this.overall.status] ?? ui_iconSet_api_vue.Outline.UPLOAD;
			},
			statusIconColor() {
				return STATUS_ICON_COLOR[this.overall.status] ?? 'var(--ui-color-accent-main-primary)';
			}
		},
		mounted() {
			disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(this.$refs.expandBtn, main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_EXPAND') ?? '');
			disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(this.$refs.closeBtn, main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_CLOSE') ?? '');
		},
		methods: {
			...ui_vue3_pinia.mapActions(disk_dockedUploader_internal_model.useQueueStore, ['setCollapsed']),
			expand() {
				this.setCollapsed(false);
			}
		},
		template: `
		<div class="disk-docked-uploader-collapsed" data-testid="disk-docked-uploader-collapsed">
			<div class="disk-docked-uploader-header-row" data-testid="disk-docked-uploader-header-row">
				<div class="disk-docked-uploader-collapsed__title-wrap" data-testid="disk-docked-uploader-title-wrap">
					<BIcon :name="statusIcon" :size="24" :color="statusIconColor" data-testid="disk-docked-uploader-status-icon"/>
					<span data-testid="disk-docked-uploader-title">
						<HeadlineSm>{{ loc('DISK_DOCKED_UPLOADER_TITLE') }}</HeadlineSm>
					</span>
				</div>
				<UiButton
					ref="expandBtn"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:size="ButtonSize.SMALL"
					:leftIcon="Outline.MAXIMIZE"
					:dataset="{ testid: 'disk-docked-uploader-expand-btn' }"
					collapsed
					@click="expand"
				/>
				<span class="disk-docked-uploader-close-action">
					<UiButton
						ref="closeBtn"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:size="ButtonSize.SMALL"
						:leftIcon="Outline.CROSS_M"
						:dataset="{ testid: 'disk-docked-uploader-close-btn' }"
						collapsed
						@click="$emit('close')"
					/>
				</span>
			</div>
			<OverallProgress :overall="overall"/>
		</div>
	`
	});

	exports.CollapsedBar = CollapsedBar;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.UI.IconSet, window, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal.Component);
//# sourceMappingURL=collapsed-bar.bundle.js.map
