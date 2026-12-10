import { Event as EventManager, Loc, Runtime } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { EventType } from 'im.v2.const';

import { type HtmlEditorStartupResult } from '../editor-application';
import { createHtmlChatIntent } from './chat-intent';

type Coordinator = {
	prepare?(options?: { preload?: boolean }): Promise<boolean>,
	open(options: ChatOptions): Promise<unknown>,
	toggle(options: ChatOptions): Promise<unknown>,
	cancelPendingOpen(): void,
	isFileChatShown?(fileId: number): boolean,
	getConfirmedDialogId?(fileId: number): string | null,
	registerExistingFileChat?(fileId: number, chatId: number): void,
	resolveFileChatForSend?(fileId: number, surface: string, sourceContext?: SourceContext): string | null,
	observeNextMessageSend?(dialogId: string, text: string): Promise<'confirmed' | 'rejected' | 'unknown'>,
	subscribeToState?(listener: () => void): () => void,
};
type ChatExtension = { fileChatCoordinator: Coordinator };
type SourceContext = { attachedObjectId?: number | null, uniqueCode?: string | null };
type ChatOptions = { entryPoint: string, fileId: number, surface: string, sourceContext?: SourceContext };
type EntryOptions = {
	mode: 'viewer' | 'editor',
	sourceContext?: SourceContext,
	fileId: number,
	editUrl?: string,
	startupResult?: Promise<HtmlEditorStartupResult>,
	isEditorReady?: () => boolean,
	startEdit?: (url: string, isStillWanted: () => boolean) => Promise<string>,
	hasIntent?: boolean,
	existingChatId?: number,
};

function createChatState(fileId: number): {
	connect(coordinator: Coordinator): void,
	isExpanded(): boolean,
	subscribe(listener: (isExpanded: boolean) => void): () => void,
	cleanup(): void,
}
{
	let coordinator: Coordinator | null = null;
	let unsubscribe: (() => void) | null = null;
	const listeners = new Set<(isExpanded: boolean) => void>();
	const isExpanded = (): boolean => coordinator?.isFileChatShown?.(fileId) ?? false;
	const notifyState = (): void => listeners.forEach((listener) => listener(isExpanded()));

	return {
		connect(value: Coordinator): void
		{
			if (coordinator !== value)
			{
				unsubscribe?.();
				coordinator = value;
				unsubscribe = value.subscribeToState?.(notifyState) ?? null;
			}
			notifyState();
		},
		isExpanded,
		subscribe(listener: (isExpanded: boolean) => void): () => void
		{
			listeners.add(listener);

			return () => listeners.delete(listener);
		},
		cleanup(): void
		{
			unsubscribe?.();
			listeners.clear();
		},
	};
}

function bindExistingChatRestore(
	options: EntryOptions,
	isDisposed: () => boolean,
	connect: (value: Coordinator) => void,
): { dispose(): void, ready(): Promise<Coordinator | null> }
{
	if (
		options.mode !== 'editor'
		|| !Number.isSafeInteger(options.existingChatId)
		|| (options.existingChatId ?? 0) <= 0
	)
	{
		return { dispose() {}, ready: async () => null };
	}

	let unsubscribe: (() => void) | null = null;
	let editorReady = false;
	void options.startupResult?.then((result) => {
		editorReady = result.status === 'ready';
	}).catch(() => {});
	let connection: Promise<Coordinator | null> | null = null;
	const connectExisting = (preload: boolean): Promise<Coordinator | null> => {
		connection ??= (async (): Promise<Coordinator | null> => {
			try
			{
				const extension = await Runtime.loadExtension('disk.aiassistant') as unknown as ChatExtension;
				const coordinator = extension.fileChatCoordinator;
				if (isDisposed() || !await coordinator.prepare?.({ preload }) || isDisposed())
				{
					return null;
				}

				coordinator.registerExistingFileChat?.(options.fileId, options.existingChatId ?? 0);
				connect(coordinator);
				const restoreContext = (): void => {
					if (!isDisposed())
					{
						coordinator.resolveFileChatForSend?.(options.fileId, 'html_editor', options.sourceContext);
					}
				};
				unsubscribe = coordinator.subscribeToState?.(restoreContext) ?? null;
				restoreContext();

				return coordinator;
			}
			catch
			{
				// The regular chat button can retry if the background connection fails.
				return null;
			}
		})().then((value) => {
			if (value === null)
			{
				connection = null;
			}

			return value;
		});

		return connection;
	};
	void connectExisting(false);
	const beforeSend = async (event: BaseEvent): Promise<string | undefined> => {
		if (event.getData().dialogId !== `chat${options.existingChatId}` || isDisposed())
		{
			return undefined;
		}

		const wasReady = options.isEditorReady?.() ?? editorReady;
		const coordinator = await connectExisting(true);
		const dialogId = isDisposed()
			? null
			: coordinator?.resolveFileChatForSend?.(options.fileId, 'html_editor', options.sourceContext)
		;
		const { BeforeSendMessageAction } = await Runtime.loadExtension('im.v2.component.textarea') as unknown as {
			BeforeSendMessageAction: { proceed: string, cancelKeepText: string },
		};

		return wasReady && dialogId === `chat${options.existingChatId}` && !isDisposed()
			? BeforeSendMessageAction.proceed
			: BeforeSendMessageAction.cancelKeepText
		;
	};
	EventEmitter.subscribe(EventType.textarea.onBeforeSendMessage, beforeSend);

	return {
		dispose(): void
		{
			unsubscribe?.();
			EventEmitter.unsubscribe(EventType.textarea.onBeforeSendMessage, beforeSend);
		},
		ready: async () => await connectExisting(false) ?? connectExisting(true),
	};
}

