/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, disk_dockedUploader_internal_feature_a11yAnnouncer) {
	'use strict';

	const ANNOUNCEMENT_SEPARATOR = '. ';
	const LiveRegion = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderLiveRegion',
		data() {
			return {
				politeText: '',
				assertiveText: '',
				pendingPolite: [],
				pendingAssertive: []
			};
		},
		created() {
			disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.subscribe(this.onAnnounce);
		},
		unmounted() {
			disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.unsubscribe(this.onAnnounce);
		},
		methods: {
			onAnnounce(announcement) {
				if (announcement.assertive) {
					this.pendingAssertive.push(announcement.text);
					if (this.pendingAssertive.length > 1) {
						return;
					}
					this.assertiveText = '';
					void this.$nextTick(() => {
						this.assertiveText = this.pendingAssertive.join(ANNOUNCEMENT_SEPARATOR);
						this.pendingAssertive = [];
					});
					return;
				}
				this.pendingPolite.push(announcement.text);
				if (this.pendingPolite.length > 1) {
					return;
				}
				this.politeText = '';
				void this.$nextTick(() => {
					this.politeText = this.pendingPolite.join(ANNOUNCEMENT_SEPARATOR);
					this.pendingPolite = [];
				});
			}
		},
		template: `
		<div class="disk-docked-uploader-live-region" data-testid="disk-docked-uploader-live-region">
			<div
				class="disk-docked-uploader-live-region__region"
				role="status"
				aria-live="polite"
				aria-atomic="true"
			>{{ politeText }}</div>
			<div
				class="disk-docked-uploader-live-region__region"
				role="alert"
				aria-live="assertive"
				aria-atomic="true"
			>{{ assertiveText }}</div>
		</div>
	`
	});

	exports.LiveRegion = LiveRegion;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=live-region.bundle.js.map
