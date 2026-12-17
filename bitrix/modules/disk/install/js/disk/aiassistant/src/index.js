import { Event, Loc, Runtime, Type } from 'main.core';

import { FileChatThinkingStatus } from './thinking-status';

export { applyFileChatMenuItemLook, FILE_CHAT_MENU_ITEM_CLASS } from './menu-item';

const DEFAULT_CONFIRMATION_TIMEOUT_MS = 30000;
// The chat is loaded before the panel is asked to show it, so this covers the theme and the widget mount only.
const DEFAULT_PANEL_TIMEOUT_MS = 10000;
// The root of the widget, mounted by the right AI panel into its own container.
const PANEL_WIDGET_SELECTOR = '.right-panel-ai-chat .bx-im-ai-assistant-chat-opener__container';

function createOpenError(message: string, code: string): Error
{
	const error = new Error(message);
	error.code = code;

	return error;
}

export class FileChatCoordinator
{
	static #instance: FileChatCoordinator | null = null;

	#activeIntent: ?Object = null;
	#application: ?Object = null;
	#confirmationInterval: number;
	#confirmationTimeout: number;
	#core: ?Object = null;
	#dialogChangesInFlight: number = 0;
	#generation: number = 0;
	#lifetime: number = 0;
	#lifecycleSubscribed: boolean = false;
	#ownedContext: ?Object = null;
	#pageContext: ?Object = null;
	#panel: ?Object = null;
	#panelTimeout: number;
	#preparePromise: ?Promise<boolean> = null;
	#contextPreparePromise: ?Promise<boolean> = null;
	#ready: boolean = false;
	#requests: Map = new Map();
	#confirmedDialogs: Map = new Map();
	#runtimeWindow: Object = window;
	#sendAnalytics: ?Function = null;
	#thinkingStatus: ?FileChatThinkingStatus = null;
	#unwatch: ?Function = null;
	#stateListeners: Set = new Set();

