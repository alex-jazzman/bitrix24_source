/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3_components_button, ui_system_typography_vue, disk_dockedUploader_internal_model, disk_dockedUploader_internal_lib_ariaLabel) {
	'use strict';

	const DockedHeader = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderHeader',
		components: {
			UiButton: ui_vue3_components_button.Button,
			HeadlineSm: ui_system_typography_vue.HeadlineSm
		},
		emits: ['close'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		mounted() {
			disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(this.$refs.collapseBtn, main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_COLLAPSE') ?? '');
			disk_dockedUploader_internal_lib_ariaLabel.setButtonAriaLabel(this.$refs.closeBtn, main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_CLOSE') ?? '');
		},
		methods: {
			...ui_vue3_pinia.mapActions(disk_dockedUploader_internal_model.useQueueStore, ['setCollapsed']),
			collapse() {
				this.setCollapsed(true);
			}
		},
		template: `
		<div class="disk-docked-uploader-header-row" data-testid="disk-docked-uploader-header-row">
			<span class="disk-docked-uploader-header-row__title" data-testid="disk-docked-uploader-title">
				<HeadlineSm>{{ loc('DISK_DOCKED_UPLOADER_TITLE') }}</HeadlineSm>
			</span>
			<UiButton
				ref="collapseBtn"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:size="ButtonSize.SMALL"
				:leftIcon="Outline.MINIMIZE"
				:dataset="{ testid: 'disk-docked-uploader-collapse-btn' }"
				collapsed
				@click="collapse"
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
	`
	});

	exports.DockedHeader = DockedHeader;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.UI.IconSet, window, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=docked-header.bundle.js.map
