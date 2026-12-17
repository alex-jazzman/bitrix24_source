/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	function encodeBase64(bytes) {
		const chunks = [];
		for (let offset = 0; offset < bytes.length; offset += 24576) {
			chunks.push(btoa(String.fromCodePoint(...bytes.subarray(offset, offset + 24576))));
		}
		return chunks.join('');
	}
	function inlineImage(file) {
		const signatures = {
			'image/png': [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]],
			'image/jpeg': [[0xFF, 0xD8, 0xFF]],
			'image/gif': [[0x47, 0x49, 0x46, 0x38, 0x37, 0x61], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
			'image/webp': [[0x52, 0x49, 0x46, 0x46, -1, -1, -1, -1, 0x57, 0x45, 0x42, 0x50]]
		};
		const valid = signatures[file.type]?.some(signature => file.bytes.length >= signature.length && signature.every((byte, index) => byte === -1 || file.bytes[index] === byte));
		if (!valid) {
			throw new TypeError('Inline image MIME type and signature do not match.');
		}
		return {
			ok: true,
			mode: 'inline',
			src: `data:${file.type};base64,${encodeBase64(file.bytes)}`
		};
	}

	class EditorAdapter {
		#adapterId;
		#context;
		#runAction;
		#onLoadResult;
		#uploadMode;
		#admitted;
		#admission;
		#settleAdmission = () => {};
		#destroyed = false;
		#preparationReads = null;
		constructor(adapterId, context, runAction = (action, options) => main_core.ajax.runAction(action, options), onLoadResult = () => {}, uploadMode = 'inline', initialAdmission) {
			if (uploadMode !== 'inline' && uploadMode !== 'file') {
				throw new TypeError('Unknown VisualEditor upload mode');
			}
			this.#adapterId = adapterId;
			this.#context = JSON.parse(JSON.stringify(context));
			this.#runAction = runAction;
			this.#onLoadResult = onLoadResult;
			this.#uploadMode = uploadMode;
			this.#admitted = initialAdmission === undefined;
			this.#admission = new Promise(resolve => {
				this.#settleAdmission = resolve;
			});
			if (this.#admitted) {
				this.#settleAdmission();
			} else {
				void Promise.resolve(initialAdmission).then(state => {
					if (state === 'idle') {
						this.releaseAdmission();
					}
				}, () => {
					if (!this.#admitted && !this.#destroyed) {
						this.#settleAdmission('failed');
					}
				});
			}
		}
		get admissionPending() {
			return !this.#admitted;
		}
		releaseAdmission() {
			if (!this.#destroyed) {
				this.#admitted = true;
				this.#settleAdmission();
			}
		}
		beginPreparationRead() {
			this.#preparationReads = new Map();
		}
		endPreparationRead(preparationId) {
			const reads = this.#preparationReads;
			this.#preparationReads = null;
			return preparationId === undefined ? undefined : reads?.get(preparationId);
		}
		destroy() {
			this.#destroyed = true;
			this.endPreparationRead();
			this.#settleAdmission();
		}
		async list() {
			const result = await this.#request('list');
			this.#onLoadResult(result.ok === false ? result : null, 'list');
			return result;
		}
		async read(path, context) {
			const reads = this.#preparationReads;
			const preparationId = context?.purpose === 'editing-prepare' ? context.preparationId : undefined;
			const result = await this.#request('read', {
				path
			});
			this.#onLoadResult(result.ok === false ? result : null, 'read');
			if (result.ok === false) {
				return result;
			}
			const payload = result;
			const {
				contentBase64
			} = payload;
			if (main_core.Type.isNull(contentBase64)) {
				return null;
			}
			const binary = atob(contentBase64);
			const bytes = Uint8Array.from(binary, character => character.codePointAt(0) ?? 0);
			if (reads && reads === this.#preparationReads && preparationId) {
				const {
					meta
				} = payload;
				reads.set(preparationId, Object.hasOwn(payload, 'meta') ? {
					meta
				} : {});
			}
			return bytes;
		}
		async save(changeSet) {
			const {
				content,
				contentBase64,
				undo,
				...transported
			} = changeSet;
			return this.#request('save', {
				changeSet: transported
			});
		}
		async upload(page, file) {
			if (this.#destroyed || !this.#admitted) {
				return this.#blocked(this.#destroyed ? 'editor-destroyed' : 'initial-admission-pending');
			}
			try {
				if (this.#uploadMode === 'file') {
					const binary = new File([new Uint8Array(file.bytes)], file.name, {
						type: file.type
					});
					const result = await this.#request('upload', {
						page
					}, binary);
					if (result?.ok === false) {
						return result;
					}
					if (!main_core.Type.isPlainObject(result) || result.ok !== true || !main_core.Type.isStringFilled(result.src) || !main_core.Type.isStringFilled(result.path) || result.mode === 'inline' || /^data:/i.test(result.src)) {
						return {
							ok: false,
							code: 'adapter-error',
							message: main_core.Loc.getMessage('VISUALEDITOR_REQUEST_ERROR')
						};
					}
					return result;
				}
				return inlineImage(file);
			} catch {
				return {
					ok: false,
					code: 'write-rejected',
					message: main_core.Loc.getMessage('VISUALEDITOR_IMAGE_INSERT_ERROR')
				};
			}
		}
		async #request(action, data = {}, file) {
			if (!this.#admitted && !this.#destroyed) {
				if (action !== 'list' && action !== 'read') {
					return this.#blocked('initial-admission-pending');
				}
				if ((await this.#admission) === 'failed' && !this.#admitted && !this.#destroyed) {
					return this.#blocked('initial-admission-failed');
				}
			}
			if (this.#destroyed) {
				return this.#blocked('editor-destroyed');
			}
			try {
				const payload = {
					adapterId: this.#adapterId,
					context: JSON.parse(JSON.stringify(this.#context)),
					...data
				};
				let options = {
					json: payload,
					data: payload
				};
				if (file) {
					const form = new FormData();
					form.append('adapterId', this.#adapterId);
					form.append('context', JSON.stringify(this.#context));
					form.append('page', data.page);
					form.append('file', file);
					options = {
						data: form
					};
				}
				const response = await this.#runAction(`visualeditor.editor.${action}`, options);
				return response.data;
			} catch (rejection) {
				const errors = main_core.Type.isPlainObject(rejection) ? rejection.errors : [];
				const first = errors?.[0];
				return {
					ok: false,
					code: String(first?.code ?? 'adapter-error'),
					message: first?.message ?? main_core.Loc.getMessage('VISUALEDITOR_REQUEST_ERROR')
				};
			}
		}
		#blocked(code) {
			return {
				ok: false,
				code,
				message: main_core.Loc.getMessage('VISUALEDITOR_REQUEST_ERROR')
			};
		}
	}

	const sdk = window.VisualEditor;
	const originalMount = sdk?.mount;
	function sdkMount(container, options) {
		if (!main_core.Type.isFunction(originalMount)) {
			throw new TypeError('VisualEditor SDK is unavailable');
		}
		return originalMount.call(sdk, container, options);
	}

	function validateAiOptions(options = {}) {
		for (const value of [options.features?.selectionContext, options.features?.requestTimeout]) {
			if (value !== undefined && !main_core.Type.isBoolean(value)) {
				throw new TypeError('VisualEditor AI features must be boolean');
			}
		}
		if (options.features?.requestTimeout === true && (!main_core.Type.isNumber(options.requestTimeoutMs) || !Number.isFinite(options.requestTimeoutMs) || options.requestTimeoutMs <= 0 || !main_core.Type.isFunction(options.onTimeout))) {
			throw new TypeError('VisualEditor AI timeout requires a positive duration and handler');
		}
	}
	class AiCycle {
		#sdk;
		#options;
		#pendingAdmission;
		#openAdmission;
		#cycle = null;
		#completed = new Set();
		#destroyed = false;
		#preparationReader;
		constructor(sdk, options = {}, pendingAdmission = () => false, openAdmission = () => {}, preparationReader) {
			validateAiOptions(options);
			this.#sdk = sdk;
			this.#options = {
				...options,
				features: {
					...options.features
				}
			};
			this.#pendingAdmission = pendingAdmission;
			this.#openAdmission = openAdmission;
			this.#preparationReader = preparationReader;
		}
		get activeCycleId() {
			return this.#cycle?.id ?? null;
		}
		prepare(options = {}) {
			const refused = this.#availability();
			if (refused || this.#pendingAdmission()) {
				return Promise.resolve(refused ?? this.#failure('initial-admission-pending'));
			}
			let cycle = this.#cycle;
			if (cycle && options.cycleId !== cycle.id) {
				return Promise.resolve(this.#failure(options.cycleId ? 'cycle-not-found' : 'cycle-active', cycle));
			}
			if (!cycle && options.cycleId) {
				return Promise.resolve(this.#failure('cycle-not-found'));
			}
			if (cycle && (cycle.pending || cycle.external || cycle.operationId || cycle.cancelRequested)) {
				return Promise.resolve(this.#failure('cycle-active', cycle));
			}
			cycle ??= this.#newCycle('drain');
			return this.#run(async () => {
				const result = await this.#prepare();
				if (!result.ok && result.code === 'editing-preparation-stale') {
					cycle.selection = undefined;
				}
				return result;
			});
		}
		resume(options = {}) {
			const requestTimeoutMs = options.requestTimeoutMs === undefined ? this.#options.requestTimeoutMs : options.requestTimeoutMs;
			try {
				validateAiOptions({
					...this.#options,
					requestTimeoutMs
				});
			} catch (error) {
				return Promise.reject(error);
			}
			const refused = this.#availability();
			if (refused || this.#cycle) {
				return Promise.resolve(refused ?? this.#failure('cycle-active', this.#cycle));
			}
			const cycle = this.#newCycle('hold', requestTimeoutMs);
			return this.#run(async () => {
				const lock = await this.#sdk.lockEditing({
					mode: 'hold'
				});
				if (!lock.ok || !lock.lockId) {
					return this.#failedLock(lock, cycle);
				}
				cycle.lockId = lock.lockId;
				cycle.operationId = lock.operationId ?? undefined;
				if (this.#destroyed || this.#cycle !== cycle) {
					return this.#failure('editor-destroyed');
				}
				if (!cycle.operationId) {
					return this.#failure('ai-unavailable', cycle);
				}
				this.#openAdmission();
				if (cycle.cancelRequested) {
					return this.#failure('cycle-active', cycle);
				}
				this.#startTimer();
				return {
					ok: true,
					cycleId: cycle.id
				};
			});
		}
		finish(cycleId, options = {}) {
			return this.#complete(cycleId, true, false, options.historyStep);
		}
		cancel(cycleId, options = {}) {
			return this.#complete(cycleId, options.finished === true, true);
		}
		destroy() {
			this.#destroyed = true;
			this.#preparationReader?.endPreparationRead();
			if (this.#cycle) {
				this.#clearTimer(this.#cycle);
			}
			this.#cycle = null;
			this.#completed.clear();
		}
		async #prepare() {
			const cycle = this.#cycle;
			if (!cycle.lockId) {
				const lock = await this.#sdk.lockEditing({
					mode: 'drain'
				});
				if (!lock.ok || !lock.lockId) {
					return this.#failedLock(lock, cycle);
				}
				cycle.lockId = lock.lockId;
			}
			let inactive = this.#inactive(cycle);
			if (inactive) {
				return inactive;
			}
			if (cycle.selection === undefined && this.#options.features?.selectionContext !== false && main_core.Type.isFunction(this.#sdk.getState) && main_core.Type.isFunction(this.#sdk.select)) {
				const state = await this.#sdk.getState();
				inactive = this.#inactive(cycle);
				if (inactive) {
					return inactive;
				}
				if (main_core.Type.isStringFilled(state.path) && main_core.Type.isArray(state.selection)) {
					cycle.selection = {
						path: state.path,
						selectors: state.selection.map(item => item.selector).filter(selector => main_core.Type.isStringFilled(selector))
					};
				}
			}
			const prepared = await this.#prepareDocument();
			inactive = this.#inactive(cycle);
			if (inactive) {
				return inactive;
			}
			if (!prepared.ok || !prepared.preparationId || !prepared.document) {
				return this.#failure(prepared, cycle);
			}
			if (cycle.selection?.selectors.length) {
				if (cycle.selection.path !== prepared.document.path) {
					return this.#failure('editing-preparation-stale', cycle);
				}
				const selected = await this.#sdk.select(cycle.selection.selectors);
				inactive = this.#inactive(cycle);
				if (inactive) {
					return inactive;
				}
				if (!selected.ok || selected.found !== cycle.selection.selectors.length) {
					return this.#failure(selected.ok ? 'editing-preparation-stale' : selected, cycle);
				}
			}
			const context = await this.#selection(prepared, cycle);
			inactive = this.#inactive(cycle);
			if (inactive) {
				return inactive;
			}
			if (context?.ok === false) {
				return context;
			}
			return this.#begin(prepared, context);
		}
		async #begin(prepared, context) {
			const cycle = this.#cycle;
			const begun = await this.#sdk.beginEditingOperation(cycle.lockId, {
				preparationId: prepared.preparationId
			});
			const read = cycle.preparation?.read;
			if (begun.ok && begun.operationId) {
				cycle.operationId = begun.operationId;
				cycle.preparation = undefined;
			}
			const inactive = this.#inactive(cycle);
			if (inactive) {
				return inactive;
			}
			if (!begun.ok || !cycle.operationId || !this.#sameDocument(prepared.document, begun.document)) {
				return this.#failure(begun, cycle);
			}
			cycle.beforeVersion = read && Object.hasOwn(read, 'meta') ? begun.document.version : undefined;
			cycle.external = true;
			this.#startTimer();
			return {
				ok: true,
				cycleId: cycle.id,
				document: prepared.document,
				context,
				...read
			};
		}
		async #prepareDocument() {
			const cycle = this.#cycle;
			let prepared = null;
			this.#preparationReader?.beginPreparationRead();
			try {
				prepared = await this.#sdk.prepareEditing(cycle.lockId);
				return prepared;
			} finally {
				const id = prepared?.ok && prepared.document ? prepared.preparationId : undefined;
				const read = this.#preparationReader?.endPreparationRead(id);
				if (id && !this.#inactive(cycle) && (read || cycle.preparation?.id !== id)) {
					cycle.preparation = {
						id,
						read
					};
				}
			}
		}
		async #selection(prepared, cycle) {
			if (this.#options.features?.selectionContext === false) {
				return null;
			}
			const context = await this.#sdk.getSelection({
				preparationId: prepared.preparationId
			});
			const inactive = this.#inactive(cycle);
			if (inactive) {
				return inactive;
			}
			if (!main_core.Type.isPlainObject(context) || context.ok === false) {
				return this.#failure(context, cycle);
			}
			const selectedDocument = context.documentId;
			if (selectedDocument !== undefined && selectedDocument !== prepared.document.documentId) {
				return this.#failure('ai-unavailable', cycle);
			}
			const selection = {
				...context
			};
			delete selection.preparationId;
			return selection;
		}
		#complete(cycleId, finished, cancelling, requestedStep) {
			if (this.#destroyed) {
				return Promise.resolve(this.#failure('editor-destroyed'));
			}
			if (this.#completed.has(cycleId)) {
				return Promise.resolve({
					ok: true,
					cycleId
				});
			}
			const cycle = this.#cycle;
			if (!cycle || cycle.id !== cycleId) {
				return Promise.resolve(this.#failure('cycle-not-found'));
			}
			if (cycle.completion) {
				return cycle.completion;
			}
			if (cycle.external && !finished) {
				return Promise.resolve(this.#failure('external-completion-required', cycle));
			}
			let historyStep = cancelling || cycle.syncedWithoutHistory ? undefined : cycle.historyStep;
			if (requestedStep !== undefined) {
				const validated = this.#validateHistoryStep(cycle, requestedStep);
				if (!validated) {
					return Promise.resolve(this.#failure('invalid-argument', cycle));
				}
				historyStep = validated;
			}
			cycle.cancelRequested = true;
			this.#clearTimer(cycle);
			cycle.completion = Promise.resolve(cycle.pending).then(() => this.#release(cycle.id, historyStep)).catch(error => this.#failure(error, cycle)).finally(() => {
				cycle.completion = undefined;
			});
			return cycle.completion;
		}
		#validateHistoryStep(cycle, requestedStep) {
			if (!cycle.beforeVersion || cycle.syncedWithoutHistory || !main_core.Type.isPlainObject(requestedStep)) {
				return null;
			}
			const {
				id,
				expectedVersion,
				label
			} = requestedStep;
			if (!main_core.Type.isString(id) || id.length === 0 || !main_core.Type.isString(expectedVersion) || !/^[\da-f]{12}$/.test(expectedVersion) || label !== undefined && (!main_core.Type.isString(label) || label.length === 0)) {
				return null;
			}
			const previous = cycle.historyStep;
			if (previous && (id !== previous.id || expectedVersion !== previous.expectedVersion || label !== previous.label)) {
				return null;
			}
			return previous ?? {
				id,
				expectedVersion,
				...(label === undefined ? {} : {
					label
				})
			};
		}
		async #release(cycleId, historyStep) {
			const cycle = this.#cycle;
			if (this.#destroyed || cycle?.id !== cycleId) {
				return this.#failure(this.#destroyed ? 'editor-destroyed' : 'cycle-not-found');
			}
			if (cycle.lockId) {
				const unlocked = await this.#releaseLock(historyStep);
				if (this.#destroyed || this.#cycle !== cycle) {
					return this.#failure('editor-destroyed');
				}
				if (!unlocked.ok) {
					return this.#failure(unlocked, cycle);
				}
			}
			this.#completed.add(cycle.id);
			this.#cycle = null;
			return {
				ok: true,
				cycleId: cycle.id
			};
		}
		async #releaseLock(historyStep) {
			const cycle = this.#cycle;
			const unlocked = await this.#unlock(cycle, historyStep);
			if (!cycle.syncId || unlocked.ok || unlocked.code !== 'editing-sync-stale') {
				return unlocked;
			}
			cycle.syncId = undefined;
			const retried = await this.#unlock(cycle, historyStep);
			if (!retried.ok && retried.code === 'editing-sync-stale') {
				cycle.syncId = undefined;
			}
			return retried;
		}
		async #unlock(cycle, historyStep) {
			if (this.#destroyed || this.#cycle !== cycle) {
				return {
					ok: false,
					code: 'editor-destroyed'
				};
			}
			if (cycle.operationId && !cycle.syncId) {
				const synced = await this.#sync(historyStep);
				if (!synced.ok || !cycle.syncId || this.#destroyed || this.#cycle !== cycle) {
					return {
						...synced,
						ok: false
					};
				}
			}
			return this.#sdk.unlockEditing(cycle.lockId, cycle.syncId ? {
				syncId: cycle.syncId
			} : {
				cancel: true
			});
		}
		async #sync(historyStep) {
			const cycle = this.#cycle;
			const previous = cycle.historyStep;
			if (historyStep) {
				cycle.historyStep = historyStep;
			}
			const synced = await this.#sdk.syncEditingLock(cycle.lockId, {
				operationId: cycle.operationId,
				finished: true,
				...(historyStep && {
					expectedVersion: historyStep.expectedVersion,
					history: {
						id: historyStep.id,
						beforeVersion: cycle.beforeVersion,
						...(historyStep.label === undefined ? {} : {
							label: historyStep.label
						})
					}
				})
			});
			if (synced.ok === false && synced.code !== 'editing-sync-stale' && synced.code !== 'mount-failed') {
				cycle.historyStep = previous;
			}
			if (synced.ok && synced.syncId) {
				cycle.syncId = synced.syncId;
				cycle.syncedWithoutHistory = historyStep === undefined;
			}
			return synced;
		}
		#run(operation) {
			const cycle = this.#cycle;
			let settle = () => {};
			const pending = new Promise(resolve => {
				settle = resolve;
			});
			cycle.pending = pending;
			void operation().catch(error => {
				if (!cycle.lockId && this.#cycle === cycle) {
					this.#cycle = null;
				}
				return this.#failure(error, cycle);
			}).then(result => {
				if (cycle.pending === pending) {
					cycle.pending = null;
				}
				settle(result);
			});
			return pending;
		}
		#newCycle(mode, requestTimeoutMs = this.#options.requestTimeoutMs) {
			const cycle = {
				id: main_core.Text.getRandom(32),
				external: mode === 'hold',
				cancelRequested: false,
				pending: null,
				requestTimeoutMs
			};
			this.#cycle = cycle;
			return cycle;
		}
		#availability() {
			if (this.#destroyed) {
				return this.#failure('editor-destroyed');
			}
			const methods = ['lockEditing', 'prepareEditing', 'getSelection', 'beginEditingOperation', 'syncEditingLock', 'unlockEditing'];
			return methods.every(method => main_core.Type.isFunction(this.#sdk[method])) ? null : this.#failure('ai-unavailable');
		}
		#inactive(cycle) {
			if (this.#destroyed) {
				return this.#failure('editor-destroyed');
			}
			if (this.#cycle !== cycle) {
				return this.#failure('cycle-not-found');
			}
			return cycle.cancelRequested ? this.#failure('cycle-active', cycle) : null;
		}
		#failedLock(result, cycle) {
			if (this.#cycle === cycle) {
				this.#cycle = null;
			}
			return this.#failure(this.#destroyed ? 'editor-destroyed' : result);
		}
		#failure(reason, cycle) {
			const error = main_core.Type.isObjectLike(reason) ? reason : null;
			return {
				ok: false,
				code: main_core.Type.isString(reason) ? reason : error?.code ?? 'ai-unavailable',
				message: error?.message ?? main_core.Loc.getMessage('VISUALEDITOR_REQUEST_ERROR'),
				...(cycle && this.#cycle === cycle ? {
					cycleId: cycle.id
				} : {})
			};
		}
		#sameDocument(expected, actual) {
			return actual?.documentId === expected.documentId && actual.path === expected.path && actual.version === expected.version;
		}
		#startTimer() {
			const cycle = this.#cycle;
			if (this.#options.features?.requestTimeout !== true || cycle.timer !== undefined) {
				return;
			}
			const deadline = Date.now() + cycle.requestTimeoutMs;
			const notify = () => {
				if (this.#destroyed || this.#cycle !== cycle) {
					return;
				}
				const remaining = deadline - Date.now();
				if (remaining > 0) {
					cycle.timer = setTimeout(notify, Math.min(remaining, 2_147_483_647));
					return;
				}
				cycle.timer = undefined;
				void Promise.resolve().then(() => {
					if (!this.#destroyed && this.#cycle === cycle) {
						return this.#options.onTimeout({
							cycleId: cycle.id
						});
					}
					return null;
				}).catch(() => {});
			};
			cycle.timer = setTimeout(notify, Math.min(cycle.requestTimeoutMs, 2_147_483_647));
		}
		#clearTimer(cycle) {
			if (cycle.timer !== undefined) {
				clearTimeout(cycle.timer);
			}
		}
	}

	async function reopenInitialPage(editor, entry, shouldReopen) {
		await editor.ready;
		if (shouldReopen()) {
			await editor.open?.(main_core.Type.isString(entry) && entry !== '' ? entry : 'index.html');
		}
	}
	function mount(container, options) {
		validateAiOptions(options.ai);
		main_core.Dom.remove(container.querySelector('[data-visualeditor-error]'));
		let errorMessage = null;
		let observer = null;
		let failedAction = null;
		let initialReadBlocked = false;
		let frame = null;
		const onLoadResult = (error, action) => {
			if (action === 'read') {
				initialReadBlocked = error?.code === 'initial-admission-failed';
			}
			if (main_core.Type.isNull(frame) || !container.contains(frame)) {
				return;
			}
			if (main_core.Type.isNull(error)) {
				if (action !== failedAction) {
					return;
				}
				main_core.Dom.remove(errorMessage);
				errorMessage = null;
				observer?.disconnect();
				failedAction = null;
				return;
			}
			if (main_core.Type.isNull(errorMessage)) {
				errorMessage = container.ownerDocument.createElement('div');
				main_core.Dom.attr(errorMessage, {
					role: 'alert',
					'data-visualeditor-error': ''
				});
				main_core.Dom.prepend(errorMessage, container);
				if (frame) {
					observer = new MutationObserver(() => {
						if (!container.contains(frame) || !container.contains(errorMessage)) {
							main_core.Dom.remove(errorMessage);
							observer?.disconnect();
							errorMessage = null;
							observer = null;
							failedAction = null;
						}
					});
					observer.observe(container, {
						childList: true
					});
				}
			}
			failedAction = action;
			errorMessage.textContent = error.message;
		};
		const adapter = new EditorAdapter(options.adapterId, options.context, undefined, onLoadResult, options.features?.uploadMode, options.ai?.initialAdmission);
		const entry = options.editorOptions?.entry;
		const editor = sdkMount(container, {
			...options.editorOptions,
			adapter
		});
		frame = container.querySelector('iframe.ve-shell');
		if (main_core.Type.isObjectLike(editor) && Object.isExtensible(editor)) {
			const instance = editor;
			const openAdmission = () => {
				const wasPending = adapter.admissionPending;
				adapter.releaseAdmission();
				if (wasPending) {
					void reopenInitialPage(instance, entry, () => initialReadBlocked && frame !== null && container.contains(frame)).catch(() => {});
				}
			};
			const ai = new AiCycle(instance, options.ai, () => adapter.admissionPending, openAdmission, adapter);
			instance.ai = ai;
			const destroy = editor.destroy;
			instance.destroy = (...args) => {
				ai.destroy();
				adapter.destroy();
				observer?.disconnect();
				main_core.Dom.remove(errorMessage);
				errorMessage = null;
				return destroy?.apply(editor, args);
			};
		}
		return editor;
	}

	exports.mount = mount;

})(this.VisualEditor = this.VisualEditor || {}, BX);
//# sourceMappingURL=editor.bundle.js.map
