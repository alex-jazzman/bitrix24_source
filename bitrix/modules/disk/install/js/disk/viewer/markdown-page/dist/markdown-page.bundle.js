/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, ui_designTokens, main_core, ui_buttons, ui_system_alert, ui_loader, disk_viewer_markdownDocument, ui_iconSet_api_core, ui_iconSet_outline, ui_dialogs_messagebox, disk_documentHeader) {
	'use strict';

	const KeyPrefix = 'disk.markdownEditor.';
	class ReloadRecords {
		#storage = null;
		#snapshot = null;
		capture(storage = getSessionStorage(), win = getWindow()) {
			if (this.#snapshot !== null) {
				return;
			}
			this.#storage = storage;
			this.#snapshot = this.#readAndClear();
			if (win !== null) {
				main_core.Event.bind(win, 'pageshow', event => {
					if (event.persisted) {
						this.#clearMarks();
					}
				});
			}
		}
		takeReloadHash(fileId) {
			this.capture();
			const record = this.#snapshot?.get(fileId) ?? null;
			this.#snapshot?.delete(fileId);
			return record !== null && record.leftAt !== null ? record.hash : null;
		}
		rememberSession(fileId, hash) {
			this.#writeRecord(fileId, {
				hash,
				leftAt: null
			});
		}
		markLeaving(fileId, now = Date.now()) {
			const record = this.#readRecord(keyOf(fileId));
			if (record !== null) {
				this.#writeRecord(fileId, {
					...record,
					leftAt: now
				});
			}
		}
		forgetSession(fileId) {
			try {
				this.#storage?.removeItem(keyOf(fileId));
			} catch {
			}
		}
		#readAndClear() {
			const records = new Map();
			for (const key of this.#ownKeys()) {
				const fileId = Number(key.slice(KeyPrefix.length));
				const record = this.#readRecord(key);
				if (Number.isInteger(fileId) && fileId > 0 && record !== null) {
					records.set(fileId, record);
				}
				try {
					this.#storage?.removeItem(key);
				} catch {
				}
			}
			return records;
		}
		#clearMarks() {
			for (const key of this.#ownKeys()) {
				const record = this.#readRecord(key);
				if (record !== null && record.leftAt !== null) {
					this.#writeKey(key, {
						...record,
						leftAt: null
					});
				}
			}
		}
		#ownKeys() {
			const keys = [];
			const storage = this.#storage;
			if (storage === null) {
				return keys;
			}
			try {
				const count = storage.length;
				for (let index = 0; index < count; index++) {
					const key = storage.key(index);
					if (key !== null && key.startsWith(KeyPrefix)) {
						keys.push(key);
					}
				}
			} catch {
				return [];
			}
			return keys;
		}
		#readRecord(key) {
			try {
				const value = JSON.parse(this.#storage?.getItem(key) ?? 'null');
				if (!main_core.Type.isPlainObject(value)) {
					return null;
				}
				const {
					hash,
					leftAt
				} = value;
				if (!main_core.Type.isStringFilled(hash)) {
					return null;
				}
				return {
					hash,
					leftAt: main_core.Type.isNumber(leftAt) ? leftAt : null
				};
			} catch {
				return null;
			}
		}
		#writeRecord(fileId, record) {
			this.#writeKey(keyOf(fileId), record);
		}
		#writeKey(key, record) {
			try {
				this.#storage?.setItem(key, JSON.stringify(record));
			} catch {
			}
		}
	}
	function keyOf(fileId) {
		return `${KeyPrefix}${fileId}`;
	}
	function getSessionStorage() {
		try {
			return globalThis.sessionStorage ?? null;
		} catch {
			return null;
		}
	}
	function getWindow() {
		return main_core.Type.isObject(globalThis.window) ? globalThis.window : null;
	}
	const pageRecords = new ReloadRecords();
	function captureReloadRecords(storage, win) {
		pageRecords.capture(storage, win);
	}
	function takeReloadHash(fileId) {
		return pageRecords.takeReloadHash(fileId);
	}
	function rememberSession(fileId, hash) {
		pageRecords.rememberSession(fileId, hash);
	}
	function markLeaving(fileId) {
		pageRecords.markLeaving(fileId);
	}
	function forgetSession(fileId) {
		pageRecords.forgetSession(fileId);
	}

	const NetworkErrorCode = 'network';
	const ContentChangedErrorCode = 'content_changed';
	const PreviewErrorCode = Object.freeze({
		accessDenied: 'access_denied',
		featureDisabled: 'feature_disabled',
		rateLimited: 'preview_rate_limited',
		sizeLimit: 'DISK_MARKDOWN_RENDER_SIZE_LIMIT',
		encodingUnsupported: 'encoding_unsupported',
		renderUnavailable: 'DISK_MARKDOWN_RENDER_UNAVAILABLE',
		previewTooLarge: 'preview_too_large'
	});

	const DefaultHeartbeatSeconds = 20;
	const DefaultLivenessSeconds = 60;
	const DefaultIdleSeconds = 300;
	function mapTargetToDto(target) {
		const data = {
			fileId: target.fileId
		};
		if (main_core.Type.isStringFilled(target.uniqueCode)) {
			data.uniqueCode = target.uniqueCode;
		}
		if (main_core.Type.isStringFilled(target.externalLinkHash)) {
			data.externalLinkHash = target.externalLinkHash;
		}
		return data;
	}
	function mapSessionStateDtoToModel(dto) {
		if (!main_core.Type.isPlainObject(dto)) {
			return null;
		}
		const state = dto;
		const baseVersion = toInteger(state.baseVersion);
		if (!main_core.Type.isStringFilled(state.sessionHash) || baseVersion === null) {
			return null;
		}
		return {
			sessionHash: state.sessionHash,
			baseVersion,
			status: state.status === 'expired' ? 'expired' : 'active',
			expiresAt: main_core.Type.isString(state.expiresAt) ? state.expiresAt : '',
			idleExpiresAt: main_core.Type.isString(state.idleExpiresAt) ? state.idleExpiresAt : ''
		};
	}
	function mapRevisionDtoToModel(dto) {
		if (!main_core.Type.isPlainObject(dto)) {
			return null;
		}
		const revision = dto;
		const id = toPositiveInteger(revision.id);
		if (id === null) {
			return null;
		}
		return {
			id,
			contentUrl: main_core.Type.isString(revision.contentUrl) ? revision.contentUrl : '',
			downloadUrl: main_core.Type.isString(revision.downloadUrl) ? revision.downloadUrl : ''
		};
	}
	function mapDocumentStateDtoToModel(dto) {
		const document = main_core.Type.isPlainObject(dto) ? dto : {};
		const lock = main_core.Type.isPlainObject(document.lock) ? document.lock : {};
		return {
			versionId: toPositiveInteger(document.versionId),
			canEdit: document.canEdit === true,
			lock: {
				isLocked: lock.isLocked === true,
				lockedBy: toPositiveInteger(lock.lockedBy)
			},
			editRefusal: mapEditRefusal(document.editRefusal),
			edit: mapEditOptions(document.edit),
			pullTag: main_core.Type.isStringFilled(document.pullTag) ? document.pullTag : null,
			watch: mapWatchOptions(document.watch)
		};
	}
	function mapReadinessDtoToModel(dto) {
		if (!main_core.Type.isPlainObject(dto) || !main_core.Type.isBoolean(dto.canEdit)) {
			return null;
		}
		const readiness = dto;
		return {
			canEdit: readiness.canEdit,
			refusal: mapEditRefusal(readiness.editRefusal)
		};
	}
	function mapErrorResponseToModel(response) {
		const errors = main_core.Type.isPlainObject(response) ? response.errors : null;
		const error = main_core.Type.isArrayFilled(errors) && main_core.Type.isPlainObject(errors[0]) ? errors[0] : {};
		if (!main_core.Type.isStringFilled(error.code) || error.code === 'NETWORK_ERROR') {
			return createNetworkError();
		}
		return {
			code: error.code,
			message: main_core.Type.isString(error.message) ? error.message : '',
			customData: main_core.Type.isPlainObject(error.customData) ? error.customData : null
		};
	}
	function createNetworkError() {
		return {
			code: NetworkErrorCode,
			message: '',
			customData: null
		};
	}
	function mapWatchOptions(dto) {
		if (!main_core.Type.isPlainObject(dto)) {
			return null;
		}
		const watch = dto;
		const fileId = toPositiveInteger(watch.fileId);
		return fileId === null ? null : {
			fileId,
			uniqueCode: main_core.Type.isStringFilled(watch.uniqueCode) ? watch.uniqueCode : null
		};
	}
	function mapEditOptions(dto) {
		if (!main_core.Type.isPlainObject(dto)) {
			return null;
		}
		const edit = dto;
		const fileId = toPositiveInteger(edit.fileId);
		const maxSize = toInteger(edit.maxSize);
		if (fileId === null || maxSize === null || maxSize < 0) {
			return null;
		}
		return {
			fileId,
			uniqueCode: main_core.Type.isStringFilled(edit.uniqueCode) ? edit.uniqueCode : null,
			externalLinkHash: main_core.Type.isStringFilled(edit.externalLinkHash) ? edit.externalLinkHash : null,
			maxSize,
			heartbeatSeconds: toPositiveInteger(edit.heartbeatSeconds) ?? DefaultHeartbeatSeconds,
			livenessSeconds: toPositiveInteger(edit.livenessSeconds) ?? DefaultLivenessSeconds,
			idleSeconds: toPositiveInteger(edit.idleSeconds) ?? DefaultIdleSeconds
		};
	}
	function mapEditRefusal(dto) {
		if (!main_core.Type.isPlainObject(dto) || !main_core.Type.isStringFilled(dto.code)) {
			return null;
		}
		const refusal = dto;
		return {
			code: refusal.code,
			message: main_core.Type.isString(refusal.message) ? refusal.message : '',
			customData: main_core.Type.isPlainObject(refusal.customData) ? refusal.customData : null
		};
	}
	function toInteger(value) {
		const number = main_core.Type.isStringFilled(value) ? Number(value) : value;
		return main_core.Type.isInteger(number) ? number : null;
	}
	function toPositiveInteger(value) {
		const number = toInteger(value);
		return number !== null && number > 0 ? number : null;
	}

	const ActionPrefix = 'disk.markdownEditor.';
	const ReleaseBeaconUrl = '/bitrix/services/main/ajax.php?action=disk.markdownEditor.release';
	const markdownEditorService = Object.freeze({
		async acquire(target) {
			return runAction('acquire', mapTargetToDto(target), data => {
				const state = mapSessionStateDtoToModel(data.state);
				if (state === null || !main_core.Type.isString(data.contentBase64)) {
					return null;
				}
				const sessid = main_core.Type.isStringFilled(data.sessid) ? data.sessid : null;
				if (sessid !== null) {
					main_core.Loc.setMessage('bitrix_sessid', sessid);
				}
				return {
					state,
					contentBase64: data.contentBase64,
					sessid
				};
			});
		},
		async heartbeat(target, sessionHash, idleSeconds) {
			const payload = {
				...mapTargetToDto(target),
				sessionHash,
				idleSeconds
			};
			return runAction('heartbeat', payload, data => {
				const state = mapSessionStateDtoToModel(data.state);
				return state === null ? null : {
					state
				};
			});
		},
		async save(target, sessionHash, baseVersion, contentBase64) {
			const payload = {
				...mapTargetToDto(target),
				sessionHash,
				baseVersion,
				contentBase64
			};
			return runAction('save', payload, data => {
				const state = mapSessionStateDtoToModel(data.state);
				const revision = mapRevisionDtoToModel(data.revision);
				return state === null || revision === null ? null : {
					state,
					revision
				};
			});
		},
		async release(target, sessionHash) {
			const payload = {
				...mapTargetToDto(target),
				sessionHash
			};
			return runAction('release', payload, data => {
				if (!main_core.Type.isPlainObject(data.document)) {
					return null;
				}
				return {
					released: data.released === true,
					document: mapDocumentStateDtoToModel(data.document),
					contentUrl: main_core.Type.isStringFilled(data.contentUrl) ? data.contentUrl : null
				};
			});
		},
		async checkReadiness(target) {
			return runAction('checkReadiness', mapTargetToDto(target), mapReadinessDtoToModel);
		},
		async preview(target, contentBase64) {
			const payload = {
				...mapTargetToDto(target),
				contentBase64
			};
			return runAction('preview', payload, data => {
				if (!main_core.Type.isString(data.html)) {
					return null;
				}
				const diagrams = main_core.Type.isArray(data.diagrams) ? data.diagrams.filter(source => main_core.Type.isString(source)) : [];
				return {
					html: data.html,
					diagrams
				};
			});
		},
		sendReleaseBeacon(target, sessionHash) {
			if (!main_core.Type.isFunction(globalThis.navigator?.sendBeacon)) {
				return false;
			}
			const form = new FormData();
			form.append('sessid', main_core.Loc.getMessage('bitrix_sessid') ?? '');
			Object.entries(mapTargetToDto(target)).forEach(([name, value]) => {
				form.append(name, String(value));
			});
			form.append('sessionHash', sessionHash);
			try {
				return navigator.sendBeacon(ReleaseBeaconUrl, form);
			} catch {
				return false;
			}
		},
		async watch(target) {
			const payload = {
				fileId: target.fileId,
				uniqueCode: target.uniqueCode
			};
			return runAction('watch', payload, data => {
				return main_core.Type.isBoolean(data.watching) ? {
					watching: data.watching
				} : null;
			});
		}
	});
	async function runAction(name, data, map) {
		let response = null;
		try {
			response = await main_core.ajax.runAction(`${ActionPrefix}${name}`, {
				data
			});
		} catch (failure) {
			return {
				success: false,
				error: mapErrorResponseToModel(failure)
			};
		}
		const dto = main_core.Type.isPlainObject(response) ? response.data : null;
		const mapped = main_core.Type.isPlainObject(dto) ? map(dto) : null;
		if (mapped === null) {
			return {
				success: false,
				error: createNetworkError()
			};
		}
		return {
			success: true,
			data: mapped
		};
	}

	const browserScheduler = Object.freeze({
		now: () => Date.now(),
		setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
		clearTimeout: id => {
			globalThis.clearTimeout(id);
		}
	});

	const WatchIntervalMs = 600_000;
	class NewVersionNotice {
		#scheduler;
		#renew;
		#reload;
		#getCurrentUserId;
		#watch = null;
		#isEditing = false;
		#suppressOwnUntil = 0;
		#notice = null;
		constructor(deps = {}) {
			this.#scheduler = deps.scheduler ?? browserScheduler;
			this.#renew = deps.watch ?? (target => markdownEditorService.watch(target));
			this.#reload = deps.reload ?? (() => {
				globalThis.location.reload();
			});
			this.#getCurrentUserId = deps.getCurrentUserId ?? getCurrentUserId;
		}
		watch(watch) {
			if (this.#watch !== null || !main_core.Type.isStringFilled(watch.pullTag) || watch.objectId <= 0) {
				return;
			}
			this.#watch = watch;
			if (watch.target !== null) {
				void this.#renewWatch(watch.target);
			}
		}
		async #renewWatch(target) {
			let result = null;
			try {
				result = await this.#renew(target);
			} catch {
				result = null;
			}
			if (result?.success === true && !result.data.watching) {
				return;
			}
			this.#scheduler.setTimeout(() => {
				void this.#renewWatch(target);
			}, WatchIntervalMs);
		}
		setEditing(isEditing) {
			this.#isEditing = isEditing;
		}
		suppressOwnUntil(timestamp) {
			this.#suppressOwnUntil = Math.max(this.#suppressOwnUntil, timestamp);
		}
		applyFromPull(objectId, updatedBy) {
			if (this.#watch === null || this.#notice !== null || objectId !== this.#watch.objectId) {
				return;
			}
			if (this.#isOwn(updatedBy) && (this.#isEditing || this.#scheduler.now() < this.#suppressOwnUntil)) {
				return;
			}
			this.#notice = this.#render();
			this.#watch.onShow(this.#notice);
		}
		isShown() {
			return this.#notice !== null;
		}
		#isOwn(updatedBy) {
			const userId = this.#getCurrentUserId();
			return updatedBy !== null && userId > 0 && updatedBy === userId;
		}
		#render() {
			const text = main_core.Tag.render`<span class="disk-md-viewer-page__notice-text"></span>`;
			text.textContent = main_core.Loc.getMessage('DISK_MARKDOWN_PAGE_NEW_VERSION') ?? '';
			const reload = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				size: ui_buttons.ButtonSize.SMALL,
				collapsedIcon: '',
				text: main_core.Loc.getMessage('DISK_MARKDOWN_PAGE_NEW_VERSION_RELOAD') ?? '',
				className: 'disk-md-viewer-page__notice-reload',
				dataset: {
					testid: 'disk-md-viewer-new-version-reload'
				}
			}).render();
			main_core.Event.bind(reload, 'click', () => {
				this.#reload();
			});
			const content = main_core.Tag.render`
			<div class="disk-md-viewer-page__notice-content">${text}${reload}</div>
		`;
			const alert = new ui_system_alert.Alert({
				design: ui_system_alert.AlertDesign.tinted,
				content
			}).render();
			const notice = main_core.Tag.render`
			<div class="disk-md-viewer-page__notice" role="status" data-testid="disk-md-viewer-new-version"></div>
		`;
			main_core.Dom.append(alert, notice);
			return notice;
		}
	}
	function getCurrentUserId() {
		const userId = Number(main_core.Loc.getMessage('USER_ID'));
		return Number.isInteger(userId) ? userId : 0;
	}
	const pageNewVersionNotice = new NewVersionNotice();

	const ModuleId$1 = 'disk';
	const Command$1 = 'markdownContentUpdated';
	class ContentUpdatedPullHandler {
		getModuleId() {
			return ModuleId$1;
		}
		getMap() {
			return {
				[Command$1]: this.#handleContentUpdated
			};
		}
		#handleContentUpdated = params => {
			if (!main_core.Type.isPlainObject(params)) {
				return;
			}
			const {
				objectId: rawObjectId,
				updatedBy
			} = params;
			const objectId = toId(rawObjectId);
			if (objectId === null) {
				return;
			}
			pageNewVersionNotice.applyFromPull(objectId, toId(updatedBy));
		};
	}
	let isSubscribed$1 = false;
	function subscribeToContentUpdated() {
		if (isSubscribed$1) {
			return true;
		}
		const pull = main_core.Reflection.getClass('BX.PULL');
		if (pull === null || !main_core.Type.isFunction(pull.subscribe)) {
			return false;
		}
		pull.subscribe(new ContentUpdatedPullHandler());
		isSubscribed$1 = true;
		return true;
	}
	function toId(value) {
		const number = main_core.Type.isStringFilled(value) ? Number(value) : value;
		return main_core.Type.isInteger(number) && number > 0 ? number : null;
	}
	subscribeToContentUpdated();

	const BusyRefusalCode = 'session_busy';
	const AfterExpiryMs = 1000;
	const waits = new Set();
	function notifyEditReleased(objectId) {
		[...waits].forEach(wait => {
			wait.applyReleased(objectId);
		});
	}
	class UnlockWait {
		#options;
		#timer = null;
		#isWaiting = false;
		#generation = 0;
		constructor(options) {
			this.#options = options;
		}
		wait(refusal) {
			this.stop();
			if (refusal?.code !== BusyRefusalCode) {
				return;
			}
			this.#isWaiting = true;
			waits.add(this);
			const expiresIn = refusal.customData?.expiresIn;
			if (main_core.Type.isInteger(expiresIn) && expiresIn >= 0) {
				this.#schedule(expiresIn * 1000 + AfterExpiryMs);
			}
		}
		stop() {
			this.#isWaiting = false;
			this.#generation += 1;
			waits.delete(this);
			if (this.#timer !== null) {
				this.#options.scheduler.clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
		isWaiting() {
			return this.#isWaiting;
		}
		applyReleased(objectId) {
			if (!this.#isWaiting || this.#options.objectId === null || objectId !== this.#options.objectId) {
				return;
			}
			this.stop();
			this.#options.onReadiness({
				canEdit: true,
				refusal: null
			});
		}
		#schedule(delayMs) {
			this.#timer = this.#options.scheduler.setTimeout(() => {
				this.#timer = null;
				void this.#check();
			}, delayMs);
		}
		async #check() {
			const generation = this.#generation;
			const result = await this.#options.check();
			if (generation !== this.#generation) {
				return;
			}
			if (result.success) {
				this.stop();
				this.#options.onReadiness(result.data);
				return;
			}
			if (result.error.code === NetworkErrorCode) {
				this.#schedule(this.#options.retryMs);
				return;
			}
			this.stop();
		}
	}

	const ModuleId = 'disk';
	const Command = 'markdownEditorReleased';
	class EditReleasedPullHandler {
		getModuleId() {
			return ModuleId;
		}
		getMap() {
			return {
				[Command]: this.#handleReleased
			};
		}
		#handleReleased = params => {
			const raw = main_core.Type.isPlainObject(params) ? params.objectId : null;
			const objectId = main_core.Type.isStringFilled(raw) ? Number(raw) : raw;
			if (!main_core.Type.isInteger(objectId) || objectId <= 0) {
				return;
			}
			notifyEditReleased(objectId);
		};
	}
	let isSubscribed = false;
	function subscribeToEditReleased() {
		if (isSubscribed) {
			return true;
		}
		const pull = main_core.Reflection.getClass('BX.PULL');
		if (pull === null || !main_core.Type.isFunction(pull.subscribe)) {
			return false;
		}
		pull.subscribe(new EditReleasedPullHandler());
		isSubscribed = true;
		return true;
	}
	subscribeToEditReleased();

	const ErrorCode = Object.freeze({
		SizeLimit: 'DISK_MARKDOWN_RENDER_SIZE_LIMIT',
		ViewerDisabled: 'DISK_MARKDOWN_VIEWER_DISABLED',
		RenderUnavailable: 'DISK_MARKDOWN_RENDER_UNAVAILABLE'
	});
	const ErrorKind = Object.freeze({
		SizeLimit: 'sizeLimit',
		Unavailable: 'unavailable',
		Generic: 'generic'
	});

	const StylePattern = /<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;
	function chooseDocumentModel(edit, renderHtml) {
		if (edit?.preview !== true) {
			return 'frame';
		}
		const threshold = Math.min(edit.previewMaxSize ?? edit.maxSize, edit.maxSize);
		const bytes = new TextEncoder().encode(renderHtml.replaceAll(StylePattern, '')).length;
		return bytes <= threshold ? 'area' : 'frame';
	}

	async function loadDocument(contentUrl) {
		if (!main_core.Type.isStringFilled(contentUrl)) {
			return {
				success: false,
				errorCode: null
			};
		}
		try {
			const render = await disk_viewer_markdownDocument.loadMarkdownRender(contentUrl);
			return {
				success: true,
				render,
				blocks: await disk_viewer_markdownDocument.renderDiagramBlocks(render.diagrams)
			};
		} catch (error) {
			return {
				success: false,
				errorCode: error instanceof disk_viewer_markdownDocument.MarkdownDocumentError ? error.code : null
			};
		}
	}

	const EditTimingDefaults = Object.freeze({
		heartbeatSeconds: 20,
		livenessSeconds: 60,
		idleSeconds: 300
	});
	function normalizeDocumentState(raw) {
		const document = main_core.Type.isPlainObject(raw) ? raw : {};
		const lock = main_core.Type.isPlainObject(document.lock) ? document.lock : {};
		return {
			versionId: toIdOrNull(document.versionId),
			canEdit: document.canEdit === true,
			lock: {
				isLocked: lock.isLocked === true,
				lockedBy: toIdOrNull(lock.lockedBy)
			},
			editRefusal: normalizeEditRefusal(document.editRefusal),
			edit: normalizeEditOptions(document.edit),
			pullTag: main_core.Type.isStringFilled(document.pullTag) ? document.pullTag : null,
			watch: normalizeWatchOptions(document.watch)
		};
	}
	function normalizeWatchOptions(raw) {
		if (!main_core.Type.isPlainObject(raw)) {
			return null;
		}
		const watch = raw;
		const fileId = toIdOrNull(watch.fileId);
		return fileId === null ? null : {
			fileId,
			uniqueCode: main_core.Type.isStringFilled(watch.uniqueCode) ? watch.uniqueCode : null
		};
	}
	function normalizeEditOptions(raw) {
		if (!main_core.Type.isPlainObject(raw)) {
			return null;
		}
		const edit = raw;
		const fileId = toIdOrNull(edit.fileId);
		const maxSize = toIntegerOrNull(edit.maxSize);
		if (fileId === null || maxSize === null || maxSize < 0) {
			return null;
		}
		const previewMaxSize = toIntegerOrNull(edit.previewMaxSize);
		return {
			fileId,
			uniqueCode: main_core.Type.isStringFilled(edit.uniqueCode) ? edit.uniqueCode : null,
			externalLinkHash: main_core.Type.isStringFilled(edit.externalLinkHash) ? edit.externalLinkHash : null,
			maxSize,
			heartbeatSeconds: toIdOrNull(edit.heartbeatSeconds) ?? EditTimingDefaults.heartbeatSeconds,
			livenessSeconds: toIdOrNull(edit.livenessSeconds) ?? EditTimingDefaults.livenessSeconds,
			idleSeconds: toIdOrNull(edit.idleSeconds) ?? EditTimingDefaults.idleSeconds,
			...(edit.preview === true ? {
				preview: true
			} : {}),
			...(previewMaxSize !== null && previewMaxSize >= 0 ? {
				previewMaxSize
			} : {})
		};
	}
	function normalizeEditRefusal(raw) {
		if (!main_core.Type.isPlainObject(raw) || !main_core.Type.isStringFilled(raw.code)) {
			return null;
		}
		const refusal = raw;
		return {
			code: refusal.code,
			message: main_core.Type.isString(refusal.message) ? refusal.message : '',
			customData: main_core.Type.isPlainObject(refusal.customData) ? refusal.customData : null
		};
	}
	function createPageState(document) {
		return {
			mode: 'view',
			status: 'loading',
			errorCode: null,
			document
		};
	}
	function markReady(state) {
		return {
			...state,
			status: 'ready',
			errorCode: null
		};
	}
	function markFailed(state, errorCode) {
		return {
			...state,
			status: 'error',
			errorCode: main_core.Type.isStringFilled(errorCode) ? errorCode : null
		};
	}
	function withDocument(state, document) {
		return {
			...state,
			document
		};
	}
	function enterEdit(state) {
		if (state.document.edit === null || state.mode === 'edit') {
			return state;
		}
		return {
			...state,
			mode: 'edit'
		};
	}
	function leaveEdit(state) {
		return state.mode === 'view' ? state : {
			...state,
			mode: 'view'
		};
	}
	function getErrorKind(state) {
		switch (state.errorCode) {
			case ErrorCode.SizeLimit:
				return ErrorKind.SizeLimit;
			case ErrorCode.ViewerDisabled:
			case ErrorCode.RenderUnavailable:
				return ErrorKind.Unavailable;
			default:
				return ErrorKind.Generic;
		}
	}
	function toIdOrNull(value) {
		const id = toIntegerOrNull(value);
		return id !== null && id > 0 ? id : null;
	}
	function toIntegerOrNull(value) {
		const number = main_core.Type.isStringFilled(value) ? Number(value) : value;
		return main_core.Type.isInteger(number) ? number : null;
	}

	const WINDOW = 3;
	const DIAGRAM_CLASS$1 = 'disk-markdown-diagram';
	const TAG_TYPES = {
		h1: 'heading',
		h2: 'heading',
		h3: 'heading',
		h4: 'heading',
		h5: 'heading',
		h6: 'heading',
		p: 'paragraph',
		ul: 'list',
		ol: 'list',
		blockquote: 'blockquote',
		pre: 'code',
		table: 'table',
		hr: 'rule'
	};
	function docBlockType(element) {
		if ([...element.classList].some(name => name.startsWith(DIAGRAM_CLASS$1))) {
			return 'diagram';
		}
		return TAG_TYPES[element.localName] ?? 'html';
	}
	function mapBlocks(editor, doc) {
		const map = Array.from({
			length: editor.length
		}, () => null);
		let editorIndex = 0;
		let docIndex = 0;
		while (editorIndex < editor.length && docIndex < doc.length) {
			if (editor[editorIndex].type === doc[docIndex].type) {
				map[editorIndex] = docIndex;
				editorIndex++;
				docIndex++;
				continue;
			}
			const skip = findResync(editor, doc, editorIndex, docIndex);
			editorIndex += skip?.editor ?? 1;
			docIndex += skip?.doc ?? 1;
		}
		return map;
	}
	function findResync(editor, doc, editorIndex, docIndex) {
		let best = null;
		for (let editorSkip = 0; editorSkip <= WINDOW; editorSkip++) {
			for (let docSkip = 0; docSkip <= WINDOW; docSkip++) {
				const editorBlock = editor[editorIndex + editorSkip];
				const docBlock = doc[docIndex + docSkip];
				if (editorSkip === 0 && docSkip === 0 || !editorBlock || !docBlock || editorBlock.type !== docBlock.type) {
					continue;
				}
				if (best === null || editorSkip + docSkip < best.editor + best.doc || editorSkip + docSkip === best.editor + best.doc && Math.max(editorSkip, docSkip) < Math.max(best.editor, best.doc)) {
					best = {
						editor: editorSkip,
						doc: docSkip
					};
				}
			}
		}
		return best;
	}
	function buildSyncMap(editor, doc) {
		const lines = [1];
		const heights = [0];
		const add = (line, y) => {
			lines.push(Math.max(line, lines[lines.length - 1]));
			heights.push(Math.max(y, heights[heights.length - 1]));
		};
		let tailFrom = 1;
		mapBlocks(editor.blocks, doc.blocks).forEach((docIndex, editorIndex) => {
			if (docIndex === null) {
				return;
			}
			const editorBlock = editor.blocks[editorIndex];
			const docBlock = doc.blocks[docIndex];
			add(editorBlock.fromLine, docBlock.top);
			add(editorBlock.toLine + 1, docBlock.bottom);
			tailFrom = editorBlock.toLine + 1;
		});
		const lineCount = Math.max(0, editor.lineCount);
		add(lineCount + 1, doc.height);
		return {
			toDocY: position => interpolate(lines, heights, position.line + position.fraction),
			toEditorLine: y => toLinePosition(interpolate(heights, lines, y), lineCount),
			approximateFromLine: editor.complete ? null : tailFrom
		};
	}
	function interpolate(xs, ys, x) {
		let low = 0;
		let high = xs.length;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (xs[middle] > x) {
				high = middle;
			} else {
				low = middle + 1;
			}
		}
		if (low === xs.length) {
			return ys[ys.length - 1];
		}
		if (low === 0) {
			return ys[0];
		}
		const from = low - 1;
		return ys[from] + (x - xs[from]) / (xs[low] - xs[from]) * (ys[low] - ys[from]);
	}
	function toLinePosition(value, lineCount) {
		const line = Math.min(Math.max(1, lineCount), Math.max(1, Math.floor(value)));
		return {
			line,
			fraction: Math.min(1, Math.max(0, value - line))
		};
	}

	function readDocumentAnchor(measurement, scrollTop) {
		const {
			blocks
		} = measurement;
		if (blocks.length === 0) {
			return null;
		}
		let index = blocks.findIndex(block => block.bottom > scrollTop);
		if (index === -1) {
			index = blocks.length - 1;
		}
		const block = blocks[index];
		const height = block.bottom - block.top;
		const fraction = height > 0 ? (scrollTop - block.top) / height : 0;
		return {
			index,
			fraction: Math.min(1, Math.max(0, fraction))
		};
	}
	function anchorToScrollTop(measurement, anchor) {
		const {
			blocks
		} = measurement;
		if (blocks.length === 0) {
			return 0;
		}
		const block = blocks[Math.min(Math.max(0, anchor.index), blocks.length - 1)];
		return block.top + anchor.fraction * (block.bottom - block.top);
	}
	function editorLineForAnchor(blocks, measurement, anchor) {
		return buildSyncMap(blocks, measurement).toEditorLine(anchorToScrollTop(measurement, anchor));
	}
	function anchorForEditorLine(blocks, measurement, line) {
		const y = buildSyncMap(blocks, measurement).toDocY(line);
		return readDocumentAnchor(measurement, y) ?? {
			index: 0,
			fraction: 0
		};
	}

	const PLACEHOLDER = /\[\[DISK_MERMAID_PLACEHOLDER::(\d+)]]/g;
	const DIAGRAM_CLASS = 'disk-markdown-diagram';
	const DIAGRAM_ERROR_CLASS = 'disk-markdown-diagram--error';
	const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
	const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
	const ELEMENTS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'img', 'a', 'em', 'strong', 'del', 's', 'br', 'span', 'div']);
	const DROPPED = new Set(['script', 'style', 'link', 'meta', 'base', 'title', 'head', 'template', 'noscript', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'svg', 'math', 'video', 'audio', 'source', 'track', 'picture', 'canvas', 'form', 'input', 'button', 'select', 'option', 'optgroup', 'textarea', 'datalist', 'output', 'dialog', 'portal', 'slot']);
	const ATTRIBUTES = {
		ol: ['start'],
		th: ['colspan', 'rowspan', 'width', 'height'],
		td: ['colspan', 'rowspan', 'width', 'height'],
		table: ['width', 'height'],
		img: ['width', 'height']
	};
	const NUMBER = /^\s*-?\d+(\.\d+)?%?\s*$/;
	const SVG_SIZE = /^[\d\s.,%a-z-]*$/i;
	const SVG_MAX_WIDTH = /max-width:\s*(\d+(?:\.\d+)?)px/i;
	const BASE_STYLE = `
	:host { all: initial; }
	html {
		display: block;
		font-family: initial;
		font-size: medium;
		font-style: normal;
		font-weight: normal;
		line-height: normal;
		color-scheme: normal;
		direction: ltr;
		writing-mode: horizontal-tb;
	}
`;
	function fetchWithoutCredentials(url) {
		return fetch(url, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer'
		}).then(response => {
			if (!response.ok) {
				throw new Error(`Image request failed: ${response.status}`);
			}
			return response.blob();
		});
	}
	class MeasureCopy {
		#host;
		#fetchImage;
		#listeners = [];
		#documentStyle;
		#html;
		#body;
		#objectUrls = [];
		#generation = 0;
		#isDestroyed = false;
		constructor(host, options = {}) {
			this.#host = host;
			this.#fetchImage = options.fetchImage ?? fetchWithoutCredentials;
			main_core.Dom.style(host, {
				all: 'initial',
				display: 'block',
				visibility: 'hidden',
				contain: 'strict',
				position: 'absolute',
				top: '0',
				left: '0',
				width: '0',
				height: '0',
				'pointer-events': 'none'
			});
			main_core.Dom.attr(host, {
				inert: '',
				'aria-hidden': 'true'
			});
			const baseStyle = document.createElement('style');
			baseStyle.textContent = BASE_STYLE;
			this.#documentStyle = document.createElement('style');
			this.#html = document.createElement('html');
			this.#body = document.createElement('body');
			main_core.Dom.append(this.#body, this.#html);
			appendNode(host.attachShadow({
				mode: 'open'
			}), baseStyle, this.#documentStyle, this.#html);
		}
		measure(serverHtml, diagramBlocks, width) {
			if (this.#isDestroyed) {
				return Promise.resolve({
					height: 0,
					blocks: []
				});
			}
			this.#generation++;
			this.#releaseObjectUrls();
			main_core.Dom.style(this.#host, 'width', `${Math.max(0, width)}px`);
			const source = new DOMParser().parseFromString(serverHtml, 'text/html');
			this.#documentStyle.textContent = documentCss(source);
			main_core.Dom.clean(this.#body);
			this.#copyChildren(source.body, this.#body, diagramBlocks);
			return Promise.resolve(this.#read());
		}
		onRemeasure(listener) {
			this.#listeners.push(listener);
		}
		destroy() {
			this.#isDestroyed = true;
			this.#generation++;
			this.#listeners.length = 0;
			this.#releaseObjectUrls();
			this.#documentStyle.textContent = '';
			main_core.Dom.clean(this.#body);
		}
		#read() {
			const html = this.#html;
			const origin = html.getBoundingClientRect().top;
			const blocks = [...this.#body.children].map(child => {
				const rect = child.getBoundingClientRect();
				return {
					type: docBlockType(child),
					top: rect.top - origin,
					bottom: rect.bottom - origin
				};
			});
			const htmlRect = html.getBoundingClientRect();
			return {
				height: Math.max(htmlRect.height, html.scrollHeight),
				blocks
			};
		}
		#remeasure(generation) {
			if (generation !== this.#generation) {
				return;
			}
			const measurement = this.#read();
			this.#listeners.forEach(listener => listener(measurement));
		}
		#copyChildren(source, target, diagramBlocks) {
			for (const child of source.childNodes) {
				if (child.nodeType === Node.TEXT_NODE) {
					this.#copyText(child.textContent ?? '', target, diagramBlocks);
				} else if (child.nodeType === Node.ELEMENT_NODE) {
					this.#copyElement(child, target, diagramBlocks);
				}
			}
		}
		#copyText(text, target, diagramBlocks) {
			let from = 0;
			for (const match of text.matchAll(PLACEHOLDER)) {
				const block = diagramBlocks[Number(match[1])];
				if (block === undefined) {
					continue;
				}
				appendText(target, text.slice(from, match.index));
				appendNode(target, diagramElement(block));
				from = match.index + match[0].length;
			}
			appendText(target, text.slice(from));
		}
		#copyElement(source, target, diagramBlocks) {
			const name = source.localName;
			if (source.namespaceURI !== HTML_NAMESPACE || DROPPED.has(name)) {
				return;
			}
			if (!ELEMENTS.has(name)) {
				this.#copyChildren(source, target, diagramBlocks);
				return;
			}
			const element = document.createElement(name);
			for (const attribute of ATTRIBUTES[name] ?? []) {
				const value = source.getAttribute(attribute);
				if (value !== null && NUMBER.test(value)) {
					element.setAttribute(attribute, value.trim());
				}
			}
			if (name === 'img') {
				this.#setImageSource(element, source.getAttribute('src'));
			}
			this.#copyChildren(source, element, diagramBlocks);
			appendNode(target, element);
		}
		#setImageSource(image, src) {
			const url = imageUrl(src);
			if (url === null) {
				return;
			}
			const generation = this.#generation;
			const remeasure = () => this.#remeasure(generation);
			main_core.Event.bind(image, 'load', remeasure);
			main_core.Event.bind(image, 'error', remeasure);
			if (url.origin !== window.location.origin) {
				main_core.Dom.attr(image, {
					referrerpolicy: 'no-referrer',
					src: url.href
				});
				return;
			}
			this.#fetchImage(url.href).then(blob => {
				if (generation !== this.#generation) {
					return;
				}
				const objectUrl = URL.createObjectURL(blob);
				this.#objectUrls.push(objectUrl);
				main_core.Dom.attr(image, 'src', objectUrl);
			}).catch(() => {
			});
		}
		#releaseObjectUrls() {
			this.#objectUrls.forEach(objectUrl => URL.revokeObjectURL(objectUrl));
			this.#objectUrls = [];
		}
	}
	function appendNode(target, ...nodes) {
		nodes.forEach(node => target.appendChild(node));
	}
	function appendText(target, text) {
		if (text !== '') {
			appendNode(target, document.createTextNode(text));
		}
	}
	function documentCss(source) {
		const style = source.head?.querySelector(':scope > style');
		return (style?.textContent ?? '').replaceAll(/@import/gi, '@disabled-import').replaceAll(/url\s*\(/gi, 'disabled-url(');
	}
	function imageUrl(src) {
		if (src === null || src.trim() === '') {
			return null;
		}
		try {
			const url = new URL(src.trim(), document.baseURI);
			return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
		} catch {
			return null;
		}
	}
	function diagramElement(blockHtml) {
		const source = new DOMParser().parseFromString(blockHtml, 'text/html').body.firstElementChild;
		if (source?.localName === 'pre' && main_core.Dom.hasClass(source, DIAGRAM_ERROR_CLASS)) {
			const pre = document.createElement('pre');
			main_core.Dom.addClass(pre, DIAGRAM_ERROR_CLASS);
			pre.textContent = source.textContent;
			return pre;
		}
		const block = document.createElement('div');
		main_core.Dom.addClass(block, DIAGRAM_CLASS);
		const drawing = source && main_core.Dom.hasClass(source, DIAGRAM_CLASS) ? source.querySelector(':scope > svg') : null;
		if (!drawing) {
			return block;
		}
		const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
		for (const attribute of ['width', 'height', 'viewBox', 'preserveAspectRatio']) {
			const value = drawing.getAttribute(attribute);
			if (value !== null && SVG_SIZE.test(value)) {
				svg.setAttribute(attribute, value);
			}
		}
		const maxWidth = SVG_MAX_WIDTH.exec(drawing.getAttribute('style') ?? '');
		if (maxWidth !== null) {
			svg.setAttribute('style', `max-width: ${maxWidth[1]}px`);
		}
		appendNode(block, svg);
		return block;
	}

	const FrameMarginPx = 64;
	const FrameTestId = 'disk-md-viewer-frame';
	const FrameClass = 'disk-md-viewer-page__document-frame';
	const PendingFrameClass = 'disk-md-viewer-page__document-frame--pending';
	const ModelClass = Object.freeze({
		area: 'disk-md-viewer-page__document--area',
		frame: 'disk-md-viewer-page__document--frame'
	});
	class DocumentArea {
		#win;
		#name;
		#element;
		#measureHost;
		#measureCopy;
		#resizeObserver = null;
		#listeners = [];
		#shown = null;
		#pending = null;
		#premeasured = null;
		#width = 0;
		#generation = 0;
		#isDestroyed = false;
		constructor(options) {
			this.#win = options.win;
			this.#name = options.name;
			this.#element = main_core.Tag.render`
			<section
				class="disk-md-viewer-page__document"
				role="region"
				tabindex="0"
				data-testid="disk-md-document"
			></section>
		`;
			this.setLabel(options.label);
			this.#measureHost = main_core.Tag.render`<div></div>`;
			main_core.Dom.append(this.#measureHost, this.#element);
			this.#measureCopy = new MeasureCopy(this.#measureHost);
			this.#measureCopy.onRemeasure(measurement => {
				this.#applyMeasurement(measurement);
			});
			this.#observeResize();
		}
		getElement() {
			return this.#element;
		}
		setLabel(text) {
			main_core.Dom.attr(this.#element, 'aria-label', text);
		}
		async show(render, model) {
			if (this.#isDestroyed) {
				return false;
			}
			this.#generation++;
			const generation = this.#generation;
			this.#dropPending();
			const width = this.#element.clientWidth;
			this.#width = width;
			const measurement = model === 'area' ? await this.#measure(render, width) : null;
			if (generation !== this.#generation) {
				return false;
			}
			const frame = disk_viewer_markdownDocument.createMarkdownFrame(disk_viewer_markdownDocument.applyDiagramBlocks(render.html, render.blocks), this.#name);
			main_core.Dom.addClass(frame, [FrameClass, PendingFrameClass]);
			main_core.Dom.attr(frame, 'tabindex', '-1');
			if (measurement !== null) {
				setFrameHeight(frame, measurement);
			}
			return new Promise(resolve => {
				const pending = {
					frame,
					render,
					model,
					measurement,
					width,
					settle: resolve
				};
				this.#pending = pending;
				main_core.Event.bind(frame, 'load', () => {
					this.#swap(pending);
				});
				main_core.Dom.append(frame, this.#element);
			});
		}
		getFrame() {
			return this.#shown?.frame ?? null;
		}
		getModel() {
			return this.#shown?.model ?? null;
		}
		getMeasurement() {
			return this.#shown?.measurement ?? null;
		}
		onMeasured(listener) {
			this.#listeners.push(listener);
			return () => {
				this.#listeners = this.#listeners.filter(item => item !== listener);
			};
		}
		async remeasure() {
			const shown = this.#shown;
			if (shown === null || shown.model !== 'area') {
				return;
			}
			const width = this.#element.clientWidth;
			this.#width = width;
			const measurement = await this.#measure(shown.render, width);
			if (this.#shown === shown && this.#pending === null) {
				shown.width = width;
				this.#applyMeasurement(measurement);
			}
		}
		async premeasure(width) {
			const shown = this.#shown;
			if (shown === null || shown.model !== 'area') {
				return;
			}
			const measurement = await this.#measureCopy.measure(shown.render.html, shown.render.blocks, width);
			if (this.#shown === shown) {
				this.#premeasured = {
					render: shown.render,
					width,
					measurement
				};
			}
		}
		readAnchor() {
			const measurement = this.getMeasurement();
			return measurement === null ? null : readDocumentAnchor(measurement, this.#element.scrollTop);
		}
		applyAnchor(anchor) {
			const measurement = this.getMeasurement();
			if (measurement !== null) {
				this.#element.scrollTop = anchorToScrollTop(measurement, anchor);
			}
		}
		getScroller() {
			const shown = this.#shown;
			return shown !== null && shown.model === 'frame' ? shown.frame : this.#element;
		}
		setHidden(isHidden) {
			main_core.Dom.style(this.#element, 'display', isHidden ? 'none' : null);
		}
		setInert(isInert) {
			this.#element.inert = isInert;
		}
		clear() {
			this.#generation++;
			this.#dropPending();
			const shown = this.#shown;
			this.#shown = null;
			this.#premeasured = null;
			shown?.frame.remove();
			main_core.Dom.removeClass(this.#element, Object.values(ModelClass));
			this.#element.scrollTop = 0;
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.clear();
			this.#isDestroyed = true;
			this.#listeners = [];
			this.#resizeObserver?.disconnect();
			this.#resizeObserver = null;
			this.#measureCopy.destroy();
			this.#element.remove();
		}
		#swap(pending) {
			if (this.#pending !== pending) {
				return;
			}
			const previous = this.#shown?.frame ?? null;
			const hadFocus = previous !== null && previous.ownerDocument.activeElement === previous;
			this.#pending = null;
			this.#shown = pending;
			this.#premeasured = null;
			main_core.Dom.removeClass(pending.frame, PendingFrameClass);
			main_core.Dom.attr(pending.frame, 'data-testid', FrameTestId);
			main_core.Dom.removeClass(this.#element, Object.values(ModelClass));
			main_core.Dom.addClass(this.#element, ModelClass[pending.model]);
			previous?.remove();
			if (hadFocus) {
				this.#element.focus({
					preventScroll: true
				});
			}
			pending.settle(true);
			if (pending.measurement !== null) {
				this.#notify(pending.measurement);
			}
			if (pending.model === 'area' && this.#width !== pending.width && this.#width !== 0) {
				void this.remeasure();
			}
		}
		#dropPending() {
			const pending = this.#pending;
			this.#pending = null;
			pending?.frame.remove();
			pending?.settle(false);
		}
		async #measure(render, width) {
			const premeasured = this.#premeasured;
			if (premeasured !== null && premeasured.render === render && premeasured.width === width) {
				return premeasured.measurement;
			}
			return this.#measureCopy.measure(render.html, render.blocks, width);
		}
		#applyMeasurement(measurement) {
			const target = this.#pending ?? this.#shown;
			if (target === null || target.model !== 'area') {
				return;
			}
			target.measurement = measurement;
			setFrameHeight(target.frame, measurement);
			if (target === this.#shown) {
				this.#notify(measurement);
			}
		}
		#notify(measurement) {
			this.#listeners.forEach(listener => listener(measurement));
		}
		#observeResize() {
			const Observer = this.#win.ResizeObserver ?? globalThis.ResizeObserver;
			if (!main_core.Type.isFunction(Observer)) {
				return;
			}
			this.#resizeObserver = new Observer(() => {
				this.#onResize();
			});
			this.#resizeObserver.observe(this.#element);
		}
		#onResize() {
			const width = this.#element.clientWidth;
			if (width === this.#width || width === 0) {
				return;
			}
			this.#width = width;
			if (this.#pending === null) {
				void this.remeasure();
			}
		}
	}
	function setFrameHeight(frame, measurement) {
		main_core.Dom.style(frame, 'height', `${Math.ceil(measurement.height) + FrameMarginPx}px`);
	}

	const DefaultDelayMs$1 = 5000;
	const DefaultMaxWaitMs$1 = 30000;
	class Autosave {
		#getText;
		#write;
		#scheduler;
		#delayMs;
		#maxWaitMs;
		#onStatus;
		#lastSavedText = '';
		#hasSaved = false;
		#isStarted = false;
		#isStopped = false;
		#isDisposed = false;
		#timerId = null;
		#maxWaitTimerId = null;
		#inFlight = null;
		#isWriteDue = false;
		#status = {
			state: 'autosave'
		};
		constructor(options) {
			this.#getText = options.getText;
			this.#write = options.write;
			this.#scheduler = options.scheduler;
			this.#delayMs = options.delayMs ?? DefaultDelayMs$1;
			this.#maxWaitMs = options.maxWaitMs ?? DefaultMaxWaitMs$1;
			this.#onStatus = options.onStatus;
		}
		start(savedText) {
			this.#cancelTimers();
			this.#lastSavedText = savedText;
			this.#hasSaved = false;
			this.#isStarted = true;
			this.#isStopped = false;
			this.#isDisposed = false;
			this.#isWriteDue = false;
			this.#setStatus({
				state: 'autosave'
			});
		}
		notifyChange() {
			if (!this.#isActive() || this.#isStopped) {
				return;
			}
			this.#cancelTimer();
			this.#timerId = this.#scheduler.setTimeout(() => {
				this.#timerId = null;
				this.#onTimer();
			}, this.#delayMs);
			this.#maxWaitTimerId ??= this.#scheduler.setTimeout(() => {
				this.#maxWaitTimerId = null;
				this.#cancelTimer();
				this.#onTimer();
			}, this.#maxWaitMs);
			if (this.#inFlight === null && this.#status.state !== 'autosave') {
				this.#setStatus({
					state: 'autosave'
				});
			}
		}
		async flush() {
			if (!this.#isActive()) {
				return 'clean';
			}
			this.#cancelTimers();
			while (this.#inFlight !== null) {
				const isWritten = await this.#inFlight;
				if (!isWritten) {
					return 'failed';
				}
			}
			if (!this.#isActive()) {
				return 'clean';
			}
			if (this.#getText() === this.#lastSavedText) {
				this.#isStopped = false;
				if (this.#status.state === 'failed') {
					this.#setStatus({
						state: 'saved'
					});
				}
				return 'clean';
			}
			return (await this.#runWrite()) ? 'saved' : 'failed';
		}
		stop(message, code = '') {
			if (!this.#isActive()) {
				return;
			}
			this.#isStopped = true;
			this.#isWriteDue = false;
			this.#cancelTimers();
			this.#setStatus({
				state: 'failed',
				errorMessage: message,
				errorCode: code
			});
		}
		hasUnsavedChanges() {
			if (!this.#isActive()) {
				return false;
			}
			return this.#inFlight !== null || this.#getText() !== this.#lastSavedText;
		}
		isStopped() {
			return this.#isStopped;
		}
		getStatus() {
			return this.#status;
		}
		dispose() {
			this.#cancelTimers();
			this.#isDisposed = true;
			this.#isWriteDue = false;
		}
		#onTimer() {
			if (this.#inFlight !== null) {
				this.#isWriteDue = true;
				return;
			}
			void this.#writeIfDirty();
		}
		async #writeIfDirty() {
			if (!this.#isActive() || this.#isStopped) {
				return;
			}
			if (this.#getText() === this.#lastSavedText) {
				this.#cancelMaxWaitTimer();
				this.#setStatus({
					state: this.#hasSaved ? 'saved' : 'autosave'
				});
				return;
			}
			await this.#runWrite();
		}
		#runWrite() {
			const text = this.#getText();
			this.#isWriteDue = false;
			this.#cancelMaxWaitTimer();
			this.#setStatus({
				state: 'saving'
			});
			const inFlight = this.#performWrite(text);
			this.#inFlight = inFlight;
			void inFlight.then(() => {
				if (this.#inFlight === inFlight) {
					this.#inFlight = null;
				}
				this.#afterWrite();
			});
			return inFlight;
		}
		async #performWrite(text) {
			let outcome = {
				success: false,
				code: 'network',
				message: ''
			};
			try {
				outcome = await this.#write(text);
			} catch {
			}
			if (!this.#isActive()) {
				return outcome.success;
			}
			if (outcome.success) {
				this.#lastSavedText = text;
				this.#hasSaved = true;
				this.#isStopped = false;
				this.#setStatus({
					state: this.#timerId === null ? 'saved' : 'autosave'
				});
				return true;
			}
			this.stop(outcome.message, outcome.code);
			return false;
		}
		#afterWrite() {
			if (!this.#isActive() || this.#isStopped || this.#inFlight !== null) {
				return;
			}
			if (this.#isWriteDue) {
				void this.#writeIfDirty();
			}
		}
		#isActive() {
			return this.#isStarted && !this.#isDisposed;
		}
		#cancelTimer() {
			if (this.#timerId !== null) {
				this.#scheduler.clearTimeout(this.#timerId);
				this.#timerId = null;
			}
		}
		#cancelMaxWaitTimer() {
			if (this.#maxWaitTimerId !== null) {
				this.#scheduler.clearTimeout(this.#maxWaitTimerId);
				this.#maxWaitTimerId = null;
			}
		}
		#cancelTimers() {
			this.#cancelTimer();
			this.#cancelMaxWaitTimer();
		}
		#setStatus(status) {
			this.#status = status;
			this.#onStatus(status);
		}
	}

	const EditorThemeStorageKey = 'disk.markdown-editor.theme';
	const DarkSchemeQuery = '(prefers-color-scheme: dark)';
	class EditorThemePreference {
		#storage;
		#storageKey;
		#media;
		#choice;
		#listeners = new Set();
		constructor(options) {
			this.#storageKey = options.storageKey ?? EditorThemeStorageKey;
			this.#storage = readStorage(options.win);
			this.#media = main_core.Type.isFunction(options.win?.matchMedia) ? options.win.matchMedia(DarkSchemeQuery) : null;
			this.#choice = this.#readChoice();
			this.#media?.addEventListener?.('change', this.#onSchemeChange);
		}
		current() {
			return this.#choice ?? this.#systemTheme();
		}
		hasChoice() {
			return this.#choice !== null;
		}
		choose(theme) {
			this.#choice = theme;
			try {
				this.#storage?.setItem(this.#storageKey, theme);
			} catch {
			}
			this.#notify();
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		#onSchemeChange = () => {
			if (this.#choice === null) {
				this.#notify();
			}
		};
		#notify() {
			const theme = this.current();
			this.#listeners.forEach(listener => {
				listener(theme);
			});
		}
		#systemTheme() {
			return this.#media?.matches === true ? 'dark' : 'light';
		}
		#readChoice() {
			try {
				const value = this.#storage?.getItem(this.#storageKey) ?? null;
				return value === 'light' || value === 'dark' ? value : null;
			} catch {
				return null;
			}
		}
	}
	function readStorage(win) {
		try {
			return win?.localStorage ?? null;
		} catch {
			return null;
		}
	}

	class SourceEncodingError extends Error {
		constructor(message = 'The source is not a valid UTF-8 text') {
			super(message);
			this.name = 'SourceEncodingError';
		}
	}
	const Bom = Object.freeze([0xEF, 0xBB, 0xBF]);
	const ChunkSize = 0x8000;
	function decodeSource(base64) {
		const bytes = base64ToBytes(base64);
		const hasBom = startsWithBom(bytes);
		let text = '';
		try {
			text = new TextDecoder('utf-8', {
				fatal: true,
				ignoreBOM: true
			}).decode(hasBom ? bytes.subarray(Bom.length) : bytes);
		} catch {
			throw new SourceEncodingError();
		}
		return {
			text,
			hasBom,
			lineSeparator: detectLineSeparator(text)
		};
	}
	function detectLineSeparator(text) {
		const found = new Set();
		for (const match of text.matchAll(/\r\n|\r|\n/g)) {
			found.add(match[0]);
			if (found.size > 1) {
				return '\n';
			}
		}
		return found.size === 1 ? [...found][0] : '\n';
	}
	function encodeSource(text, hasBom) {
		const encoded = new TextEncoder().encode(text);
		if (!hasBom) {
			return bytesToBase64(encoded);
		}
		const bytes = new Uint8Array(Bom.length + encoded.length);
		bytes.set(Bom, 0);
		bytes.set(encoded, Bom.length);
		return bytesToBase64(bytes);
	}
	function base64ToBytes(base64) {
		let binary = '';
		try {
			binary = atob(base64);
		} catch {
			throw new SourceEncodingError('The source is not a valid base64 string');
		}
		const bytes = new Uint8Array(binary.length);
		for (let index = 0; index < binary.length; index++) {
			bytes[index] = binary.codePointAt(index) ?? 0;
		}
		return bytes;
	}
	function bytesToBase64(bytes) {
		const chunks = [];
		for (let offset = 0; offset < bytes.length; offset += ChunkSize) {
			chunks.push(String.fromCodePoint(...bytes.subarray(offset, offset + ChunkSize)));
		}
		return btoa(chunks.join(''));
	}
	function startsWithBom(bytes) {
		return bytes.length >= Bom.length && Bom.every((byte, index) => bytes[index] === byte);
	}

	const EncodingRefusalCode = 'encoding';
	class EditSession {
		#target;
		#service;
		#scheduler;
		#hash;
		#baseVersion;
		#hasBom;
		#isExpired;
		#lastActivityAt;
		#lastWriteAt = null;
		#writeCount = 0;
		static async open(target, deps) {
			const acquired = await deps.service.acquire(target);
			if (!acquired.success) {
				return {
					success: false,
					refusal: {
						code: acquired.error.code,
						message: acquired.error.message,
						customData: acquired.error.customData
					}
				};
			}
			const {
				state,
				contentBase64
			} = acquired.data;
			let source = null;
			try {
				source = decodeSource(contentBase64);
			} catch {
				await deps.service.release(target, state.sessionHash);
				return {
					success: false,
					refusal: {
						code: EncodingRefusalCode,
						message: '',
						customData: null
					}
				};
			}
			return {
				success: true,
				session: new EditSession(target, state, source.hasBom, deps),
				source
			};
		}
		constructor(target, state, hasBom, deps) {
			this.#target = target;
			this.#service = deps.service;
			this.#scheduler = deps.scheduler;
			this.#hash = state.sessionHash;
			this.#baseVersion = state.baseVersion;
			this.#isExpired = state.status === 'expired';
			this.#hasBom = hasBom;
			this.#lastActivityAt = this.#scheduler.now();
		}
		get hash() {
			return this.#hash;
		}
		get lastWriteAt() {
			return this.#lastWriteAt;
		}
		get isExpired() {
			return this.#isExpired;
		}
		async write(text) {
			const saved = await this.#service.save(this.#target, this.#hash, this.#baseVersion, encodeSource(text, this.#hasBom));
			if (!saved.success) {
				return {
					success: false,
					code: saved.error.code,
					message: saved.error.message
				};
			}
			this.#applyState(saved.data.state);
			this.#lastWriteAt = this.#scheduler.now();
			this.#writeCount++;
			return {
				success: true,
				revision: {
					...saved.data.revision
				}
			};
		}
		async pulse(idleSeconds = this.idleSeconds()) {
			const writeCount = this.#writeCount;
			const hash = this.#hash;
			const answer = await this.#service.heartbeat(this.#target, hash, idleSeconds);
			if (!answer.success) {
				return {
					success: false,
					code: answer.error.code,
					message: answer.error.message
				};
			}
			if (writeCount === this.#writeCount && hash === this.#hash) {
				this.#isExpired = answer.data.state.status === 'expired';
			}
			return {
				success: true,
				isExpired: this.#isExpired
			};
		}
		resume(state) {
			this.#hash = state.sessionHash;
			this.#isExpired = state.status === 'expired';
		}
		noteActivity() {
			this.#lastActivityAt = this.#scheduler.now();
		}
		idleSeconds() {
			return Math.max(0, Math.floor((this.#scheduler.now() - this.#lastActivityAt) / 1000));
		}
		async release() {
			const released = await this.#service.release(this.#target, this.#hash);
			return released.success ? {
				document: released.data.document,
				contentUrl: released.data.contentUrl ?? null
			} : null;
		}
		releaseByBeacon() {
			return this.#service.sendReleaseBeacon(this.#target, this.#hash);
		}
		#applyState(state) {
			this.#hash = state.sessionHash;
			this.#baseVersion = state.baseVersion;
			this.#isExpired = state.status === 'expired';
		}
	}

	const RefusingCodes = new Set(['session_busy', 'content_changed', 'access_denied']);
	class Heartbeat {
		#options;
		#timerId = null;
		#isRunning = false;
		#isSending = false;
		#isPaused = false;
		constructor(options) {
			this.#options = options;
		}
		start() {
			if (this.#isRunning) {
				return;
			}
			this.#isRunning = true;
			this.#isPaused = false;
			this.#schedule();
		}
		stop() {
			this.#isRunning = false;
			this.#isPaused = false;
			this.#cancelTimer();
		}
		resume() {
			if (!this.#isRunning || !this.#isPaused) {
				return;
			}
			this.#isPaused = false;
			this.#schedule();
		}
		isRunning() {
			return this.#isRunning;
		}
		isPaused() {
			return this.#isPaused;
		}
		#schedule() {
			this.#timerId = this.#options.scheduler.setTimeout(() => {
				this.#timerId = null;
				this.#schedule();
				void this.#tick();
			}, this.#options.intervalMs);
		}
		async #tick() {
			if (!this.#isRunning || this.#isPaused || this.#isSending || this.#wasWrittenRecently()) {
				return;
			}
			this.#isSending = true;
			let outcome = null;
			try {
				outcome = await this.#options.send(this.#options.getIdleSeconds());
			} catch {
			} finally {
				this.#isSending = false;
			}
			if (!this.#isRunning || this.#isPaused || outcome === null) {
				return;
			}
			if (outcome.success) {
				if (outcome.isExpired) {
					this.#isPaused = true;
					this.#cancelTimer();
					this.#options.onExpired?.();
				}
				return;
			}
			if (RefusingCodes.has(outcome.code)) {
				this.stop();
				this.#options.onRefused(outcome.message, outcome.code);
			}
		}
		#cancelTimer() {
			if (this.#timerId !== null) {
				this.#options.scheduler.clearTimeout(this.#timerId);
				this.#timerId = null;
			}
		}
		#wasWrittenRecently() {
			const lastWriteAt = this.#options.getLastWriteAt();
			return lastWriteAt !== null && this.#options.scheduler.now() - lastWriteAt < this.#options.intervalMs;
		}
	}

	class PageLeaveGuard {
		#options;
		#isBound = false;
		constructor(options) {
			this.#options = options;
		}
		bind() {
			if (this.#isBound) {
				return;
			}
			this.#isBound = true;
			main_core.Event.bind(this.#options.win, 'beforeunload', this.#onBeforeUnload);
			main_core.Event.bind(this.#options.win, 'pagehide', this.#onPageHide);
		}
		unbind() {
			if (!this.#isBound) {
				return;
			}
			this.#isBound = false;
			main_core.Event.unbind(this.#options.win, 'beforeunload', this.#onBeforeUnload);
			main_core.Event.unbind(this.#options.win, 'pagehide', this.#onPageHide);
		}
		#onBeforeUnload = event => {
			if (!this.#options.hasUnsavedChanges()) {
				return;
			}
			event.preventDefault();
			event.returnValue = '';
		};
		#onPageHide = event => {
			this.#options.onPageHide(event);
		};
	}

	function askLeaveWithUnsaved() {
		return new Promise(resolve => {
			let isSettled = false;
			const settle = choice => {
				if (!isSettled) {
					isSettled = true;
					resolve(choice);
				}
			};
			const box = ui_dialogs_messagebox.MessageBox.create({
				title: getMessage$3('DISK_MARKDOWN_PAGE_LEAVE_TITLE'),
				message: getMessage$3('DISK_MARKDOWN_PAGE_LEAVE_TEXT'),
				modal: true,
				useAirDesign: true,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: getMessage$3('DISK_MARKDOWN_PAGE_LEAVE_STAY'),
				cancelCaption: getMessage$3('DISK_MARKDOWN_PAGE_LEAVE_DISCARD'),
				onOk: () => {
					settle('stay');
					return true;
				},
				onCancel: () => {
					settle('discard');
					return true;
				},
				popupOptions: {
					closeByEsc: true,
					autoHide: false,
					cacheable: false
				}
			});
			box.getPopupWindow().subscribe('onClose', () => {
				settle('stay');
			});
			box.show();
			box.getOkButton().getContainer()?.focus();
		});
	}
	function getMessage$3(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const DefaultDelayMs = 400;
	const DefaultMaxWaitMs = 2000;
	const BomBytes = 3;
	function sourceBytes(text, hasBom) {
		return new TextEncoder().encode(text).length + (hasBom ? BomBytes : 0);
	}
	class PreviewRender {
		#scheduler;
		#getText;
		#hasBom;
		#maxBytes;
		#previewMaxBytes;
		#delayMs;
		#maxWaitMs;
		#send;
		#onOutcome;
		#isRunning = false;
		#run = 0;
		#timerId = null;
		#isInFlight = false;
		#isDue = false;
		#lastSentText = null;
		#lastSentAt = 0;
		#lastChangeAt = 0;
		#pendingSince = null;
		constructor(options) {
			this.#scheduler = options.scheduler;
			this.#getText = options.getText;
			this.#hasBom = options.hasBom;
			this.#maxBytes = options.maxBytes;
			this.#previewMaxBytes = Math.min(options.previewMaxBytes ?? options.maxBytes, options.maxBytes);
			this.#delayMs = options.delayMs ?? DefaultDelayMs;
			this.#maxWaitMs = Math.max(options.maxWaitMs ?? DefaultMaxWaitMs, this.#delayMs);
			this.#send = options.send;
			this.#onOutcome = options.onOutcome;
		}
		start() {
			this.#cancelTimer();
			this.#run++;
			this.#isRunning = true;
			this.#isInFlight = false;
			this.#isDue = false;
			this.#lastSentText = null;
			this.#pendingSince = null;
			this.#render();
		}
		notifyChange() {
			if (!this.#isRunning) {
				return;
			}
			this.#lastChangeAt = this.#scheduler.now();
			this.#pendingSince ??= this.#lastChangeAt;
			if (this.#isInFlight) {
				this.#isDue = true;
				return;
			}
			this.#cancelTimer();
			this.#renderWhenDue();
		}
		stop() {
			this.#cancelTimer();
			this.#run++;
			this.#isRunning = false;
			this.#isInFlight = false;
			this.#isDue = false;
			this.#pendingSince = null;
		}
		#renderWhenDue() {
			const pendingSince = this.#pendingSince ?? this.#lastChangeAt;
			const dueAt = Math.max(Math.min(this.#lastChangeAt + this.#delayMs, pendingSince + this.#maxWaitMs), this.#lastSentAt + this.#delayMs);
			const wait = dueAt - this.#scheduler.now();
			if (wait > 0) {
				this.#schedule(wait);
			} else {
				this.#render();
			}
		}
		#schedule(delayMs) {
			this.#timerId = this.#scheduler.setTimeout(() => {
				this.#timerId = null;
				this.#render();
			}, delayMs);
		}
		#render() {
			if (!this.#isRunning) {
				return;
			}
			if (this.#isInFlight) {
				this.#isDue = true;
				return;
			}
			const text = this.#getText();
			this.#pendingSince = null;
			if (text === this.#lastSentText) {
				return;
			}
			const size = sourceBytes(text, this.#hasBom);
			if (size > this.#previewMaxBytes) {
				this.#lastSentText = null;
				this.#onOutcome({
					kind: 'too-large',
					reason: size > this.#maxBytes ? 'render' : 'preview'
				});
				return;
			}
			this.#lastSentText = text;
			this.#lastSentAt = this.#scheduler.now();
			this.#isInFlight = true;
			void this.#request(text, this.#run);
		}
		async #request(text, run) {
			let result = null;
			try {
				result = await this.#send(encodeSource(text, this.#hasBom));
			} catch {
				result = null;
			}
			if (run !== this.#run) {
				return;
			}
			this.#isInFlight = false;
			if (result?.success === true) {
				this.#onOutcome({
					kind: 'rendered',
					html: result.data.html,
					diagrams: result.data.diagrams,
					text
				});
			} else {
				this.#lastSentText = null;
				this.#onOutcome({
					kind: 'failed',
					code: result?.error.code ?? NetworkErrorCode
				});
			}
			if (run !== this.#run || !this.#isDue) {
				return;
			}
			this.#isDue = false;
			this.#renderWhenDue();
		}
		#cancelTimer() {
			if (this.#timerId !== null) {
				this.#scheduler.clearTimeout(this.#timerId);
				this.#timerId = null;
			}
		}
	}

	class ScrollSync {
		#editor;
		#scroller;
		#raf;
		#layout = null;
		#map = null;
		#marked = null;
		#markId = 0;
		#previewTop = null;
		#isDestroyed = false;
		#onPreviewScroll = () => this.#followPreview();
		constructor(options) {
			this.#editor = options.editor;
			this.#scroller = options.scroller;
			this.#raf = options.raf ?? (callback => window.requestAnimationFrame(callback));
			main_core.Event.bind(this.#scroller, 'scroll', this.#onPreviewScroll, {
				passive: true
			});
		}
		setLayout(measurement) {
			this.#layout = measurement;
			this.#map = null;
		}
		onBlocksChanged() {
			this.#map = null;
		}
		onEditorScroll() {
			if (this.#isDestroyed || this.#marked === 'editor') {
				return;
			}
			this.#putPreviewAtEditor();
		}
		anchorToEditor() {
			if (this.#isDestroyed) {
				return;
			}
			this.#putPreviewAtEditor();
		}
		destroy() {
			this.#isDestroyed = true;
			main_core.Event.unbind(this.#scroller, 'scroll', this.#onPreviewScroll);
			this.#layout = null;
			this.#map = null;
		}
		#followPreview() {
			if (this.#isDestroyed || this.#marked === 'preview') {
				return;
			}
			const top = this.#scroller.scrollTop;
			if (this.#previewTop !== null && Math.abs(top - this.#previewTop) < 1) {
				return;
			}
			this.#previewTop = null;
			const map = this.#getMap();
			if (map === null) {
				return;
			}
			this.#mark('editor');
			this.#editor.scrollToLine(map.toEditorLine(top), 0);
		}
		#putPreviewAtEditor() {
			const map = this.#getMap();
			if (map === null) {
				return;
			}
			const top = Math.max(0, map.toDocY(this.#editor.getFirstVisibleLine()));
			this.#mark('preview');
			this.#scroller.scrollTop = top;
			this.#previewTop = this.#scroller.scrollTop;
		}
		#getMap() {
			if (this.#layout === null) {
				return null;
			}
			this.#map ??= buildSyncMap(this.#editor.getTopLevelBlocks(), this.#layout);
			return this.#map;
		}
		#mark(side) {
			this.#marked = side;
			this.#markId++;
			const markId = this.#markId;
			this.#raf(() => this.#raf(() => {
				if (this.#markId === markId) {
					this.#marked = null;
				}
			}));
		}
	}

	const SplitPreviewMediaQuery = '(min-width: 1024px)';
	const PreviewPhrases = Object.freeze({
		region: 'DISK_MARKDOWN_PAGE_PREVIEW_REGION_ARIA',
		loading: 'DISK_MARKDOWN_PAGE_PREVIEW_LOADING_ARIA',
		sizeLimit: 'DISK_MARKDOWN_PAGE_PREVIEW_SIZE_LIMIT',
		error: 'DISK_MARKDOWN_PAGE_PREVIEW_ERROR',
		previewTooLarge: 'DISK_MARKDOWN_PAGE_PREVIEW_TOO_LARGE'
	});
	const DocumentRegionPhrase$1 = 'DISK_MARKDOWN_PAGE_DOCUMENT_REGION_ARIA';
	const ColumnMessageClass = 'disk-md-viewer-page__preview--message';
	class SplitPreview {
		#win;
		#editor;
		#area;
		#onAreaVisibility;
		#mediaQuery;
		#hasBom;
		#previewMaxBytes;
		#render;
		#diagramCache = new Map();
		#host = null;
		#media = null;
		#column = null;
		#status = null;
		#message = null;
		#scrollSync = null;
		#isAreaVisible = null;
		#isSuspended = false;
		#isOff = false;
		#isRendering = false;
		#generation = 0;
		#latest = null;
		#initialRender;
		#stopListeningToArea;
		constructor(options) {
			this.#win = options.win;
			this.#editor = options.editor;
			this.#area = options.area;
			this.#onAreaVisibility = options.onAreaVisibility;
			this.#mediaQuery = options.mediaQuery ?? SplitPreviewMediaQuery;
			this.#initialRender = options.initialRender ?? null;
			this.#hasBom = options.hasBom;
			this.#previewMaxBytes = Math.min(options.edit.previewMaxSize ?? options.edit.maxSize, options.edit.maxSize);
			this.#render = new PreviewRender({
				scheduler: options.scheduler,
				getText: () => this.#editor.getText(),
				hasBom: options.hasBom,
				maxBytes: options.edit.maxSize,
				previewMaxBytes: this.#previewMaxBytes,
				send: contentBase64 => {
					this.#setBusy(true);
					return options.service.preview(options.target, contentBase64);
				},
				onOutcome: outcome => {
					void this.#applyOutcome(outcome);
				}
			});
			this.#stopListeningToArea = this.#area.onMeasured(measurement => {
				this.#scrollSync?.setLayout(measurement);
			});
		}
		mount(host) {
			if (this.#host !== null || this.#isOff) {
				return;
			}
			this.#host = host;
			this.#area.setLabel(getMessage$2(PreviewPhrases.region));
			this.#media = this.#win.matchMedia(this.#mediaQuery);
			main_core.Event.bind(this.#media, 'change', this.#onMediaChange);
			this.#layout();
		}
		notifyChange() {
			this.#initialRender = null;
			this.#render.notifyChange();
		}
		onBlocksChanged() {
			this.#scrollSync?.onBlocksChanged();
		}
		onEditorScroll() {
			this.#scrollSync?.onEditorScroll();
		}
		suspend() {
			this.#isSuspended = true;
			this.#stopRendering();
		}
		resume() {
			this.#isSuspended = false;
			this.#layout();
		}
		stop() {
			this.#turnOff();
			this.#stopListeningToArea();
			if (this.#media !== null) {
				main_core.Event.unbind(this.#media, 'change', this.#onMediaChange);
				this.#media = null;
			}
		}
		#onMediaChange = () => {
			this.#layout();
		};
		#isWide() {
			return this.#media?.matches === true;
		}
		#layout() {
			if (this.#isOff || this.#host === null) {
				return;
			}
			if (!this.#isWide()) {
				this.#stopRendering();
				this.#removeColumn();
				if (this.#isAreaVisible === false) {
					this.#askArea(true);
				}
				return;
			}
			this.#ensureColumn();
			this.#attachArea();
			if (this.#message === null) {
				this.#askArea(true);
			}
			if (!this.#isSuspended && !this.#isRendering) {
				this.#isRendering = true;
				this.#showInitialRender();
				this.#render.start();
			}
		}
		#showInitialRender() {
			const initial = this.#initialRender;
			this.#initialRender = null;
			if (initial === null) {
				return;
			}
			const text = this.#editor.getText();
			if (sourceBytes(text, this.#hasBom) > this.#previewMaxBytes) {
				return;
			}
			if (this.#area.getModel() === 'area' && this.#area.getFrame() !== null) {
				this.#latest = {
					html: initial.html,
					diagrams: initial.diagrams
				};
				return;
			}
			void this.#applyOutcome({
				kind: 'rendered',
				...initial,
				text
			});
		}
		#stopRendering() {
			this.#isRendering = false;
			this.#latest = null;
			this.#generation++;
			this.#render.stop();
			this.#setBusy(false);
		}
		#turnOff() {
			const wasMounted = this.#host !== null && !this.#isOff;
			this.#isOff = true;
			this.#stopRendering();
			this.#removeColumn();
			if (this.#isAreaVisible === false) {
				this.#askArea(true);
			}
			if (wasMounted) {
				this.#area.setLabel(getMessage$2(DocumentRegionPhrase$1));
			}
		}
		#askArea(isVisible) {
			if (this.#isAreaVisible === isVisible) {
				return;
			}
			this.#isAreaVisible = isVisible;
			this.#onAreaVisibility(isVisible);
		}
		#ensureColumn() {
			if (this.#column !== null) {
				return;
			}
			this.#status = main_core.Tag.render`<p class="disk-md-viewer-page__loading"></p>`;
			const column = main_core.Tag.render`
			<div class="disk-md-viewer-page__preview" data-testid="disk-md-preview"></div>
		`;
			this.#column = column;
			main_core.Dom.append(column, this.#host);
		}
		#removeColumn() {
			this.#detachArea();
			this.#removeMessage();
			this.#column?.remove();
			this.#column = null;
			this.#status = null;
		}
		#attachArea() {
			if (this.#scrollSync !== null) {
				return;
			}
			this.#scrollSync = new ScrollSync({
				editor: this.#editor,
				scroller: this.#area.getElement()
			});
			const measurement = this.#area.getMeasurement();
			if (measurement !== null) {
				this.#scrollSync.setLayout(measurement);
			}
		}
		#detachArea() {
			this.#scrollSync?.destroy();
			this.#scrollSync = null;
		}
		#setBusy(isBusy) {
			const status = this.#status;
			if (isBusy && status !== null && this.#scrollSync !== null) {
				status.textContent = getMessage$2(PreviewPhrases.loading);
				main_core.Dom.append(status, this.#column);
				main_core.Dom.attr(this.#area.getElement(), 'aria-busy', 'true');
				return;
			}
			status?.remove();
			main_core.Dom.attr(this.#area.getElement(), 'aria-busy', null);
		}
		async #applyOutcome(outcome) {
			if (outcome.kind === 'rendered' && isSameRender(this.#latest, outcome)) {
				this.#setBusy(false);
				return;
			}
			this.#latest = outcome.kind === 'rendered' ? {
				html: outcome.html,
				diagrams: outcome.diagrams
			} : null;
			this.#generation++;
			const generation = this.#generation;
			this.#setBusy(false);
			if (outcome.kind === 'too-large') {
				this.#showMessage(outcome.reason === 'preview' ? PreviewPhrases.previewTooLarge : PreviewPhrases.sizeLimit);
				return;
			}
			if (outcome.kind === 'failed') {
				if (outcome.code === PreviewErrorCode.featureDisabled) {
					this.#turnOff();
					return;
				}
				this.#showMessage(getFailureMessage(outcome.code));
				return;
			}
			const blocks = await disk_viewer_markdownDocument.renderDiagramBlocks(outcome.diagrams, this.#diagramCache);
			if (generation !== this.#generation || this.#scrollSync === null) {
				return;
			}
			pruneDiagramCache(this.#diagramCache, outcome.diagrams);
			this.#removeMessage();
			this.#askArea(true);
			const isShown = await this.#area.show({
				html: outcome.html,
				blocks
			}, 'area');
			if (isShown && generation === this.#generation) {
				this.#scrollSync?.anchorToEditor();
			}
		}
		#showMessage(code) {
			const column = this.#column;
			if (column === null || this.#scrollSync === null) {
				return;
			}
			this.#removeMessage();
			const message = main_core.Tag.render`
			<p class="disk-md-viewer-page__preview-message" role="status" data-testid="disk-md-preview-message"></p>
		`;
			message.textContent = getMessage$2(code);
			this.#message = message;
			main_core.Dom.addClass(column, ColumnMessageClass);
			main_core.Dom.append(message, column);
			this.#askArea(false);
		}
		#removeMessage() {
			this.#message?.remove();
			this.#message = null;
			if (this.#column !== null) {
				main_core.Dom.removeClass(this.#column, ColumnMessageClass);
			}
		}
	}
	function isSameRender(latest, render) {
		return latest !== null && latest.html === render.html && latest.diagrams.length === render.diagrams.length && latest.diagrams.every((source, index) => source === render.diagrams[index]);
	}
	function pruneDiagramCache(cache, diagrams) {
		const kept = new Set(diagrams);
		[...cache.keys()].forEach(source => {
			if (!kept.has(source)) {
				cache.delete(source);
			}
		});
	}
	function getFailureMessage(code) {
		switch (code) {
			case PreviewErrorCode.previewTooLarge:
				return PreviewPhrases.previewTooLarge;
			case PreviewErrorCode.sizeLimit:
				return PreviewPhrases.sizeLimit;
			default:
				return PreviewPhrases.error;
		}
	}
	function getMessage$2(code) {
		const message = main_core.Loc.getMessage(code);
		return main_core.Type.isStringFilled(message) ? message : '';
	}

	const EditorExtensionName = 'disk.markdown-editor';
	const EditorLoadRefusalCode = 'editor_unavailable';
	const OwnEventsAfterReleaseMs = 10000;
	const PullTagPattern$1 = /^disk_md_object_(\d+)$/;
	class EditModeController {
		editorAdapter;
		#options;
		#target;
		#view;
		#service;
		#scheduler;
		#loadEditor;
		#askLeave;
		#records;
		#notice;
		#win;
		#doc;
		#onDocument;
		#createPreview;
		#previewService;
		#themePreference;
		#state;
		#stateListeners = new Set();
		#saveStatus = {
			state: 'neutral'
		};
		#saveStatusListeners = new Set();
		#session = null;
		#editor = null;
		#autosave = null;
		#heartbeat = null;
		#guard = null;
		#unsubscribeTheme = null;
		#themeToggle = null;
		#lastRevision = null;
		#starting = null;
		#unreleasedHash = null;
		#refusal;
		#unlockWait;
		#isStarted = false;
		#isSessionReleased = false;
		#renewing = null;
		#preview = null;
		#document;
		#enteredVersionId = null;
		#hasWritten = false;
		#transitionId = 0;
		#isAnchored = false;
		#catchUpAnchor = null;
		#editorScroll = createOwnScrollMark();
		#isPlacingCursor = false;
		#anchorPin = null;
		constructor(options, deps) {
			this.#options = options;
			this.#target = {
				fileId: options.edit.fileId,
				uniqueCode: options.edit.uniqueCode,
				externalLinkHash: options.edit.externalLinkHash
			};
			this.#view = deps.view;
			this.#service = deps.service ?? markdownEditorService;
			this.#scheduler = deps.scheduler ?? browserScheduler;
			this.#loadEditor = deps.loadEditor ?? (() => main_core.Runtime.loadExtension(EditorExtensionName));
			this.#askLeave = deps.askLeave ?? askLeaveWithUnsaved;
			this.#records = deps.records ?? {
				takeReloadHash,
				rememberSession,
				markLeaving,
				forgetSession
			};
			this.#notice = deps.notice ?? pageNewVersionNotice;
			this.#win = deps.win ?? globalThis.window;
			this.#doc = deps.doc ?? globalThis.document;
			this.#onDocument = deps.onDocument ?? (() => {});
			this.#previewService = deps.previewService ?? markdownEditorService;
			this.#createPreview = deps.createPreview ?? createSplitPreview;
			this.#themePreference = deps.themePreference ?? new EditorThemePreference({
				win: this.#win
			});
			this.#refusal = options.document.editRefusal;
			this.#document = options.document;
			const checkReadiness = deps.checkReadiness ?? markdownEditorService.checkReadiness;
			this.#unlockWait = new UnlockWait({
				scheduler: this.#scheduler,
				objectId: parseObjectId(options.document.pullTag),
				check: () => checkReadiness(this.#target),
				retryMs: options.edit.livenessSeconds * 1000,
				onReadiness: answer => {
					this.#applyReadiness(answer);
				}
			});
			this.#state = {
				isActive: false,
				isBusy: false,
				...readiness(options.document),
				downloadUrl: null
			};
			this.editorAdapter = {
				subscribeToSaveStatus: listener => {
					this.#saveStatusListeners.add(listener);
					return () => {
						this.#saveStatusListeners.delete(listener);
					};
				},
				retrySave: () => {
					void this.#autosave?.flush();
					return Promise.resolve();
				},
				canRetrySave: () => true
			};
		}
		start() {
			if (!this.#isStarted) {
				this.#isStarted = true;
				main_core.Event.bind(this.#win, 'pagehide', this.#onPageHide);
				main_core.Event.bind(this.#win, 'pageshow', this.#onPageShow);
			}
			this.#starting ??= this.#releaseOwnSession().finally(() => {
				this.#starting = null;
				this.#waitForUnlock();
			});
			return this.#starting;
		}
		isWaitingForUnlock() {
			return this.#unlockWait.isWaiting();
		}
		#onPageHide = () => {
			this.#unlockWait.stop();
			this.#preview?.suspend();
		};
		#onPageShow = event => {
			if (event.persisted) {
				if (this.#state.isActive && !this.#state.isBusy) {
					this.#preview?.resume();
				}
				this.#resumeEditing();
				this.#waitForUnlock();
			}
		};
		#resumeEditing() {
			const autosave = this.#autosave;
			if (!this.#isSessionReleased || autosave === null || this.#state.isBusy) {
				return;
			}
			void this.#renewSession().then(refusal => {
				if (refusal !== null && this.#autosave === autosave) {
					autosave.stop(refusal.message, refusal.code);
				}
			});
		}
		#renewSession() {
			const session = this.#session;
			if (!this.#isSessionReleased || session === null) {
				return Promise.resolve(null);
			}
			this.#renewing ??= this.#acquireAnew(session).finally(() => {
				this.#renewing = null;
			});
			return this.#renewing;
		}
		async #acquireAnew(session) {
			this.#heartbeat?.stop();
			const acquired = await this.#service.acquire(this.#target);
			if (!acquired.success) {
				return {
					success: false,
					code: acquired.error.code,
					message: acquired.error.message
				};
			}
			if (session !== this.#session) {
				await this.#service.release(this.#target, acquired.data.state.sessionHash);
				return null;
			}
			session.resume(acquired.data.state);
			this.#isSessionReleased = false;
			this.#records.rememberSession(this.#target.fileId, session.hash);
			this.#heartbeat?.start();
			return null;
		}
		#waitForUnlock() {
			if (this.#state.isActive || this.#state.isBusy || this.#state.canEdit) {
				this.#unlockWait.stop();
				return;
			}
			this.#unlockWait.wait(this.#refusal);
		}
		#applyReadiness(answer) {
			if (this.#state.isActive || this.#state.isBusy) {
				return;
			}
			this.#refusal = answer.refusal;
			this.#setState({
				canEdit: answer.canEdit,
				refusal: toHeaderRefusal(answer.refusal)
			});
			this.#waitForUnlock();
		}
		async #releaseOwnSession() {
			const hash = this.#records.takeReloadHash(this.#target.fileId);
			if (hash === null) {
				return;
			}
			const before = this.#state;
			this.#setState({
				canEdit: true,
				refusal: null
			});
			const released = await this.#service.release(this.#target, hash);
			if (released.success) {
				this.#applyDocument(released.data.document);
				return;
			}
			this.#setState({
				canEdit: before.canEdit,
				refusal: before.refusal
			});
		}
		enter() {
			void this.#enter();
		}
		exit() {
			void this.#exit();
		}
		getState() {
			return {
				...this.#state
			};
		}
		subscribeToState(listener) {
			this.#stateListeners.add(listener);
			return () => {
				this.#stateListeners.delete(listener);
			};
		}
		getSaveStatus() {
			return {
				...this.#saveStatus
			};
		}
		async #enter() {
			if (this.#starting !== null) {
				await this.#starting;
			}
			if (this.#state.isActive || this.#state.isBusy || !this.#state.canEdit) {
				return;
			}
			this.#transitionId++;
			const transitionId = this.#transitionId;
			this.#unlockWait.stop();
			const hadNetworkFailure = this.#state.refusal?.code === NetworkErrorCode;
			this.#setState(hadNetworkFailure ? {
				isBusy: true,
				refusal: null
			} : {
				isBusy: true
			});
			this.#view.setEditorLoading(true);
			const layout = this.#chooseLayout();
			this.#view.prepareEditorPanel(layout);
			let hasBundleFailed = false;
			const loading = this.#loadEditorModule().then(module => {
				hasBundleFailed = module === null;
				return module;
			});
			const opened = await this.#releaseUnreleased().then(() => EditSession.open(this.#target, {
				service: this.#service,
				scheduler: this.#scheduler
			}));
			if (transitionId !== this.#transitionId) {
				return;
			}
			if (!opened.success) {
				this.#view.setEditorLoading(false);
				this.#refuseSession(opened.refusal);
				return;
			}
			if (hasBundleFailed) {
				await opened.session.release();
				this.#view.setEditorLoading(false);
				this.#refuseEditor();
				return;
			}
			const anchor = this.#view.readDocumentAnchor();
			this.#isAnchored = anchor !== null;
			if (anchor === null) {
				this.#unpinDocumentAnchor();
			} else {
				this.#pinDocumentAnchor(anchor);
			}
			const panel = this.#view.openEditorPanel(layout);
			const module = await loading;
			if (transitionId !== this.#transitionId) {
				return;
			}
			if (module === null) {
				await Promise.all([opened.session.release(), this.#view.closeEditorPanel()]);
				this.#view.setEditorLoading(false);
				this.#refuseEditor();
				return;
			}
			await panel.opened;
			if (transitionId !== this.#transitionId) {
				return;
			}
			if (anchor !== null) {
				this.#applyDocumentAnchor(anchor);
			}
			this.#view.setEditorLoading(false);
			this.#startEditing(module, opened.session, opened.source, panel.host, anchor);
		}
		#chooseLayout() {
			const win = this.#win;
			const isWide = main_core.Type.isFunction(win.matchMedia) && win.matchMedia(SplitPreviewMediaQuery).matches === true;
			return this.#options.edit.preview === true && main_core.Type.isFunction(this.#view.mountPreview) && isWide ? 'split' : 'overlay';
		}
		#refuseSession(refusal) {
			this.#refusal = refusal;
			this.#setState({
				isBusy: false,
				canEdit: refusal.code === NetworkErrorCode,
				refusal: {
					code: refusal.code,
					message: main_core.Type.isStringFilled(refusal.message) ? refusal.message : getMessage$1('DISK_MARKDOWN_PAGE_EDIT_FAILED')
				}
			});
			this.#waitForUnlock();
		}
		#refuseEditor() {
			this.#setState({
				isBusy: false,
				canEdit: false,
				refusal: {
					code: EditorLoadRefusalCode,
					message: getMessage$1('DISK_MARKDOWN_PAGE_EDIT_FAILED')
				}
			});
		}
		async #releaseUnreleased() {
			const hash = this.#unreleasedHash;
			if (hash === null) {
				return;
			}
			this.#unreleasedHash = null;
			await this.#service.release(this.#target, hash);
		}
		async #loadEditorModule() {
			try {
				const module = await this.#loadEditor();
				return main_core.Type.isFunction(module?.createMarkdownEditor) ? module : null;
			} catch {
				return null;
			}
		}
		#startEditing(module, session, source, host, anchor) {
			const shownRender = this.#view.getShownRender?.() ?? null;
			this.#enteredVersionId = this.#document.versionId;
			this.#hasWritten = false;
			this.#session = session;
			this.#records.rememberSession(this.#target.fileId, session.hash);
			const autosave = new Autosave({
				getText: () => this.#editor?.getText() ?? '',
				write: text => this.#write(session, text),
				scheduler: this.#scheduler,
				onStatus: status => {
					this.#publishSaveStatus(status);
				}
			});
			this.#autosave = autosave;
			const hasPreview = this.#options.edit.preview === true && main_core.Type.isFunction(this.#view.mountPreview);
			this.#editor = module.createMarkdownEditor(host, {
				text: source.text,
				lineSeparator: source.lineSeparator,
				theme: this.#themePreference.current(),
				onChange: () => {
					this.#catchUpAnchor = null;
					autosave.notifyChange();
					this.#preview?.notifyChange();
				},
				onActivity: () => {
					if (this.#isPlacingCursor) {
						return;
					}
					this.#catchUpAnchor = null;
					session.noteActivity();
					this.#heartbeat?.resume();
				},
				onSaveShortcut: () => {
					void autosave.flush();
				},
				...(hasPreview ? {
					onScroll: () => {
						if (!this.#editorScroll.isMarked()) {
							this.#catchUpAnchor = null;
						}
						this.#preview?.onEditorScroll();
					},
					onBlocksChanged: () => {
						this.#preview?.onBlocksChanged();
						this.#placeEditorAtAnchor();
					}
				} : {})
			});
			autosave.start(this.#editor.getText());
			this.#unpinDocumentAnchor();
			this.#catchUpAnchor = anchor;
			this.#placeEditorAtAnchor();
			if (hasPreview) {
				this.#startPreview(this.#editor, source.hasBom, shownRender);
			}
			this.#heartbeat = new Heartbeat({
				scheduler: this.#scheduler,
				intervalMs: this.#options.edit.heartbeatSeconds * 1000,
				getLastWriteAt: () => session.lastWriteAt,
				getIdleSeconds: () => session.idleSeconds(),
				send: idleSeconds => session.pulse(idleSeconds),
				onRefused: (message, code) => {
					autosave.stop(message, code);
				}
			});
			this.#heartbeat.start();
			this.#guard = new PageLeaveGuard({
				win: this.#win,
				hasUnsavedChanges: () => autosave.hasUnsavedChanges(),
				onPageHide: () => {
					if (session.releaseByBeacon()) {
						this.#isSessionReleased = true;
					}
					this.#records.markLeaving(this.#target.fileId);
				}
			});
			this.#guard.bind();
			main_core.Event.bind(this.#doc, 'keydown', this.#onKeyDown);
			this.#watchTheme(this.#editor, host);
			this.#notice.setEditing(true);
			this.#editor.focus();
			this.#view.revealEditor?.();
			this.#setState({
				isActive: true,
				isBusy: false
			});
		}
		#startPreview(editor, hasBom, shownRender) {
			const preview = this.#createPreview({
				win: this.#win,
				editor,
				target: this.#target,
				edit: this.#options.edit,
				hasBom,
				service: this.#previewService,
				scheduler: this.#scheduler,
				initialRender: shownRender,
				area: this.#view.getDocumentArea(),
				onAreaVisibility: isVisible => {
					this.#view.setDocumentAreaVisible?.(isVisible);
				}
			});
			this.#preview = preview;
			this.#view.mountPreview?.(previewHost => {
				preview.mount(previewHost);
			});
		}
		async #write(session, text) {
			const refusal = await this.#renewSession();
			if (refusal !== null) {
				return refusal;
			}
			const outcome = await session.write(text);
			if (outcome.success && session === this.#session) {
				this.#heartbeat?.start();
				this.#heartbeat?.resume();
				this.#lastRevision = outcome.revision;
				this.#hasWritten = true;
				if (this.#target.externalLinkHash === null && main_core.Type.isStringFilled(outcome.revision.downloadUrl)) {
					this.#setState({
						downloadUrl: outcome.revision.downloadUrl
					});
				}
			}
			return outcome;
		}
		async #exit() {
			const autosave = this.#autosave;
			if (!this.#state.isActive || this.#state.isBusy || autosave === null) {
				return;
			}
			this.#setState({
				isBusy: true
			});
			this.#editor?.setReadOnly(true);
			this.#preview?.suspend();
			await this.#renewing;
			const result = await autosave.flush();
			if (result === 'failed') {
				this.#editor?.setReadOnly(false);
				this.#setState({
					isBusy: false
				});
				const choice = await this.#askLeave();
				if (choice === 'stay' || !this.#state.isActive) {
					if (this.#state.isActive) {
						this.#preview?.resume();
					}
					this.#editor?.focus();
					return;
				}
				this.#setState({
					isBusy: true
				});
				this.#editor?.setReadOnly(true);
			}
			await this.#leave();
		}
		async #leave() {
			this.#transitionId++;
			const session = this.#session;
			const anchor = this.#readEditorAnchor();
			this.#catchUpAnchor = null;
			this.#stopEditing();
			const [released] = await Promise.all([session === null ? null : session.release(), this.#view.closeEditorPanel().then(() => {
				if (anchor !== null) {
					this.#pinDocumentAnchor(anchor);
				}
			})]);
			if (session !== null && released === null) {
				this.#unreleasedHash = session.hash;
				session.releaseByBeacon();
			} else {
				this.#records.forgetSession(this.#target.fileId);
			}
			this.#stopPreview();
			this.#editor?.destroy();
			this.#editor = null;
			this.#themeToggle?.node.remove();
			this.#themeToggle = null;
			this.#session = null;
			this.#isSessionReleased = false;
			this.#notice.setEditing(false);
			this.#notice.suppressOwnUntil(this.#scheduler.now() + OwnEventsAfterReleaseMs);
			const isSameRevision = released === null || released.document?.versionId === this.#enteredVersionId;
			const keepsShown = !this.#hasWritten && isSameRevision && this.#view.isInitialRenderShown();
			if (released !== null) {
				this.#applyDocument(released.document);
			}
			this.#publishSaveStatus(null);
			if (!keepsShown) {
				this.#view.showDocument(released?.contentUrl || this.#lastRevision?.contentUrl || this.#options.contentUrl);
			}
			if (anchor !== null) {
				this.#applyDocumentAnchor(anchor);
			}
			this.#setState({
				isActive: false,
				isBusy: false
			});
		}
		#placeEditorAtAnchor() {
			const editor = this.#editor;
			const anchor = this.#catchUpAnchor;
			const measurement = this.#view.getDocumentMeasurement();
			if (editor === null || anchor === null || measurement === null) {
				return;
			}
			const line = editorLineForAnchor(editor.getTopLevelBlocks(), measurement, anchor);
			this.#editorScroll.mark();
			editor.scrollToLine(line, 0);
			if (main_core.Type.isFunction(editor.placeCursorAtLine)) {
				this.#isPlacingCursor = true;
				try {
					editor.placeCursorAtLine(line.line);
				} finally {
					this.#isPlacingCursor = false;
				}
			}
		}
		#readEditorAnchor() {
			const editor = this.#editor;
			const measurement = this.#view.getDocumentMeasurement();
			if (!this.#isAnchored || editor === null || measurement === null) {
				return null;
			}
			const cursorLine = main_core.Type.isFunction(editor.getVisibleCursorLine) ? editor.getVisibleCursorLine() : null;
			const position = cursorLine === null ? editor.getFirstVisibleLine() : {
				line: cursorLine,
				fraction: 0
			};
			return anchorForEditorLine(editor.getTopLevelBlocks(), measurement, position);
		}
		#pinDocumentAnchor(anchor) {
			this.#unpinDocumentAnchor();
			const area = this.#view.getDocumentArea();
			if (area === null) {
				return;
			}
			const element = area.getElement();
			const mark = createOwnScrollMark();
			const apply = () => {
				mark.mark();
				this.#view.applyDocumentAnchor(anchor);
			};
			const onScroll = () => {
				if (!mark.isMarked()) {
					this.#unpinDocumentAnchor();
				}
			};
			const stopListening = area.onMeasured(apply);
			main_core.Event.bind(element, 'scroll', onScroll);
			this.#anchorPin = {
				apply,
				stop: () => {
					stopListening();
					main_core.Event.unbind(element, 'scroll', onScroll);
				}
			};
		}
		#unpinDocumentAnchor() {
			this.#anchorPin?.stop();
			this.#anchorPin = null;
		}
		#applyDocumentAnchor(anchor) {
			if (this.#anchorPin === null) {
				this.#view.applyDocumentAnchor(anchor);
				return;
			}
			this.#anchorPin.apply();
		}
		#stopEditing() {
			this.#autosave?.dispose();
			this.#autosave = null;
			this.#heartbeat?.stop();
			this.#heartbeat = null;
			this.#guard?.unbind();
			this.#guard = null;
			main_core.Event.unbind(this.#doc, 'keydown', this.#onKeyDown);
			this.#unsubscribeTheme?.();
			this.#unsubscribeTheme = null;
		}
		#stopPreview() {
			if (this.#preview !== null) {
				this.#preview.stop();
				this.#preview = null;
				this.#view.unmountPreview?.();
			}
		}
		#onKeyDown = event => {
			if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) {
				return;
			}
			if (event.key?.toLowerCase() !== 's') {
				return;
			}
			event.preventDefault();
			void this.#autosave?.flush();
		};
		#watchTheme(editor, host) {
			const label = getMessage$1('DISK_MARKDOWN_PAGE_EDITOR_DARK_THEME_ARIA');
			const button = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				size: ui_buttons.ButtonSize.SMALL,
				icon: ui_iconSet_api_core.Outline.THEME,
				props: {
					title: label,
					'aria-label': label
				},
				dataset: {
					testid: 'disk-md-editor-theme-toggle'
				},
				onclick: () => {
					this.#themePreference.choose(this.#themePreference.current() === 'dark' ? 'light' : 'dark');
				}
			});
			const node = main_core.Tag.render`<div class="disk-md-viewer-page__editor-theme"></div>`;
			button.renderTo(node);
			main_core.Dom.prepend(node, host);
			this.#themeToggle = {
				node,
				button
			};
			this.#showTheme(this.#themePreference.current());
			this.#unsubscribeTheme = this.#themePreference.subscribe(theme => {
				editor.setTheme(theme);
				this.#showTheme(theme);
			});
		}
		#showTheme(theme) {
			const container = this.#themeToggle?.button.getContainer();
			if (container) {
				main_core.Dom.attr(container, 'aria-pressed', theme === 'dark' ? 'true' : 'false');
			}
		}
		#applyDocument(document) {
			this.#document = document;
			this.#refusal = document.editRefusal;
			this.#setState(readiness(document));
			this.#onDocument(document);
			this.#waitForUnlock();
		}
		#publishSaveStatus(status) {
			const next = status === null ? {
				state: 'neutral'
			} : {
				state: status.state
			};
			if (status?.state === 'failed') {
				next.errorMessage = status.errorMessage ?? '';
				if (!main_core.Type.isStringFilled(next.errorMessage) && status.errorCode === NetworkErrorCode) {
					next.errorMessage = getMessage$1('DISK_MARKDOWN_PAGE_SAVE_NETWORK_ERROR');
				}
				if (status.errorCode === ContentChangedErrorCode) {
					next.isReasonVisible = true;
				}
			}
			this.#saveStatus = next;
			this.#saveStatusListeners.forEach(listener => {
				listener({
					...next
				});
			});
		}
		#setState(patch) {
			this.#state = {
				...this.#state,
				...patch
			};
			const state = this.getState();
			this.#stateListeners.forEach(listener => {
				listener({
					...state
				});
			});
		}
	}
	function createOwnScrollMark() {
		let markId = 0;
		let isMarked = false;
		return {
			mark: () => {
				isMarked = true;
				markId++;
				const current = markId;
				afterNextFrame(() => {
					if (markId === current) {
						isMarked = false;
					}
				});
			},
			isMarked: () => isMarked
		};
	}
	function afterNextFrame(callback) {
		const raf = globalThis.requestAnimationFrame;
		if (!main_core.Type.isFunction(raf)) {
			setTimeout(callback, 0);
			return;
		}
		raf(() => {
			raf(callback);
		});
	}
	function readiness(document) {
		return {
			canEdit: document.canEdit,
			refusal: toHeaderRefusal(document.editRefusal)
		};
	}
	function toHeaderRefusal(refusal) {
		return refusal === null ? null : {
			code: refusal.code,
			message: refusal.message
		};
	}
	function parseObjectId(pullTag) {
		const match = main_core.Type.isStringFilled(pullTag) ? PullTagPattern$1.exec(pullTag) : null;
		return match === null ? null : Number(match[1]);
	}
	function getMessage$1(code) {
		const message = main_core.Loc.getMessage(code);
		return main_core.Type.isStringFilled(message) ? message : '';
	}
	function createSplitPreview(options) {
		const {
			area
		} = options;
		if (area === null) {
			throw new TypeError('BX.Disk.Viewer.MarkdownPage: the view gives no area of the document for the preview');
		}
		return new SplitPreview({
			...options,
			area
		});
	}

	const EditTransitionDurationMs = 220;
	const ReducedMotionQuery = '(prefers-reduced-motion: reduce)';
	const TransitionClass = Object.freeze({
		contentSplit: 'disk-md-viewer-page__content--split',
		contentOverlay: 'disk-md-viewer-page__content--overlay',
		panelSplit: 'disk-md-viewer-page__editor--split',
		panelOverlay: 'disk-md-viewer-page__editor--overlay',
		splitShadow: 'disk-md-viewer-page__split-shadow'
	});
	const PanelHidden = 'translateX(-100%)';
	const AreaCentred = 'translateX(-50%)';
	const Shown = 'none';
	class EditTransition {
		#win;
		#panel;
		#area;
		#content;
		#durationMs;
		#phase = 'closed';
		#layout = null;
		#animations = [];
		#reveal = null;
		#shadow = null;
		#generation = 0;
		constructor(options) {
			this.#win = options.win;
			this.#panel = options.panel;
			this.#area = options.area;
			this.#content = options.content;
			this.#durationMs = options.durationMs ?? EditTransitionDurationMs;
		}
		getLayout() {
			return this.#layout;
		}
		async enter(layout) {
			this.finish();
			this.#generation++;
			const generation = this.#generation;
			this.#phase = 'entering';
			this.#applyLayout(layout);
			const animations = this.#isMotionReduced() ? [] : this.#animate(layout, 'enter');
			this.#animations = animations;
			await settled(animations);
			if (generation === this.#generation && this.#phase === 'entering') {
				this.#cancel();
				this.#phase = 'open';
			}
		}
		async reveal(field) {
			this.#cancelReveal();
			if (this.#isMotionReduced() || !main_core.Type.isFunction(field.animate)) {
				return;
			}
			const animation = field.animate([{
				opacity: 0
			}, {
				opacity: 1
			}], {
				duration: this.#durationMs,
				easing: 'ease-out'
			});
			this.#reveal = animation;
			await settled([animation]);
			if (this.#reveal === animation) {
				this.#reveal = null;
			}
		}
		async leave() {
			this.#cancelReveal();
			if (this.#phase === 'closed' || this.#phase === 'leaving') {
				await settled(this.#animations);
				return;
			}
			this.#generation++;
			const generation = this.#generation;
			const isEntering = this.#phase === 'entering' && this.#animations.length > 0;
			this.#phase = 'leaving';
			let animations = [];
			if (isEntering) {
				animations = this.#animations;
				animations.forEach(animation => animation.reverse());
			} else if (!this.#isMotionReduced() && this.#layout !== null) {
				animations = this.#animate(this.#layout, 'leave');
			}
			this.#animations = animations;
			await settled(animations);
			if (generation === this.#generation) {
				this.#applyLayout(null);
				this.#cancel();
				this.#phase = 'closed';
			}
		}
		setLayout(layout) {
			this.finish();
			if (this.#phase === 'entering' || this.#phase === 'open') {
				this.#applyLayout(layout);
			}
		}
		finish() {
			this.#cancelReveal();
			this.#animations.forEach(animation => {
				if (animation.playState !== 'finished' && animation.playState !== 'idle') {
					animation.finish();
				}
			});
		}
		#applyLayout(layout) {
			this.#layout = layout;
			main_core.Dom.toggleClass(this.#content, TransitionClass.contentSplit, layout === 'split');
			main_core.Dom.toggleClass(this.#content, TransitionClass.contentOverlay, layout === 'overlay');
			main_core.Dom.toggleClass(this.#panel, TransitionClass.panelSplit, layout === 'split');
			main_core.Dom.toggleClass(this.#panel, TransitionClass.panelOverlay, layout === 'overlay');
			this.#area.setInert(layout === 'overlay');
			this.#setShadowShown(layout === 'split');
		}
		#setShadowShown(isShown) {
			if (!isShown) {
				this.#shadow?.remove();
				this.#shadow = null;
				return;
			}
			if (this.#shadow === null) {
				const shadow = this.#content.ownerDocument.createElement('div');
				shadow.className = TransitionClass.splitShadow;
				main_core.Dom.attr(shadow, {
					'aria-hidden': 'true',
					'data-testid': 'disk-md-split-shadow'
				});
				main_core.Dom.append(shadow, this.#content);
				this.#shadow = shadow;
			}
		}
		#animate(layout, way) {
			if (!main_core.Type.isFunction(this.#panel.animate)) {
				return [];
			}
			const timing = {
				duration: this.#durationMs,
				easing: way === 'enter' ? 'ease-out' : 'ease-in',
				fill: way === 'enter' ? 'backwards' : 'forwards'
			};
			const frames = hidden => way === 'enter' ? [{
				transform: hidden
			}, {
				transform: Shown
			}] : [{
				transform: Shown
			}, {
				transform: hidden
			}];
			const animations = [this.#panel.animate(frames(PanelHidden), timing)];
			if (layout === 'split') {
				animations.push(this.#area.getElement().animate(frames(AreaCentred), timing));
				if (this.#shadow !== null) {
					const hidden = {
						transform: AreaCentred,
						opacity: 0
					};
					const shown = {
						transform: Shown,
						opacity: 1
					};
					animations.push(this.#shadow.animate(way === 'enter' ? [hidden, shown] : [shown, hidden], timing));
				}
			}
			return animations;
		}
		#cancelReveal() {
			const animation = this.#reveal;
			this.#reveal = null;
			animation?.cancel();
		}
		#cancel() {
			const animations = this.#animations;
			this.#animations = [];
			animations.forEach(animation => animation.cancel());
		}
		#isMotionReduced() {
			const win = this.#win;
			return main_core.Type.isFunction(win?.matchMedia) && win.matchMedia(ReducedMotionQuery).matches === true;
		}
	}
	async function settled(animations) {
		await Promise.all(animations.map(animation => animation.finished.catch(() => null)));
	}

	const headerMount = {
		create(container, context) {
			new disk_documentHeader.DocumentHeader(container, context);
		}
	};

	const HeaderContainerSelector = '.disk-document-header-container';
	const PullTagPattern = /^disk_md_object_(\d+)$/;
	const ContentSelector = '[data-testid="disk-md-viewer-content"]';
	const DocumentRegionPhrase = 'DISK_MARKDOWN_PAGE_DOCUMENT_REGION_ARIA';
	const EditorLoaderDelayMs = 300;
	const DocumentLoaderDelayMs = EditorLoaderDelayMs;
	const DocumentLoadingModifier = 'disk-md-viewer-page__content--document-loading';
	const ErrorMessages = Object.freeze({
		[ErrorKind.SizeLimit]: 'DISK_MARKDOWN_PAGE_ERROR_SIZE_LIMIT',
		[ErrorKind.Unavailable]: 'DISK_MARKDOWN_PAGE_ERROR_UNAVAILABLE',
		[ErrorKind.Generic]: 'DISK_MARKDOWN_PAGE_ERROR_GENERIC'
	});
	class MarkdownPage {
		#root;
		#options;
		#state;
		#content = null;
		#area = null;
		#transient = null;
		#isMounted = false;
		#deps;
		#editMode = null;
		#editorLoading = null;
		#isEditorLoading = false;
		#previewHost = null;
		#panel = null;
		#field = null;
		#transition = null;
		#premeasuring = null;
		#media = null;
		#loaderTimer = null;
		#loader = null;
		#firstOpen = null;
		#enteredFrame = null;
		#enteredRender = null;
		#loadId = 0;
		#shownRender = null;
		constructor(root, options, deps = {}) {
			if (!main_core.Type.isElementNode(root)) {
				throw new TypeError('BX.Disk.Viewer.MarkdownPage: the root is not an element');
			}
			this.#root = root;
			this.#options = normalizeOptions(options);
			this.#state = createPageState(this.#options.document);
			this.#deps = deps;
		}
		#getScheduler() {
			return this.#deps.scheduler ?? browserScheduler;
		}
		mount() {
			if (this.#isMounted) {
				return;
			}
			this.#isMounted = true;
			this.#content = this.#findContent();
			this.#createArea();
			this.#createEditMode();
			this.#mountHeader();
			this.#watchNewVersions();
			this.#showDocument(this.#options.contentUrl);
			void this.#editMode?.start();
		}
		getState() {
			return this.#state;
		}
		getEditMode() {
			return this.#editMode;
		}
		#createArea() {
			this.#area = new DocumentArea({
				win: window,
				name: this.#options.name,
				label: getMessage(DocumentRegionPhrase)
			});
			main_core.Dom.clean(this.#content);
			main_core.Dom.append(this.#area.getElement(), this.#content);
		}
		#createEditMode() {
			const edit = this.#state.document.edit;
			if (edit === null) {
				return;
			}
			this.#editMode = new EditModeController({
				edit,
				document: this.#state.document,
				contentUrl: this.#options.contentUrl,
				name: this.#options.name
			}, {
				...this.#deps,
				view: {
					setEditorLoading: isLoading => this.#setEditorLoading(isLoading),
					prepareEditorPanel: layout => this.#prepareEditorPanel(layout),
					openEditorPanel: layout => this.#openEditorPanel(layout),
					closeEditorPanel: () => this.#closeEditorPanel(),
					showDocument: contentUrl => {
						void this.#loadDocument(contentUrl);
					},
					isInitialRenderShown: () => this.#isInitialRenderShown(),
					readDocumentAnchor: () => this.#area?.readAnchor() ?? null,
					applyDocumentAnchor: anchor => this.#area?.applyAnchor(anchor),
					getDocumentMeasurement: () => this.#area?.getMeasurement() ?? null,
					mountPreview: content => this.#mountPreview(content),
					revealEditor: () => this.#revealEditor(),
					unmountPreview: () => this.#unmountPreview(),
					getShownRender: () => this.#shownRender,
					getDocumentArea: () => this.#area,
					setDocumentAreaVisible: isVisible => this.#setDocumentAreaVisible(isVisible)
				},
				onDocument: document => {
					this.#state = withDocument(this.#state, document);
				}
			});
			this.#editMode.subscribeToState(state => {
				this.#state = state.isActive ? enterEdit(this.#state) : leaveEdit(this.#state);
			});
		}
		#watchNewVersions() {
			const {
				pullTag
			} = this.#state.document;
			const match = main_core.Type.isStringFilled(pullTag) ? PullTagPattern.exec(pullTag) : null;
			if (match === null) {
				return;
			}
			subscribeToContentUpdated();
			subscribeToEditReleased();
			pageNewVersionNotice.watch({
				objectId: Number(match[1]),
				pullTag,
				target: this.#state.document.watch,
				onShow: notice => {
					main_core.Dom.insertBefore(notice, this.#content);
				}
			});
		}
		#mountHeader() {
			const container = this.#root.querySelector(HeaderContainerSelector);
			if (this.#options.composition === null || !main_core.Type.isElementNode(container)) {
				return;
			}
			const context = {
				adapter: this.#editMode?.editorAdapter ?? {
					subscribeToSaveStatus: () => () => {},
					retrySave: () => Promise.resolve(),
					canRetrySave: () => false
				},
				boostContainerId: `disk-md-viewer-boost-${main_core.Text.getRandom(8)}`,
				logoUrl: this.#options.portalUrl,
				editUrl: '',
				sessionBoost: null,
				shouldShowPromoImmediately: false,
				shouldRenderNameAsPageHeading: true,
				composition: this.#options.composition
			};
			if (this.#editMode !== null) {
				context.editModeAdapter = this.#editMode;
			}
			headerMount.create(container, context);
		}
		#showDocument(contentUrl) {
			this.#renderLoading();
			this.#startFirstOpen();
			void this.#loadDocument(contentUrl);
		}
		#startFirstOpen() {
			this.#endFirstOpen();
			const wait = {
				timer: null,
				layer: null
			};
			this.#firstOpen = wait;
			main_core.Dom.addClass(this.#content, DocumentLoadingModifier);
			wait.timer = this.#getScheduler().setTimeout(() => {
				wait.timer = null;
				if (this.#firstOpen === wait) {
					wait.layer = this.#showDocumentLoader();
				}
			}, DocumentLoaderDelayMs);
		}
		#showDocumentLoader() {
			const container = main_core.Tag.render`
			<div class="disk-md-viewer-page__document-loader" data-testid="disk-md-viewer-loader"></div>
		`;
			main_core.Dom.append(container, this.#content);
			const loader = new ui_loader.Loader({
				target: container,
				type: 'BULLET'
			});
			loader.render();
			loader.show();
			return {
				container,
				loader
			};
		}
		#endFirstOpen() {
			const wait = this.#firstOpen;
			if (wait === null) {
				return;
			}
			this.#firstOpen = null;
			if (wait.timer !== null) {
				this.#getScheduler().clearTimeout(wait.timer);
			}
			if (wait.layer !== null) {
				wait.layer.loader.hide();
				wait.layer.container.remove();
			}
			main_core.Dom.removeClass(this.#content, DocumentLoadingModifier);
		}
		async #loadDocument(contentUrl) {
			this.#loadId += 1;
			const loadId = this.#loadId;
			this.#shownRender = null;
			const result = await loadDocument(contentUrl);
			if (loadId !== this.#loadId) {
				return;
			}
			if (result.success) {
				this.#state = markReady(this.#state);
				this.#shownRender = {
					html: result.render.html,
					diagrams: result.render.diagrams
				};
				this.#renderDocument(result.render.html, result.blocks);
				return;
			}
			this.#state = markFailed(this.#state, result.errorCode);
			this.#renderError();
		}
		#findContent() {
			const content = this.#root.querySelector(ContentSelector);
			if (main_core.Type.isElementNode(content)) {
				return content;
			}
			const created = main_core.Tag.render`
			<main class="disk-md-viewer-page__content" data-testid="disk-md-viewer-content"></main>
		`;
			main_core.Dom.append(created, this.#root);
			return created;
		}
		#renderLoading() {
			const status = main_core.Tag.render`
			<p class="disk-md-viewer-page__loading" data-testid="disk-md-viewer-loading"></p>
		`;
			status.textContent = getMessage('DISK_MARKDOWN_PAGE_LOADING_ARIA');
			this.#area?.clear();
			this.#area?.setHidden(false);
			this.#replaceContent(status);
			main_core.Dom.attr(this.#content, 'aria-busy', 'true');
		}
		#renderDocument(html, blocks) {
			this.#replaceContent(null);
			this.#area?.setHidden(false);
			const model = chooseDocumentModel(this.#state.document.edit, html);
			const wait = this.#firstOpen;
			if (wait === null) {
				void this.#area?.show({
					html,
					blocks
				}, model);
				return;
			}
			main_core.Dom.attr(this.#content, 'aria-busy', 'true');
			void this.#area?.show({
				html,
				blocks
			}, model).then(isShown => {
				if (isShown && this.#firstOpen === wait) {
					this.#endFirstOpen();
					main_core.Dom.attr(this.#content, 'aria-busy', null);
				}
			});
		}
		#setEditorLoading(isLoading) {
			this.#isEditorLoading = isLoading;
			this.#editorLoading?.remove();
			this.#editorLoading = null;
			if (!isLoading) {
				this.#clearLoaderTimer();
				main_core.Dom.attr(this.#content, 'aria-busy', null);
				return;
			}
			const status = main_core.Tag.render`
			<p class="disk-md-viewer-page__loading" data-testid="disk-md-editor-loading"></p>
		`;
			status.textContent = getMessage('DISK_MARKDOWN_PAGE_EDITOR_LOADING_ARIA');
			this.#editorLoading = status;
			main_core.Dom.append(status, this.#content);
			main_core.Dom.attr(this.#content, 'aria-busy', 'true');
		}
		#prepareEditorPanel(layout) {
			this.#premeasuring = null;
			const area = this.#area;
			const content = this.#content;
			if (layout !== 'split' || area === null || content === null || area.getModel() !== 'area') {
				return;
			}
			const element = area.getElement();
			const width = Math.round(content.clientWidth / 2) - (element.offsetWidth - element.clientWidth);
			this.#premeasuring = area.premeasure(width).catch(() => {});
		}
		#openEditorPanel(layout) {
			this.#loadId += 1;
			this.#endFirstOpen();
			this.#transient?.remove();
			this.#transient = null;
			this.#enteredFrame = this.#area?.getFrame() ?? null;
			this.#enteredRender = this.#shownRender;
			const panel = main_core.Tag.render`
			<div class="disk-md-viewer-page__editor" data-testid="disk-md-editor"></div>
		`;
			const field = main_core.Tag.render`
			<div
				class="disk-md-viewer-page__editor-field disk-md-viewer-page__editor-field--pending"
				data-testid="disk-md-editor-field"
			></div>
		`;
			main_core.Dom.append(field, panel);
			const transition = new EditTransition({
				win: window,
				panel,
				area: this.#area,
				content: this.#content
			});
			this.#panel = panel;
			this.#field = field;
			this.#transition = transition;
			this.#watchWidth();
			return {
				host: field,
				opened: this.#slideIn(panel, transition, layout)
			};
		}
		#watchWidth() {
			this.#unwatchWidth();
			const win = this.#deps.win ?? window;
			if (this.#state.document.edit?.preview !== true || !main_core.Type.isFunction(win.matchMedia)) {
				return;
			}
			this.#media = win.matchMedia(SplitPreviewMediaQuery);
			main_core.Event.bind(this.#media, 'change', this.#onWidthChange);
		}
		#unwatchWidth() {
			if (this.#media !== null) {
				main_core.Event.unbind(this.#media, 'change', this.#onWidthChange);
				this.#media = null;
			}
		}
		#onWidthChange = () => {
			this.#transition?.setLayout(this.#media?.matches === true ? 'split' : 'overlay');
		};
		#setDocumentAreaVisible(isVisible) {
			this.#area?.setHidden(!isVisible);
			const transition = this.#transition;
			const layout = transition?.getLayout() ?? null;
			if (transition !== null && layout !== null) {
				transition.setLayout(layout);
			}
		}
		async #slideIn(panel, transition, layout) {
			const premeasuring = this.#premeasuring;
			this.#premeasuring = null;
			if (premeasuring !== null) {
				await Promise.race([premeasuring, nextFrame()]);
			}
			if (this.#panel !== panel) {
				return;
			}
			main_core.Dom.append(panel, this.#content);
			await transition.enter(layout);
			if (this.#panel === panel && this.#isEditorLoading) {
				this.#scheduleLoader(panel);
			}
		}
		async #closeEditorPanel() {
			const panel = this.#panel;
			const transition = this.#transition;
			this.#panel = null;
			this.#field = null;
			this.#transition = null;
			this.#unwatchWidth();
			this.#hideLoader();
			if (panel === null || transition === null) {
				return;
			}
			await transition.leave();
			panel.remove();
		}
		#isInitialRenderShown() {
			const area = this.#area;
			const frame = this.#enteredFrame;
			const render = this.#enteredRender;
			if (area === null || frame === null || render === null || area.getFrame() !== frame) {
				return false;
			}
			return area.getModel() === chooseDocumentModel(this.#state.document.edit, render.html);
		}
		#scheduleLoader(panel) {
			this.#hideLoader();
			this.#loaderTimer = this.#getScheduler().setTimeout(() => {
				this.#loaderTimer = null;
				if (this.#panel === panel && this.#isEditorLoading) {
					this.#showLoader(panel);
				}
			}, EditorLoaderDelayMs);
		}
		#showLoader(panel) {
			const container = main_core.Tag.render`
			<div class="disk-md-viewer-page__editor-loader" data-testid="disk-md-editor-loader"></div>
		`;
			main_core.Dom.append(container, panel);
			const loader = new ui_loader.Loader({
				target: container,
				type: 'BULLET'
			});
			loader.render();
			loader.show();
			this.#loader = {
				container,
				loader
			};
		}
		#revealEditor() {
			const field = this.#field;
			this.#hideLoader();
			if (field === null) {
				return;
			}
			main_core.Dom.removeClass(field, 'disk-md-viewer-page__editor-field--pending');
			void this.#transition?.reveal(field);
		}
		#clearLoaderTimer() {
			if (this.#loaderTimer !== null) {
				this.#getScheduler().clearTimeout(this.#loaderTimer);
				this.#loaderTimer = null;
			}
		}
		#hideLoader() {
			this.#clearLoaderTimer();
			if (this.#loader !== null) {
				this.#loader.loader.hide();
				this.#loader.container.remove();
				this.#loader = null;
			}
		}
		#mountPreview(content) {
			this.#unmountPreview();
			const host = main_core.Tag.render`<div class="disk-md-viewer-page__preview-host"></div>`;
			this.#previewHost = host;
			main_core.Dom.append(host, this.#content);
			content(host);
		}
		#unmountPreview() {
			this.#previewHost?.remove();
			this.#previewHost = null;
		}
		#renderError() {
			const message = main_core.Tag.render`<p class="disk-md-viewer-page__error-message"></p>`;
			message.textContent = getMessage(ErrorMessages[getErrorKind(this.#state)]);
			const error = main_core.Tag.render`
			<div class="disk-md-viewer-page__error" role="alert" data-testid="disk-md-viewer-error">
				${message}
			</div>
		`;
			if (main_core.Type.isStringFilled(this.#options.downloadUrl)) {
				main_core.Dom.append(this.#createDownloadButton(), error);
			}
			this.#endFirstOpen();
			this.#area?.clear();
			this.#area?.setHidden(true);
			this.#replaceContent(error);
		}
		#createDownloadButton() {
			return new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.MEDIUM,
				collapsedIcon: '',
				text: getMessage('DISK_MARKDOWN_PAGE_DOWNLOAD'),
				link: this.#options.downloadUrl,
				props: {
					download: ''
				},
				className: 'disk-md-viewer-page__download',
				dataset: {
					testid: 'disk-md-viewer-error-download'
				}
			}).render();
		}
		#replaceContent(node) {
			this.#unmountPreview();
			this.#transient?.remove();
			this.#transient = node;
			main_core.Dom.attr(this.#content, 'aria-busy', null);
			if (node !== null) {
				main_core.Dom.append(node, this.#content);
			}
		}
	}
	function nextFrame() {
		return new Promise(resolve => {
			requestAnimationFrame(() => resolve());
		});
	}
	function normalizeOptions(options) {
		const raw = main_core.Type.isPlainObject(options) ? options : {};
		return {
			name: main_core.Type.isString(raw.name) ? raw.name : '',
			contentUrl: main_core.Type.isString(raw.contentUrl) ? raw.contentUrl : '',
			downloadUrl: main_core.Type.isString(raw.downloadUrl) ? raw.downloadUrl : '',
			portalUrl: main_core.Type.isString(raw.portalUrl) ? raw.portalUrl : '',
			composition: main_core.Type.isNil(raw.composition) ? null : raw.composition,
			document: normalizeDocumentState(raw.document),
			mode: 'view'
		};
	}
	function getMessage(code) {
		const message = main_core.Loc.getMessage(code);
		return main_core.Type.isStringFilled(message) ? message : '';
	}

	captureReloadRecords();

	exports.MarkdownPage = MarkdownPage;

})(this.BX.Disk.Viewer = this.BX.Disk.Viewer || {}, window, BX, BX.UI, BX.UI.System.Alert, BX.UI, BX.Disk.Viewer.MarkdownDocument, BX.UI.IconSet, window, BX.UI.Dialogs, BX.Disk);
//# sourceMappingURL=markdown-page.bundle.js.map
