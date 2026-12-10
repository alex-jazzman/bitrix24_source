/* eslint-disable */
(function (main_core, disk_dockedUploader) {
	'use strict';

	function mountOnPortal(view = window, uploader = disk_dockedUploader.DockedUploader) {
		if (view.top !== view) {
			return;
		}
		main_core.Event.ready(() => {
			uploader.mountOnPortal();
		});
	}

	mountOnPortal();

})(BX, BX.Disk);
//# sourceMappingURL=portal.bundle.js.map
