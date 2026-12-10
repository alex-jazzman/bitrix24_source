/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_notification, disk_dockedUploader_internal_model, disk_dockedUploader_internal_feature_uploadTransport, disk_dockedUploader_internal_feature_fileHandleResume) {
	'use strict';

	class ReselectFileManager {
		execute(item) {
			if (disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.isSupported()) {
				void this.#resumeOrPick(item);
				return;
			}
			this.#openInput(item);
		}
		async #resumeOrPick(item) {
			const resumed = await disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.tryResume(item.itemId);
			if (resumed !== null) {
				if (this.#accepts(item, resumed.file)) {
					this.#bindAndStart(item, resumed.file);
				} else {
					void disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.forget(item.itemId);
				}
				return;
			}
			const picked = await disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.openPicker();
			if (picked !== null && this.#accepts(item, picked.file)) {
				void disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.persist(item.itemId, picked.handle);
				this.#bindAndStart(item, picked.file);
			}
		}
		#openInput(item) {
			const input = main_core.Tag.render`<input type="file" style="display: none;"/>`;
			const onChange = () => {
				const file = input.files !== null && input.files.length > 0 ? input.files[0] : null;
				if (file !== null && this.#accepts(item, file)) {
					this.#bindAndStart(item, file);
				}
				main_core.Event.unbind(input, 'change', onChange);
				main_core.Dom.remove(input);
			};
			main_core.Event.bind(input, 'change', onChange);
			main_core.Dom.append(input, document.body);
			input.click();
		}
		#accepts(item, file) {
			if (!this.#isDifferentFile(item, file)) {
				return true;
			}
			ui_notification.Center.notify({
				content: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_RESELECT_MISMATCH_REJECTED', {
					'#NAME#': main_core.Text.encode(item.name)
				}) ?? ''
			});
			return false;
		}
		#bindAndStart(item, file) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			store.setItemFile(item.itemId, file);
			const bound = store.getItem(item.itemId);
			if (bound !== undefined) {
				disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.upload([bound]);
			}
		}
		#isDifferentFile(item, file) {
			const nameMismatch = item.name !== file.name.normalize('NFC');
			const sizeMismatch = item.size !== null && item.size !== file.size;
			return nameMismatch || sizeMismatch;
		}
	}
	const ReselectFile = new ReselectFileManager();

	exports.ReselectFile = ReselectFile;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.UI.Notification, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=reselect-file.bundle.js.map
