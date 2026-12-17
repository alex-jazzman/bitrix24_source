/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core) {
	'use strict';

	// The dialog status never shows the typing of the BitrixGPT bot, and the bot types for 60 seconds at most,
	// so the badge is a record of its own, under an id that no user and no bot has.
	const THINKING_RECORD_ID = 'disk-file-chat-thinking';
	const THINKING_PHRASE_CODE = 'DISK_AIASSISTANT_FILE_CHAT_THINKING';
	const WRITING_ACTION = 'writing';
	// The progress lines of the assistant come from the system and are not its answer.
	const SYSTEM_AUTHOR_ID = 0;
	// The messenger gives up the BitrixGPT reasoning of a question this old: no answer is coming anymore.
	const DEFAULT_STALE_AFTER_MS = 15 * 60 * 1000;

	/**
	 * "BitrixGPT is thinking" in the status line of one dialog, from the moment the latest question
	 * lands in the store until the assistant answers it or the question fails to be sent.
	 */
	class FileChatThinkingStatus {
		// Questions the assistant has already reacted to, by the moment and the text: the store gives
		// a question a new id once the server confirms it, and both of these stay.
		#answeredQuestions = new Set();
		#dialogId = null;
		#shownDialogId = null;
		#staleAfter;
		#staleTimer = null;
		#store;
		#unwatch = null;
		#userId;
		constructor({
			store,
			userId,
			staleAfter
		}) {
			this.#store = store;
			this.#userId = Number(userId);
			this.#staleAfter = staleAfter ?? DEFAULT_STALE_AFTER_MS;
		}
		follow(dialogId) {
			if (dialogId === this.#dialogId) {
				return;
			}
			this.#stopFollowing();
			if (!dialogId) {
				return;
			}
			this.#dialogId = dialogId;
			// The value is the question itself: a new one wakes the badge up even after the old one went stale.
			this.#unwatch = this.#store.watch(() => this.#findUnansweredQuestion(dialogId)?.id ?? null, () => this.#update());
			this.#update();
		}
		dispose() {
			this.follow(null);
		}
		#stopFollowing() {
			this.#unwatch?.();
			this.#unwatch = null;
			this.#dialogId = null;
			this.#answeredQuestions.clear();
			this.#clearStaleTimer();
			this.#hide();
		}
		#update() {
			this.#clearStaleTimer();
			const question = this.#findUnansweredQuestion(this.#dialogId);
			const staleIn = question ? this.#getSentAt(question) + this.#staleAfter - Date.now() : 0;
			if (staleIn <= 0) {
				this.#hide();
				return;
			}
			this.#show(this.#dialogId);
			this.#staleTimer = setTimeout(() => this.#update(), staleIn);
		}
		#findUnansweredQuestion(dialogId) {
			const getters = this.#store.getters;
			const chatId = getters['chats/get']?.(dialogId)?.chatId;
			const messages = chatId ? getters['messages/getByChatId']?.(chatId) ?? [] : [];
			let isAnswered = false;
			for (let index = messages.length - 1; index >= 0; index--) {
				const message = messages[index];
				const authorId = Number(message.authorId);
				if (message.isDeleted === true || authorId === SYSTEM_AUTHOR_ID) {
					continue;
				}
				if (authorId !== this.#userId) {
					// The answer, an error of the assistant or its own "thinking" bubble, which the server
					// deletes right before the answer: the question it follows must not get the badge back.
					isAnswered = true;
					continue;
				}
				if (isAnswered) {
					this.#answeredQuestions.add(this.#getQuestionKey(message));
					return null;
				}
				const isOpen = message.error !== true && !this.#answeredQuestions.has(this.#getQuestionKey(message));
				return isOpen ? message : null;
			}
			return null;
		}
		#getQuestionKey(message) {
			return `${this.#getSentAt(message)}|${message.text ?? ''}`;
		}
		#getSentAt(message) {
			const sentAt = message.date instanceof Date ? message.date.getTime() : Number.NaN;
			return Number.isFinite(sentAt) ? sentAt : Date.now();
		}
		#show(dialogId) {
			if (this.#shownDialogId === dialogId) {
				return;
			}
			this.#hide();
			void this.#store.dispatch('chats/inputActions/start', {
				dialogId,
				type: WRITING_ACTION,
				userId: THINKING_RECORD_ID,
				userName: this.#store.getters['copilot/getName'] ?? '',
				statusMessageCode: THINKING_PHRASE_CODE,
				duration: null
			});
			this.#shownDialogId = dialogId;
		}
		#hide() {
			if (!this.#shownDialogId) {
				return;
			}
			void this.#store.dispatch('chats/inputActions/stop', {
				dialogId: this.#shownDialogId,
				userId: THINKING_RECORD_ID
			});
			this.#shownDialogId = null;
		}
		#clearStaleTimer() {
			clearTimeout(this.#staleTimer);
			this.#staleTimer = null;
		}
	}

	const FILE_CHAT_MENU_ITEM_CLASS = 'disk-aiassistant-file-chat-menu-item';

	/**
	 * Gives the BitrixGPT action of a file menu its title and look. The folder list, its tile view
	 * and Documents all build the item here, so the three menus cannot drift apart. The tile menu
	 * prepares the same action on every opening, so applying the look again changes nothing.
	 */
	function applyFileChatMenuItemLook(item) {
		const title = main_core.Loc.getMessage('DISK_AIASSISTANT_FILE_CHAT_MENU');
		const classes = new Set(main_core.Type.isStringFilled(item.className) ? item.className.split(' ') : []);
		classes.delete('');
		classes.add(FILE_CHAT_MENU_ITEM_CLASS);

		// An element, not markup: the menu reads the text of an element for typeahead, and the title
		// goes in as text, so nothing in the phrase can turn into markup.
		const content = main_core.Dom.create('span', {
			props: {
				className: `${FILE_CHAT_MENU_ITEM_CLASS}-title`
			},
			text: title
		});
		return Object.assign(item, {
			text: title,
			html: content,
			className: [...classes].join(' ')
		});
	}

	const DEFAULT_CONFIRMATION_TIMEOUT_MS = 30000;
	// The chat is loaded before the panel is asked to show it, so this covers the theme and the widget mount only.
	const DEFAULT_PANEL_TIMEOUT_MS = 10000;
	// The root of the widget, mounted by the right AI panel into its own container.
	const PANEL_WIDGET_SELECTOR = '.right-panel-ai-chat .bx-im-ai-assistant-chat-opener__container';
	function createOpenError(message, code) {
		const error = new Error(message);
		error.code = code;
		return error;
	}
	class FileChatCoordinator {
		static #instance = null;
		#activeIntent = null;
		#application = null;
		#confirmationInterval;
		#confirmationTimeout;
		#core = null;
		#dialogChangesInFlight = 0;
		#generation = 0;
		#lifetime = 0;
		#lifecycleSubscribed = false;
		#ownedContext = null;
		#pageContext = null;
		#panel = null;
		#panelTimeout;
		#preparePromise = null;
		#contextPreparePromise = null;
		#ready = false;
		#requests = new Map();
		#confirmedDialogs = new Map();
		#runtimeWindow = window;
		#sendAnalytics = null;
		#thinkingStatus = null;
		#unwatch = null;
		#stateListeners = new Set();
		#collapseHandler = () => {
			this.#invalidateCurrentIntent();
		};
		#pageHideHandler = event => {
			if (!event.persisted) {
				this.dispose();
			}
		};
		constructor(options = {}) {
			this.#confirmationTimeout = options.confirmationTimeout ?? DEFAULT_CONFIRMATION_TIMEOUT_MS;
			this.#confirmationInterval = options.confirmationInterval ?? 50;
			this.#panelTimeout = options.panelTimeout ?? DEFAULT_PANEL_TIMEOUT_MS;
		}
		static getInstance() {
			if (!FileChatCoordinator.#instance) {
				FileChatCoordinator.#instance = new FileChatCoordinator();
			}
			return FileChatCoordinator.#instance;
		}
		static reset() {
			FileChatCoordinator.#instance?.dispose();
			FileChatCoordinator.#instance = null;
		}
		async prepare({
			preload = true
		} = {}) {
			if (this.#ready && (!preload || this.#application)) {
				this.#subscribeLifecycle();
				return true;
			}
			const generation = this.#generation;
			let preparation = null;
			if (preload) {
				this.#preparePromise ??= this.#prepare(true);
				preparation = this.#preparePromise;
			} else {
				this.#contextPreparePromise ??= this.#prepare(false);
				preparation = this.#contextPreparePromise;
			}
			const isReady = await preparation;
			if (isReady && generation === this.#generation) {
				this.#subscribeLifecycle();
			} else if (!isReady) {
				if (preload) {
					this.#preparePromise = null;
				} else {
					this.#contextPreparePromise = null;
				}
			}
			return isReady;
		}
		isReady() {
			return this.#ready;
		}
		isFileChatShown(fileId) {
			const dialogId = this.#confirmedDialogs.get(String(fileId));
			return Boolean(dialogId && this.#ready && this.#isDialogShown(dialogId));
		}
		getConfirmedDialogId(fileId) {
			const dialogId = this.#confirmedDialogs.get(String(fileId));
			return dialogId && this.#ready && this.#core.getStore().state.copilot.widgetDialogId === dialogId ? dialogId : null;
		}
		registerExistingFileChat(fileId, chatId) {
			if (!this.#ready || this.#activeIntent || this.#confirmedDialogs.has(String(fileId)) || !Number.isSafeInteger(chatId) || chatId <= 0) {
				return;
			}
			this.#confirmedDialogs.set(String(fileId), `chat${chatId}`);
			this.#notifyStateListeners();
		}
		resolveFileChatForSend(fileId, surface, sourceContext) {
			const dialogId = this.getConfirmedDialogId(fileId);
			if (dialogId === null) {
				return null;
			}
			const currentContext = this.#pageContext.getCustom('disk', 'file');
			if (this.#ownedContext?.dialogId !== dialogId || currentContext !== this.#ownedContext.value || surface === 'html_editor' && sourceContext && (currentContext?.attachedObjectId !== (sourceContext.attachedObjectId ?? null) || currentContext?.uniqueCode !== (sourceContext.uniqueCode ?? null))) {
				const value = {
					entityType: 'file',
					objectId: String(fileId),
					...(surface === 'html_editor' ? {
						htmlEditor: true
					} : {}),
					...(surface === 'html_editor' && sourceContext ? {
						attachedObjectId: sourceContext.attachedObjectId ?? null,
						uniqueCode: sourceContext.uniqueCode ?? null
					} : {})
				};
				this.#pageContext.set('disk', 'file', value);
				this.#setOwnedContext({
					dialogId,
					generation: this.#generation,
					value
				});
			}
			return dialogId;
		}
		observeNextMessageSend(dialogId, text) {
			if (!this.#ready || !this.#core?.getStore?.()) {
				return Promise.resolve('unknown');
			}
			const store = this.#core.getStore();
			const chatId = store.getters['chats/get'](dialogId, true)?.chatId;
			const userId = this.#core.getUserId?.();
			if (!Number.isInteger(chatId) || !Number.isInteger(userId)) {
				return Promise.resolve('unknown');
			}
			return new Promise(resolve => {
				let temporaryId = null;
				let finished = false;
				const finish = result => {
					if (finished) {
						return;
					}
					finished = true;
					clearTimeout(timeout);
					unsubscribe();
					resolve(result);
				};
				const unsubscribe = store.subscribe(({
					type,
					payload
				}) => {
					if (temporaryId === null && type === 'messages/store') {
						const message = payload.messages?.find(item => item.chatId === chatId && item.authorId === userId && item.text === text && item.sending === true);
						temporaryId = message?.id ?? null;
						return;
					}
					if (temporaryId === null || String(payload?.id) !== String(temporaryId)) {
						return;
					}
					if (type === 'messages/updateWithId' && Number.isInteger(payload.fields?.id)) {
						finish('confirmed');
					} else if (type === 'messages/update' && payload.fields?.error === true) {
						finish('rejected');
					}
				});
				const timeout = setTimeout(() => finish('unknown'), this.#confirmationTimeout);
			});
		}
		subscribeToState(listener) {
			this.#stateListeners.add(listener);
			return () => this.#stateListeners.delete(listener);
		}
		open({
			entryPoint,
			fileId,
			surface,
			sourceContext
		}) {
			const entityId = String(fileId);
			const uniqueCode = entryPoint === 'disk.file-chat' && surface === 'html_editor' && main_core.Type.isStringFilled(sourceContext?.uniqueCode) ? sourceContext.uniqueCode : null;
			const key = JSON.stringify([entryPoint, entityId, surface, uniqueCode]);
			if (this.#activeIntent?.key === key) {
				return this.#activeIntent.promise;
			}

			// The chat on screen keeps its file until the dialog is actually changed: a question sent from it
			// while the next trigger is still asked must go with its own file.
			const previousContext = this.#ownedContext;
			const generation = ++this.#generation;
			const intent = {
				key,
				generation,
				promise: null
			};
			this.#activeIntent = intent;
			// A finished run must not answer the next click on the same file with its own result.
			intent.promise = this.#runIntent({
				entryPoint,
				entityId,
				surface,
				sourceContext,
				uniqueCode,
				generation,
				previousContext
			}).finally(() => {
				this.#releaseIntent(intent);
			});
			return intent.promise;
		}
		toggle(options) {
			if (this.#activeIntent) {
				return this.open(options);
			}
			const dialogId = this.#confirmedDialogs.get(String(options.fileId));
			if (dialogId && this.#ready && this.#isDialogShown(dialogId)) {
				if (!main_core.Type.isFunction(this.#panel.collapse)) {
					this.#notifyError();
					return Promise.reject(createOpenError('The AI panel cannot collapse.', 'not_prepared'));
				}
				this.cancelPendingOpen();
				this.#panel.collapse();
				this.#notifyStateListeners();
				return Promise.resolve(null);
			}
			return this.open(options);
		}
		cancelPendingOpen() {
			this.#invalidateCurrentIntent();
		}
		dispose() {
			this.#lifetime += 1;
			this.#invalidateCurrentIntent();
			this.#unsubscribeLifecycle();
			this.#thinkingStatus?.dispose();
			this.#thinkingStatus = null;
			this.#ready = false;
			this.#preparePromise = null;
			this.#contextPreparePromise = null;
			this.#application = null;
			this.#core = null;
			this.#pageContext = null;
			this.#panel = null;
			this.#sendAnalytics = null;
			this.#requests.clear();
			this.#confirmedDialogs.clear();
			this.#notifyStateListeners();
		}
		async getChatEventEmitter() {
			if (!(await this.prepare())) {
				throw new Error('The file chat runtime is unavailable.');
			}
			const runtime = this.#runtimeWindow === window ? main_core.Runtime : this.#runtimeWindow.BX.Runtime;
			const {
				EventEmitter
			} = await runtime.loadExtension('main.core.events');
			return EventEmitter;
		}
		#resolveRuntimeWindow() {
			try {
				const host = window.top;
				if (host !== window && host.location.origin === window.location.origin && host.BX?.Reflection?.getClass?.('BX.Intranet.Bitrix24.Template')?.getRightPanelAiChat?.() && main_core.Type.isFunction(host.BX?.Runtime?.loadExtension)) {
					return host;
				}
			} catch {
				// A foreign host cannot supply the panel runtime.
			}
			return window;
		}
		async #prepare(preload) {
			const lifetime = this.#lifetime;
			this.#runtimeWindow = this.#resolveRuntimeWindow();
			const runtime = this.#runtimeWindow === window ? main_core.Runtime : this.#runtimeWindow.BX.Runtime;
			const notificationLoad = runtime.loadExtension('ui.notification');
			try {
				const Template = this.#runtimeWindow.BX.Reflection?.getClass?.('BX.Intranet.Bitrix24.Template');
				const panel = Template?.getRightPanelAiChat?.();
				if (!panel || !main_core.Type.isFunction(panel.preload) || !main_core.Type.isFunction(panel.expand) || !main_core.Type.isFunction(panel.isExpanded)) {
					throw new Error('The top right AI panel is unavailable.');
				}

				// The chat application pulls most of these itself, so it is asked for together with them.
				const [, {
					PageContext
				}, {
					sendTriggerOperationAnalytics
				}, {
					Core
				}, application] = await Promise.all([notificationLoad, runtime.loadExtension('ui.page-context'), runtime.loadExtension('aiassistant.trigger'), runtime.loadExtension('im.v2.application.core'), preload ? panel.preload() : Promise.resolve(null)]);
				if (lifetime !== this.#lifetime) {
					return false;
				}
				if (preload && (!application || !main_core.Type.isFunction(application.changeDialog))) {
					throw new Error('The top right AI application is unavailable.');
				}
				if (!PageContext || !Core?.getStore?.()) {
					throw new Error('The AI chat context API is unavailable.');
				}
				this.#application = application ?? this.#application;
				this.#core = Core;
				this.#pageContext = PageContext;
				this.#panel = panel;
				this.#sendAnalytics = sendTriggerOperationAnalytics;
				this.#thinkingStatus ??= new FileChatThinkingStatus({
					store: Core.getStore(),
					userId: Core.getUserId?.()
				});
				this.#ready = true;
				return true;
			} catch {
				// The click that asked for the chat reports the failure, so the notifications must be in place.
				await notificationLoad.catch(() => {});
				return false;
			}
		}
		async #runIntent({
			entryPoint,
			entityId,
			surface,
			sourceContext,
			uniqueCode,
			generation,
			previousContext
		}) {
			// The chat is prepared by the click: a menu that merely opens must not pull the chat application.
			// A prepared coordinator asks the trigger at once, so a quick second click finds the request in flight.
			if (!this.#application && !(await this.prepare())) {
				return this.#failIntent(createOpenError('FileChatCoordinator is not prepared.', 'not_prepared'), generation, previousContext);
			}
			if (!this.#isCurrentGeneration(generation)) {
				return null;
			}
			let response = null;
			try {
				response = await this.#getTriggerRequest(entryPoint, entityId, uniqueCode);
			} catch (error) {
				this.#sendTriggerAnalytics({
					entryPoint,
					surface,
					status: `error_${this.#resolveErrorCode(error)}`
				});
				return this.#failIntent(error, generation, previousContext);
			}
			if (!this.#isCurrentGeneration(generation)) {
				return null;
			}
			try {
				const dialogId = await this.#showChat(response, generation, previousContext);
				if (dialogId === null || !this.#isCurrentGeneration(generation)) {
					return null;
				}
				const value = {
					entityType: 'file',
					objectId: entityId,
					...(surface === 'html_editor' ? {
						htmlEditor: true
					} : {}),
					...(surface === 'html_editor' && sourceContext ? {
						attachedObjectId: sourceContext.attachedObjectId ?? null,
						uniqueCode: sourceContext.uniqueCode ?? null
					} : {})
				};
				this.#confirmedDialogs.set(entityId, dialogId);
				this.#pageContext.set('disk', 'file', value);
				this.#setOwnedContext({
					dialogId,
					generation,
					value
				});
				this.#sendTriggerAnalytics({
					entryPoint,
					surface,
					status: 'success'
				});
				return response;
			} catch (error) {
				if (this.#isCurrentGeneration(generation)) {
					this.#sendTriggerAnalytics({
						entryPoint,
						surface,
						status: `error_${this.#resolveErrorCode(error)}`
					});
				}
				return this.#failIntent(error, generation, previousContext);
			}
		}

		/**
		 * Resolves to the dialog the panel shows, or to null once a newer intent has taken over.
		 */
		async #showChat(response, generation, previousContext) {
			const chatId = Number(response?.data?.chatId);
			if (!Number.isInteger(chatId) || chatId <= 0) {
				throw createOpenError('The trigger did not return a valid chat ID.', 'invalid_chat_id');
			}
			const dialogId = `chat${chatId}`;
			// The panel navigates on its own the moment it is expanded: a collapsed one mounts
			// the widget and resolves its initial chat, an expanded one calls changeDialog for
			// itself. Either navigation starts later and replaces ours, so the chat is changed
			// first and confirmed, and only then the panel is opened on the chat it already holds.
			// changeDialog() loads the new chat first and the old one stays on screen meanwhile, so the old
			// file is released only when the widget leaves its dialog: the store watcher does it while the
			// change is in flight, and whatever is left is released once the change is confirmed.
			let isChanged = false;
			this.#dialogChangesInFlight += 1;
			try {
				isChanged = await this.#application.changeDialog({
					chatId
				});
			} finally {
				this.#dialogChangesInFlight -= 1;
			}
			if (!this.#isCurrentGeneration(generation)) {
				return null;
			}
			if (isChanged !== true) {
				throw createOpenError('The AI chat dialog was not changed.', 'dialog_not_changed');
			}
			if (previousContext && previousContext.dialogId !== dialogId) {
				this.#clearOwnedContext(previousContext);
			}
			this.#panel.expand({
				chatId
			});
			const isOpened = await this.#waitUntil(() => this.#isDialogOpened(dialogId), this.#confirmationTimeout, generation);
			if (!this.#isCurrentGeneration(generation)) {
				return null;
			}
			if (!isOpened) {
				throw createOpenError('Timed out while opening the AI chat dialog.', 'dialog_not_opened');
			}

			// The store takes the dialog before the panel shows anything, and expand() loads the theme
			// and mounts the widget later, reporting its failures to the console only.
			const isShown = await this.#waitUntil(() => this.#isDialogShown(dialogId), this.#panelTimeout, generation);
			if (!this.#isCurrentGeneration(generation)) {
				return null;
			}
			if (!isShown) {
				throw createOpenError('The AI panel did not show the chat.', 'panel_not_shown');
			}
			return dialogId;
		}
		#getTriggerRequest(entryPoint, entityId, uniqueCode) {
			const requestKey = JSON.stringify([entryPoint, entityId, uniqueCode]);
			if (this.#requests.has(requestKey)) {
				return this.#requests.get(requestKey);
			}
			let request = null;
			try {
				request = this.#runtimeWindow.BX.ajax.runAction('aiassistant.api.Trigger.execute', {
					data: {
						triggerCode: entryPoint,
						entityId,
						context: uniqueCode === null ? {} : {
							contextData: {
								uniqueCode
							}
						}
					}
				});
			} catch (error) {
				request = Promise.reject(error);
			}
			const trackedRequest = Promise.resolve(request).then(response => {
				if (this.#requests.get(requestKey) === trackedRequest) {
					this.#requests.delete(requestKey);
				}
				return response;
			}, error => {
				if (this.#requests.get(requestKey) === trackedRequest) {
					this.#requests.delete(requestKey);
				}
				throw error;
			});
			this.#requests.set(requestKey, trackedRequest);
			return trackedRequest;
		}
		#waitUntil(condition, timeout, generation) {
			const startedAt = Date.now();
			return new Promise(resolve => {
				const check = () => {
					if (!this.#isCurrentGeneration(generation)) {
						resolve(false);
						return;
					}
					if (condition()) {
						resolve(true);
						return;
					}
					if (Date.now() - startedAt >= timeout) {
						resolve(false);
						return;
					}
					setTimeout(check, this.#confirmationInterval);
				};
				check();
			});
		}
		#isDialogOpened(dialogId) {
			const getter = this.#core.getStore().getters['copilot/isChatOpenedInWidget'];
			return main_core.Type.isFunction(getter) && getter(dialogId) === true;
		}
		#isDialogShown(dialogId) {
			return this.#isDialogOpened(dialogId) && this.#panel.isExpanded() === true && [...this.#runtimeWindow.document.querySelectorAll(PANEL_WIDGET_SELECTOR)].some(node => node.getClientRects().length > 0);
		}
		#failIntent(error, generation, previousContext) {
			if (!this.#isCurrentGeneration(generation)) {
				return Promise.resolve(null);
			}
			this.#restorePreviousContext(previousContext, generation);
			this.#activeIntent = null;
			this.#notifyError();
			return Promise.reject(error);
		}
		#restorePreviousContext(previousContext, generation) {
			if (!previousContext || !this.#isCurrentGeneration(generation)) {
				return;
			}
			const currentValue = this.#pageContext.getCustom('disk', 'file');
			if (!this.#isDialogOpened(previousContext.dialogId) || currentValue !== undefined && currentValue !== null) {
				return;
			}
			this.#pageContext.set('disk', 'file', previousContext.value);
			this.#setOwnedContext({
				dialogId: previousContext.dialogId,
				generation,
				value: previousContext.value
			});
		}

		// The chat that holds the file is the one where BitrixGPT is shown thinking over it.
		#setOwnedContext(ownership) {
			this.#ownedContext = ownership;
			this.#thinkingStatus?.follow(ownership?.dialogId ?? null);
			this.#notifyStateListeners();
		}
		#notifyStateListeners() {
			this.#stateListeners.forEach(listener => listener());
		}
		#clearOwnedContext(ownership) {
			if (!ownership || this.#ownedContext !== ownership) {
				return;
			}
			if (this.#pageContext?.getCustom?.('disk', 'file') === ownership.value) {
				this.#pageContext.delete('disk', 'file');
			}
			this.#setOwnedContext(null);
		}
		#releaseIntent(intent) {
			if (this.#activeIntent === intent) {
				this.#activeIntent = null;
			}
		}
		#invalidateCurrentIntent() {
			this.#clearOwnedContext(this.#ownedContext);
			this.#activeIntent = null;
			this.#generation += 1;
		}
		#isCurrentGeneration(generation) {
			return this.#generation === generation && this.#activeIntent?.generation === generation;
		}
		#subscribeLifecycle() {
			if (this.#lifecycleSubscribed) {
				return;
			}
			this.#panel.subscribe('onCollapse', this.#collapseHandler);
			main_core.Event.bind(window, 'pagehide', this.#pageHideHandler);
			const store = this.#core.getStore();
			this.#unwatch = store.watch((state, getters) => {
				const getter = getters['copilot/isChatOpenedInWidget'];
				if (!main_core.Type.isFunction(getter)) {
					return true;
				}

				// The getter reads the widget dialog id only inside the closure it hands out,
				// so the closure is called on every run, ownership or not: a run that skips it
				// leaves the watcher without dependencies and it is never run again.
				const ownership = this.#ownedContext;
				const isOwnedDialogOpened = getter(ownership?.dialogId ?? '') === true;
				const shownDialogs = [...this.#confirmedDialogs.values()].filter(dialogId => getter(dialogId) === true);
				return JSON.stringify([!ownership || isOwnedDialogOpened, shownDialogs]);
			}, () => {
				this.#notifyStateListeners();
				const ownership = this.#ownedContext;
				const activeDialogId = store.state.copilot.widgetDialogId;
				if (!ownership || !activeDialogId || activeDialogId === ownership.dialogId) {
					return;
				}

				// Our own change takes the widget away from the owned chat: its file leaves with it,
				// and the intent that asked for the change goes on.
				if (this.#dialogChangesInFlight > 0) {
					this.#clearOwnedContext(this.#ownedContext);
					return;
				}
				this.#invalidateCurrentIntent();
			});
			this.#lifecycleSubscribed = true;
		}
		#unsubscribeLifecycle() {
			if (!this.#lifecycleSubscribed) {
				return;
			}
			this.#panel?.unsubscribe?.('onCollapse', this.#collapseHandler);
			main_core.Event.unbind(window, 'pagehide', this.#pageHideHandler);
			this.#unwatch?.();
			this.#unwatch = null;
			this.#lifecycleSubscribed = false;
		}
		#sendTriggerAnalytics({
			entryPoint,
			surface,
			status
		}) {
			if (!main_core.Type.isFunction(this.#sendAnalytics)) {
				return;
			}
			this.#sendAnalytics({
				event: 'button_click',
				triggerId: entryPoint,
				status,
				section: 'disk',
				subSection: surface
			});
		}
		#resolveErrorCode(error) {
			const code = error?.errors?.[0]?.code ?? error?.code;
			return code ? String(code) : 'unknown';
		}
		#notifyError() {
			this.#runtimeWindow.BX.UI?.Notification?.Center?.notify?.({
				content: main_core.Loc.getMessage('DISK_AIASSISTANT_FILE_CHAT_ERROR')
			});
		}
	}
	const fileChatCoordinator = FileChatCoordinator.getInstance();

	exports.FILE_CHAT_MENU_ITEM_CLASS = FILE_CHAT_MENU_ITEM_CLASS;
	exports.FileChatCoordinator = FileChatCoordinator;
	exports.applyFileChatMenuItemLook = applyFileChatMenuItemLook;
	exports.fileChatCoordinator = fileChatCoordinator;

})(this.BX.Disk.AiAssistant = this.BX.Disk.AiAssistant || {}, BX);
//# sourceMappingURL=aiassistant.bundle.js.map