	#collapseHandler: Function = () => {
		this.#invalidateCurrentIntent();
	};

	#pageHideHandler: Function = (event: PageTransitionEvent) => {
		if (!event.persisted)
		{
			this.dispose();
		}
	};

	constructor(options: {
		confirmationTimeout?: number,
		confirmationInterval?: number,
		panelTimeout?: number,
	} = {})
	{
		this.#confirmationTimeout = options.confirmationTimeout ?? DEFAULT_CONFIRMATION_TIMEOUT_MS;
		this.#confirmationInterval = options.confirmationInterval ?? 50;
		this.#panelTimeout = options.panelTimeout ?? DEFAULT_PANEL_TIMEOUT_MS;
	}

	static getInstance(): FileChatCoordinator
	{
		if (!FileChatCoordinator.#instance)
		{
			FileChatCoordinator.#instance = new FileChatCoordinator();
		}

		return FileChatCoordinator.#instance;
	}

	static reset(): void
	{
		FileChatCoordinator.#instance?.dispose();
		FileChatCoordinator.#instance = null;
	}

	async prepare({ preload = true }: { preload?: boolean } = {}): Promise<boolean>
	{
		if (this.#ready && (!preload || this.#application))
		{
			this.#subscribeLifecycle();

			return true;
		}

		const generation = this.#generation;
		let preparation = null;
		if (preload)
		{
			this.#preparePromise ??= this.#prepare(true);
			preparation = this.#preparePromise;
		}
		else
		{
			this.#contextPreparePromise ??= this.#prepare(false);
			preparation = this.#contextPreparePromise;
		}
		const isReady = await preparation;
		if (isReady && generation === this.#generation)
		{
			this.#subscribeLifecycle();
		}
		else if (!isReady)
		{
			if (preload)
			{
				this.#preparePromise = null;
			}
			else
			{
				this.#contextPreparePromise = null;
			}
		}

		return isReady;
	}

	isReady(): boolean
	{
		return this.#ready;
	}

	isFileChatShown(fileId: number | string): boolean
	{
		const dialogId = this.#confirmedDialogs.get(String(fileId));

		return Boolean(dialogId && this.#ready && this.#isDialogShown(dialogId));
	}

	getConfirmedDialogId(fileId: number | string): ?string
	{
		const dialogId = this.#confirmedDialogs.get(String(fileId));

		return dialogId && this.#ready && this.#core.getStore().state.copilot.widgetDialogId === dialogId
			? dialogId : null;
	}

	registerExistingFileChat(fileId: number | string, chatId: number): void
	{
		if (
			!this.#ready
			|| this.#activeIntent
			|| this.#confirmedDialogs.has(String(fileId))
			|| !Number.isSafeInteger(chatId)
			|| chatId <= 0
		)
		{
			return;
		}

		this.#confirmedDialogs.set(String(fileId), `chat${chatId}`);
		this.#notifyStateListeners();
	}

	resolveFileChatForSend(fileId: number | string, surface: string, sourceContext?: Object): ?string
	{
		const dialogId = this.getConfirmedDialogId(fileId);
		if (dialogId === null)
		{
			return null;
		}

		const currentContext = this.#pageContext.getCustom('disk', 'file');
		if (
			this.#ownedContext?.dialogId !== dialogId
			|| currentContext !== this.#ownedContext.value
			|| (surface === 'html_editor' && sourceContext
				&& (currentContext?.attachedObjectId !== (sourceContext.attachedObjectId ?? null)
					|| currentContext?.uniqueCode !== (sourceContext.uniqueCode ?? null)))
		)
		{
			const value = {
				entityType: 'file',
				objectId: String(fileId),
				...(surface === 'html_editor' ? { htmlEditor: true } : {}),
				...(surface === 'html_editor' && sourceContext ? {
					attachedObjectId: sourceContext.attachedObjectId ?? null,
					uniqueCode: sourceContext.uniqueCode ?? null,
				} : {}),
			};
			this.#pageContext.set('disk', 'file', value);
			this.#setOwnedContext({ dialogId, generation: this.#generation, value });
		}

		return dialogId;
	}

	observeNextMessageSend(dialogId: string, text: string): Promise<'confirmed' | 'rejected' | 'unknown'>
	{
		if (!this.#ready || !this.#core?.getStore?.())
		{
			return Promise.resolve('unknown');
		}

		const store = this.#core.getStore();
		const chatId = store.getters['chats/get'](dialogId, true)?.chatId;
		const userId = this.#core.getUserId?.();
		if (!Number.isInteger(chatId) || !Number.isInteger(userId))
		{
			return Promise.resolve('unknown');
		}

		return new Promise((resolve) => {
			let temporaryId = null;
			let finished = false;
			const finish = (result) => {
				if (finished)
				{
					return;
				}
				finished = true;
				clearTimeout(timeout);
				unsubscribe();
				resolve(result);
			};
			const unsubscribe = store.subscribe(({ type, payload }) => {
				if (temporaryId === null && type === 'messages/store')
				{
					const message = payload.messages?.find((item) => (
						item.chatId === chatId
						&& item.authorId === userId
						&& item.text === text
						&& item.sending === true
					));
					temporaryId = message?.id ?? null;

					return;
				}

				if (temporaryId === null || String(payload?.id) !== String(temporaryId))
				{
					return;
				}

				if (type === 'messages/updateWithId' && Number.isInteger(payload.fields?.id))
				{
					finish('confirmed');
				}
				else if (type === 'messages/update' && payload.fields?.error === true)
				{
					finish('rejected');
				}
			});
			const timeout = setTimeout(() => finish('unknown'), this.#confirmationTimeout);
		});
	}

	subscribeToState(listener: Function): Function
	{
		this.#stateListeners.add(listener);

		return () => this.#stateListeners.delete(listener);
	}

	open({ entryPoint, fileId, surface, sourceContext }: {
		entryPoint: string, fileId: number | string, surface: string, sourceContext?: Object,
	}): Promise
	{
		const entityId = String(fileId);
		const uniqueCode = entryPoint === 'disk.file-chat'
			&& surface === 'html_editor'
			&& Type.isStringFilled(sourceContext?.uniqueCode)
			? sourceContext.uniqueCode
			: null;
		const key = JSON.stringify([entryPoint, entityId, surface, uniqueCode]);
		if (this.#activeIntent?.key === key)
		{
			return this.#activeIntent.promise;
		}

		// The chat on screen keeps its file until the dialog is actually changed: a question sent from it
		// while the next trigger is still asked must go with its own file.
		const previousContext = this.#ownedContext;

		const generation = ++this.#generation;
		const intent = { key, generation, promise: null };
		this.#activeIntent = intent;
		// A finished run must not answer the next click on the same file with its own result.
		intent.promise = this.#runIntent({
			entryPoint,
			entityId,
			surface,
			sourceContext,
			uniqueCode,
			generation,
			previousContext,
		}).finally(() => {
			this.#releaseIntent(intent);
		});

		return intent.promise;
	}

	toggle(options: { entryPoint: string, fileId: number | string, surface: string, sourceContext?: Object }): Promise
	{
		if (this.#activeIntent)
		{
			return this.open(options);
		}

		const dialogId = this.#confirmedDialogs.get(String(options.fileId));
		if (dialogId && this.#ready && this.#isDialogShown(dialogId))
		{
			if (!Type.isFunction(this.#panel.collapse))
			{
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

	cancelPendingOpen(): void
	{
		this.#invalidateCurrentIntent();
	}

	dispose(): void
	{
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

	async getChatEventEmitter(): Promise
	{
		if (!await this.prepare())
		{
			throw new Error('The file chat runtime is unavailable.');
		}
		const runtime = this.#runtimeWindow === window ? Runtime : this.#runtimeWindow.BX.Runtime;
		const { EventEmitter } = await runtime.loadExtension('main.core.events');

		return EventEmitter;
	}

	#resolveRuntimeWindow(): Object
	{
		try
		{
			const host = window.top;
			if (
				host !== window
				&& host.location.origin === window.location.origin
				&& host.BX?.Reflection?.getClass?.('BX.Intranet.Bitrix24.Template')?.getRightPanelAiChat?.()
				&& Type.isFunction(host.BX?.Runtime?.loadExtension)
			)
			{
				return host;
			}
		}
		catch
		{
			// A foreign host cannot supply the panel runtime.
		}

		return window;
	}

	async #prepare(preload: boolean): Promise<boolean>
	{
		const lifetime = this.#lifetime;
		this.#runtimeWindow = this.#resolveRuntimeWindow();
		const runtime = this.#runtimeWindow === window ? Runtime : this.#runtimeWindow.BX.Runtime;
		const notificationLoad = runtime.loadExtension('ui.notification');
		try
		{
			const Template = this.#runtimeWindow.BX.Reflection?.getClass?.('BX.Intranet.Bitrix24.Template');
			const panel = Template?.getRightPanelAiChat?.();

			if (
				!panel
				|| !Type.isFunction(panel.preload)
				|| !Type.isFunction(panel.expand)
				|| !Type.isFunction(panel.isExpanded)
			)
			{
				throw new Error('The top right AI panel is unavailable.');
			}

			// The chat application pulls most of these itself, so it is asked for together with them.
			const [, { PageContext }, { sendTriggerOperationAnalytics }, { Core }, application] = await Promise.all([
				notificationLoad,
				runtime.loadExtension('ui.page-context'),
				runtime.loadExtension('aiassistant.trigger'),
				runtime.loadExtension('im.v2.application.core'),
				preload ? panel.preload() : Promise.resolve(null),
			]);
			if (lifetime !== this.#lifetime)
			{
				return false;
			}

			if (preload && (!application || !Type.isFunction(application.changeDialog)))
			{
				throw new Error('The top right AI application is unavailable.');
			}

			if (!PageContext || !Core?.getStore?.())
			{
				throw new Error('The AI chat context API is unavailable.');
			}

			this.#application = application ?? this.#application;
			this.#core = Core;
			this.#pageContext = PageContext;
			this.#panel = panel;
			this.#sendAnalytics = sendTriggerOperationAnalytics;
			this.#thinkingStatus ??= new FileChatThinkingStatus({
				store: Core.getStore(),
				userId: Core.getUserId?.(),
			});
			this.#ready = true;

			return true;
		}
		catch
		{
			// The click that asked for the chat reports the failure, so the notifications must be in place.
			await notificationLoad.catch(() => {});

			return false;
		}
	}

	async #runIntent({
		entryPoint, entityId, surface, sourceContext, uniqueCode, generation, previousContext,
	}: Object): Promise
	{
		// The chat is prepared by the click: a menu that merely opens must not pull the chat application.
		// A prepared coordinator asks the trigger at once, so a quick second click finds the request in flight.
		if (!this.#application && !await this.prepare())
		{
			return this.#failIntent(
				createOpenError('FileChatCoordinator is not prepared.', 'not_prepared'),
				generation,
				previousContext,
			);
		}

		if (!this.#isCurrentGeneration(generation))
		{
			return null;
		}

		let response = null;
		try
		{
			response = await this.#getTriggerRequest(entryPoint, entityId, uniqueCode);
		}
		catch (error)
		{
			this.#sendTriggerAnalytics({
				entryPoint,
				surface,
				status: `error_${this.#resolveErrorCode(error)}`,
			});

			return this.#failIntent(error, generation, previousContext);
		}

		if (!this.#isCurrentGeneration(generation))
		{
			return null;
		}

		try
		{
			const dialogId = await this.#showChat(response, generation, previousContext);
			if (dialogId === null || !this.#isCurrentGeneration(generation))
			{
				return null;
			}

			const value = {
				entityType: 'file',
				objectId: entityId,
				...(surface === 'html_editor' ? { htmlEditor: true } : {}),
				...(surface === 'html_editor' && sourceContext ? {
					attachedObjectId: sourceContext.attachedObjectId ?? null,
					uniqueCode: sourceContext.uniqueCode ?? null,
				} : {}),
			};
			this.#confirmedDialogs.set(entityId, dialogId);
			this.#pageContext.set('disk', 'file', value);
			this.#setOwnedContext({ dialogId, generation, value });
			this.#sendTriggerAnalytics({ entryPoint, surface, status: 'success' });

			return response;
		}
		catch (error)
		{
			if (this.#isCurrentGeneration(generation))
			{
				this.#sendTriggerAnalytics({
					entryPoint,
					surface,
					status: `error_${this.#resolveErrorCode(error)}`,
				});
			}

			return this.#failIntent(error, generation, previousContext);
		}
	}

	/**
	 * Resolves to the dialog the panel shows, or to null once a newer intent has taken over.
	 */
	async #showChat(response: Object, generation: number, previousContext: ?Object): Promise<?string>
	{
		const chatId = Number(response?.data?.chatId);
		if (!Number.isInteger(chatId) || chatId <= 0)
		{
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
		try
		{
			isChanged = await this.#application.changeDialog({ chatId });
		}
		finally
		{
			this.#dialogChangesInFlight -= 1;
		}

		if (!this.#isCurrentGeneration(generation))
		{
			return null;
		}

		if (isChanged !== true)
		{
			throw createOpenError('The AI chat dialog was not changed.', 'dialog_not_changed');
		}

		if (previousContext && previousContext.dialogId !== dialogId)
		{
			this.#clearOwnedContext(previousContext);
		}

		this.#panel.expand({ chatId });

		const isOpened = await this.#waitUntil(
			() => this.#isDialogOpened(dialogId),
			this.#confirmationTimeout,
			generation,
		);
		if (!this.#isCurrentGeneration(generation))
		{
			return null;
		}

		if (!isOpened)
		{
			throw createOpenError('Timed out while opening the AI chat dialog.', 'dialog_not_opened');
		}

		// The store takes the dialog before the panel shows anything, and expand() loads the theme
		// and mounts the widget later, reporting its failures to the console only.
		const isShown = await this.#waitUntil(
			() => this.#isDialogShown(dialogId),
			this.#panelTimeout,
			generation,
		);
		if (!this.#isCurrentGeneration(generation))
		{
			return null;
		}

		if (!isShown)
		{
			throw createOpenError('The AI panel did not show the chat.', 'panel_not_shown');
		}

		return dialogId;
	}

	#getTriggerRequest(entryPoint: string, entityId: string, uniqueCode: ?string): Promise
	{
		const requestKey = JSON.stringify([entryPoint, entityId, uniqueCode]);
		if (this.#requests.has(requestKey))
		{
			return this.#requests.get(requestKey);
		}

		let request = null;
		try
		{
			request = this.#runtimeWindow.BX.ajax.runAction('aiassistant.api.Trigger.execute', {
				data: {
					triggerCode: entryPoint,
					entityId,
					context: uniqueCode === null ? {} : { contextData: { uniqueCode } },
				},
			});
		}
		catch (error)
		{
			request = Promise.reject(error);
		}

		const trackedRequest = Promise.resolve(request).then(
			(response) => {
				if (this.#requests.get(requestKey) === trackedRequest)
				{
					this.#requests.delete(requestKey);
				}

				return response;
			},
			(error) => {
				if (this.#requests.get(requestKey) === trackedRequest)
				{
					this.#requests.delete(requestKey);
				}

				throw error;
			},
		);
		this.#requests.set(requestKey, trackedRequest);

		return trackedRequest;
	}

	#waitUntil(condition: () => boolean, timeout: number, generation: number): Promise<boolean>
	{
		const startedAt = Date.now();

		return new Promise((resolve) => {
			const check = () => {
				if (!this.#isCurrentGeneration(generation))
				{
					resolve(false);

					return;
				}

				if (condition())
				{
					resolve(true);

					return;
				}

				if (Date.now() - startedAt >= timeout)
				{
					resolve(false);

					return;
				}

				setTimeout(check, this.#confirmationInterval);
			};

			check();
		});
	}

	#isDialogOpened(dialogId: string): boolean
	{
		const getter = this.#core.getStore().getters['copilot/isChatOpenedInWidget'];

		return Type.isFunction(getter) && getter(dialogId) === true;
	}

	#isDialogShown(dialogId: string): boolean
	{
		return this.#isDialogOpened(dialogId)
			&& this.#panel.isExpanded() === true
			&& [...this.#runtimeWindow.document.querySelectorAll(PANEL_WIDGET_SELECTOR)]
				.some((node) => node.getClientRects().length > 0)
		;
	}

	#failIntent(error: Error, generation: number, previousContext: ?Object): Promise
	{
		if (!this.#isCurrentGeneration(generation))
		{
			return Promise.resolve(null);
		}

		this.#restorePreviousContext(previousContext, generation);
		this.#activeIntent = null;
		this.#notifyError();

		return Promise.reject(error);
	}

	#restorePreviousContext(previousContext: ?Object, generation: number): void
	{
		if (!previousContext || !this.#isCurrentGeneration(generation))
		{
			return;
		}

		const currentValue = this.#pageContext.getCustom('disk', 'file');
		if (
			!this.#isDialogOpened(previousContext.dialogId)
			|| (currentValue !== undefined && currentValue !== null)
		)
		{
			return;
		}

		this.#pageContext.set('disk', 'file', previousContext.value);
		this.#setOwnedContext({
			dialogId: previousContext.dialogId,
			generation,
			value: previousContext.value,
		});
	}

	// The chat that holds the file is the one where BitrixGPT is shown thinking over it.
	#setOwnedContext(ownership: ?Object): void
	{
		this.#ownedContext = ownership;
		this.#thinkingStatus?.follow(ownership?.dialogId ?? null);
		this.#notifyStateListeners();
	}

	#notifyStateListeners(): void
	{
		this.#stateListeners.forEach((listener) => listener());
	}

	#clearOwnedContext(ownership: ?Object): void
	{
		if (!ownership || this.#ownedContext !== ownership)
		{
			return;
		}

		if (this.#pageContext?.getCustom?.('disk', 'file') === ownership.value)
		{
			this.#pageContext.delete('disk', 'file');
		}

		this.#setOwnedContext(null);
	}

	#releaseIntent(intent: Object): void
	{
		if (this.#activeIntent === intent)
		{
			this.#activeIntent = null;
		}
	}

	#invalidateCurrentIntent(): void
	{
		this.#clearOwnedContext(this.#ownedContext);
		this.#activeIntent = null;
		this.#generation += 1;
	}

	#isCurrentGeneration(generation: number): boolean
	{
		return this.#generation === generation && this.#activeIntent?.generation === generation;
	}

	#subscribeLifecycle(): void
	{
		if (this.#lifecycleSubscribed)
		{
			return;
		}

		this.#panel.subscribe('onCollapse', this.#collapseHandler);
		Event.bind(window, 'pagehide', this.#pageHideHandler);

		const store = this.#core.getStore();
		this.#unwatch = store.watch(
			(state, getters) => {
				const getter = getters['copilot/isChatOpenedInWidget'];
				if (!Type.isFunction(getter))
				{
					return true;
				}

				// The getter reads the widget dialog id only inside the closure it hands out,
				// so the closure is called on every run, ownership or not: a run that skips it
				// leaves the watcher without dependencies and it is never run again.
				const ownership = this.#ownedContext;
				const isOwnedDialogOpened = getter(ownership?.dialogId ?? '') === true;
				const shownDialogs = [...this.#confirmedDialogs.values()].filter((dialogId) => getter(dialogId) === true);

				return JSON.stringify([!ownership || isOwnedDialogOpened, shownDialogs]);
			},
			() => {
				this.#notifyStateListeners();
				const ownership = this.#ownedContext;
				const activeDialogId = store.state.copilot.widgetDialogId;
				if (!ownership || !activeDialogId || activeDialogId === ownership.dialogId)
				{
					return;
				}

				// Our own change takes the widget away from the owned chat: its file leaves with it,
				// and the intent that asked for the change goes on.
				if (this.#dialogChangesInFlight > 0)
				{
					this.#clearOwnedContext(this.#ownedContext);

					return;
				}

				this.#invalidateCurrentIntent();
			},
		);
		this.#lifecycleSubscribed = true;
	}

	#unsubscribeLifecycle(): void
	{
		if (!this.#lifecycleSubscribed)
		{
			return;
		}

		this.#panel?.unsubscribe?.('onCollapse', this.#collapseHandler);
		Event.unbind(window, 'pagehide', this.#pageHideHandler);
		this.#unwatch?.();
		this.#unwatch = null;
		this.#lifecycleSubscribed = false;
	}

	#sendTriggerAnalytics({ entryPoint, surface, status }: Object): void
	{
		if (!Type.isFunction(this.#sendAnalytics))
		{
			return;
		}

		this.#sendAnalytics({
			event: 'button_click',
			triggerId: entryPoint,
			status,
			section: 'disk',
			subSection: surface,
		});
	}

	#resolveErrorCode(error: Object): string
	{
		const code = error?.errors?.[0]?.code ?? error?.code;

		return code ? String(code) : 'unknown';
	}

	#notifyError(): void
	{
		this.#runtimeWindow.BX.UI?.Notification?.Center?.notify?.({
			content: Loc.getMessage('DISK_AIASSISTANT_FILE_CHAT_ERROR'),
		});
	}
}

export const fileChatCoordinator = FileChatCoordinator.getInstance();
