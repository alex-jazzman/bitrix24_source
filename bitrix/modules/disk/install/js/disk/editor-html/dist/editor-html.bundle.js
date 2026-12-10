/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_loader, ui_a11y, ui_vue3, ui_dialogs_messagebox, pull_client, main_core_events, im_v2_const) {
	'use strict';

	const RecoveryByCode = {
		session_busy: 'retry',
		session_expired: 'openFresh',
		content_version_conflict: 'openFresh',
		'stale-version': 'openFresh',
		access_denied: 'close',
		file_locked: 'retry',
		document_recovery: 'recoverEditing',
		content_too_large: 'retry',
		inline_image_too_large: 'retry',
		format_restricted: 'reloadViewer',
		unsupported_format: 'reloadViewer',
		personal_quota_exceeded: 'close',
		historical_version_not_editable: 'reloadViewer',
		sdk_failure: 'retry',
		ai_save_error: 'retry',
		ai_lock_error: 'retry',
		ai_unavailable: 'retry',
		ai_reopen: 'openFresh'
	};
	const MessageByCode = {
		'stale-version': 'DISK_HTML_EDITOR_ERROR_CONTENT_VERSION_CONFLICT',
		ai_save_error: 'DISK_HTML_EDITOR_AI_SAVE_ERROR',
		ai_lock_error: 'DISK_HTML_EDITOR_AI_LOCK_ERROR',
		ai_unavailable: 'DISK_HTML_EDITOR_AI_UNAVAILABLE',
		ai_reopen: 'DISK_HTML_EDITOR_AI_UNAVAILABLE'
	};
	function mapEditorError(code) {
		const normalizedCode = Object.hasOwn(RecoveryByCode, code) ? code : 'unexpected';
		return {
			action: RecoveryByCode[normalizedCode] ?? 'close',
			messageCode: MessageByCode[normalizedCode] ?? `DISK_HTML_EDITOR_ERROR_${normalizedCode.toUpperCase()}`,
			keepDraft: true,
			preserve: draft => draft
		};
	}

	const SdkLanguages = new Set(['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'th', 'vi', 'zh']);
	function normalizeEditorLanguage(language) {
		const tag = (language ?? 'ru').toLowerCase().split(/[_-]/)[0];
		return SdkLanguages.has(tag) ? tag : 'ru';
	}
	function getSdkRefusalCode(error) {
		if (!main_core.Type.isPlainObject(error) || !main_core.Type.isStringFilled(error.code)) {
			return null;
		}
		if (['mount-failed', 'page-timeout'].includes(error.code)) {
			return 'sdk_failure';
		}
		return mapEditorError(error.code).messageCode === 'DISK_HTML_EDITOR_ERROR_UNEXPECTED' ? null : error.code;
	}

	class SessionLifecycle {
		#source;
		#session;
		#onExpired;
		#finishSession;
		#finishPromise = null;
		#dirty = false;
		#saving = false;
		#expired = false;
		#aiBlocked = false;
		#refusalCode = null;
		constructor(source, session, onExpired = () => {}, finishSession = finishHtmlEditorSession) {
			this.#source = source;
			this.#session = session;
			this.#onExpired = onExpired;
			this.#finishSession = finishSession;
			this.#expired = session.state.status === 'expired';
		}
		get canSave() {
			return !this.#expired && !this.#saving && !this.#aiBlocked;
		}
		get isDirty() {
			return this.#dirty;
		}
		get refusalCode() {
			return this.#refusalCode;
		}
		start() {
			main_core.Event.bind(window, 'beforeunload', this.handleBeforeUnload);
			main_core.Event.bind(window, 'pagehide', this.handlePageHide);
		}
		stop() {
			main_core.Event.unbind(window, 'beforeunload', this.handleBeforeUnload);
			main_core.Event.unbind(window, 'pagehide', this.handlePageHide);
		}
		markDirty(dirty = true) {
			this.#dirty = dirty;
		}
		setAiBlocked(blocked) {
			this.#aiBlocked = blocked;
		}
		markSaving() {
			if (!this.canSave) {
				return false;
			}
			this.#saving = true;
			return true;
		}
		saveSucceeded(state) {
			this.#session.update(state);
			this.#saving = false;
			this.#dirty = false;
			this.#expired = state.status === 'expired';
		}
		saveFailed(code) {
			this.#saving = false;
			this.#dirty = true;
			if (this.#expired && code !== undefined) {
				this.#refusalCode = code;
			}
			if (code === 'session_expired') {
				this.#expire();
			} else if (code === 'file_locked') {
				this.#refusalCode = code;
				this.#expired = true;
				this.#session.update({
					...this.#session.state,
					status: 'expired'
				});
			}
		}
		recoverSession(state) {
			this.#finishPromise = null;
			this.#session.update(state);
			this.#expired = state.status === 'expired';
			this.#refusalCode = null;
		}
		preserveDraft(draft) {
			return draft;
		}
		handleBeforeUnload = event => {
			if (!this.#dirty && !this.#saving) {
				return;
			}
			event.preventDefault();
			if ('returnValue' in event) {
				const unloadEvent = event;
				unloadEvent.returnValue = '';
			}
		};
		handlePageHide = event => {
			if (event.persisted) {
				return;
			}
			void this.finish().catch(() => {});
		};
		finish() {
			const state = this.#session.state;
			this.#finishPromise ??= this.#finishSession({
				fileId: this.#source.fileId,
				sessionHash: state.sessionHash
			});
			return this.#finishPromise;
		}
		#expire() {
			if (this.#expired) {
				return;
			}
			this.#expired = true;
			this.#refusalCode = 'session_expired';
			this.#saving = false;
			this.#session.update({
				...this.#session.state,
				status: 'expired'
			});
			this.#onExpired();
		}
	}
	function finishHtmlEditorSession(data) {
		const body = new URLSearchParams({
			fileId: String(data.fileId),
			sessionHash: data.sessionHash,
			sessid: main_core.Loc.getMessage('bitrix_sessid') ?? ''
		});
		return window.fetch('/bitrix/services/main/ajax.php?action=disk.api.file.finishHtmlEditingSession', {
			method: 'POST',
			credentials: 'same-origin',
			keepalive: true,
			body
		});
	}

	const EditorStateView = ui_vue3.defineComponent({
		name: 'DiskHtmlEditorStateView',
		emits: ['action'],
		props: {
			refusal: {
				type: Object,
				default: null
			}
		},
		setup(props, {
			emit
		}) {
			let dialog = null;
			ui_vue3.watch(() => props.refusal, (refusal, previous) => {
				if (refusal !== null && refusal.messageCode === previous?.messageCode && refusal.action === previous.action && dialog?.getPopupWindow().isShown()) {
					return;
				}
				dialog?.getPopupWindow().destroy();
				dialog = null;
				if (refusal === null) {
					return;
				}
				const actionCode = refusal.action === 'recoverEditing' ? 'RETRY' : refusal.action.toUpperCase();
				dialog = new ui_dialogs_messagebox.MessageBox({
					title: main_core.Text.encode(main_core.Loc.getMessage('DISK_HTML_EDITOR_ERROR_DIALOG_TITLE') ?? ''),
					message: main_core.Text.encode(main_core.Loc.getMessage(refusal.messageCode) ?? ''),
					okCaption: main_core.Loc.getMessage(`DISK_HTML_EDITOR_ACTION_${actionCode}`),
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
					popupOptions: {
						closeByEsc: true
					},
					onOk: () => {
						emit('action', refusal.action);
						return true;
					}
				});
				dialog.getPopupWindow().getPopupContainer().dataset.testid = 'disk-html-editor-refusal';
				dialog.getButtons()[0].getContainer().dataset.testid = 'disk-html-editor-recovery';
				dialog.show();
			}, {
				immediate: true
			});
			ui_vue3.onBeforeUnmount(() => dialog?.getPopupWindow().destroy());
		},
		template: '<div class="disk-html-editor-state-view"><slot></slot></div>'
	});

	class Preview {
		#editor = null;
		#active = false;
		#listeners = new Set();
		attach(editor) {
			this.#editor = editor;
		}
		onMode = ({
			mode
		}) => {
			if (this.#editor === null || !['preview', 'edit'].includes(mode)) {
				return;
			}
			const active = mode === 'preview';
			if (this.#active !== active) {
				this.#active = active;
				this.#listeners.forEach(listener => listener(active));
			}
		};
		enter() {
			void this.#editor?.setMode('preview').catch(() => {});
		}
		exit() {
			void this.#editor?.setMode('edit').catch(() => {});
		}
		isActive() {
			return this.#active;
		}
		subscribeToState(listener) {
			this.#listeners.add(listener);
			return () => this.#listeners.delete(listener);
		}
		dispose() {
			this.#editor = null;
			this.#active = false;
			this.#listeners.clear();
		}
	}

	const Page = ui_vue3.defineComponent({
		name: 'DiskHtmlEditorPage',
		components: {
			EditorStateView
		},
		emits: ['recovery'],
		props: {
			view: {
				type: Object,
				required: true
			}
		},
		template: `
		<div class="disk-html-editor-application" :data-state="view.state">
			<EditorStateView
				:refusal="view.refusal"
				@action="$emit('recovery', $event)"
			>
				<div
					class="disk-html-editor-application__editor"
					v-show="view.state !== 'fatal'"
					data-role="editor"
					:data-ai-blocked="view.aiBlocked || undefined"
					tabindex="-1"
				></div>
			</EditorStateView>
		</div>
	`
	});
	class EditorApplication {
		startupResult;
		#startupStatus = null;
		#resolveStartup = null;
		#startupController = new AbortController();
		#root;
		#source;
		#startup;
		#view = ui_vue3.reactive({
			state: 'loading',
			refusal: null,
			aiBlocked: false
		});
		#app = null;
		#loader = null;
		#cleanup = null;
		#restoreLayout = null;
		#retryStartup = false;
		#starting = false;
		#retryAiLock;
		#retryLockedSession = false;
		#preview = new Preview();
		get presentationAdapter() {
			return this.#preview;
		}
		static mount(root, source, startup, retryAiLock = null) {
			const application = new EditorApplication(root, source, startup, retryAiLock);
			application.#mount();
			return application;
		}
		constructor(root, source, startup, retryAiLock) {
			this.startupResult = new Promise(resolve => {
				this.#resolveStartup = resolve;
			});
			this.#root = root;
			this.#source = source;
			this.#startup = startup;
			this.#retryAiLock = retryAiLock;
		}
		get state() {
			return this.#view.state;
		}
		get isReady() {
			return this.#startupStatus === 'ready' && !this.#startupController.signal.aborted;
		}
		blockAi(code) {
			this.#view.aiBlocked = true;
			this.#syncEditorInert();
			if (code === null) {
				if (this.#view.refusal?.messageCode.startsWith('DISK_HTML_EDITOR_AI_')) {
					this.#view.refusal = null;
				}
				return;
			}
			if (this.#view.state === 'expired' || this.#view.state === 'conflict' || this.#view.refusal?.messageCode === 'DISK_HTML_EDITOR_ERROR_ACCESS_DENIED') {
				return;
			}
			const refusal = mapEditorError(code);
			const previous = this.#view.refusal;
			this.#view.refusal = refusal;
			if (previous?.messageCode !== refusal.messageCode) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(refusal.messageCode) ?? '');
			}
		}
		releaseAi() {
			this.#view.aiBlocked = false;
			this.#syncEditorInert();
			if (this.#view.refusal?.messageCode.startsWith('DISK_HTML_EDITOR_AI_')) {
				this.#view.refusal = null;
			}
		}
		#syncEditorInert() {
			const editor = this.#root.querySelector('[data-role="editor"]');
			if (editor !== null) {
				editor.inert = this.#view.aiBlocked;
			}
		}
		refuse(code) {
			if (code === 'document_recovery' && this.#view.refusal !== null && ['openFresh', 'close', 'reloadViewer'].includes(this.#view.refusal.action)) {
				return;
			}
			if (this.#resolveStartup !== null) {
				this.#settleStartup('failed');
			}
			this.#retryStartup = false;
			if (code === 'file_locked') {
				this.#retryLockedSession = true;
			} else if (code !== 'session_busy') {
				this.#retryLockedSession = false;
			}
			this.#view.refusal = mapEditorError(code);
			if (code === 'session_expired') {
				this.#view.state = 'expired';
			} else if (code === 'content_version_conflict') {
				this.#view.state = 'conflict';
			} else {
				this.#view.state = 'ready';
			}
		}
		#cancelStartup = event => {
			if (event?.persisted) {
				return;
			}
			this.#preview.dispose();
			this.#startupController.abort();
			void this.#cleanup?.();
			this.#cleanup = null;
			if (this.#resolveStartup !== null) {
				this.#settleStartup('cancelled');
			}
		};
		#settleStartup(status) {
			this.#startupStatus = status;
			this.#resolveStartup?.({
				status
			});
			this.#resolveStartup = null;
		}
		unmount() {
			this.#cancelStartup();
			main_core.Event.unbind(window, 'pagehide', this.#cancelStartup);
			this.#restoreLayout?.();
			this.#restoreLayout = null;
			void this.#cleanup?.();
			this.#cleanup = null;
			this.#loader?.destroy();
			this.#loader = null;
			this.#app?.unmount();
			this.#app = null;
		}
		#mountStandaloneLayout() {
			if (window !== window.top || !this.#root.closest('.page__workarea-content')) {
				return;
			}
			const wasFullscreen = main_core.Dom.hasClass(document.body, 'air-fullscreen-mode');
			main_core.Dom.addClass(document.body, 'disk-html-editor-standalone');
			main_core.Dom.addClass(document.body, 'air-fullscreen-mode');
			this.#restoreLayout = () => {
				main_core.Dom.removeClass(document.body, 'disk-html-editor-standalone');
				if (!wasFullscreen) {
					main_core.Dom.removeClass(document.body, 'air-fullscreen-mode');
				}
			};
		}
		#mount() {
			this.#mountStandaloneLayout();
			this.#app = ui_vue3.BitrixVue.createApp(Page, {
				view: this.#view,
				onRecovery: action => this.#recover(action)
			});
			this.#app.mount(this.#root);
			this.#loader = new main_loader.Loader({
				target: this.#root
			});
			this.#loader.show();
			main_core.Event.bind(window, 'pagehide', this.#cancelStartup);
			void this.#start();
		}
		async #start() {
			if (this.#starting || this.#startupController.signal.aborted) {
				return;
			}
			this.#starting = true;
			this.#startupStatus = null;
			try {
				if (!isServerIssuedSource(this.#source)) {
					throw new Error('HTML editor source is invalid.');
				}
				const container = this.#editorContainer();
				const cleanup = await this.#startup(container, this.#source, this.#startupController.signal);
				if (this.#startupController.signal.aborted) {
					this.#disposeLateStartup(cleanup);
					return;
				}
				if (cleanup === false) {
					this.#settleStartup('failed');
					return;
				}
				this.#cleanup = cleanup ?? null;
				if (this.#view.refusal !== null && !this.#view.refusal.messageCode.startsWith('DISK_HTML_EDITOR_AI_')) {
					this.#settleStartup('failed');
					return;
				}
				this.#settleStartup('ready');
				this.#retryStartup = false;
				this.#view.state = 'ready';
				this.#loader?.hide();
				await ui_vue3.nextTick();
				if (!this.#startupController.signal.aborted) {
					container.focus();
				}
			} catch (error) {
				if (this.#startupController.signal.aborted) {
					return;
				}
				this.#settleStartup('failed');
				const refusalCode = extractErrorCode(error);
				if (refusalCode !== null) {
					this.refuse(refusalCode);
					this.#retryStartup = true;
					this.#loader?.hide();
					return;
				}
				const refusal = mapEditorError('sdk_failure');
				this.#retryStartup = true;
				this.#view.refusal = refusal;
				this.#view.state = 'fatal';
				this.#loader?.hide();
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(refusal.messageCode) ?? '');
			} finally {
				this.#starting = false;
			}
		}
		#disposeLateStartup(cleanup) {
			if (main_core.Type.isFunction(cleanup)) {
				void cleanup();
			}
		}
		#recover(action) {
			if (action === 'recoverEditing' || !this.#retryStartup && this.#view.aiBlocked && action === 'retry') {
				void this.#retryLock();
				return;
			}
			if (this.#retryLockedSession && (action === 'openFresh' || action === 'retry')) {
				if (this.#retryStartup) {
					this.#view.refusal = null;
					this.#view.state = 'loading';
					this.#loader?.show();
					void this.#start();
				} else {
					void this.#retryLock();
				}
				return;
			}
			if (action === 'retry') {
				this.#view.refusal = null;
				if (this.#retryStartup) {
					this.#view.state = 'loading';
					this.#loader?.show();
					void this.#start();
				} else {
					this.#view.state = 'ready';
				}
				return;
			}
			if (action === 'openFresh') {
				window.location.reload();
				return;
			}
			window.history.back();
		}
		async #retryLock() {
			const refusal = this.#view.refusal;
			const unlocked = await this.#retryAiLock?.();
			const currentRefusal = this.#view.refusal;
			if (refusal === null || this.#startupController.signal.aborted || currentRefusal?.messageCode !== refusal.messageCode || currentRefusal.action !== refusal.action) {
				return;
			}
			if (unlocked && !this.#view.aiBlocked) {
				this.#retryLockedSession = false;
				this.#view.refusal = null;
			} else {
				this.#view.refusal = {
					...refusal
				};
			}
		}
		#editorContainer() {
			const container = this.#root.querySelector('[data-role="editor"]');
			if (!main_core.Type.isElementNode(container)) {
				throw new TypeError('HTML editor container is not available.');
			}
			return container;
		}
	}
	function isServerIssuedSource(source) {
		return Number.isInteger(source.fileId) && source.fileId > 0 && (source.attachedObjectId === null || Number.isInteger(source.attachedObjectId) && source.attachedObjectId > 0);
	}
	function extractErrorCode(rejection) {
		const errors = main_core.Type.isPlainObject(rejection) ? rejection.errors : null;
		if (!main_core.Type.isArrayFilled(errors)) {
			return null;
		}
		const [error] = errors;
		return main_core.Type.isNil(error.code) || error.code === '' ? 'unexpected' : String(error.code);
	}

	class AiMessage {
		#store;
		#ready;
		#getUserId;
		#connect = null;
		constructor(store = null, getUserId, ready) {
			let core = null;
			this.#store = store;
			this.#getUserId = getUserId ?? (() => core?.getUserId() ?? 0);
			this.#ready = ready ?? (async () => {
				const extension = await main_core.Runtime.loadExtension('im.v2.application.core');
				core = extension.Core;
				const messengerStore = core.getStore();
				if (messengerStore === null) {
					throw new Error('Messenger store is unavailable.');
				}
				return messengerStore;
			});
		}
		connect() {
			return this.#connect?.() ?? Promise.reject(new Error('Messenger subscription is unavailable.'));
		}
		subscribe(listener) {
			const onAction = action => {
				if (!main_core.Type.isPlainObject(action) || !main_core.Type.isPlainObject(action.payload)) {
					return;
				}
				const payload = action.payload;
				if (action.type === 'messages/add') {
					const copilot = main_core.Type.isPlainObject(payload.copilot) ? payload.copilot : null;
					const pageContext = main_core.Type.isPlainObject(copilot?.pageContext) ? copilot.pageContext : null;
					const custom = main_core.Type.isPlainObject(pageContext?.custom) ? pageContext.custom : null;
					const disk = main_core.Type.isPlainObject(custom?.disk) ? custom.disk : null;
					const marker = disk?.file;
					if (payload.sending !== true || payload.authorId !== this.#getUserId() || !isUuid(payload.temporaryId) || !main_core.Type.isNumber(payload.chatId) || !Number.isSafeInteger(payload.chatId) || payload.chatId <= 0 || payload.dialogId !== `chat${payload.chatId}` || !main_core.Type.isPlainObject(marker) || marker.entityType !== 'file' || marker.htmlEditor !== true || !main_core.Type.isStringFilled(marker.objectId) || !Number.isSafeInteger(Number(marker.objectId)) || Number(marker.objectId) <= 0) {
						return;
					}
					listener({
						type: 'outgoing',
						operationId: payload.temporaryId,
						chatId: payload.chatId,
						fileId: Number(marker.objectId)
					});
				} else if (isUuid(payload.id) && main_core.Type.isPlainObject(payload.fields)) {
					if (action.type === 'messages/updateWithId' && main_core.Type.isNumber(payload.fields.id) && Number.isSafeInteger(payload.fields.id) && payload.fields.id > 0) {
						listener({
							type: 'accepted',
							operationId: payload.id,
							messageId: payload.fields.id
						});
					} else if (action.type === 'messages/update' && payload.fields.error === true) {
						listener({
							type: 'unknown',
							operationId: payload.id
						});
					}
				}
			};
			let disposed = false;
			let unsubscribe = null;
			let pending = null;
			this.#connect = async () => {
				if (unsubscribe === null) {
					pending ??= this.#ready().then(store => {
						if (!disposed) {
							unsubscribe = store.subscribeAction(onAction);
						}
					}).finally(() => {
						pending = null;
					});
					await pending;
				}
				if (disposed) {
					throw new Error('Messenger subscription is disposed.');
				}
			};
			if (this.#store !== null) {
				unsubscribe = this.#store.subscribeAction(onAction);
			}
			return () => {
				disposed = true;
				this.#connect = null;
				unsubscribe?.();
				unsubscribe = null;
			};
		}
	}
	function isUuid(value) {
		return main_core.Type.isString(value) && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(value);
	}

	class AiLockService {
		#runAction;
		constructor(runAction = main_core.ajax.runAction.bind(main_core.ajax)) {
			this.#runAction = runAction;
		}
		async read(source, sessionHash, includeHistorySnapshot = false) {
			const response = await this.#runAction('disk.api.file.getHtmlAiLockState', {
				data: {
					fileId: source.fileId,
					attachedObjectId: source.attachedObjectId,
					...(source.uniqueCode ? {
						uniqueCode: source.uniqueCode
					} : {}),
					sessionHash,
					...(includeHistorySnapshot ? {
						includeHistorySnapshot: true
					} : {})
				}
			});
			const value = response.data;
			if (!main_core.Type.isPlainObject(value) || !Object.hasOwn(value, 'aiLock') || !Object.hasOwn(value, 'session')) {
				throw new TypeError('HTML AI lock state is invalid.');
			}
			const lock = value.aiLock;
			const session = value.session;
			if (lock !== null && (!main_core.Type.isPlainObject(lock) || !main_core.Type.isStringFilled(lock.operationId) || !main_core.Type.isStringFilled(lock.expiresAt) || !Number.isFinite(Date.parse(lock.expiresAt))) || session !== null && (!main_core.Type.isPlainObject(session) || !['active', 'expired'].includes(String(session.status)) || !main_core.Type.isStringFilled(session.expiresAt) || !Number.isFinite(Date.parse(session.expiresAt)) || !isVersion(session.globalContentVersion) || !isVersion(session.currentGlobalContentVersion))) {
				throw new TypeError('HTML AI lock state is invalid.');
			}
			const state = {
				aiLock: lock,
				session
			};
			if (includeHistorySnapshot && isHistorySnapshot(value.historySnapshot)) {
				state.historySnapshot = value.historySnapshot;
			}
			return state;
		}
	}
	function isVersion(value) {
		return main_core.Type.isNumber(value) && Number.isSafeInteger(value) && value >= 0;
	}
	function isHistorySnapshot(value) {
		return main_core.Type.isPlainObject(value) && isVersion(value.diskVersionId) && value.diskVersionId > 0 && main_core.Type.isString(value.expectedVersion) && /^[\da-f]{12}$/.test(value.expectedVersion);
	}

	function createHistoryStepId(beforeVersionId, afterVersionId) {
		return `disk-html:${beforeVersionId}:${afterVersionId}`;
	}
	class ExternalHistory {
		#source;
		#runAction;
		constructor(source, runAction = main_core.ajax.runAction.bind(main_core.ajax)) {
			this.#source = {
				...source
			};
			this.#runAction = runAction;
		}
		execute = async ({
			id,
			path,
			direction,
			baseVersion,
			targetVersion
		}) => {
			const match = /^disk-html:([1-9]\d*):([1-9]\d*)$/.exec(id);
			if (path !== 'index.html' || direction !== 'undo' && direction !== 'redo' || match === null) {
				return {
					ok: false,
					code: 'not-found'
				};
			}
			if (!/^[\da-f]{12}$/.test(baseVersion)) {
				return {
					ok: false,
					code: 'write-rejected'
				};
			}
			const beforeVersionId = Number(match[1]);
			const afterVersionId = Number(match[2]);
			if (!Number.isSafeInteger(beforeVersionId) || !Number.isSafeInteger(afterVersionId) || id !== createHistoryStepId(beforeVersionId, afterVersionId)) {
				return {
					ok: false,
					code: 'not-found'
				};
			}
			const versionId = direction === 'undo' ? beforeVersionId : afterVersionId;
			const {
				fileId,
				uniqueCode
			} = this.#source;
			try {
				const response = uniqueCode ? await this.#runAction('disk.api.unifiedlinkactions.restoreFromVersion', {
					data: {
						uniqueCode,
						versionId,
						expectedBaseVersion: baseVersion
					}
				}) : await this.#runAction('disk.api.file.restoreFromVersion', {
					data: {
						fileId,
						versionId,
						expectedBaseVersion: baseVersion
					}
				});
				return main_core.Type.isPlainObject(response) && response.status === 'success' && main_core.Type.isPlainObject(response.data) ? {
					ok: true,
					version: targetVersion
				} : {
					ok: false,
					code: 'adapter-error'
				};
			} catch (error) {
				if (main_core.Type.isPlainObject(error) && error.status === 'error' && main_core.Type.isArrayFilled(error.errors) && !error.errors.some(item => main_core.Type.isPlainObject(item) && item.code === 'NETWORK_ERROR')) {
					return {
						ok: false,
						code: 'write-rejected'
					};
				}
				return {
					ok: false,
					code: 'adapter-error'
				};
			}
		};
	}

	class AiLockPull {
		#fileId;
		#onHint;
		#pull;
		#unsubscribers = [];
		#started = false;
		constructor(fileId, onHint, pull = main_core.Reflection.getClass('BX.PULL')) {
			this.#fileId = fileId;
			this.#onHint = onHint;
			this.#pull = pull;
		}
		start() {
			if (this.#started || this.#pull === null) {
				return;
			}
			this.#started = true;
			this.#pull.extendWatch(this.#tag(), true);
			for (const command of ['htmlAiLockSet', 'htmlAiLockRemoved']) {
				this.#unsubscribers.push(this.#pull.subscribe({
					type: 'server',
					moduleId: 'disk',
					command,
					callback: params => {
						if (this.#started && main_core.Type.isPlainObject(params) && params.fileId === this.#fileId && main_core.Type.isStringFilled(params.operationId)) {
							this.#onHint({
								command,
								operationId: params.operationId
							});
						}
					}
				}));
			}
			this.#unsubscribers.push(this.#pull.subscribe({
				type: 'server',
				moduleId: 'disk',
				command: 'contentUpdated',
				callback: params => {
					if (this.#started && main_core.Type.isPlainObject(params) && main_core.Type.isPlainObject(params.object) && params.object.id === this.#fileId) {
						this.#onHint({
							command: 'contentUpdated'
						});
					}
				}
			}), this.#pull.subscribe({
				type: 'server',
				moduleId: 'im',
				command: 'copilotGenerationState',
				callback: params => {
					if (this.#started && main_core.Type.isPlainObject(params) && main_core.Type.isInteger(params.chatId) && params.chatId > 0 && ['completed', 'stopped', 'error'].includes(String(params.status))) {
						this.#onHint({
							command: 'copilotGenerationState',
							chatId: params.chatId,
							messageId: main_core.Type.isInteger(params.messageId) && params.messageId > 0 ? params.messageId : null
						});
					}
				}
			}));
		}
		dispose() {
			if (!this.#started) {
				return;
			}
			this.#started = false;
			this.#unsubscribers.forEach(unsubscribe => unsubscribe());
			this.#unsubscribers = [];
			this.#pull?.clearWatch(this.#tag());
		}
		#tag() {
			return `object_${this.#fileId}`;
		}
	}

	class AiLock {
		#source;
		#controls;
		#read;
		#subscribe;
		#subscribeMessages;
		#pull = null;
		#unsubscribeMessages = null;
		#operation = null;
		#pending = null;
		#deadlineTimer = null;
		#recheck = false;
		#disposed = false;
		#recoveryLockId = null;
		#manualRecovery = null;
		constructor(source, controls, read = (file, hash, includeSnapshot) => new AiLockService().read(file, hash, includeSnapshot), subscribe = (fileId, onHint) => new AiLockPull(fileId, onHint), subscribeMessages = listener => new AiMessage().subscribe(listener)) {
			this.#source = {
				...source
			};
			this.#controls = controls;
			this.#read = read;
			this.#subscribe = subscribe;
			this.#subscribeMessages = subscribeMessages;
		}
		get operation() {
			return this.#operation === null ? null : {
				...this.#operation
			};
		}
		async start(initialState) {
			if (this.#controls.hasFileChat !== false) {
				this.#unsubscribeMessages = this.#subscribeMessages(this.#onMessage);
			}
			const editor = this.#controls.getEditor();
			if (initialState.aiLock !== null && editor?.ai.activeCycleId) {
				this.#capture(editor, initialState.aiLock.operationId, null, true, true);
			}
			this.#pull = this.#subscribe(this.#source.fileId, this.#onHint);
			this.#pull.start();
			if (initialState.session?.status !== 'active') {
				this.#controls.expire();
			} else if (this.#operation !== null) {
				await this.check();
			} else if (initialState.aiLock === null && editor?.ai.activeCycleId === null) {
				await this.#controls.release(() => !this.#disposed);
			}
		}
		#capture(editor, operationId, chatId, accepted, resumed = false) {
			this.#clearDeadline();
			const cycleId = editor.ai.activeCycleId;
			this.#operation = {
				cycleId,
				operationId,
				fileId: this.#source.fileId,
				sessionHash: this.#controls.getSessionHash(),
				chatId,
				editor,
				accepted,
				resumed,
				messageId: null,
				terminal: false,
				timedOut: false,
				beforeSnapshot: resumed ? null : this.#controls.takePreparedSnapshot?.(cycleId) ?? null
			};
		}
		#onMessage = event => {
			if (this.#disposed) {
				return;
			}
			if (event.type === 'unavailable') {
				this.#controls.block('ai_unavailable');
				return;
			}
			if (event.type === 'outgoing') {
				const editor = this.#controls.getEditor();
				if (this.#operation === null && editor?.ai.activeCycleId && event.fileId === this.#source.fileId && this.#controls.isFileChat(event.chatId)) {
					this.#capture(editor, event.operationId, event.chatId, false);
					this.#controls.block(null);
				}
			} else {
				const operation = this.#operation;
				if (operation !== null && event.operationId === operation.operationId && this.#isCurrent(operation) && event.type === 'accepted') {
					operation.accepted = true;
					operation.messageId = event.messageId;
				}
			}
		};
		#onHint = hint => {
			const operation = this.#operation;
			if (operation === null) {
				if (hint.command === 'htmlAiLockSet') {
					void this.check();
				}
				return;
			}
			if (hint.command === 'htmlAiLockSet' && hint.operationId !== operation.operationId && this.#isCurrent(operation, true)) {
				this.#clearDeadline();
				this.#operation = null;
				this.#controls.block('ai_reopen');
				return;
			}
			if (!this.#isCurrent(operation)) {
				return;
			}
			if ('chatId' in hint && hint.chatId !== operation.chatId) {
				return;
			}
			if (hint.command === 'htmlAiLockRemoved' && hint.operationId === operation.operationId) {
				this.#recheck ||= !operation.terminal && this.#pending !== null;
				operation.terminal = true;
			}
			if (hint.command === 'copilotGenerationState' && hint.chatId === operation.chatId && operation.messageId !== null && hint.messageId === operation.messageId) {
				this.#recheck ||= !operation.terminal && this.#pending !== null;
				operation.terminal = true;
			}
			void this.check();
		};
		onTimeout(cycleId) {
			const operation = this.#operation;
			if (operation === null || operation.cycleId !== cycleId || !this.#isCurrent(operation)) {
				return Promise.resolve(false);
			}
			this.#recheck ||= !operation.timedOut && this.#pending !== null;
			operation.timedOut = true;
			return this.check();
		}
		check() {
			if (this.#pending !== null) {
				return this.#pending;
			}
			const operation = this.#operation;
			if (this.#disposed || operation !== null && !this.#isCurrent(operation)) {
				return Promise.resolve(false);
			}
			const recovery = operation === null ? this.#recoverUnbound() : this.#recoverPending(operation);
			this.#pending = recovery.finally(() => {
				this.#pending = null;
			});
			return this.#pending;
		}
		recoverEditing() {
			if (this.#manualRecovery !== null) {
				return this.#manualRecovery;
			}
			this.#manualRecovery = this.#recoverAfterPending().finally(() => {
				this.#manualRecovery = null;
			});
			return this.#manualRecovery;
		}
		async #recoverAfterPending() {
			await this.#pending;
			if (this.#operation !== null) {
				return this.check();
			}
			this.#pending = this.#recoverDocument().finally(() => {
				this.#pending = null;
			});
			return this.#pending;
		}
		#canRecoverDocument(editor, sessionHash) {
			return !this.#disposed && this.#operation === null && editor === this.#controls.getEditor() && sessionHash === this.#controls.getSessionHash() && editor.ai.activeCycleId === null;
		}
		async #recoverDocument() {
			const editor = this.#controls.getEditor();
			const sessionHash = this.#controls.getSessionHash();
			if (editor === null || !this.#canRecoverDocument(editor, sessionHash)) {
				return false;
			}
			try {
				const state = await this.#read(this.#source, sessionHash);
				if (!this.#canRecoverDocument(editor, sessionHash)) {
					return false;
				}
				if (state.session?.status !== 'active' || Date.parse(state.session.expiresAt) <= Date.now()) {
					this.#controls.expire();
					return false;
				}
				if (state.aiLock !== null) {
					this.#controls.block('ai_reopen');
					return false;
				}
				const sdkState = await editor.getState?.();
				if (!this.#canRecoverDocument(editor, sessionHash) || !main_core.Type.isPlainObject(sdkState) || !main_core.Type.isPlainObject(sdkState.editing) || !main_core.Type.isArray(sdkState.editing.locks) || sdkState.editing.locks.some(lock => !main_core.Type.isPlainObject(lock) || lock.lockId !== this.#recoveryLockId)) {
					return false;
				}
				if (main_core.Type.isPlainObject(sdkState.save) && main_core.Type.isString(sdkState.save.code) && ['session_expired', 'access_denied', 'content_version_conflict', 'stale-version'].includes(sdkState.save.code)) {
					return false;
				}
				if (this.#recoveryLockId === null) {
					if (sdkState.editing.stopped === true) {
						return false;
					}
					const locked = await editor.lockEditing({
						mode: 'drain'
					});
					if (!locked.ok || !locked.lockId) {
						return false;
					}
					this.#recoveryLockId = locked.lockId;
				}
				if (!this.#canRecoverDocument(editor, sessionHash)) {
					return false;
				}
				const unlocked = await editor.unlockEditing(this.#recoveryLockId, {
					cancel: true
				});
				if (!this.#canRecoverDocument(editor, sessionHash) || !unlocked.ok) {
					return false;
				}
				this.#recoveryLockId = null;
				if ('stopped' in unlocked && unlocked.stopped === true) {
					return false;
				}
				await this.#controls.release(() => this.#canRecoverDocument(editor, sessionHash));
				return this.#canRecoverDocument(editor, sessionHash);
			} catch {
				return false;
			}
		}
		async #recoverPending(operation) {
			do {
				this.#recheck = false;
				if (await this.#recover(operation)) {
					return true;
				}
			} while (this.#recheck && this.#isCurrent(operation));
			return false;
		}
		async #recoverUnbound() {
			const editor = this.#controls.getEditor();
			const sessionHash = this.#controls.getSessionHash();
			if (editor === null) {
				return false;
			}
			try {
				const state = await this.#read(this.#source, sessionHash);
				if (!this.#disposed && this.#operation === null && editor === this.#controls.getEditor() && sessionHash === this.#controls.getSessionHash() && state.aiLock !== null) {
					this.#controls.block('ai_reopen');
				}
			} catch {
				if (!this.#disposed && this.#operation === null && editor === this.#controls.getEditor()) {
					this.#controls.block('ai_unavailable');
				}
			}
			return false;
		}
		async #recover(operation) {
			try {
				if (this.#controls.isDirty()) {
					this.#controls.block('ai_lock_error');
					return false;
				}
				const includeSnapshot = this.#wantsHistorySnapshot(operation);
				const state = await this.#getFinishState(operation, includeSnapshot);
				if (state === null || !this.#isCurrent(operation) || !includeSnapshot && this.#wantsHistorySnapshot(operation)) {
					return false;
				}
				if (this.#controls.isDirty()) {
					this.#controls.block('ai_lock_error');
					return false;
				}
				if (operation.historyStep === undefined) {
					const before = operation.beforeSnapshot;
					const after = includeSnapshot ? state.historySnapshot : undefined;
					this.#operation.historyStep = before && after && before.diskVersionId !== after.diskVersionId && before.expectedVersion !== after.expectedVersion ? {
						id: createHistoryStepId(before.diskVersionId, after.diskVersionId),
						expectedVersion: after.expectedVersion
					} : null;
				}
				const result = await this.#finish(operation);
				const {
					cycleId
				} = operation;
				if (!this.#isCurrent(operation, result.ok) || !result.ok || result.cycleId !== cycleId) {
					if (this.#isCurrent(operation)) {
						if (!result.ok && result.code === 'session_expired') {
							this.#controls.expire();
						} else {
							this.#controls.block('ai_lock_error');
						}
					}
					return false;
				}
				await this.#controls.release(() => this.#isCurrent(operation, true));
				if (!this.#isCurrent(operation, true)) {
					return false;
				}
				this.#clearDeadline();
				this.#operation = null;
				return true;
			} catch (error) {
				if (this.#isCurrent(operation)) {
					if (isExpiredError(error)) {
						this.#controls.expire();
					} else {
						this.#controls.block('ai_lock_error');
					}
				}
				return false;
			}
		}
		async #finish(operation) {
			const {
				cycleId,
				editor,
				historyStep
			} = operation;
			if (!historyStep) {
				return editor.ai.finish(cycleId);
			}
			const result = await editor.ai.finish(cycleId, {
				historyStep
			});
			if (!result.ok && result.code === 'stale-version' && this.#isCurrent(operation) && !this.#controls.isDirty()) {
				this.#operation.historyStep = null;
				return editor.ai.finish(cycleId);
			}
			return result;
		}
		#wantsHistorySnapshot(operation) {
			return operation.terminal && operation.beforeSnapshot !== null && operation.historyStep === undefined;
		}
		async #getFinishState(operation, includeSnapshot) {
			const state = includeSnapshot ? await this.#read(this.#source, operation.sessionHash, true) : await this.#read(this.#source, operation.sessionHash);
			if (!this.#isCurrent(operation)) {
				return null;
			}
			if (state.session?.status !== 'active') {
				this.#clearDeadline();
				this.#controls.expire();
				return null;
			}
			if (state.aiLock !== null) {
				if (operation.terminal || operation.timedOut) {
					this.#scheduleDeadline(operation, state.aiLock.expiresAt);
				}
				return null;
			}
			this.#clearDeadline();
			return operation.terminal || operation.timedOut || operation.resumed ? state : null;
		}
		#scheduleDeadline(operation, expiresAt) {
			this.#clearDeadline();
			const delay = Math.max(1000, Date.parse(expiresAt) - Date.now());
			this.#deadlineTimer = setTimeout(() => {
				this.#deadlineTimer = null;
				if (this.#isCurrent(operation)) {
					this.#recheck ||= this.#pending !== null;
					void this.check();
				}
			}, delay);
		}
		#clearDeadline() {
			if (this.#deadlineTimer !== null) {
				clearTimeout(this.#deadlineTimer);
				this.#deadlineTimer = null;
			}
		}
		#isCurrent(operation, completed = false) {
			const activeCycleId = operation.editor.ai.activeCycleId;
			return !this.#disposed && this.#operation === operation && operation.fileId === this.#source.fileId && operation.sessionHash === this.#controls.getSessionHash() && operation.editor === this.#controls.getEditor() && (activeCycleId === operation.cycleId || completed && activeCycleId === null);
		}
		dispose() {
			this.#disposed = true;
			this.#clearDeadline();
			this.#pull?.dispose();
			this.#pull = null;
			this.#unsubscribeMessages?.();
			this.#unsubscribeMessages = null;
		}
	}
	function isExpiredError(error) {
		return main_core.Type.isPlainObject(error) && main_core.Type.isArray(error.errors) && error.errors.some(item => main_core.Type.isPlainObject(item) && item.code === 'session_expired');
	}

	class EditorSession {
		#state;
		#contentBase64;
		constructor(state, contentBase64) {
			this.#state = {
				...state
			};
			this.#contentBase64 = contentBase64;
		}
		get state() {
			return {
				...this.#state
			};
		}
		get contentBase64() {
			return this.#contentBase64;
		}
		update(state, contentBase64) {
			this.#state = {
				...state
			};
			if (contentBase64 !== undefined) {
				this.#contentBase64 = contentBase64;
			}
		}
	}

	const PARAMETER = 'diskHtmlChatIntent';
	const STORAGE_PREFIX = 'disk.html-chat-intent.';
	const TTL = 60000;
	function createHtmlChatIntent(editUrl, fileId) {
		const url = new URL(editUrl, window.location.href);
		if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin || !Number.isSafeInteger(fileId) || fileId <= 0) {
			throw new TypeError('Invalid HTML chat transition.');
		}
		const storage = window.sessionStorage;
		removeExpired(storage);
		const nonce = [...window.crypto.getRandomValues(new Uint8Array(16))].map(value => value.toString(16).padStart(2, '0')).join('');
		const key = STORAGE_PREFIX + nonce;
		const record = {
			version: 1,
			fileId,
			nonce,
			createdAt: Date.now()
		};
		storage.setItem(key, JSON.stringify(record));
		const fragment = withoutMarker(url.hash);
		url.hash = `${fragment}${fragment ? '&' : ''}${PARAMETER}=${nonce}`;
		return {
			url: url.href,
			cancel() {
				try {
					storage.removeItem(key);
				} catch {
				}
			}
		};
	}
	function consumeHtmlChatIntent(fileId) {
		try {
			const url = new URL(window.location.href);
			const fragment = new URLSearchParams(url.hash.slice(1));
			const nonce = fragment.get(PARAMETER);
			if (nonce === null) {
				removeExpired(window.sessionStorage);
				return false;
			}
			url.hash = withoutMarker(url.hash);
			window.history.replaceState(window.history.state, '', url.href);
			const storage = window.sessionStorage;
			const key = STORAGE_PREFIX + nonce;
			const value = storage.getItem(key);
			storage.removeItem(key);
			removeExpired(storage);
			const record = readRecord(value);
			return record !== null && record.version === 1 && record.nonce === nonce && record.fileId === fileId && Number.isSafeInteger(fileId) && fileId > 0 && isCurrent(record);
		} catch {
			return false;
		}
	}
	function isCurrent(record) {
		const age = Date.now() - record.createdAt;
		return Number.isFinite(record.createdAt) && age >= 0 && age < TTL;
	}
	function readRecord(value) {
		try {
			const record = JSON.parse(value ?? 'null');
			return main_core.Type.isPlainObject(record) ? record : null;
		} catch {
			return null;
		}
	}
	function removeExpired(storage) {
		for (let index = storage.length - 1; index >= 0; index--) {
			const key = storage.key(index);
			if (key?.startsWith(STORAGE_PREFIX)) {
				const record = readRecord(storage.getItem(key));
				if (record === null || !isCurrent(record)) {
					storage.removeItem(key);
				}
			}
		}
	}
	function withoutMarker(hash) {
		return hash.slice(1).split('&').filter(part => {
			return !new URLSearchParams(part).has(PARAMETER);
		}).join('&');
	}

	function mountFileChatHeaderButton(header, run) {
		const agentName = main_core.Extension.getSettings('aiassistant.marta').get('agentName') || 'BitrixGPT';
		const button = main_core.Tag.render`
		<button
			type="button"
			class="aiassistant-marta --bitrixgpt"
			data-role="header-marta-clone"
			title="${agentName}"
		>
			<div class="aiassistant-marta__avatar-wrapper --bitrixgpt">
				<div class="aiassistant-marta__avatar"></div>
			</div>
		</button>
	`;
		button.addEventListener('click', () => {
			void run().catch(() => {});
		});
		const slot = main_core.Tag.render`<div class="air-header__marta-slot --ready">${button}</div>`;
		header.append(slot);
		document.body.classList.add('disk-html-file-chat-header');
	}

	function createChatState(fileId) {
		let coordinator = null;
		let unsubscribe = null;
		const listeners = new Set();
		const isExpanded = () => coordinator?.isFileChatShown?.(fileId) ?? false;
		const notifyState = () => listeners.forEach(listener => listener(isExpanded()));
		return {
			connect(value) {
				if (coordinator !== value) {
					unsubscribe?.();
					coordinator = value;
					unsubscribe = value.subscribeToState?.(notifyState) ?? null;
				}
				notifyState();
			},
			isExpanded,
			subscribe(listener) {
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
			cleanup() {
				unsubscribe?.();
				listeners.clear();
			}
		};
	}
	function bindExistingChatRestore(options, isDisposed, connect) {
		if (options.mode !== 'editor' || !Number.isSafeInteger(options.existingChatId) || (options.existingChatId ?? 0) <= 0) {
			return {
				dispose() {},
				ready: async () => null
			};
		}
		let unsubscribe = null;
		let editorReady = false;
		void options.startupResult?.then(result => {
			editorReady = result.status === 'ready';
		}).catch(() => {});
		let connection = null;
		const connectExisting = preload => {
			connection ??= (async () => {
				try {
					const extension = await main_core.Runtime.loadExtension('disk.aiassistant');
					const coordinator = extension.fileChatCoordinator;
					if (isDisposed() || !(await coordinator.prepare?.({
						preload
					})) || isDisposed()) {
						return null;
					}
					coordinator.registerExistingFileChat?.(options.fileId, options.existingChatId ?? 0);
					connect(coordinator);
					const restoreContext = () => {
						if (!isDisposed()) {
							coordinator.resolveFileChatForSend?.(options.fileId, 'html_editor', options.sourceContext);
						}
					};
					unsubscribe = coordinator.subscribeToState?.(restoreContext) ?? null;
					restoreContext();
					return coordinator;
				} catch {
					return null;
				}
			})().then(value => {
				if (value === null) {
					connection = null;
				}
				return value;
			});
			return connection;
		};
		void connectExisting(false);
		const beforeSend = async event => {
			if (event.getData().dialogId !== `chat${options.existingChatId}` || isDisposed()) {
				return undefined;
			}
			const wasReady = options.isEditorReady?.() ?? editorReady;
			const coordinator = await connectExisting(true);
			const dialogId = isDisposed() ? null : coordinator?.resolveFileChatForSend?.(options.fileId, 'html_editor', options.sourceContext);
			const {
				BeforeSendMessageAction
			} = await main_core.Runtime.loadExtension('im.v2.component.textarea');
			return wasReady && dialogId === `chat${options.existingChatId}` && !isDisposed() ? BeforeSendMessageAction.proceed : BeforeSendMessageAction.cancelKeepText;
		};
		main_core_events.EventEmitter.subscribe(im_v2_const.EventType.textarea.onBeforeSendMessage, beforeSend);
		return {
			dispose() {
				unsubscribe?.();
				main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.textarea.onBeforeSendMessage, beforeSend);
			},
			ready: async () => (await connectExisting(false)) ?? connectExisting(true)
		};
	}
	function fileChatOptions(options) {
		return {
			entryPoint: 'disk.file-chat',
			fileId: options.fileId,
			surface: 'html_editor',
			...(options.sourceContext ? {
				sourceContext: options.sourceContext
			} : {})
		};
	}
	async function openFileChat(options, automatic, isDisposed, connect) {
		const startup = await options.startupResult;
		const isReady = automatic || !options.isEditorReady ? startup?.status === 'ready' : options.isEditorReady();
		if (isDisposed() || !isReady) {
			return;
		}
		let extension = null;
		try {
			extension = await main_core.Runtime.loadExtension('disk.aiassistant');
		} catch {
			await notify('DISK_HTML_EDITOR_CHAT_OPEN_ERROR', () => !isDisposed());
			return;
		}
		if (isDisposed()) {
			return;
		}
		connect(extension.fileChatCoordinator);
		await extension.fileChatCoordinator[automatic ? 'open' : 'toggle'](fileChatOptions(options));
	}
	async function openConfirmedFileChat(options, isDisposed, connect) {
		const startup = options.isEditorReady?.() ? {
			status: 'ready'
		} : await options.startupResult;
		if (isDisposed() || startup?.status !== 'ready') {
			throw new Error('HTML editor is unavailable.');
		}
		const extension = await main_core.Runtime.loadExtension('disk.aiassistant');
		if (isDisposed()) {
			throw new Error('HTML editor is unavailable.');
		}
		const coordinator = extension.fileChatCoordinator;
		connect(coordinator);
		await coordinator.open(fileChatOptions(options));
		const dialogId = coordinator.getConfirmedDialogId?.(options.fileId);
		const chatId = Number(dialogId?.match(/^chat([1-9]\d*)$/)?.[1]);
		if (isDisposed() || !Number.isSafeInteger(chatId) || chatId <= 0) {
			throw new Error('File chat was not confirmed.');
		}
		return chatId;
	}
	function createHtmlFileChatEntry(options) {
		let disposed = false;
		let transferred = false;
		let pending = null;
		let transition = null;
		let coordinator = null;
		const chatState = createChatState(options.fileId);
		const connect = value => {
			coordinator = value;
			chatState.connect(value);
		};
		const openChat = automatic => openFileChat(options, automatic, () => disposed, connect);
		const getChatIdForOpen = () => openConfirmedFileChat(options, () => disposed, connect);
		const prepareSend = async () => {
			await unbindExistingChat.ready();
			if (disposed) {
				return false;
			}
			const dialogId = coordinator?.resolveFileChatForSend?.(options.fileId, 'html_editor', options.sourceContext);
			return Boolean(dialogId);
		};
		const unbindExistingChat = bindExistingChatRestore(options, () => disposed, connect);
		function isFileChat(chatId) {
			return coordinator?.getConfirmedDialogId?.(options.fileId) === `chat${chatId}`;
		}
		async function navigate() {
			try {
				transition = createHtmlChatIntent(options.editUrl ?? '', options.fileId);
				const outcome = await options.startEdit?.(transition.url, () => !disposed);
				if (outcome === 'opened') {
					transferred = true;
					return;
				}
				throw new Error('HTML editor transition refused.');
			} catch {
				transition?.cancel();
				transition = null;
				await notify('DISK_HTML_EDITOR_CHAT_TRANSITION_ERROR', () => !disposed);
			}
		}
		function run() {
			if (disposed || transferred || !Number.isSafeInteger(options.fileId) || options.fileId <= 0) {
				return Promise.resolve();
			}
			pending ??= (options.mode === 'viewer' ? navigate() : openChat(false)).finally(() => {
				pending = null;
			});
			return pending;
		}
		function dispose() {
			if (disposed) {
				return;
			}
			disposed = true;
			unbindExistingChat.dispose();
			unbindPageLifecycle();
			if (!transferred) {
				transition?.cancel();
			}
			coordinator?.cancelPendingOpen();
			chatState.cleanup();
		}
		const unbindPageLifecycle = bindPageLifecycle(dispose, () => {
			transferred = false;
		});
		if (options.mode === 'editor' && Number.isSafeInteger(options.fileId) && options.fileId > 0) {
			pending = openChat(true).catch(() => {}).finally(() => {
				pending = null;
			});
		}
		const isActive = () => Boolean(coordinator?.getConfirmedDialogId?.(options.fileId));
		return createEntryAdapter(options.mode, run, dispose, chatState, getChatIdForOpen, isFileChat, prepareSend, isActive);
	}
	function createEntryAdapter(mode, run, dispose, chatState, getChatIdForOpen, isFileChat, prepareForSend, isFileChatActive) {
		return mode === 'viewer' ? {
			run,
			dispose
		} : {
			run,
			dispose,
			isExpanded: chatState.isExpanded,
			subscribeToState: chatState.subscribe,
			getChatIdForOpen,
			isFileChat,
			prepareForSend,
			isFileChatActive
		};
	}
	async function notify(message, isAlive) {
		if (!isAlive()) {
			return;
		}
		try {
			const {
				Center
			} = await main_core.Runtime.loadExtension('ui.notification');
			if (isAlive()) {
				Center.notify({
					content: main_core.Loc.getMessage(message) ?? ''
				});
			}
		} catch {
		}
	}
	function bindPageLifecycle(dispose, restore) {
		const onPageHide = event => {
			if (!event.persisted) {
				dispose();
			}
		};
		const onPageShow = event => {
			if (event.persisted) {
				restore();
			}
		};
		main_core.Event.bind(window, 'pagehide', onPageHide);
		main_core.Event.bind(window, 'pageshow', onPageShow);
		return () => {
			main_core.Event.unbind(window, 'pagehide', onPageHide);
			main_core.Event.unbind(window, 'pageshow', onPageShow);
		};
	}

	function createAiLock(source, session, lifecycle, application, registerPreparation, options, isDisposed, getEditor, getIntegration) {
		const messenger = new AiMessage();
		let preparation = null;
		const lock = new AiLock(source, {
			getSessionHash: () => session.state.sessionHash,
			hasFileChat: options.hasFileChat === true,
			getEditor,
			block: code => {
				lifecycle.setAiBlocked(true);
				application.blockAi(code);
			},
			release: isCurrent => {
				if (isCurrent() && !isDisposed() && session.state.status === 'active') {
					lifecycle.setAiBlocked(false);
					application.releaseAi();
				}
			},
			isDirty: () => lifecycle.isDirty,
			expire: () => lifecycle.saveFailed('session_expired'),
			takePreparedSnapshot: cycleId => preparation?.takeSnapshot(cycleId) ?? null,
			isFileChat: chatId => options.getFileChatEntry?.()?.isFileChat?.(chatId) ?? false
		}, undefined, undefined, listener => messenger.subscribe(listener));
		const editor = getEditor();
		if (editor !== null) {
			preparation = attachAiPreparation(editor, messenger, () => isDisposed() || session.state.status !== 'active' || !application.isReady, async () => (await options.getFileChatEntry?.()?.prepareForSend?.()) === true, blocked => {
				if (!isDisposed() && session.state.status === 'active') {
					lifecycle.setAiBlocked(blocked);
					if (blocked) {
						application.blockAi('ai_lock_error');
					} else {
						application.releaseAi();
					}
				}
			}, getIntegration, () => lock.operation !== null);
			registerPreparation(preparation);
		}
		return lock;
	}
	function getPreparedSnapshot(preparation, cycleId) {
		if (!preparation?.ok || preparation.cycleId !== cycleId || preparation.document?.path !== 'index.html' || !main_core.Type.isPlainObject(preparation.meta)) {
			return null;
		}
		const snapshot = {
			diskVersionId: preparation.meta.diskVersionId,
			expectedVersion: preparation.document.version
		};
		return isHistorySnapshot(snapshot) ? snapshot : null;
	}
	function attachAiPreparation(editor, messenger, isDisposed, prepareForSend, setBlocked, getIntegration, isBound) {
		let failedPreparation = null;
		const cancelPreparation = async () => {
			const preparation = failedPreparation;
			const cycleId = preparation?.cycleId ?? null;
			if (cycleId === null) {
				return null;
			}
			if (editor.ai.activeCycleId !== cycleId || isBound()) {
				failedPreparation = null;
				return null;
			}
			if (isDisposed()) {
				return false;
			}
			try {
				const result = preparation.ok ? await editor.ai.cancel(cycleId, {
					finished: true
				}) : await editor.ai.cancel(cycleId);
				if (result.ok && !isDisposed() && editor.ai.activeCycleId === null) {
					failedPreparation = null;
					setBlocked(false);
					return true;
				}
			} catch {
			}
			if (!isDisposed()) {
				setBlocked(true);
			}
			return false;
		};
		const preparedEditor = {
			ai: {
				prepare: async () => {
					const integration = getIntegration();
					if (integration === null || !(await prepareForSend())) {
						return {
							ok: false,
							code: 'ai_reopen',
							message: ''
						};
					}
					const state = await editor.getState?.();
					if (state?.save && ['failed', 'paused'].includes(state.save.status)) {
						return {
							ok: false,
							code: state.save.code ?? 'editing-not-ready',
							message: ''
						};
					}
					await messenger.connect();
					if (isDisposed() || getIntegration() !== integration) {
						throw new Error('HTML editor is unavailable.');
					}
					const previousCycleId = editor.ai.activeCycleId;
					failedPreparation = failedPreparation?.cycleId === previousCycleId ? failedPreparation : null;
					const prepared = await editor.ai.prepare();
					if (!isDisposed() && previousCycleId === null && prepared.cycleId && !isBound() && editor.ai.activeCycleId === prepared.cycleId && (prepared.ok || prepared.code !== 'cycle-active')) {
						failedPreparation = prepared;
						if (!prepared.ok || getIntegration() !== integration) {
							await cancelPreparation();
						}
					}
					return getIntegration() === integration ? prepared : {
						ok: false,
						code: 'chat_changed',
						message: ''
					};
				},
				get activeCycleId() {
					return editor.ai.activeCycleId;
				}
			}
		};
		return {
			editor: preparedEditor,
			retry: cancelPreparation,
			takeSnapshot: cycleId => {
				const preparation = failedPreparation;
				failedPreparation = null;
				return isDisposed() ? null : getPreparedSnapshot(preparation, cycleId);
			},
			clear: () => {
				failedPreparation = null;
			}
		};
	}
	function bindFileChat(preparation, Integration, options, isDisposed, getIntegration, setIntegration) {
		const entry = options.getFileChatEntry?.();
		const update = () => {
			if (isDisposed()) {
				return;
			}
			if (entry?.isFileChatActive?.() === true) {
				if (getIntegration() === null) {
					const integration = new Integration({
						getChatIdForOpen: () => getFileChatId(options)
					});
					setIntegration(integration);
					integration.setEditor(preparation.editor);
				}
			} else {
				const previous = getIntegration();
				setIntegration(null);
				void previous?.destroy();
				if (previous !== null) {
					void preparation.retry();
				}
			}
		};
		const unsubscribe = entry?.subscribeToState?.(update);
		update();
		return () => {
			unsubscribe?.();
			preparation.clear();
			void getIntegration()?.destroy();
			setIntegration(null);
		};
	}
	function fileChatRequest(options, getIntegration) {
		return options.hasFileChat === true ? async payload => {
			await getFileChatId(options);
			await getIntegration()?.onRequest(payload);
		} : undefined;
	}
	class HtmlEditorApplication {
		static mount(root, source, options = {}) {
			let activeAiLock = null;
			let retryPreparation = null;
			const application = EditorApplication.mount(root, source, async (container, _source, signal) => {
				const response = await acquireInitialSession(source, options);
				if (response === null) {
					return false;
				}
				const acquired = normalizeAcquire(response.data);
				const session = new EditorSession(acquired.state, '');
				const lifecycle = new SessionLifecycle(source, session, () => application.refuse('session_expired'));
				lifecycle.setAiBlocked(true);
				application.blockAi(null);
				main_core.Event.bind(signal, 'abort', () => lifecycle.finish().catch(() => {}), {
					once: true
				});
				let editor = null;
				let integration = null;
				let aiLock = null;
				let disposed = false;
				let unsubscribeChat = null;
				const getCurrent = () => integration;
				const setCurrent = value => {
					integration = value;
				};
				const cleanup = async () => {
					disposed = true;
					unsubscribeChat?.();
					aiLock?.dispose();
					if (activeAiLock === aiLock) {
						activeAiLock = null;
					}
					await disposeEditor(editor, integration, lifecycle, application.presentationAdapter);
				};
				try {
					const {
						mount,
						Integration
					} = await loadEditorExtensions();
					signal.throwIfAborted();
					const initialAdmission = createInitialAdmission(acquired.aiLock !== null);
					editor = mountSharedEditor(mount, container, source, session, fileChatRequest(options, () => integration), lifecycle, {
						handle: code => application.refuse(code)
					}, options, initialAdmission, () => aiLock !== null && aiLock.operation !== null || acquired.aiLock !== null && !application.isReady, () => application.blockAi('ai_lock_error'), () => application.isReady, cycleId => aiLock?.onTimeout(cycleId), application.presentationAdapter);
					aiLock = createAiLock(source, session, lifecycle, application, preparation => {
						retryPreparation = preparation.retry;
						unsubscribeChat = bindFileChat(preparation, Integration, options, () => disposed, getCurrent, setCurrent);
					}, options, () => disposed, () => disposed || session.state.status !== 'active' ? null : editor, () => integration);
					activeAiLock = aiLock;
					await resumeInitialSession(editor, acquired.aiLock?.expiresAt ?? null);
					await aiLock.start({
						aiLock: acquired.aiLock,
						session: acquired.state
					});
					if (acquired.aiLock && Date.parse(acquired.aiLock.expiresAt) <= Date.now() && aiLock.operation) {
						await aiLock.onTimeout(aiLock.operation.cycleId);
					}
					const ready = await editor.ready.catch(() => ({
						ok: false,
						code: 'sdk_failure'
					}));
					signal.throwIfAborted();
					if (!ready.ok) {
						throw {
							errors: [{
								code: getSdkRefusalCode(ready) ?? 'sdk_failure'
							}]
						};
					}
					await options.getFileChatEntry?.()?.prepareForSend?.();
					await attachSaveRecovery(editor, application, () => disposed || aiLock?.operation !== null);
					lifecycle.start();
					signal.throwIfAborted();
				} catch (error) {
					lifecycle.setAiBlocked(false);
					application.releaseAi();
					await cleanup();
					throw error;
				}
				return cleanup;
			}, async () => (await retryPreparation?.()) ?? (await activeAiLock?.recoverEditing()) ?? false);
			return application;
		}
	}
	function mountSharedEditor(mount, container, source, session, onRequest, lifecycle, failureReporter, options, initialAdmission, isHeld, onHeldFailure, isReady, onTimeout, preview) {
		const hasFileChat = options.hasFileChat === true;
		try {
			const history = new ExternalHistory(source);
			const editor = mount(container, {
				adapterId: 'disk.html-file',
				context: {
					fileId: source.fileId,
					attachedObjectId: source.attachedObjectId,
					uniqueCode: source.uniqueCode ?? null,
					sessionHash: session.state.sessionHash
				},
				ai: {
					features: {
						selectionContext: hasFileChat,
						requestTimeout: true
					},
					initialAdmission,
					requestTimeoutMs: 600_000,
					onTimeout: async ({
						cycleId
					}) => {
						await onTimeout(cycleId);
					}
				},
				editorOptions: {
					requestTimeoutMs: 600_000,
					siteUrl: `${window.location.origin}/`,
					lang: normalizeEditorLanguage(options.lang),
					pageLimitMb: false,
					features: {
						...(hasFileChat ? {} : {
							aiChat: false,
							selection: false
						}),
						preview: true,
						previewControls: false,
						about: false,
						filePicker: false
					},
					externalHistory: {
						execute: history.execute
					},
					onMode: preview.onMode,
					onRequest,
					onError: error => {
						reportSdkFailure(error, failureReporter, isHeld, onHeldFailure, isReady);
					},
					onQueue: ({
						count
					}) => lifecycle.markDirty(count > 0)
				}
			});
			preview.attach(editor);
			return editor;
		} catch {
			throw {
				errors: [{
					code: 'sdk_failure'
				}]
			};
		}
	}
	async function resumeInitialSession(editor, expiresAt) {
		if (expiresAt === null) {
			return;
		}
		const remainingMs = Date.parse(expiresAt) - Date.now();
		const resumed = await editor.ai.resume(remainingMs > 0 ? {
			requestTimeoutMs: remainingMs
		} : {});
		if (!resumed.ok) {
			throw new Error(resumed.code);
		}
	}
	function createInitialAdmission(locked) {
		return new Promise(resolve => {
			if (!locked) {
				resolve('idle');
			}
		});
	}
	async function getFileChatId(options) {
		const chatId = await options.getFileChatEntry?.()?.getChatIdForOpen?.();
		if (!Number.isSafeInteger(chatId) || (chatId ?? 0) <= 0) {
			throw new Error('File chat was not confirmed.');
		}
		return chatId;
	}
	async function disposeEditor(editor, integration, lifecycle, preview) {
		preview.attach(null);
		await integration?.destroy().catch(() => {});
		await Promise.resolve(editor?.destroy()).catch(() => {});
		lifecycle.stop();
		await lifecycle.finish().catch(() => {});
	}
	async function loadEditorExtensions() {
		const [editorExtension, gptExtension] = await Promise.all([main_core.Runtime.loadExtension('visualeditor.editor'), main_core.Runtime.loadExtension('visualeditor.integration.bitrixgpt')]).catch(() => {
			throw {
				errors: [{
					code: 'sdk_failure'
				}]
			};
		});
		const {
			mount
		} = editorExtension;
		const {
			BitrixGptIntegration: Integration
		} = gptExtension;
		return {
			mount,
			Integration
		};
	}
	async function attachSaveRecovery(editor, application, isUnavailable) {
		await editor.subscribeSaveStatus?.('index.html', async status => {
			if (isUnavailable() || !application.isReady || editor.ai.activeCycleId !== null || status.status !== 'stopped' || !['refused', 'paused'].includes(status.reason ?? '') || ['session_expired', 'access_denied', 'content_version_conflict', 'stale-version'].includes(status.code ?? '')) {
				return;
			}
			const state = await editor.getState?.().catch(() => null);
			if (!isUnavailable() && application.isReady && editor.ai.activeCycleId === null && main_core.Type.isPlainObject(state) && main_core.Type.isPlainObject(state.save) && main_core.Type.isString(state.save.status) && ['failed', 'paused'].includes(state.save.status) && main_core.Type.isPlainObject(state.editing) && state.editing.allowed === false && state.editing.stopped === false && main_core.Type.isArray(state.editing.reasons) && state.editing.reasons.includes('document')) {
				application.refuse('document_recovery');
			}
		});
	}
	function reportSdkFailure(error, reporter, isHeld, onHeldFailure, isReady) {
		if (main_core.Type.isPlainObject(error) && ['invalid-argument', 'feature-off'].includes(String(error.code))) {
			return;
		}
		const code = getSdkRefusalCode(error);
		if (isReady() && !isHeld() && ['file_locked', 'content_too_large', 'inline_image_too_large'].includes(code ?? '')) {
			return;
		}
		if (code === null) {
			return;
		}
		if (isHeld() && code !== 'sdk_failure' && code !== 'session_expired') {
			onHeldFailure();
		} else {
			reporter.handle(code);
		}
	}
	function normalizeAcquire(value) {
		if (!main_core.Type.isPlainObject(value) || !main_core.Type.isPlainObject(value.state)) {
			throw new TypeError('HTML editor acquire response is invalid.');
		}
		const state = value.state;
		if (!main_core.Type.isStringFilled(state.sessionHash) || !main_core.Type.isInteger(state.globalContentVersion) || !main_core.Type.isStringFilled(state.expiresAt) || !['active', 'expired'].includes(String(state.status))) {
			throw new TypeError('HTML editor session state is invalid.');
		}
		const aiLock = Object.hasOwn(value, 'aiLock') ? value.aiLock : null;
		if (aiLock !== null && (!main_core.Type.isPlainObject(aiLock) || !main_core.Type.isStringFilled(aiLock.operationId) || !main_core.Type.isStringFilled(aiLock.expiresAt) || !Number.isFinite(Date.parse(aiLock.expiresAt)))) {
			throw new TypeError('HTML editor AI lock is invalid.');
		}
		return {
			state: state,
			aiLock: aiLock
		};
	}
	function isBusyAcquire(error) {
		if (!main_core.Type.isPlainObject(error)) {
			return false;
		}
		const errors = error.errors;
		return main_core.Type.isArrayFilled(errors) && main_core.Type.isPlainObject(errors[0]) && errors[0].code === 'session_busy';
	}
	function replaceWithBusyPage(busyUrl) {
		if (!main_core.Type.isStringFilled(busyUrl)) {
			return false;
		}
		try {
			const url = new URL(busyUrl, window.location.origin);
			if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin) {
				return false;
			}
			window.location.replace(url.href);
			return true;
		} catch {
			return false;
		}
	}
	async function acquireInitialSession(source, options) {
		try {
			return await main_core.ajax.runAction('disk.api.file.acquireHtmlEditingSession', {
				data: {
					fileId: source.fileId,
					attachedObjectId: source.attachedObjectId,
					...(source.uniqueCode ? {
						uniqueCode: source.uniqueCode
					} : {})
				}
			});
		} catch (error) {
			if (isBusyAcquire(error) && replaceWithBusyPage(options.busyUrl)) {
				return null;
			}
			throw error;
		}
	}

	exports.HtmlEditorApplication = HtmlEditorApplication;
	exports.consumeHtmlChatIntent = consumeHtmlChatIntent;
	exports.createHtmlChatIntent = createHtmlChatIntent;
	exports.createHtmlFileChatEntry = createHtmlFileChatEntry;
	exports.mountFileChatHeaderButton = mountFileChatHeaderButton;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX, BX.UI.Accessibility, BX.Vue3, BX.UI.Dialogs, BX, BX.Event, BX.Messenger.v2.Const);
//# sourceMappingURL=editor-html.bundle.js.map
