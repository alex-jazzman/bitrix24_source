/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, disk_dockedUploader_internal_infrastructure_service_handleStore) {
	'use strict';

	const MARKS_KEY_PREFIX = 'bx-disk-docked-uploader-fsa-handles:';
	class FileHandleResumeManager {
		isSupported() {
			return typeof window !== 'undefined' && 'showOpenFilePicker' in window;
		}
		async openPicker() {
			if (!this.isSupported()) {
				return null;
			}
			try {
				const picker = window.showOpenFilePicker;
				const handles = picker !== undefined ? await picker({
					multiple: false
				}) : [];
				const handle = handles[0];
				if (handle === undefined) {
					return null;
				}
				return {
					file: await handle.getFile(),
					handle
				};
			} catch {
				return null;
			}
		}
		isDirectorySupported() {
			return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
		}
		async openDirectoryPicker() {
			if (!this.isDirectorySupported()) {
				return null;
			}
			try {
				const picker = window.showDirectoryPicker;
				return picker !== undefined ? await picker({
					mode: 'read'
				}) : null;
			} catch {
				return null;
			}
		}
		async persist(itemId, handle) {
			const evicted = this.#mark(itemId);
			await disk_dockedUploader_internal_infrastructure_service_handleStore.HandleStore.put(itemId, handle);
			try {
				await Promise.all(evicted.map(evictedId => disk_dockedUploader_internal_infrastructure_service_handleStore.HandleStore.delete(evictedId)));
			} catch {
			}
		}
		async forget(itemId) {
			if (!this.isSupported() || !this.#mayHaveHandle(itemId)) {
				return;
			}
			await disk_dockedUploader_internal_infrastructure_service_handleStore.HandleStore.delete(itemId);
			this.#unmark(itemId);
		}
		async tryResume(itemId) {
			if (!this.isSupported() || !this.#mayHaveHandle(itemId)) {
				return null;
			}
			const handle = await disk_dockedUploader_internal_infrastructure_service_handleStore.HandleStore.get(itemId);
			if (handle === null) {
				return null;
			}
			if (!(await this.#ensureReadPermission(handle))) {
				return null;
			}
			try {
				return {
					file: await handle.getFile(),
					handle
				};
			} catch {
				await this.forget(itemId);
				return null;
			}
		}
		async #ensureReadPermission(handle) {
			const descriptor = {
				mode: 'read'
			};
			try {
				if (handle.queryPermission !== undefined && (await handle.queryPermission(descriptor)) === 'granted') {
					return true;
				}
				return handle.requestPermission !== undefined && (await handle.requestPermission(descriptor)) === 'granted';
			} catch {
				return false;
			}
		}
		#mayHaveHandle(itemId) {
			const marks = this.#readMarks();
			return marks === null || marks.includes(itemId);
		}
		#mark(itemId) {
			const marks = this.#readMarks();
			if (marks === null || marks.includes(itemId)) {
				return [];
			}
			const marked = [...marks, itemId];
			const kept = marked.slice(-200);
			this.#writeMarks(kept);
			return marked.slice(0, marked.length - kept.length);
		}
		#unmark(itemId) {
			const marks = this.#readMarks();
			if (marks !== null) {
				this.#writeMarks(marks.filter(marked => marked !== itemId));
			}
		}
		#readMarks() {
			try {
				const raw = window.localStorage.getItem(this.#marksKey());
				if (raw === null) {
					return [];
				}
				const parsed = JSON.parse(raw);
				return Array.isArray(parsed) ? parsed.filter(itemId => main_core.Type.isStringFilled(itemId)) : null;
			} catch {
				return null;
			}
		}
		#writeMarks(itemIds) {
			try {
				if (itemIds.length === 0) {
					window.localStorage.removeItem(this.#marksKey());
					return;
				}
				window.localStorage.setItem(this.#marksKey(), JSON.stringify(itemIds));
			} catch {
			}
		}
		#marksKey() {
			return `${MARKS_KEY_PREFIX}${main_core.Loc.getMessage('USER_ID') ?? '0'}`;
		}
	}
	const FileHandleResume = new FileHandleResumeManager();

	exports.FileHandleResume = FileHandleResume;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Disk.DockedUploaderInternal.Infrastructure.Service);
//# sourceMappingURL=file-handle-resume.bundle.js.map