function fileChatOptions(options: EntryOptions): ChatOptions
{
	return {
		entryPoint: 'disk.file-chat',
		fileId: options.fileId,
		surface: 'html_editor',
		...(options.sourceContext ? { sourceContext: options.sourceContext } : {}),
	};
}

async function openFileChat(
	options: EntryOptions,
	automatic: boolean,
	isDisposed: () => boolean,
	connect: (coordinator: Coordinator) => void,
): Promise<void>
{
	const startup = await options.startupResult;
	const isReady = automatic || !options.isEditorReady
		? startup?.status === 'ready'
		: options.isEditorReady()
	;
	if (isDisposed() || !isReady)
	{
		return;
	}

	let extension: ChatExtension | null = null;
	try
	{
		extension = await Runtime.loadExtension('disk.aiassistant') as unknown as ChatExtension;
	}
	catch
	{
		await notify('DISK_HTML_EDITOR_CHAT_OPEN_ERROR', () => !isDisposed());

		return;
	}

	if (isDisposed())
	{
		return;
	}
	connect(extension.fileChatCoordinator);
	await extension.fileChatCoordinator[automatic ? 'open' : 'toggle'](fileChatOptions(options));
}

async function openConfirmedFileChat(
	options: EntryOptions,
	isDisposed: () => boolean,
	connect: (coordinator: Coordinator) => void,
): Promise<number>
{
	const startup = options.isEditorReady?.() ? { status: 'ready' } : await options.startupResult;
	if (isDisposed() || startup?.status !== 'ready')
	{
		throw new Error('HTML editor is unavailable.');
	}

	const extension = await Runtime.loadExtension('disk.aiassistant') as unknown as ChatExtension;
	if (isDisposed())
	{
		throw new Error('HTML editor is unavailable.');
	}

	const coordinator = extension.fileChatCoordinator;
	connect(coordinator);
	await coordinator.open(fileChatOptions(options));
	const dialogId = coordinator.getConfirmedDialogId?.(options.fileId);
	const chatId = Number(dialogId?.match(/^chat([1-9]\d*)$/)?.[1]);
	if (isDisposed() || !Number.isSafeInteger(chatId) || chatId <= 0)
	{
		throw new Error('File chat was not confirmed.');
	}

	return chatId;
}

