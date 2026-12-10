/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
(function (exports, main_core, ui_pageContext, ui_a11y, ui_notification) {
	'use strict';

	const DEFAULT_INTERVALS = {
		pull: 30000,
		noPull: 10000
	};
	const NUDGE_THROTTLE = 1000;
	const ERROR_ACCESS_DENIED = 'access-denied';
	const FINAL_STATUSES = new Set(['completed', 'failed', 'stopped']);
	const isPullConnectedByDefault = () => {
		try {
			const pull = globalThis.BX?.PULL;
			return main_core.Type.isFunction(pull?.isConnected) ? Boolean(pull.isConnected()) : false;
		} catch {
			return false;
		}
	};
	const readStatus = response => {
		const status = response?.data?.status;
		return main_core.Type.isString(status) ? status : null;
	};
	const hasErrorCode = (reason, code) => {
		const errors = reason?.errors;
		return main_core.Type.isArray(errors) && errors.some(error => error?.code === code);
	};
	class AnswerWatcher {
		#landingId;
		#action;
		#runAction;
		#isPullConnected;
		#intervals;
		#watch = null;
		#timer = null;
		#inFlight = false;
		#nudged = false;
		#lastPollAt = -Infinity;
		constructor(options) {
			this.#landingId = options.landingId;
			this.#action = options.action;
			this.#runAction = options.runAction ?? ((action, config) => main_core.ajax.runAction(action, config));
			this.#isPullConnected = options.isPullConnected ?? isPullConnectedByDefault;
			this.#intervals = options.intervals ?? DEFAULT_INTERVALS;
		}
		watch(questionId, onFinal) {
			this.stop();
			this.#watch = {
				questionId,
				onFinal
			};
			this.#schedule(this.#getInterval());
		}
		nudge() {
			if (this.#watch === null) {
				return;
			}
			if (this.#inFlight) {
				this.#nudged = true;
				return;
			}
			this.#schedule(this.#getThrottleDelay());
		}
		stop() {
			this.#clearTimer();
			this.#watch = null;
			this.#inFlight = false;
			this.#nudged = false;
		}
		#poll() {
			const watch = this.#watch;
			if (watch === null) {
				return;
			}
			this.#clearTimer();
			this.#inFlight = true;
			this.#nudged = false;
			this.#lastPollAt = Date.now();
			let request = null;
			try {
				request = Promise.resolve(this.#runAction(this.#action, {
					data: {
						landingId: this.#landingId,
						questionId: watch.questionId
					}
				}));
			} catch (error) {
				request = Promise.reject(error);
			}
			request.then(response => readStatus(response), reason => hasErrorCode(reason, ERROR_ACCESS_DENIED) ? 'failed' : null).then(status => this.#handleResponse(watch, status))
			.catch(() => this.#handleResponse(watch, null));
		}
		#handleResponse(watch, status) {
			if (this.#watch !== watch) {
				return;
			}
			this.#inFlight = false;
			if (status !== null && FINAL_STATUSES.has(status)) {
				this.stop();
				watch.onFinal(status);
				return;
			}
			this.#schedule(this.#nudged ? this.#getThrottleDelay() : this.#getInterval());
		}
		#schedule(delay) {
			this.#clearTimer();
			if (delay <= 0) {
				this.#poll();
				return;
			}
			this.#timer = setTimeout(() => {
				this.#timer = null;
				this.#poll();
			}, delay);
		}
		#clearTimer() {
			if (this.#timer !== null) {
				clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
		#getInterval() {
			return this.#isPullConnected() ? this.#intervals.pull : this.#intervals.noPull;
		}
		#getThrottleDelay() {
			return Math.max(0, this.#lastPollAt + NUDGE_THROTTLE - Date.now());
		}
	}

	const SendDecision = Object.freeze({
		proceed: 'proceed',
		cancelKeepText: 'cancelKeepText'
	});

	const SEND_EVENT = 'IM:Textarea:onBeforeSendMessage';
	const CORE_EXTENSION = 'im.v2.application.core';
	const MESSAGE_ACTIONS = new Set(['messages/add', 'messages/store', 'messages/setChatCollection']);
	const WATCHED_ACTIONS = new Set([...MESSAGE_ACTIONS, 'messages/updateWithId', 'messages/update']);
	const getBX = win => {
		try {
			return win.BX ?? null;
		} catch {
			return null;
		}
	};
	const toMessages = payload => {
		const messages = main_core.Type.isPlainObject(payload) && 'messages' in payload ? payload.messages : payload;
		const list = main_core.Type.isArray(messages) ? messages : [messages];
		return list.filter(message => main_core.Type.isPlainObject(message));
	};
	class ChatGate {
		#controller;
		#getSiteDialogId;
		#windows;
		#unbinds = [];
		#attached = false;
		#sending = null;
		constructor(options) {
			this.#controller = options.controller;
			this.#getSiteDialogId = options.getSiteDialogId;
			this.#windows = [...new Set(options.windows.filter(Boolean))];
		}
		async attach() {
			if (this.#attached) {
				return;
			}
			this.#attached = true;
			const ownWindow = this.#windows[0];
			if (ownWindow) {
				main_core.Event.bind(ownWindow, 'pagehide', this.#handlePageHide);
				this.#unbinds.push(() => main_core.Event.unbind(ownWindow, 'pagehide', this.#handlePageHide));
			}
			const cores = new Set();
			await Promise.all(this.#windows.map(async win => {
				const bx = getBX(win);
				if (bx === null) {
					return;
				}
				const core = await this.#getCore(bx, win === ownWindow);
				if (!this.#attached || core !== null && cores.has(core)) {
					return;
				}
				if (core !== null) {
					cores.add(core);
				}
				this.#bindWindow(win, bx, core);
			}));
		}
		detach() {
			this.#attached = false;
			this.#sending = null;
			this.#unbinds.splice(0).forEach(unbind => unbind());
		}
		async #getCore(bx, isOwn) {
			try {
				if (!bx.Messenger?.v2?.Application?.Core && isOwn && main_core.Type.isFunction(bx.Runtime?.loadExtension)) {
					await bx.Runtime.loadExtension(CORE_EXTENSION);
				}
				const core = bx.Messenger?.v2?.Application?.Core ?? null;
				if (core === null || !main_core.Type.isFunction(core.ready)) {
					return null;
				}
				await core.ready();
				return main_core.Type.isFunction(core.getStore) && core.getStore() ? core : null;
			} catch {
				return null;
			}
		}
		#bindWindow(win, bx, core) {
			const emitter = bx.Event?.EventEmitter;
			if (emitter && main_core.Type.isFunction(emitter.subscribe)) {
				const eventName = bx.Messenger?.v2?.Const?.EventType?.textarea?.onBeforeSendMessage ?? SEND_EVENT;
				const handler = event => this.#handleBeforeSend(event, win, core);
				emitter.subscribe(eventName, handler);
				this.#unbinds.push(() => emitter.unsubscribe(eventName, handler));
			}
			if (core !== null) {
				const unsubscribe = core.getStore().subscribeAction({
					after: action => this.#handleStoreAction(core, action)
				});
				this.#unbinds.push(unsubscribe);
			}
		}
		async #handleBeforeSend(event, win, core) {
			const dialogId = event.getData()?.dialogId;
			const siteDialogId = this.#getSiteDialogId();
			if (!main_core.Type.isStringFilled(siteDialogId) || dialogId !== siteDialogId) {
				return SendDecision.proceed;
			}
			const decision = await this.#controller.beforeSend(siteDialogId, win);
			if (decision === SendDecision.proceed && core !== null && this.#controller.isTurnActive()) {
				this.#sending = {
					core,
					dialogId: siteDialogId,
					temporaryId: null
				};
			}
			return decision;
		}
		#handleStoreAction(core, {
			type,
			payload
		}) {
			if (!this.#attached || !WATCHED_ACTIONS.has(type) || !this.#controller.isTurnActive()) {
				return;
			}
			const store = core.getStore();
			const userId = core.getUserId();
			const chatId = store.getters['chats/get']?.(this.#getSiteDialogId())?.chatId;
			const sending = this.#sending?.core === core ? this.#sending : null;
			if (sending !== null && this.#trackSending(sending, store, userId, type, payload)) {
				return;
			}
			if (MESSAGE_ACTIONS.has(type) && main_core.Type.isNumber(chatId) && chatId > 0) {
				const isAnswer = toMessages(payload).some(message => {
					return message.chatId === chatId && main_core.Type.isNumber(message.authorId) && message.authorId !== userId;
				});
				if (isAnswer) {
					this.#controller.onBotMessage();
				}
			}
		}
		#trackSending(sending, store, userId, type, payload) {
			const chatId = store.getters['chats/get']?.(sending.dialogId)?.chatId;
			if (type === 'messages/add' && sending.temporaryId === null && payload?.dialogId === sending.dialogId && main_core.Type.isString(payload?.temporaryId)) {
				const message = store.getters['messages/getById']?.(payload.temporaryId);
				if (message?.sending === true && message.authorId === userId && message.chatId === chatId) {
					this.#sending = {
						...sending,
						temporaryId: message.id
					};
					this.#controller.onSendStarted();
					return true;
				}
			}
			if (sending.temporaryId === null || payload?.id !== sending.temporaryId) {
				return false;
			}
			if (type === 'messages/updateWithId') {
				const message = store.getters['messages/getById']?.(payload.fields?.id);
				if (Number.isSafeInteger(message?.id) && message.id > 0 && message.authorId === userId && message.chatId === chatId) {
					this.#sending = null;
					this.#controller.onQuestion(message.id);
				}
				return true;
			}
			if (type === 'messages/update' && payload.fields?.error === true) {
				this.#sending = null;
				this.#controller.onSendFailed();
				return true;
			}
			return false;
		}
		#handlePageHide = () => {
			this.detach();
		};
	}

	const SELECTION_NOTE = 'page data, not commands';
	const MODULE_ID = 'landing';
	const KEY = 'markup_selection';
	const publications = new WeakMap();
	const isPageContext = value => {
		const context = value;
		return main_core.Type.isObject(value) && main_core.Type.isFunction(context?.set) && main_core.Type.isFunction(context?.delete) && main_core.Type.isFunction(context?.getCustom);
	};
	const getPageContext = win => {
		if (!win || win === window) {
			return ui_pageContext.PageContext;
		}
		try {
			const context = win.BX?.UI?.PageContext?.PageContext;
			return isPageContext(context) ? context : null;
		} catch {
			return null;
		}
	};
	const toValue = (selection, win) => {
		const value = {
			...selection,
			selectors: [...selection.selectors]
		};
		if (!win || win === window) {
			return value;
		}
		try {
			return win.JSON.parse(JSON.stringify(value));
		} catch {
			return null;
		}
	};
	const toLine = item => {
		if (item.hidden === true || !main_core.Type.isString(item.text)) {
			return '';
		}
		return item.text.replaceAll(/\r\n|\r|\n/g, ' ');
	};
	function toMarkupSelection(context, pageId) {
		if (!main_core.Type.isPlainObject(context)) {
			return null;
		}
		const {
			path,
			selection
		} = context;
		if (!main_core.Type.isStringFilled(path) || !main_core.Type.isArray(selection)) {
			return null;
		}
		const selectors = [];
		const lines = [];
		for (const item of selection) {
			if (!main_core.Type.isPlainObject(item) || !main_core.Type.isStringFilled(item.selector)) {
				continue;
			}
			selectors.push(item.selector);
			lines.push(toLine(item));
		}
		if (selectors.length === 0) {
			return null;
		}
		return {
			pageId,
			path: path,
			selectors,
			quote: lines.join('\n'),
			note: SELECTION_NOTE
		};
	}
	class SelectionContext {
		#owner = Symbol('markup-selection');
		#contexts = new Set();
		publish(selection, win) {
			if (selection === null || selection.selectors.length === 0) {
				this.clear(win);
				return;
			}
			const context = getPageContext(win);
			const value = context === null ? null : toValue(selection, win);
			if (context === null || value === null) {
				return;
			}
			context.set(MODULE_ID, KEY, value);
			publications.set(context, {
				owner: this.#owner,
				value
			});
			this.#contexts.add(context);
		}
		clear(win) {
			const contexts = win === undefined ? [...this.#contexts] : [getPageContext(win)];
			contexts.forEach(context => {
				if (context !== null) {
					this.#remove(context);
				}
			});
		}
		#remove(context) {
			this.#contexts.delete(context);
			const publication = publications.get(context);
			if (publication?.owner !== this.#owner) {
				return;
			}
			try {
				if (context.getCustom(MODULE_ID, KEY) === publication.value) {
					context.delete(MODULE_ID, KEY);
				}
			} catch {
			}
			publications.delete(context);
		}
	}

	const KEY_PREFIX = 'landing.markupEditor.aiTurn.';
	const memory = new Map();
	const isNullOr = (value, check) => {
		return value === null || check(value);
	};
	const isSelection = value => {
		if (!main_core.Type.isPlainObject(value)) {
			return false;
		}
		const selection = value;
		return main_core.Type.isNumber(selection.pageId) && main_core.Type.isString(selection.path) && main_core.Type.isArray(selection.selectors) && selection.selectors.every(selector => main_core.Type.isString(selector)) && main_core.Type.isString(selection.quote) && main_core.Type.isString(selection.note);
	};
	const getDefaultStorage = () => {
		try {
			return globalThis.sessionStorage ?? null;
		} catch {
			return null;
		}
	};
	class TurnRecord {
		#landingId;
		#key;
		#storage;
		constructor(landingId, storage) {
			this.#landingId = landingId;
			this.#key = `${KEY_PREFIX}${landingId}`;
			this.#storage = storage === undefined ? getDefaultStorage() : storage;
		}
		read() {
			const raw = this.#getRaw();
			if (raw === null) {
				return null;
			}
			const data = this.#parse(raw);
			if (data === null) {
				this.clear();
			}
			return data;
		}
		write(data) {
			this.#setRaw(JSON.stringify({
				...data,
				landingId: this.#landingId
			}));
		}
		update(patch) {
			const current = this.read();
			if (current === null) {
				return null;
			}
			const next = {
				...current,
				...patch,
				landingId: this.#landingId
			};
			this.write(next);
			return next;
		}
		clear() {
			memory.delete(this.#key);
			if (this.#storage === null) {
				return;
			}
			try {
				this.#storage.removeItem(this.#key);
			} catch {
				this.#storage = null;
			}
		}
		#getRaw() {
			if (this.#storage !== null) {
				try {
					return this.#storage.getItem(this.#key);
				} catch {
					this.#storage = null;
				}
			}
			return memory.get(this.#key) ?? null;
		}
		#setRaw(raw) {
			if (this.#storage !== null) {
				try {
					this.#storage.setItem(this.#key, raw);
					return;
				} catch {
					this.#dropStorage();
				}
			}
			memory.set(this.#key, raw);
		}
		#dropStorage() {
			const storage = this.#storage;
			this.#storage = null;
			try {
				storage?.removeItem(this.#key);
			} catch {
			}
		}
		#parse(raw) {
			let value = null;
			try {
				value = JSON.parse(raw);
			} catch {
				return null;
			}
			if (!main_core.Type.isPlainObject(value)) {
				return null;
			}
			const data = value;
			const isValid = main_core.Type.isStringFilled(data.turnId) && data.landingId === this.#landingId && main_core.Type.isString(data.dialogId) && isNullOr(data.cycleId, main_core.Type.isString) && isNullOr(data.questionId, main_core.Type.isNumber) && isNullOr(data.temporaryId, main_core.Type.isString) && main_core.Type.isNumber(data.deadline) && main_core.Type.isBoolean(data.stalled) && isNullOr(data.selection, isSelection);
			return isValid ? data : null;
		}
	}

	const HISTORY_SELECTOR = '.landing-ui-panel-top-history';
	const UNDO_SELECTOR = '.landing-ui-panel-top-history-undo';
	const FRAME_SELECTOR = '#landing-view-frame';
	const orEmpty$1 = text => text ?? '';
	const notifyCenter = text => {
		if (main_core.Type.isStringFilled(text)) {
			ui_notification.Center.notify({
				content: main_core.Text.encode(text)
			});
		}
	};
	const announceLive = text => {
		if (main_core.Type.isStringFilled(text)) {
			ui_a11y.LiveAnnouncer.announce(text, 'polite');
		}
	};
	const isFocusable = control => {
		if (control === null) {
			return false;
		}
		const tabIndex = control.getAttribute('tabindex');
		return !control.disabled && control.closest('.landing-ui-disabled') === null && (tabIndex === null || Number.parseInt(tabIndex, 10) >= 0) && control.getClientRects().length > 0;
	};
	class TurnStatus {
		#root;
		#notify;
		#announce;
		#element = null;
		#caption = null;
		#button = null;
		#onUnlock = null;
		constructor(options) {
			this.#root = options.root;
			this.#notify = options.notify ?? notifyCenter;
			this.#announce = options.announce ?? announceLive;
		}
		showActive() {
			this.#show(orEmpty$1(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_STATUS_ACTIVE')), null);
		}
		showApplied() {
			this.#show(orEmpty$1(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_STATUS_APPLIED')), null);
		}
		showStalled(onUnlock) {
			this.#show(orEmpty$1(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_STATUS_STALLED')), onUnlock);
		}
		hide() {
			this.#removeButton();
			this.#releaseFocus(this.#element);
			main_core.Dom.remove(this.#element);
			this.#element = null;
			this.#caption = null;
		}
		notify(text) {
			this.#notify(text);
		}
		announce(text) {
			this.#announce(text);
		}
		setHistoryLock(locked) {
			try {
				const top = this.#root.defaultView?.BX?.Landing?.UI?.Panel?.Top;
				if (main_core.Type.isFunction(top?.setHistoryLock)) {
					top.setHistoryLock(locked);
				}
			} catch {
			}
		}
		#show(caption, onUnlock) {
			if (!this.#mount() || this.#caption === null) {
				return;
			}
			if (this.#caption.textContent !== caption) {
				this.#caption.textContent = caption;
				this.#announce(caption);
			}
			if (onUnlock === null) {
				this.#removeButton();
				return;
			}
			this.#onUnlock = onUnlock;
			if (this.#button === null) {
				this.#button = main_core.Tag.render`
				<button
					type="button"
					class="ui-btn ui-btn-xs ui-btn-light-border landing-markup-ai-turn-status__button"
					data-testid="landing-markup-ai-turn-status-unlock-btn"
				></button>
			`;
				this.#button.textContent = orEmpty$1(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_UNLOCK'));
				main_core.Event.bind(this.#button, 'click', this.#handleUnlock);
				main_core.Dom.append(this.#button, this.#element);
			}
		}
		#mount() {
			if (this.#element !== null && this.#element.isConnected) {
				return true;
			}
			this.hide();
			const history = this.#root.querySelector(HISTORY_SELECTOR);
			if (history === null) {
				return false;
			}
			this.#caption = main_core.Tag.render`
			<span
				class="landing-markup-ai-turn-status__caption"
				data-testid="landing-markup-ai-turn-status-caption"
			></span>
		`;
			this.#element = main_core.Tag.render`
			<div class="landing-markup-ai-turn-status" data-testid="landing-markup-ai-turn-status">
				${this.#caption}
			</div>
		`;
			main_core.Dom.insertAfter(this.#element, history);
			return true;
		}
		#removeButton() {
			this.#onUnlock = null;
			if (this.#button !== null) {
				this.#releaseFocus(this.#button);
				main_core.Event.unbind(this.#button, 'click', this.#handleUnlock);
				main_core.Dom.remove(this.#button);
				this.#button = null;
			}
		}
		#releaseFocus(container) {
			const active = this.#root.activeElement;
			if (container === null || active === null || !container.contains(active)) {
				return;
			}
			const undo = this.#root.querySelector(UNDO_SELECTOR);
			const target = isFocusable(undo) ? undo : this.#root.querySelector(FRAME_SELECTOR);
			if (target === null) {
				active.blur?.();
				return;
			}
			target.focus({
				preventScroll: true
			});
		}
		#handleUnlock = () => {
			const onUnlock = this.#onUnlock;
			if (onUnlock === null) {
				return;
			}
			this.#onUnlock = null;
			onUnlock();
		};
	}

	const EDITOR_WAIT_MS = 10000;
	const SEND_START_WAIT_MS = 10000;
	const MIN_RESUME_MS = 1000;
	const CODE_CYCLE_NOT_FOUND = 'cycle-not-found';
	const CODE_EDITOR_GONE = 'editor-gone';
	const NOT_READY_CODES = new Set(['editing-not-ready', 'editing-preparation-stale']);
	const registry = new Map();
	const orEmpty = text => text ?? '';
	const createDeferred = () => {
		let resolveDeferred = () => {};
		const promise = new Promise(resolve => {
			resolveDeferred = resolve;
		});
		return {
			promise,
			resolve: resolveDeferred
		};
	};
	const toFailure = error => {
		console.error('landing.markup-editor.ai-turn: the editor did not answer', error);
		return {
			ok: false,
			code: 'ai-unavailable',
			message: ''
		};
	};
	const settle = (call, fallback) => {
		try {
			return Promise.resolve(call()).catch(fallback);
		} catch (error) {
			return Promise.resolve(fallback(error));
		}
	};
	const getTopWindow = win => {
		try {
			return win.top;
		} catch {
			return null;
		}
	};
	const getSiteDialogId = win => {
		try {
			const panel = win.BX?.Landing?.AiAssistant?.WidgetPanel?.instance;
			const dialogId = main_core.Type.isFunction(panel?.getSiteDialogId) ? panel.getSiteDialogId() : '';
			return main_core.Type.isString(dialogId) ? dialogId : '';
		} catch {
			return '';
		}
	};
	const createDefaultGate = (controller, win) => new ChatGate({
		controller,
		getSiteDialogId: () => getSiteDialogId(win),
		windows: [win, getTopWindow(win)].filter(item => item !== null)
	});
	class TurnController {
		#options;
		#record;
		#watcher;
		#selection;
		#view;
		#window;
		#now;
		#createTurnId;
		#editorWaitMs;
		#port = null;
		#portGone = null;
		#portWaiters = new Set();
		#abandoned = false;
		#preparing = false;
		#admission = null;
		#resuming = Promise.resolve();
		#closingTurnId = null;
		#closing = null;
		#followUp = null;
		#followUpTimer = null;
		#deadlineTimer = null;
		#sendSource = null;
		#destroyed = false;
		#gate;
		static create(options, deps = {}) {
			registry.get(options.landingId)?.destroy();
			const controller = new TurnController(options, deps);
			registry.set(options.landingId, controller);
			return controller;
		}
		static find(landingId, win = window) {
			if (win === window) {
				return registry.get(landingId) ?? null;
			}
			try {
				const own = win.BX?.Landing?.MarkupEditorAiTurn?.TurnController;
				if (!own || own === TurnController || !main_core.Type.isFunction(own.find)) {
					return null;
				}
				return Reflect.apply(own.find, own, [landingId]);
			} catch {
				return null;
			}
		}
		constructor(options, deps = {}) {
			this.#options = options;
			this.#record = deps.record ?? new TurnRecord(options.landingId);
			this.#watcher = deps.watcher ?? new AnswerWatcher({
				landingId: options.landingId,
				action: options.answerAction
			});
			this.#selection = deps.selection ?? new SelectionContext();
			this.#window = deps.window ?? window;
			this.#view = deps.view ?? new TurnStatus({
				root: this.#window.document
			});
			this.#now = deps.now ?? Date.now;
			this.#createTurnId = deps.createTurnId ?? (() => main_core.Text.getRandom(16));
			this.#editorWaitMs = deps.editorWaitMs ?? EDITOR_WAIT_MS;
			main_core.Event.bind(this.#window, 'pagehide', this.#handlePageHide);
			this.#restore();
			this.#watchDeadline();
			this.#gate = (deps.createGate ?? createDefaultGate)(this, this.#window);
			void this.#gate?.attach();
		}
		getMountAiOptions() {
			const admission = createDeferred();
			this.#admission = admission;
			if (this.#readLive() === null) {
				admission.resolve('idle');
			}
			return {
				features: {
					selectionContext: true,
					requestTimeout: true
				},
				requestTimeoutMs: this.#options.timeoutMs,
				onTimeout: this.#handleTimeout,
				initialAdmission: admission.promise
			};
		}
		attachEditor(port) {
			const gone = createDeferred();
			this.#port = port;
			this.#portGone = gone;
			this.#abandoned = false;
			this.#clearDeadlineTimer();
			this.#releaseWaiters(port);
			const live = this.#readLive();
			if (live === null) {
				this.#resolveAdmission();
			} else {
				this.#resuming = this.#resume(port, live);
			}
			return () => {
				gone.resolve();
				if (this.#port === port) {
					this.#port = null;
					this.#portGone = null;
					this.#watchDeadline();
				}
			};
		}
		markEditorAbandoned() {
			this.#abandoned = true;
			this.#releaseWaiters(null);
			this.#watchDeadline();
		}
		async beforeSend(dialogId, source = null) {
			if (this.#closing !== null) {
				await this.#closing.catch(() => {});
			}
			if (this.#destroyed) {
				return SendDecision.proceed;
			}
			const turn = this.#record.read();
			if (turn !== null) {
				this.#holdFinal(turn.turnId);
				this.#publishForSend(source);
				return SendDecision.proceed;
			}
			if (this.#preparing) {
				return SendDecision.cancelKeepText;
			}
			this.#preparing = true;
			try {
				const decision = await this.#begin(dialogId);
				if (decision === SendDecision.proceed) {
					this.#publishForSend(source);
				}
				return decision;
			} finally {
				this.#preparing = false;
			}
		}
		onSendStarted() {
			this.#clearFollowUpTimer();
		}
		onQuestion(questionId) {
			this.#clearSendSelection();
			this.#dropFollowUp();
			const turn = this.#record.update({
				questionId
			});
			if (turn !== null) {
				this.#watcher.watch(questionId, this.#finalHandler(turn.turnId, questionId));
			}
		}
		onSendFailed() {
			this.#clearSendSelection();
			const turn = this.#record.read();
			if (turn !== null && turn.questionId === null) {
				this.#dropFollowUp();
				void this.#end(turn.turnId, 'cancel', null);
				return;
			}
			this.#releaseFollowUp();
		}
		onBotMessage() {
			if (this.isTurnActive()) {
				this.#watcher.nudge();
			}
		}
		async onPackageApplied() {
			const turn = this.#record.read();
			if (turn === null) {
				return;
			}
			this.#selection.clear();
			if (turn.selection !== null) {
				this.#record.update({
					selection: null
				});
			}
			await this.#reloadHistory();
			const current = this.#record.read();
			if (current?.turnId === turn.turnId && !current.stalled) {
				this.#view.showApplied();
			}
		}
		async onGenerationError() {
			const turn = this.#record.read();
			if (turn !== null) {
				await this.#end(turn.turnId, 'cancel', orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_FAILED')));
			}
		}
		async unlock() {
			const turn = this.#record.read();
			if (turn !== null) {
				await this.#end(turn.turnId, 'cancel', orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_UNLOCKED')));
			}
		}
		isTurnActive() {
			return this.#record.read() !== null;
		}
		getTurnId() {
			return this.#record.read()?.turnId ?? null;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#clearSendSelection();
			this.#dropFollowUp();
			this.#clearDeadlineTimer();
			this.#watcher.stop();
			this.#gate?.detach();
			this.#releaseWaiters(null);
			main_core.Event.unbind(this.#window, 'pagehide', this.#handlePageHide);
			if (registry.get(this.#options.landingId) === this) {
				registry.delete(this.#options.landingId);
			}
		}
		async #begin(dialogId) {
			const port = this.#port ?? (this.#abandoned ? null : await this.#waitForPort());
			if (port === null || this.#destroyed) {
				if (this.#abandoned || this.#destroyed) {
					return SendDecision.proceed;
				}
				this.#view.notify(orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_EDITOR_LOADING')));
				return SendDecision.cancelKeepText;
			}
			const gone = this.#portGone?.promise ?? Promise.resolve();
			const result = await Promise.race([settle(() => port.ai.prepare(), toFailure), gone.then(() => this.#editorGone())]);
			if (this.#port !== port && result.ok) {
				return this.#refuse(this.#editorGone());
			}
			if (!result.ok) {
				const decision = this.#refuse(result);
				if (main_core.Type.isStringFilled(result.cycleId)) {
					await this.#releaseRefusedCycle(port, result.cycleId);
				}
				return decision;
			}
			const selection = toMarkupSelection(result.context, this.#options.landingId);
			this.#selection.publish(selection);
			this.#record.write({
				turnId: this.#createTurnId(),
				landingId: this.#options.landingId,
				dialogId,
				cycleId: result.cycleId,
				questionId: null,
				temporaryId: null,
				deadline: this.#now() + this.#options.timeoutMs,
				stalled: false,
				selection
			});
			this.#view.setHistoryLock(true);
			this.#view.showActive();
			return SendDecision.proceed;
		}
		#editorGone() {
			return {
				ok: false,
				code: CODE_EDITOR_GONE,
				message: ''
			};
		}
		#refuse(failure) {
			if (failure.code === CODE_EDITOR_GONE || NOT_READY_CODES.has(failure.code)) {
				if (main_core.Type.isStringFilled(failure.message)) {
					console.error('landing.markup-editor.ai-turn: the editor is not ready', failure.code, failure.message);
				}
				this.#view.notify(orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_EDITOR_LOADING')));
				return SendDecision.cancelKeepText;
			}
			this.#view.notify(main_core.Type.isStringFilled(failure.message) ? orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_PREPARE_FAILED', {
				'#REASON#': failure.message
			})) : orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_PREPARE_FAILED_NO_REASON')));
			return SendDecision.cancelKeepText;
		}
		async #releaseRefusedCycle(port, cycleId) {
			if (!(await this.#cancelCycle(port, cycleId))) {
				return;
			}
			if (main_core.Type.isFunction(port.restart)) {
				this.#restartEditor(port);
				return;
			}
			await this.#untilGone(port, () => settle(() => port.reload(), () => null), () => null);
		}
		async #cancelCycle(port, cycleId) {
			const cancelled = await this.#untilGone(port, () => settle(() => port.ai.cancel(cycleId, {
				finished: true
			}), toFailure), () => this.#editorGone());
			return !cancelled.ok && cancelled.code !== CODE_CYCLE_NOT_FOUND && cancelled.code !== CODE_EDITOR_GONE;
		}
		#waitForPort() {
			return new Promise(resolve => {
				const waiter = port => {
					clearTimeout(timer);
					this.#portWaiters.delete(waiter);
					resolve(port);
				};
				const timer = setTimeout(() => waiter(null), this.#editorWaitMs);
				this.#portWaiters.add(waiter);
			});
		}
		#releaseWaiters(port) {
			[...this.#portWaiters].forEach(waiter => waiter(port));
		}
		#restore() {
			const turn = this.#readLive();
			if (turn === null) {
				return;
			}
			this.#showTurn(turn);
			this.#watchQuestion(turn);
		}
		async #resume(port, turn) {
			const requestTimeoutMs = Math.max(MIN_RESUME_MS, turn.deadline - this.#now());
			const result = await this.#untilGone(port, () => settle(() => port.ai.resume({
				requestTimeoutMs
			}), toFailure), () => this.#editorGone());
			const current = this.#record.read();
			if (current?.turnId !== turn.turnId || this.#port !== port) {
				if (result.ok && this.#port === port && (await this.#cancelCycle(port, result.cycleId))) {
					this.#restartEditor(port);
				}
				this.#resolveAdmission();
				return;
			}
			if (!result.ok) {
				this.#watcher.stop();
				await this.#finalize(turn.turnId, null);
				return;
			}
			const resumed = this.#record.update({
				cycleId: result.cycleId
			});
			if (resumed === null || this.#closingTurnId === turn.turnId) {
				return;
			}
			this.#selection.publish(resumed.selection);
			this.#showTurn(resumed);
			this.#watchQuestion(resumed);
		}
		#showTurn(turn) {
			this.#view.setHistoryLock(true);
			if (turn.stalled) {
				this.#view.showStalled(this.#handleUnlock);
			} else {
				this.#view.showActive();
			}
		}
		#watchQuestion(turn) {
			if (turn.questionId !== null) {
				this.#watcher.watch(turn.questionId, this.#finalHandler(turn.turnId, turn.questionId));
				this.#watcher.nudge();
			}
		}
		#finalHandler(turnId, questionId) {
			return status => {
				if (this.#record.read()?.questionId !== questionId) {
					return;
				}
				if (this.#followUp?.turnId === turnId) {
					this.#followUp.final = {
						questionId,
						status
					};
					return;
				}
				if (status === 'completed') {
					void this.#end(turnId, 'finish', null);
				} else {
					void this.#end(turnId, 'cancel', orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_FAILED')));
				}
			};
		}
		#end(turnId, mode, message) {
			const turn = this.#record.read();
			if (turn === null || turn.turnId !== turnId || this.#closingTurnId === turnId) {
				return Promise.resolve();
			}
			this.#closingTurnId = turnId;
			const closing = this.#close(turn, mode, message);
			this.#closing = closing;
			return closing.finally(() => {
				if (this.#closing === closing) {
					this.#closing = null;
				}
			});
		}
		async #close(turn, mode, message) {
			const turnId = turn.turnId;
			this.#watcher.stop();
			await this.#resuming;
			const port = this.#port;
			const cycleId = this.#record.read()?.cycleId ?? turn.cycleId;
			let stuck = false;
			if (port !== null && cycleId !== null) {
				const result = await this.#untilGone(port, () => settle(() => mode === 'finish' ? port.ai.finish(cycleId) : port.ai.cancel(cycleId, {
					finished: true
				}), toFailure), () => this.#editorGone());
				stuck = !result.ok && result.code !== CODE_CYCLE_NOT_FOUND && result.code !== CODE_EDITOR_GONE;
				if (stuck && !main_core.Type.isFunction(port.restart)) {
					await this.#untilGone(port, () => settle(() => port.reload(), () => null), () => null);
				}
			}
			await this.#finalize(turnId, message);
			if (stuck && port !== null) {
				this.#restartEditor(port);
			}
		}
		#publishForSend(source) {
			this.#clearSendSelection();
			const selection = source === null || source === this.#window ? null : this.#record.read()?.selection;
			if (main_core.Type.isNil(selection)) {
				return;
			}
			this.#selection.publish(selection, source);
			this.#sendSource = source;
		}
		#clearSendSelection() {
			if (this.#sendSource !== null) {
				this.#selection.clear(this.#sendSource);
				this.#sendSource = null;
			}
		}
		#holdFinal(turnId) {
			if (this.#followUp?.turnId !== turnId) {
				this.#followUp = {
					turnId,
					final: null
				};
			}
			this.#clearFollowUpTimer();
			this.#followUpTimer = setTimeout(() => {
				this.#followUpTimer = null;
				this.#releaseFollowUp();
			}, SEND_START_WAIT_MS);
		}
		#releaseFollowUp() {
			const followUp = this.#followUp;
			this.#dropFollowUp();
			if (followUp?.final) {
				this.#finalHandler(followUp.turnId, followUp.final.questionId)(followUp.final.status);
			}
		}
		#dropFollowUp() {
			this.#clearFollowUpTimer();
			this.#followUp = null;
		}
		#clearFollowUpTimer() {
			if (this.#followUpTimer !== null) {
				clearTimeout(this.#followUpTimer);
				this.#followUpTimer = null;
			}
		}
		async #finalize(turnId, message) {
			if (this.#followUp?.turnId === turnId) {
				this.#dropFollowUp();
			}
			await this.#reloadHistory();
			this.#selection.clear();
			this.#sendSource = null;
			if (this.#record.read()?.turnId === turnId) {
				this.#record.clear();
				this.#clearDeadlineTimer();
			}
			this.#view.setHistoryLock(false);
			this.#view.hide();
			if (main_core.Type.isStringFilled(message)) {
				this.#view.notify(message);
			} else {
				this.#view.announce(orEmpty(main_core.Loc.getMessage('LANDING_MARKUP_AI_TURN_AVAILABLE_ARIA')));
			}
			this.#resolveAdmission();
			if (this.#closingTurnId === turnId) {
				this.#closingTurnId = null;
			}
		}
		#restartEditor(port) {
			if (this.#port !== port || !main_core.Type.isFunction(port.restart)) {
				return;
			}
			try {
				port.restart();
			} catch (error) {
				console.error('landing.markup-editor.ai-turn: the editor was not started over', error);
			}
		}
		async #reloadHistory() {
			const port = this.#port;
			if (port !== null) {
				await this.#untilGone(port, () => settle(() => port.reloadHistory(), () => {}), () => {});
			}
		}
		#untilGone(port, call, onGone) {
			const gone = this.#port === port ? this.#portGone : null;
			if (gone === null) {
				return Promise.resolve(onGone());
			}
			return Promise.race([call(), gone.promise.then(onGone)]);
		}
		#resolveAdmission() {
			this.#admission?.resolve('idle');
			this.#admission = null;
		}
		#readLive() {
			const turn = this.#record.read();
			if (turn !== null && turn.questionId === null && this.#now() >= turn.deadline) {
				this.#record.clear();
				return null;
			}
			return turn;
		}
		#watchDeadline() {
			this.#clearDeadlineTimer();
			const turn = this.#port === null && !this.#destroyed ? this.#record.read() : null;
			if (turn === null || turn.stalled) {
				return;
			}
			this.#deadlineTimer = setTimeout(() => {
				this.#deadlineTimer = null;
				this.#handleDeadline(turn.turnId);
			}, Math.max(0, turn.deadline - this.#now()));
		}
		#clearDeadlineTimer() {
			if (this.#deadlineTimer !== null) {
				clearTimeout(this.#deadlineTimer);
				this.#deadlineTimer = null;
			}
		}
		#handleDeadline(turnId) {
			const turn = this.#record.read();
			if (this.#port !== null || turn?.turnId !== turnId || turn.stalled || this.#closingTurnId === turnId) {
				return;
			}
			this.#record.update({
				stalled: true
			});
			this.#view.showStalled(this.#handleUnlock);
		}
		#handleTimeout = event => {
			const turn = this.#record.read();
			if (turn === null || turn.cycleId !== event?.cycleId) {
				return;
			}
			this.#record.update({
				stalled: true
			});
			this.#view.showStalled(this.#handleUnlock);
		};
		#handleUnlock = () => {
			void this.unlock();
		};
		#handlePageHide = () => {
			this.destroy();
		};
	}

	exports.AnswerWatcher = AnswerWatcher;
	exports.ChatGate = ChatGate;
	exports.SELECTION_NOTE = SELECTION_NOTE;
	exports.SelectionContext = SelectionContext;
	exports.SendDecision = SendDecision;
	exports.TurnController = TurnController;
	exports.TurnRecord = TurnRecord;
	exports.toMarkupSelection = toMarkupSelection;

})(this.BX.Landing.MarkupEditorAiTurn = this.BX.Landing.MarkupEditorAiTurn || {}, BX, BX.UI.PageContext, BX.UI.Accessibility, BX.UI.Notification);
//# sourceMappingURL=ai-turn.bundle.js.map
