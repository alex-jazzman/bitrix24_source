/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_notification, visualeditor_editor, landing_env, landing_pageobject, landing_copilot_generationObserver, landing_customcode, landing_history, main_core_events) {
	'use strict';

	const EVENT_INIT = 'BX.Landing.History:init';
	const EVENT_UPDATE = 'BX.Landing.History:update';
	const COMMAND_ID = 'updateMarkupPackage';
	const CODE_QUEUE_NOT_EMPTY = 'queue-not-empty';
	const getOwnCore = () => globalThis.BX ?? null;
	class HistorySync {
		#rootWindow;
		#ownerDocument;
		#editor = null;
		#cores = [];
		#ownReloads = new Set();
		#idleWaiters = [];
		#guards = [];
		constructor(options) {
			this.#rootWindow = options.rootWindow;
			this.#ownerDocument = options.ownerDocument;
		}
		attach(editor) {
			this.detach();
			this.#editor = editor;
			const cores = [this.#rootWindow.BX, getOwnCore()].filter(core => main_core.Type.isObject(core));
			this.#cores = [...new Set(cores)];
			this.#cores.forEach(core => {
				core.addCustomEvent?.(this.#rootWindow, EVENT_INIT, this.#handleInit);
				core.addCustomEvent?.(this.#rootWindow, EVENT_UPDATE, this.#handleUpdate);
			});
			const existing = this.#rootWindow.BX?.Landing?.History?.instance;
			if (existing) {
				this.#registerCommand(existing);
			}
		}
		detach() {
			this.#cores.forEach(core => {
				core.removeCustomEvent?.(this.#rootWindow, EVENT_INIT, this.#handleInit);
				core.removeCustomEvent?.(this.#rootWindow, EVENT_UPDATE, this.#handleUpdate);
			});
			this.#cores = [];
			this.#editor = null;
		}
		async reloadHistory() {
			const history = getOwnCore()?.Landing?.History?.getInstance?.();
			if (!history) {
				return;
			}
			const reload = {
				updateTaken: false
			};
			this.#ownReloads.add(reload);
			let reloaded = false;
			try {
				await history.reload();
				reloaded = true;
			} catch (error) {
				console.error('landing.markup-editor: the history of landing was not reloaded', error);
			} finally {
				this.#ownReloads.delete(reload);
				this.#releaseIdleWaiters();
			}
			if (!reloaded && reload.updateTaken) {
				this.#takeForeignUpdate();
			}
		}
		isOwnReload() {
			return this.#ownReloads.size > 0;
		}
		addBeforeStepGuard(guard) {
			const entry = {
				guard
			};
			this.#guards = [...this.#guards, entry];
			return () => {
				this.#guards = this.#guards.filter(item => item !== entry);
			};
		}
		async #runGuards() {
			for (const {
				guard
			} of this.#guards) {
				let allowed = true;
				try {
					allowed = await guard();
				} catch (error) {
					console.error('landing.markup-editor: a check before the step of the history failed', error);
					throw error;
				}
				if (allowed === false) {
					throw new Error('landing.markup-editor: the step of the history is refused');
				}
			}
			await this.#waitForOwnReloads();
		}
		#waitForOwnReloads() {
			if (this.#ownReloads.size === 0) {
				return Promise.resolve();
			}
			return new Promise(resolve => {
				this.#idleWaiters = [...this.#idleWaiters, resolve];
			});
		}
		#releaseIdleWaiters() {
			if (this.#ownReloads.size > 0) {
				return;
			}
			const waiters = this.#idleWaiters;
			this.#idleWaiters = [];
			waiters.forEach(resolve => resolve());
		}
		#handleInit = history => {
			if (!this.#ownerDocument.defaultView) {
				return;
			}
			this.#registerCommand(history);
		};
		#handleUpdate = (history, details) => {
			if (!this.#ownerDocument.defaultView) {
				return;
			}
			if (details?.stepCancelled === true) {
				return;
			}
			const ownReload = [...this.#ownReloads].find(reload => !reload.updateTaken);
			if (ownReload) {
				ownReload.updateTaken = true;
				return;
			}
			this.#takeForeignUpdate();
		};
		#takeForeignUpdate() {
			if (this.#editor === null) {
				return;
			}
			this.#reloadEditor();
		}
		#reloadEditor() {
			const editor = this.#editor;
			if (editor === null) {
				return;
			}
			new Promise(resolve => {
				resolve(editor.reload());
			}).then(result => {
				if (!main_core.Type.isObject(result)) {
					return;
				}
				const answer = result;
				if (answer.ok === false && answer.code !== CODE_QUEUE_NOT_EMPTY) {
					console.error('landing.markup-editor: the retouch editor did not reread the page', answer.code);
				}
			}).catch(error => {
				console.error('landing.markup-editor: the retouch editor did not reread the page', error);
			});
		}
		#registerCommand(history) {
			const CommandClass = history?.constructor?.Command;
			if (!main_core.Type.isFunction(CommandClass) || !main_core.Type.isFunction(history.registerCommand)) {
				return;
			}
			history.registerCommand(new CommandClass({
				id: COMMAND_ID,
				command: () => Promise.resolve(),
				onBeforeCommand: () => this.#runGuards()
			}));
		}
	}

	const COMMAND_FINISH = 'LandingCopilotGeneration:onChangeMarkupSiteFinish';
	const COMMAND_ERROR = 'LandingCopilotGeneration:onGenerationError';
	class ChatEditSync {
		#landingId;
		#historySync;
		#getEditor;
		#getController;
		#observerClass;
		#unregister = null;
		constructor(options) {
			this.#landingId = options.landingId;
			this.#historySync = options.historySync;
			this.#getEditor = options.getEditor;
			this.#getController = options.getController;
			this.#observerClass = options.observerClass;
		}
		attach() {
			if (this.#unregister !== null) {
				return;
			}
			const unregister = this.#observerClass.registerPullHandler(this);
			this.#unregister = main_core.Type.isFunction(unregister) ? unregister : () => {};
		}
		detach() {
			this.#unregister?.();
			this.#unregister = null;
		}
		handle(event) {
			const command = String(event?.command ?? '');
			if (command !== COMMAND_FINISH && command !== COMMAND_ERROR) {
				return false;
			}
			if (parseInt(String(event?.params?.landingId), 10) !== this.#landingId) {
				return false;
			}
			const controller = this.#getActiveController();
			if (controller === null) {
				void this.#reload();
			} else if (command === COMMAND_FINISH) {
				void this.#run(() => controller.onPackageApplied());
			} else {
				void this.#run(() => controller.onGenerationError());
			}
			return false;
		}
		#getActiveController() {
			try {
				const controller = this.#getController();
				return controller?.isTurnActive() ? controller : null;
			} catch (error) {
				console.error('landing.markup-editor: the turn of the chat was not read', error);
				return null;
			}
		}
		async #run(action) {
			try {
				await action();
			} catch (error) {
				console.error('landing.markup-editor: the turn of the chat did not take the edit', error);
			}
		}
		async #reload() {
			try {
				await this.#historySync.reloadHistory();
				const editor = this.#getEditor();
				if (main_core.Type.isObject(editor) && main_core.Type.isFunction(editor.reload)) {
					await editor.reload();
				}
			} catch (error) {
				console.error('landing.markup-editor: the editor was not reread after the edit of the chat', error);
			}
		}
	}

	const CONTROLLER_METHODS = ['getMountAiOptions', 'attachEditor', 'markEditorAbandoned', 'isTurnActive', 'onPackageApplied', 'onGenerationError'];
	const isControllerLike = value => {
		return main_core.Type.isObject(value) && CONTROLLER_METHODS.every(method => {
			return main_core.Type.isFunction(value[method]);
		});
	};
	function findTurnController(landingId, rootWindow) {
		try {
			const turnClass = rootWindow?.BX?.Landing?.MarkupEditorAiTurn?.TurnController;
			const find = turnClass?.find;
			if (!main_core.Type.isFunction(find)) {
				return null;
			}
			const controller = Reflect.apply(find, turnClass, [landingId]);
			return isControllerLike(controller) ? controller : null;
		} catch {
			return null;
		}
	}
	const hasEditorAi = editor => {
		return main_core.Type.isObject(editor) && main_core.Type.isFunction(editor.ai?.prepare);
	};

	const DECLINE_PARAM = 'markup_editor';
	const DECLINE_VALUE = 'N';
	function parseUrl(href) {
		try {
			return new URL(href);
		} catch {
			return null;
		}
	}
	function buildDeclinedUrl(href) {
		const url = parseUrl(href);
		if (url === null || url.searchParams.get(DECLINE_PARAM) === DECLINE_VALUE) {
			return null;
		}
		url.searchParams.set(DECLINE_PARAM, DECLINE_VALUE);
		return url.toString();
	}
	const PreviewReload = {
		navigate(view, url) {
			view.location.replace(url);
		},
		restart(view) {
			if (view !== null) {
				PreviewReload.navigate(view, view.location.href);
			}
		},
		reloadWithoutEditor(view) {
			if (view === null) {
				return false;
			}
			const url = buildDeclinedUrl(view.location.href);
			if (url === null) {
				return false;
			}
			PreviewReload.navigate(view, url);
			return true;
		}
	};

	const FEATURE_IGNORED = 'feature-ignored';
	const REQUIRED_FEATURES = ['history', 'chrome'];
	const EMBEDDED_FEATURES = Object.freeze({
		aiChat: false,
		filePicker: false,
		about: false,
		history: false,
		chrome: false
	});
	class EmbeddedSupport {
		#ignoredRequired = false;
		noteError(error) {
			if (!main_core.Type.isObject(error) || error.code !== FEATURE_IGNORED) {
				return false;
			}
			if (REQUIRED_FEATURES.includes(String(error.feature))) {
				this.#ignoredRequired = true;
			}
			return true;
		}
		async check(editor) {
			if (this.#ignoredRequired || !main_core.Type.isObject(editor)) {
				return false;
			}
			const {
				write,
				discard,
				getState
			} = editor;
			if (!main_core.Type.isFunction(write) || !main_core.Type.isFunction(discard) || !main_core.Type.isFunction(getState)) {
				return false;
			}
			try {
				const state = await editor.getState();
				const features = main_core.Type.isObject(state) ? state.features : null;
				if (!main_core.Type.isObject(features)) {
					return false;
				}
				return REQUIRED_FEATURES.every(name => features[name] === false);
			} catch {
				return false;
			}
		}
	}

	const ALLOWING_CODES = new Set(['nothing-to-write', 'mount-failed', 'no-page']);
	const STATE_REFUSALS = new Set(['stale-version', 'page-left', 'editing-stopped', 'preview-active', 'mode-busy']);
	const HOLDING_STOPS = new Set(['paused', 'choice', 'refused']);
	const isAnswer = value => main_core.Type.isObject(value);
	const messageOf = value => {
		return main_core.Type.isStringFilled(value?.message) ? {
			message: value.message
		} : {};
	};
	class EmbeddedHost {
		#editor;
		#entry;
		#unsubscribe = null;
		#detached = false;
		#status = null;
		#queueCount = 0;
		#writing = 0;
		#refusal = null;
		#stopWaiters = new Set();
		constructor(options) {
			this.#editor = options.editor;
			this.#entry = options.entry;
		}
		async attach() {
			const editor = this.#editor;
			if (!main_core.Type.isFunction(editor?.subscribeSaveStatus)) {
				return;
			}
			try {
				const ready = await editor.ready;
				if (this.#detached || isAnswer(ready) && ready.ok === false) {
					return;
				}
				const answer = await editor.subscribeSaveStatus(this.#entry, event => this.#handleStatus(event));
				if (!isAnswer(answer) || answer.ok !== true || !main_core.Type.isFunction(answer.unsubscribe)) {
					return;
				}
				if (this.#detached) {
					answer.unsubscribe();
					return;
				}
				this.#unsubscribe = answer.unsubscribe;
			} catch (error) {
				console.error('landing.markup-editor: the state of the write is not watched', error);
			}
		}
		detach() {
			this.#detached = true;
			this.#settleWaiters('page-left');
			const unsubscribe = this.#unsubscribe;
			this.#unsubscribe = null;
			try {
				unsubscribe?.();
			} catch (error) {
				console.error('landing.markup-editor: the state of the write was not unwatched', error);
			}
		}
		handleQueue(data) {
			const count = Number(data?.count);
			this.#queueCount = Number.isFinite(count) && count > 0 ? count : 0;
		}
		handleError(error) {
			if (!this.#detached && main_core.Type.isObject(error) && main_core.Type.isStringFilled(error.code)) {
				this.#noteRefusal(error);
			}
		}
		hasUnwritten() {
			if (this.#queueCount > 0 || this.#writing > 0) {
				return true;
			}
			const status = this.#status;
			return status?.status === 'saving' || status?.status === 'stopped' && HOLDING_STOPS.has(String(status.reason));
		}
		async writeBeforeStep() {
			if (!main_core.Type.isFunction(this.#editor?.write)) {
				return {
					ok: true,
					code: 'mount-failed'
				};
			}
			let settleStop = () => {};
			const stopped = new Promise(resolve => {
				settleStop = resolve;
			});
			this.#stopWaiters.add(settleStop);
			const written = this.#callWrite().then(answer => this.#verdictOf(answer));
			try {
				return await Promise.race([written, stopped]);
			} finally {
				this.#stopWaiters.delete(settleStop);
			}
		}
		write() {
			if (main_core.Type.isFunction(this.#editor?.write)) {
				void this.#callWrite();
			}
		}
		async #callWrite() {
			this.#writing++;
			try {
				const answer = await this.#editor.write();
				const result = isAnswer(answer) ? answer : {};
				if (result.ok === false && main_core.Type.isStringFilled(result.code)) {
					this.#noteRefusal(result);
				}
				return result;
			} catch (error) {
				console.error('landing.markup-editor: the retouch editor did not write', error);
				return {
					ok: false,
					code: 'adapter-error'
				};
			} finally {
				this.#writing--;
			}
		}
		#verdictOf(answer) {
			if (answer.ok === true) {
				return {
					ok: true
				};
			}
			const code = String(answer.code ?? '');
			if (ALLOWING_CODES.has(code)) {
				return {
					ok: true,
					code: code
				};
			}
			return {
				ok: false,
				reason: STATE_REFUSALS.has(code) ? code : 'refused',
				...messageOf(answer)
			};
		}
		#handleStatus(event) {
			if (this.#detached || !main_core.Type.isObject(event) || event.type === 'closed') {
				return;
			}
			switch (event.status) {
				case 'saving':
				case 'saved':
					this.#status = event;
					break;
				case 'stopped':
					if (HOLDING_STOPS.has(String(event.reason))) {
						this.#status = event;
						this.#settleWaiters(String(event.reason));
					}
					break;
			}
		}
		#settleWaiters(reason) {
			const verdict = reason === 'refused' ? {
				ok: false,
				reason,
				...messageOf(this.#refusalFor(this.#status?.code))
			} : {
				ok: false,
				reason
			};
			[...this.#stopWaiters].forEach(settle => settle(verdict));
			this.#stopWaiters.clear();
		}
		#noteRefusal(refusal) {
			this.#refusal = {
				code: refusal.code,
				message: refusal.message
			};
		}
		#refusalFor(code) {
			const refusal = this.#refusal;
			if (refusal === null || !main_core.Type.isStringFilled(refusal.message)) {
				return null;
			}
			return !main_core.Type.isStringFilled(code) || refusal.code === code ? refusal : null;
		}
	}

	const EVENT_BEFORE_PUBLICATION = 'BX.Landing.MarkupEditor:beforePublication';
	const getEmitter = view => {
		const emitter = view?.BX?.Event?.EventEmitter;
		if (main_core.Type.isNil(emitter) || !main_core.Type.isFunction(emitter.subscribe) || !main_core.Type.isFunction(emitter.unsubscribe)) {
			return null;
		}
		return emitter;
	};
	class WritePoints {
		#rootWindow;
		#previewWindow;
		#host;
		#emitter = null;
		#windows = [];
		constructor(options) {
			this.#rootWindow = options.rootWindow;
			this.#previewWindow = options.previewWindow;
			this.#host = options.host;
		}
		attach() {
			this.detach();
			this.#emitter = getEmitter(this.#rootWindow);
			this.#emitter?.subscribe(EVENT_BEFORE_PUBLICATION, this.#handlePublication);
			this.#windows = [...new Set([this.#rootWindow, this.#previewWindow])].filter(view => main_core.Type.isObject(view));
			this.#windows.forEach(view => {
				main_core.Event.bind(view.document, 'keydown', this.#handleKeyDown);
				main_core.Event.bind(view, 'beforeunload', this.#handleBeforeUnload);
			});
		}
		detach() {
			this.#emitter?.unsubscribe(EVENT_BEFORE_PUBLICATION, this.#handlePublication);
			this.#emitter = null;
			this.#windows.forEach(view => {
				main_core.Event.unbind(view.document, 'keydown', this.#handleKeyDown);
				main_core.Event.unbind(view, 'beforeunload', this.#handleBeforeUnload);
			});
			this.#windows = [];
		}
		#handlePublication = async () => {
			try {
				return (await this.#host.writeBeforeStep()).ok;
			} catch (error) {
				console.error('landing.markup-editor: the queue was not written before the publication', error);
				return false;
			}
		};
		#handleKeyDown = event => {
			if (!this.#isSaveKey(event)) {
				return;
			}
			event.preventDefault();
			this.#host.write();
		};
		#handleBeforeUnload = event => {
			if (!this.#host.hasUnwritten()) {
				return;
			}
			this.#host.write();
			event.preventDefault();
			event.returnValue = '';
		};
		#isSaveKey(event) {
			const isSKey = event.code === 'KeyS' || String(event.key).toLowerCase() === 's';
			if (!isSKey || event.shiftKey || event.altKey) {
				return false;
			}
			const userAgent = String(this.#rootWindow?.navigator?.userAgent ?? '');
			return /mac|iphone|ipad|ipod/i.test(userAgent) ? event.metaKey : event.ctrlKey;
		}
	}

	const EVENT_BEFORE_RELOAD = 'BX.Landing.Block:onBeforeReload';
	class CarrierReload {
		#container;
		#getEditor;
		#attached = false;
		constructor(options) {
			this.#container = options.container;
			this.#getEditor = options.getEditor;
		}
		attach() {
			if (this.#attached) {
				return;
			}
			main_core_events.EventEmitter.subscribe(EVENT_BEFORE_RELOAD, this.#handleBeforeReload);
			this.#attached = true;
		}
		detach() {
			if (!this.#attached) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe(EVENT_BEFORE_RELOAD, this.#handleBeforeReload);
			this.#attached = false;
		}
		#handleBeforeReload = event => {
			const node = event.getData()?.node;
			if (!main_core.Type.isDomNode(node) || !node.contains(this.#container)) {
				return;
			}
			event.preventDefault();
			void this.#reload();
		};
		async #reload() {
			const editor = this.#getEditor();
			if (!main_core.Type.isObject(editor) || !main_core.Type.isFunction(editor.reload)) {
				return;
			}
			try {
				const result = await editor.reload();
				if (!main_core.Type.isObject(result)) {
					return;
				}
				const answer = result;
				if (answer.ok === false && answer.code !== CODE_QUEUE_NOT_EMPTY) {
					console.error('landing.markup-editor: the editor was not reread on the reload of the carrier', answer);
				}
			} catch (error) {
				console.error('landing.markup-editor: the editor was not reread on the reload of the carrier', error);
			}
		}
	}

	const ADAPTER_ID = 'landing.markup';
	const CONTAINER_SELECTOR = '[data-custom-code-block]';
	const MOUNT_SELECTOR = '.landing-custom-code__mount';
	const MODE_CLASS = 'landing-markup-editor';
	const MOUNT_CLASS = 'landing-markup-editor__mount';
	const BLOCK_WRAPPER_SELECTOR = '.block-wrapper';
	const BLOCK_CLASS = 'landing-markup-editor-block';
	const LOADING_CLASS = 'landing-markup-editor__overlay landing-markup-editor__overlay--loading';
	const STATE_ATTRIBUTE = 'data-landing-markup-editor';
	const STATE_FAILED = 'failed';
	const ERROR_MOUNT_FAILED = 'mount-failed';
	const SAVE_REFUSAL_CODES = new Set(['write-rejected', 'stale-version']);
	const readOption = () => {
		const env = landing_env.Env.instance;
		const option = env?.getOptions?.()?.markupEditor;
		if (!main_core.Type.isPlainObject(option)) {
			return null;
		}
		const landingId = parseInt(String(option.landingId), 10);
		const entry = main_core.Type.isStringFilled(option.entry) ? String(option.entry) : '';
		if (Number.isNaN(landingId) || landingId <= 0 || entry === '') {
			return null;
		}
		return {
			entry,
			landingId
		};
	};
	const isEditorInstance = value => {
		return main_core.Type.isObject(value) && main_core.Type.isFunction(value.reload);
	};
	const getStatusPanelLayout = view => {
		const layout = view?.BX?.Landing?.UI?.Panel?.StatusPanel?.instance?.layout;
		return main_core.Type.isElementNode(layout) ? layout : null;
	};
	const getOwnCenter = () => ui_notification.Center;
	const getNotificationCenter = () => {
		const rootCenter = landing_pageobject.PageObject.getRootWindow()?.BX?.UI?.Notification?.Center;
		if (main_core.Type.isObject(rootCenter) && main_core.Type.isFunction(rootCenter.notify)) {
			return rootCenter;
		}
		return getOwnCenter();
	};
	class MarkupEditor {
		#container;
		#landingId;
		#entry;
		#siteUrl;
		#editor = null;
		#historySync = null;
		#chatEditSync = null;
		#controller = null;
		#detachTurn = null;
		#embeddedSupport = null;
		#embeddedHost = null;
		#removeStepGuard = null;
		#writePoints = null;
		#carrierReload = null;
		#loadingOverlay = null;
		#mountFailed = false;
		#abandoned = false;
		#hiddenPanel = null;
		static boot(doc = document) {
			if (doc.readyState === 'loading') {
				main_core.Event.bind(doc, 'DOMContentLoaded', () => {
					MarkupEditor.#run(doc);
				}, {
					once: true
				});
				return null;
			}
			return MarkupEditor.#run(doc);
		}
		static #run(doc) {
			const option = readOption();
			const view = doc.defaultView;
			if (option === null || view === null) {
				return null;
			}
			const mountNode = doc.querySelector(CONTAINER_SELECTOR)?.querySelector(MOUNT_SELECTOR);
			if (!mountNode) {
				return null;
			}
			const instance = new MarkupEditor({
				container: mountNode,
				landingId: option.landingId,
				entry: option.entry,
				siteUrl: `${view.location.origin}/`
			});
			instance.mount();
			main_core.Event.bind(view, 'pagehide', () => instance.destroy(), {
				once: true
			});
			return instance;
		}
		constructor(options) {
			this.#container = options.container;
			this.#landingId = options.landingId;
			this.#entry = options.entry;
			this.#siteUrl = options.siteUrl;
		}
		mount() {
			if (this.#editor !== null) {
				return;
			}
			const doc = this.#container.ownerDocument;
			this.#mountFailed = false;
			this.#abandoned = false;
			main_core.Dom.attr(doc.documentElement, STATE_ATTRIBUTE, null);
			main_core.Dom.addClass(doc.documentElement, MODE_CLASS);
			main_core.Dom.addClass(this.#container, MOUNT_CLASS);
			main_core.Dom.addClass(this.#container.closest(BLOCK_WRAPPER_SELECTOR), BLOCK_CLASS);
			this.#controller = findTurnController(this.#landingId, landing_pageobject.PageObject.getRootWindow());
			this.#embeddedSupport = new EmbeddedSupport();
			let editor = null;
			try {
				editor = visualeditor_editor.mount(this.#container, {
					adapterId: ADAPTER_ID,
					context: {
						landingId: this.#landingId
					},
					features: {
						uploadMode: 'file'
					},
					ai: this.#controller?.getMountAiOptions(),
					editorOptions: {
						siteUrl: this.#siteUrl,
						lang: main_core.Loc.getMessage('LANGUAGE_ID'),
						entry: this.#entry,
						features: {
							...EMBEDDED_FEATURES
						},
						onSaved: () => this.#handleSaved(),
						onQueue: data => this.#embeddedHost?.handleQueue(data),
						onError: error => this.#handleError(error)
					}
				});
			} catch (error) {
				console.error('landing.markup-editor: the retouch editor was not mounted', error);
			}
			if (!isEditorInstance(editor) || this.#mountFailed || !hasEditorAi(editor)) {
				this.#abandon(editor);
				return;
			}
			this.#editor = editor;
			this.#carrierReload = new CarrierReload({
				container: this.#container,
				getEditor: () => this.#editor
			});
			this.#carrierReload.attach();
			this.#embeddedHost = new EmbeddedHost({
				editor,
				entry: this.#entry
			});
			this.#showLoading();
			this.#waitForReady(editor);
			this.#historySync = new HistorySync({
				rootWindow: landing_pageobject.PageObject.getRootWindow(),
				ownerDocument: doc
			});
			this.#historySync.attach(editor);
			this.#removeStepGuard = this.#historySync.addBeforeStepGuard(() => this.#writeBeforeStep());
			this.#chatEditSync = new ChatEditSync({
				landingId: this.#landingId,
				historySync: this.#historySync,
				getEditor: () => this.#editor,
				getController: () => this.#controller,
				observerClass: landing_copilot_generationObserver.GenerationObserver
			});
			this.#chatEditSync.attach();
			this.#attachTurn(editor, this.#historySync);
		}
		getEditor() {
			return this.#editor;
		}
		isMounted() {
			return this.#editor !== null;
		}
		isLoading() {
			return this.#loadingOverlay !== null;
		}
		destroy() {
			this.#hideLoading();
			this.#carrierReload?.detach();
			this.#carrierReload = null;
			this.#removeStepGuard?.();
			this.#removeStepGuard = null;
			this.#historySync?.detach();
			this.#historySync = null;
			this.#chatEditSync?.detach();
			this.#chatEditSync = null;
			this.#detachFromTurn();
			this.#controller = null;
			this.#writePoints?.detach();
			this.#writePoints = null;
			this.#embeddedHost?.detach();
			this.#embeddedHost = null;
			this.#showStatusPanel();
			this.#editor = null;
		}
		#abandon(editor, options = {}) {
			if (this.#abandoned) {
				return;
			}
			const doc = this.#container.ownerDocument;
			const controller = this.#controller;
			this.#abandoned = true;
			this.#mountFailed = true;
			this.destroy();
			this.#callController(() => controller?.markEditorAbandoned());
			if (main_core.Type.isObject(editor) && main_core.Type.isFunction(editor.destroy)) {
				try {
					editor.destroy?.();
				} catch (error) {
					console.error('landing.markup-editor: the refused editor was not destroyed', error);
				}
			}
			if (options.silent === true) {
				console.warn('landing.markup-editor: the retouch editor has no embedded mode, the page goes without it');
			} else {
				this.#notify(main_core.Loc.getMessage('LANDING_EXT_MARKUP_EDITOR_MOUNT_FAILED'), getNotificationCenter());
			}
			main_core.Dom.removeClass(doc.documentElement, MODE_CLASS);
			main_core.Dom.removeClass(this.#container, MOUNT_CLASS);
			main_core.Dom.removeClass(this.#container.closest(BLOCK_WRAPPER_SELECTOR), BLOCK_CLASS);
			main_core.Dom.attr(doc.documentElement, STATE_ATTRIBUTE, STATE_FAILED);
			PreviewReload.reloadWithoutEditor(doc.defaultView);
		}
		#attachTurn(editor, historySync) {
			const controller = this.#controller;
			if (controller === null || !hasEditorAi(editor)) {
				return;
			}
			this.#callController(() => {
				const view = this.#container.ownerDocument.defaultView;
				this.#detachTurn = controller.attachEditor({
					ai: editor.ai,
					reload: () => editor.reload(),
					reloadHistory: () => historySync.reloadHistory(),
					restart: () => PreviewReload.restart(view)
				});
			});
		}
		#detachFromTurn() {
			const detach = this.#detachTurn;
			this.#detachTurn = null;
			this.#callController(() => detach?.());
		}
		#callController(call) {
			try {
				call();
			} catch (error) {
				console.error('landing.markup-editor: the turn of the chat did not answer', error);
			}
		}
		#showLoading() {
			if (this.#loadingOverlay !== null) {
				return;
			}
			this.#loadingOverlay = main_core.Tag.render`
			<div class="${LOADING_CLASS}" role="status" aria-live="polite">
				${main_core.Loc.getMessage('LANDING_EXT_MARKUP_EDITOR_LOADING_TEXT')}
			</div>
		`;
			main_core.Dom.append(this.#loadingOverlay, this.#container);
		}
		#hideLoading() {
			main_core.Dom.remove(this.#loadingOverlay);
			this.#loadingOverlay = null;
		}
		#waitForReady(editor) {
			const ready = editor.ready;
			if (!main_core.Type.isObject(ready) || !main_core.Type.isFunction(ready.then)) {
				this.#hideLoading();
				void this.#checkSupport(editor);
				return;
			}
			ready.then(async result => {
				if (this.#editor !== editor) {
					return;
				}
				if (main_core.Type.isObject(result) && result.ok === false) {
					this.#abandon(editor);
					return;
				}
				if (await this.#checkSupport(editor)) {
					this.#hideLoading();
				}
			}).catch(error => {
				console.error('landing.markup-editor: the retouch editor did not get ready', error);
				if (this.#editor === editor) {
					this.#abandon(editor);
				}
			});
		}
		async #checkSupport(editor) {
			const support = this.#embeddedSupport;
			const supported = support !== null && (await support.check(editor));
			if (this.#editor !== editor) {
				return false;
			}
			if (supported) {
				void this.#embeddedHost?.attach();
				this.#attachWritePoints();
				this.#hideStatusPanel();
			} else {
				this.#abandon(editor, {
					silent: true
				});
			}
			return supported;
		}
		#hideStatusPanel() {
			const layout = getStatusPanelLayout(this.#container.ownerDocument.defaultView);
			if (layout === null || this.#hiddenPanel !== null) {
				return;
			}
			this.#hiddenPanel = {
				layout,
				display: layout.style.getPropertyValue('display'),
				priority: layout.style.getPropertyPriority('display')
			};
			layout.style.setProperty('display', 'none', 'important');
		}
		#showStatusPanel() {
			const hidden = this.#hiddenPanel;
			this.#hiddenPanel = null;
			if (hidden === null) {
				return;
			}
			if (hidden.display === '') {
				hidden.layout.style.removeProperty('display');
			} else {
				hidden.layout.style.setProperty('display', hidden.display, hidden.priority);
			}
		}
		#attachWritePoints() {
			const host = this.#embeddedHost;
			const previewWindow = this.#container.ownerDocument.defaultView;
			if (host === null || previewWindow === null) {
				return;
			}
			this.#writePoints = new WritePoints({
				rootWindow: landing_pageobject.PageObject.getRootWindow(),
				previewWindow,
				host
			});
			this.#writePoints.attach();
		}
		async #writeBeforeStep() {
			const host = this.#embeddedHost;
			if (host === null) {
				return true;
			}
			return (await host.writeBeforeStep()).ok;
		}
		async #handleSaved() {
			await this.#historySync?.reloadHistory();
		}
		#handleError(error) {
			if (this.#embeddedSupport?.noteError(error)) {
				return;
			}
			if (error?.code === ERROR_MOUNT_FAILED) {
				this.#mountFailed = true;
				if (this.#editor !== null) {
					this.#abandon(this.#editor);
				}
				return;
			}
			this.#embeddedHost?.handleError(error);
			if (SAVE_REFUSAL_CODES.has(error?.code ?? '')) {
				return;
			}
			const message = main_core.Type.isStringFilled(error?.message) ? error.message : error?.code;
			this.#notify(message);
		}
		#notify(message, center = getOwnCenter()) {
			if (!main_core.Type.isStringFilled(message)) {
				return;
			}
			center.notify({
				content: main_core.Text.encode(message)
			});
		}
	}
	MarkupEditor.boot();

	exports.MarkupEditor = MarkupEditor;

})(this.BX.Landing = this.BX.Landing || {}, BX, BX.UI.Notification, VisualEditor, BX.Landing, BX.Landing, BX.Landing.Copilot, BX.Landing, BX.Landing, BX.Event);
//# sourceMappingURL=markup-editor.bundle.js.map