export function createHtmlFileChatEntry(options: EntryOptions): ReturnType<typeof createEntryAdapter>
{
	let disposed = false;
	let transferred = false;
	let pending: Promise<void> | null = null;
	let transition: ReturnType<typeof createHtmlChatIntent> | null = null;
	let coordinator: Coordinator | null = null;
	const chatState = createChatState(options.fileId);

	const connect = (value: Coordinator): void => {
		coordinator = value;
		chatState.connect(value);
	};
	const openChat = (automatic: boolean): Promise<void> => openFileChat(options, automatic, () => disposed, connect);
	const getChatIdForOpen = (): Promise<number> => openConfirmedFileChat(options, () => disposed, connect);
	const prepareSend = async (): Promise<boolean> => {
		await unbindExistingChat.ready();
		if (disposed)
		{
			return false;
		}
		const dialogId = coordinator?.resolveFileChatForSend?.(options.fileId, 'html_editor', options.sourceContext);

		return Boolean(dialogId);
	};
	const unbindExistingChat = bindExistingChatRestore(options, () => disposed, connect);

	function isFileChat(chatId: number): boolean
	{
		return coordinator?.getConfirmedDialogId?.(options.fileId) === `chat${chatId}`;
	}

	async function navigate(): Promise<void>
	{
		try
		{
			transition = createHtmlChatIntent(options.editUrl ?? '', options.fileId);
			const outcome = await options.startEdit?.(transition.url, () => !disposed);
			if (outcome === 'opened')
			{
				transferred = true;

				return;
			}
			throw new Error('HTML editor transition refused.');
		}
		catch
		{
			transition?.cancel();
			transition = null;
			await notify('DISK_HTML_EDITOR_CHAT_TRANSITION_ERROR', () => !disposed);
		}
	}

	function run(): Promise<void>
	{
		if (disposed || transferred || !Number.isSafeInteger(options.fileId) || options.fileId <= 0)
		{
			return Promise.resolve();
		}
		pending ??= (options.mode === 'viewer' ? navigate() : openChat(false)).finally(() => {
			pending = null;
		});

		return pending;
	}

	function dispose(): void
	{
		if (disposed)
		{
			return;
		}
		disposed = true;
		unbindExistingChat.dispose();
		unbindPageLifecycle();
		if (!transferred)
		{
			transition?.cancel();
		}
		coordinator?.cancelPendingOpen();
		chatState.cleanup();
	}

	const unbindPageLifecycle = bindPageLifecycle(dispose, () => {
		transferred = false;
	});
	if (options.mode === 'editor' && Number.isSafeInteger(options.fileId) && options.fileId > 0)
	{
		pending = openChat(true).catch(() => {}).finally(() => {
			pending = null;
		});
	}

	const isActive = (): boolean => Boolean(coordinator?.getConfirmedDialogId?.(options.fileId));

	return createEntryAdapter(options.mode, run, dispose, chatState, getChatIdForOpen, isFileChat, prepareSend, isActive);
}

function createEntryAdapter(
	mode: EntryOptions['mode'],
	run: () => Promise<void>,
	dispose: () => void,
	chatState: ReturnType<typeof createChatState>,
	getChatIdForOpen: () => Promise<number>,
	isFileChat: (chatId: number) => boolean,
	prepareForSend: () => Promise<boolean>,
	isFileChatActive: () => boolean,
): { run(): Promise<void>, dispose(): void, isExpanded?(): boolean,
	subscribeToState?: typeof chatState.subscribe, getChatIdForOpen?: () => Promise<number>,
	isFileChat?: (chatId: number) => boolean, prepareForSend?: () => Promise<boolean>, isFileChatActive?: () => boolean }
{
	return mode === 'viewer'
		? { run, dispose }
		: {
			run,
			dispose,
			isExpanded: chatState.isExpanded,
			subscribeToState: chatState.subscribe,
			getChatIdForOpen,
			isFileChat,
			prepareForSend,
			isFileChatActive,
		}
	;
}

async function notify(message: string, isAlive: () => boolean): Promise<void>
{
	if (!isAlive())
	{
		return;
	}

	try
	{
		const { Center } = await Runtime.loadExtension('ui.notification') as unknown as {
			Center: { notify(options: { content: string }): void },
		};
		if (isAlive())
		{
			Center.notify({ content: Loc.getMessage(message) ?? '' });
		}
	}
	catch
	{
		// Notification delivery must not reject the shell action.
	}
}

function bindPageLifecycle(dispose: () => void, restore: () => void): () => void
{
	const onPageHide = (event: PageTransitionEvent): void => {
		if (!event.persisted)
		{
			dispose();
		}
	};

	const onPageShow = (event: PageTransitionEvent): void => {
		if (event.persisted)
		{
			restore();
		}
	};
	EventManager.bind(window, 'pagehide', onPageHide);
	EventManager.bind(window, 'pageshow', onPageShow);

	return () => {
		EventManager.unbind(window, 'pagehide', onPageHide);
		EventManager.unbind(window, 'pageshow', onPageShow);
	};
}
