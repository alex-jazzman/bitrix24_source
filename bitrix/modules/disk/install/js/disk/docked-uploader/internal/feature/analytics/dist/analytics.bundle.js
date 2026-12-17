/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_analytics, main_core) {
	'use strict';

	const ENTRY_POINT = 'disk_docked_uploader';
	const PORTAL_ENTRY_POINT = 'disk_docked_uploader_portal';
	const TOOL = 'disk';
	const CATEGORY = 'limit_popup';
	const LimitPopupEvent = Object.freeze({
		Show: 'show',
		Close: 'close'
	});
	class LimitPopupAnalyticsManager {
		buildData(event, code = null, surface = null) {
			return {
				tool: TOOL,
				category: CATEGORY,
				event,
				c_section: surface === 'portal' ? PORTAL_ENTRY_POINT : ENTRY_POINT,
				...(code !== null && code !== '' ? {
					type: code
				} : {})
			};
		}
		send(event, code = null, surface = null) {
			ui_analytics.sendData(this.buildData(event, code, surface));
		}
		show(code = null, surface = null) {
			this.send(LimitPopupEvent.Show, code, surface);
		}
		close(code = null, surface = null) {
			this.send(LimitPopupEvent.Close, code, surface);
		}
	}
	const LimitPopupAnalytics = new LimitPopupAnalyticsManager();

	const STORAGE_PREFIX = 'bx-disk-docked-uploader-start-upload:';
	const SELECTION_TYPES = new Set(['files', 'folders', 'mixed']);
	class StartUploadAnalyticsManager {
		#selections = new Map();
		#send;
		constructor(send = ui_analytics.sendData) {
			this.#send = send;
		}
		remember(queueId, type) {
			if (!this.#selections.has(queueId)) {
				const selection = {
					type,
					sent: false
				};
				this.#selections.set(queueId, {
					...selection,
					live: true
				});
				this.#write(queueId, selection);
			}
		}
		completeLive(queueId) {
			const selection = this.#selections.get(queueId);
			if (selection?.live) {
				this.#complete(queueId, selection, true);
			}
		}
		confirmReplacement(queueId) {
			const tracked = this.#selections.get(queueId);
			const selection = tracked ?? this.#read(queueId);
			if (selection !== null) {
				this.#complete(queueId, selection, tracked?.live ?? false);
			}
		}
		storedQueueIds() {
			try {
				const prefix = this.#prefix();
				return Object.keys(window.localStorage).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length));
			} catch {
				return [];
			}
		}
		forgetMissing(storedQueueIds, restoredQueueIds) {
			const restored = new Set(restoredQueueIds);
			storedQueueIds.forEach(queueId => {
				if (!restored.has(queueId) && !this.#selections.get(queueId)?.live) {
					this.forget(queueId);
				}
			});
		}
		forget(queueId) {
			this.#selections.delete(queueId);
			try {
				window.localStorage.removeItem(this.#prefix() + queueId);
			} catch {
			}
		}
		#complete(queueId, selection, live) {
			if (selection.sent || this.#read(queueId)?.sent) {
				return;
			}
			const completed = {
				type: selection.type,
				sent: true
			};
			this.#selections.set(queueId, {
				...completed,
				live
			});
			this.#write(queueId, completed);
			try {
				this.#send({
					tool: 'files',
					category: 'file_operations',
					event: 'start_upload',
					type: selection.type,
					status: 'success',
					c_element: 'docked_uploader'
				});
			} catch {
			}
		}
		#read(queueId) {
			try {
				const stored = window.localStorage.getItem(this.#prefix() + queueId);
				const value = stored === null ? null : JSON.parse(stored);
				return value && SELECTION_TYPES.has(value.type) && main_core.Type.isBoolean(value.sent) ? value : null;
			} catch {
				return null;
			}
		}
		#write(queueId, selection) {
			try {
				window.localStorage.setItem(this.#prefix() + queueId, JSON.stringify(selection));
			} catch {
			}
		}
		#prefix() {
			return `${STORAGE_PREFIX}${main_core.Loc.getMessage('USER_ID') ?? '0'}:`;
		}
	}
	const StartUploadAnalytics = new StartUploadAnalyticsManager();

	exports.LimitPopupAnalytics = LimitPopupAnalytics;
	exports.LimitPopupEvent = LimitPopupEvent;
	exports.StartUploadAnalytics = StartUploadAnalytics;
	exports.StartUploadAnalyticsManager = StartUploadAnalyticsManager;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX.UI.Analytics, BX);
//# sourceMappingURL=analytics.bundle.js.map
