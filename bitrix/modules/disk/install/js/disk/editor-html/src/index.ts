import { ajax, Event as EventManager, Runtime, Type, type AjaxResponse } from 'main.core';
import { type mount as mountEditor, type MountedEditor } from 'visualeditor.editor';
import { type BitrixGptIntegration } from 'visualeditor.integration.bitrixgpt';

import { getSdkRefusalCode, normalizeEditorLanguage } from './application/sdk-events';
import { SessionLifecycle } from './application/session-lifecycle';
import { EditorApplication, type HtmlEditorSource } from './editor-application';
import { AiLock } from './feature/ai-lock/ai-lock';
import { type Preview, type PreviewEditor } from './feature/preview/preview';
import { isHistorySnapshot, type AiHistorySnapshot } from './infrastructure/service/ai-lock/ai-lock';
import { ExternalHistory } from './infrastructure/service/external-history/external-history';
import { AiMessage } from './infrastructure/messenger/ai-message';
import { EditorSession, type EditorSessionState } from './model/editor-session';

type SaveStatus = { status: string, reason?: string, code?: string };
type SharedEditor = MountedEditor & PreviewEditor & {
	ready: Promise<{ ok: boolean, code?: string }>,
	subscribeSaveStatus?: (path: string, listener: (status: SaveStatus) => void) => Promise<unknown>,
	destroy(): void | Promise<void>,
};
type FileChatEntry = {
	getChatIdForOpen?(): Promise<number>,
	isFileChat?(chatId: number): boolean,
	prepareForSend?(): boolean | Promise<boolean>,
	isFileChatActive?(): boolean, subscribeToState?(listener: (shown: boolean) => void): () => void,
};
export type HtmlEditorPageOptions = {
	busyUrl?: string,
	lang?: string,
	hasFileChat?: boolean,
	getFileChatEntry?: () => FileChatEntry | null,
};

type PrepareResult = Awaited<ReturnType<MountedEditor['ai']['prepare']>>;

type AiPreparation = {
	editor: { ai: Pick<MountedEditor['ai'], 'prepare' | 'activeCycleId'> },
	retry(): Promise<boolean | null>,
	takeSnapshot(cycleId: string): AiHistorySnapshot | null,
	clear(): void,
};

function createAiLock(
	source: HtmlEditorSource,
	session: EditorSession,
	lifecycle: SessionLifecycle,
	application: EditorApplication,
	registerPreparation: (preparation: AiPreparation) => void,
	options: HtmlEditorPageOptions,
	isDisposed: () => boolean,
	getEditor: () => SharedEditor | null,
	getIntegration: () => BitrixGptIntegration | null,
): AiLock
{
	const messenger = new AiMessage();
	let preparation: AiPreparation | null = null;

	const lock = new AiLock(source, {
		getSessionHash: () => session.state.sessionHash,
		hasFileChat: options.hasFileChat === true,
		getEditor,
		block: (code) => {
			lifecycle.setAiBlocked(true);
			application.blockAi(code);
		},

		release: (isCurrent) => {
			if (isCurrent() && !isDisposed() && session.state.status === 'active')
			{
				lifecycle.setAiBlocked(false);
				application.releaseAi();
			}
		},
		isDirty: () => lifecycle.isDirty,
		expire: () => lifecycle.saveFailed('session_expired'),
		takePreparedSnapshot: (cycleId) => preparation?.takeSnapshot(cycleId) ?? null,
		isFileChat: (chatId) => options.getFileChatEntry?.()?.isFileChat?.(chatId) ?? false,
	}, undefined, undefined, (listener) => messenger.subscribe(listener));
	const editor = getEditor();
	if (editor !== null)
	{
		preparation = attachAiPreparation(
			editor,
			messenger,
			() => isDisposed() || session.state.status !== 'active' || !application.isReady,
			async () => await options.getFileChatEntry?.()?.prepareForSend?.() === true,
			(blocked) => {
				if (!isDisposed() && session.state.status === 'active')
				{
					lifecycle.setAiBlocked(blocked);
					if (blocked)
					{
						application.blockAi('ai_lock_error');
					}
					else
					{
						application.releaseAi();
					}
				}
			},
			getIntegration,
			() => lock.operation !== null,
		);
		registerPreparation(preparation);
	}

	return lock;
}

function getPreparedSnapshot(preparation: PrepareResult | null, cycleId: string): AiHistorySnapshot | null
{
	if (!preparation?.ok || preparation.cycleId !== cycleId
		|| preparation.document?.path !== 'index.html' || !Type.isPlainObject(preparation.meta))
	{
		return null;
	}

	const snapshot = {
		diskVersionId: preparation.meta.diskVersionId,
		expectedVersion: preparation.document.version,
	};

	return isHistorySnapshot(snapshot) ? snapshot : null;
}

function attachAiPreparation(
	editor: SharedEditor,
	messenger: AiMessage,
	isDisposed: () => boolean,
	prepareForSend: () => Promise<boolean>,
	setBlocked: (blocked: boolean) => void,
	getIntegration: () => BitrixGptIntegration | null,
	isBound: () => boolean,
): AiPreparation
{
	let failedPreparation: PrepareResult | null = null;
	const cancelPreparation = async (): Promise<boolean | null> => {
		const preparation = failedPreparation;
		const cycleId = preparation?.cycleId ?? null;
		if (cycleId === null)
		{
			return null;
		}

		if (editor.ai.activeCycleId !== cycleId || isBound())
		{
			failedPreparation = null;

			return null;
		}

		if (isDisposed())
		{
			return false;
		}

		try
		{
			const result = preparation!.ok
				? await editor.ai.cancel(cycleId, { finished: true })
				: await editor.ai.cancel(cycleId);
			if (result.ok && !isDisposed() && editor.ai.activeCycleId === null)
			{
				failedPreparation = null;
				setBlocked(false);

				return true;
			}
		}
		catch
		{
			// Keep this cycle available for an explicit cancellation retry.
		}

		if (!isDisposed())
		{
			setBlocked(true);
		}

		return false;
	};
	const preparedEditor = {
		ai: {
			prepare: async () => {
				const integration = getIntegration();
				if (integration === null || !await prepareForSend())
				{
					return { ok: false as const, code: 'ai_reopen', message: '' };
				}

				const state = await editor.getState?.() as { save?: { status: string, code?: string } } | undefined;
				if (state?.save && ['failed', 'paused'].includes(state.save.status))
				{
					return { ok: false as const, code: state.save.code ?? 'editing-not-ready', message: '' };
				}

				await messenger.connect();
				if (isDisposed() || getIntegration() !== integration)
				{
					throw new Error('HTML editor is unavailable.');
				}

				const previousCycleId = editor.ai.activeCycleId;
				failedPreparation = failedPreparation?.cycleId === previousCycleId ? failedPreparation : null;
				const prepared = await editor.ai.prepare();
				if (!isDisposed() && previousCycleId === null && prepared.cycleId && !isBound()
					&& editor.ai.activeCycleId === prepared.cycleId && (prepared.ok || prepared.code !== 'cycle-active'))
				{
					failedPreparation = prepared;
					if (!prepared.ok || getIntegration() !== integration)
					{
						await cancelPreparation();
					}
				}

				return getIntegration() === integration ? prepared
					: { ok: false as const, code: 'chat_changed', message: '' };
			},
			get activeCycleId()
			{
				return editor.ai.activeCycleId;
			},
		},
	};

	return {
		editor: preparedEditor,
		retry: cancelPreparation,
		takeSnapshot: (cycleId) => {
			const preparation = failedPreparation;
			failedPreparation = null;

			return isDisposed() ? null : getPreparedSnapshot(preparation, cycleId);
		},
		clear: () => {
			failedPreparation = null;
		},
	};
}

function bindFileChat(
	preparation: AiPreparation,
	Integration: typeof BitrixGptIntegration,
	options: HtmlEditorPageOptions,
	isDisposed: () => boolean,
	getIntegration: () => BitrixGptIntegration | null,
	setIntegration: (integration: BitrixGptIntegration | null) => void,
): () => void
{
	const entry = options.getFileChatEntry?.();
	const update = (): void => {
		if (isDisposed())
		{
			return;
		}

		if (entry?.isFileChatActive?.() === true)
		{
			if (getIntegration() === null)
			{
				const integration = new Integration({ getChatIdForOpen: () => getFileChatId(options) });
				setIntegration(integration);
				integration.setEditor(preparation.editor);
			}
		}
		else
		{
			const previous = getIntegration();
			setIntegration(null);
			void previous?.destroy();
			if (previous !== null)
			{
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

function fileChatRequest(
	options: HtmlEditorPageOptions,
	getIntegration: () => BitrixGptIntegration | null,
): ((payload: unknown) => Promise<void>) | undefined
{
	return options.hasFileChat === true ? async (payload) => {
		await getFileChatId(options);
		await getIntegration()?.onRequest(payload);
	} : undefined;
}

export class HtmlEditorApplication
{
	static mount(root: HTMLElement, source: HtmlEditorSource, options: HtmlEditorPageOptions = {}): EditorApplication
	{
		let activeAiLock: AiLock | null = null;
		let retryPreparation: (() => Promise<boolean | null>) | null = null;
		const application = EditorApplication.mount(root, source, async (container, _source, signal) => {
			const response = await acquireInitialSession(source, options);
			if (response === null)
			{
				return false;
			}

			const acquired = normalizeAcquire(response.data);
			const session = new EditorSession(acquired.state, '');
			const lifecycle = new SessionLifecycle(source, session, () => application.refuse('session_expired'));
			lifecycle.setAiBlocked(true);
			application.blockAi(null);
			EventManager.bind(signal, 'abort', () => lifecycle.finish().catch(() => {}), { once: true });
			let editor: SharedEditor | null = null;
			let integration: BitrixGptIntegration | null = null;
			let aiLock: AiLock | null = null;
			let disposed = false;
			let unsubscribeChat: (() => void) | null = null;
			const getCurrent = (): BitrixGptIntegration | null => integration;
			const setCurrent = (value: BitrixGptIntegration | null): void => {
				integration = value;
			};

			const cleanup = async (): Promise<void> => {
				disposed = true;
				unsubscribeChat?.();
				aiLock?.dispose();
				if (activeAiLock === aiLock)
				{
					activeAiLock = null;
				}
				await disposeEditor(editor, integration, lifecycle, application.presentationAdapter);
			};

			try
			{
				const { mount, Integration } = await loadEditorExtensions();
				signal.throwIfAborted();
				const initialAdmission = createInitialAdmission(acquired.aiLock !== null);
				editor = mountSharedEditor(
					mount,
					container,
					source,
					session,
					fileChatRequest(options, () => integration),
					lifecycle,
					{ handle: (code) => application.refuse(code) },
					options,
					initialAdmission,
					() => (aiLock !== null && aiLock.operation !== null)
						|| (acquired.aiLock !== null && !application.isReady),
					() => application.blockAi('ai_lock_error'),
					() => application.isReady,
					(cycleId) => aiLock?.onTimeout(cycleId),
					application.presentationAdapter,
				);
				aiLock = createAiLock(
					source,
					session,
					lifecycle,
					application,
					(preparation) => {
						retryPreparation = preparation.retry;
						unsubscribeChat = bindFileChat(preparation, Integration, options, () => disposed, getCurrent, setCurrent);
					},
					options,
					() => disposed,
					() => (disposed || session.state.status !== 'active' ? null : editor),
					() => integration,
				);
				activeAiLock = aiLock;
				await resumeInitialSession(editor, acquired.aiLock?.expiresAt ?? null);
				await aiLock.start({ aiLock: acquired.aiLock, session: acquired.state });
				if (acquired.aiLock && Date.parse(acquired.aiLock.expiresAt) <= Date.now() && aiLock.operation)
				{
					await aiLock.onTimeout(aiLock.operation.cycleId);
				}
				const ready = await editor.ready.catch(() => ({ ok: false, code: 'sdk_failure' }));
				signal.throwIfAborted();
				if (!ready.ok)
				{
					// eslint-disable-next-line no-throw-literal -- The startup handler reads recoverable errors from this object.
					throw { errors: [{ code: getSdkRefusalCode(ready) ?? 'sdk_failure' }] };
				}
				await options.getFileChatEntry?.()?.prepareForSend?.();
				await attachSaveRecovery(editor, application, () => disposed || aiLock?.operation !== null);
				lifecycle.start();
				signal.throwIfAborted();
			}
			catch (error)
			{
				lifecycle.setAiBlocked(false);
				application.releaseAi();
				await cleanup();
				throw error;
			}

			return cleanup;
		}, async () => await retryPreparation?.() ?? await activeAiLock?.recoverEditing() ?? false);

		return application;
	}
}

function mountSharedEditor(
	mount: typeof mountEditor,
	container: HTMLElement,
	source: HtmlEditorSource,
	session: EditorSession,
	onRequest: ((payload: unknown) => Promise<void>) | undefined,
	lifecycle: SessionLifecycle,
	failureReporter: { handle(code: string): void },
	options: HtmlEditorPageOptions,
	initialAdmission: Promise<'idle'>,
	isHeld: () => boolean,
	onHeldFailure: () => void,
	isReady: () => boolean,
	onTimeout: (cycleId: string) => Promise<boolean> | undefined,
	preview: Preview,
): SharedEditor
{
	const hasFileChat = options.hasFileChat === true;
	try
	{
		const history = new ExternalHistory(source);
		const editor = mount(container, {
			adapterId: 'disk.html-file',
			context: {
				fileId: source.fileId,
				attachedObjectId: source.attachedObjectId,
				uniqueCode: source.uniqueCode ?? null,
				sessionHash: session.state.sessionHash,
			},
			ai: {
				features: { selectionContext: hasFileChat, requestTimeout: true },
				initialAdmission,
				requestTimeoutMs: 600_000,
				onTimeout: async ({ cycleId }) => {
					await onTimeout(cycleId);
				},
			},
			editorOptions: {
				requestTimeoutMs: 600_000,
				siteUrl: `${window.location.origin}/`,
				lang: normalizeEditorLanguage(options.lang),
				pageLimitMb: false,
				features: {
					...(hasFileChat ? {} : { aiChat: false, selection: false }),
					preview: true,
					previewControls: false,
					about: false,
					filePicker: false,
				},
				externalHistory: { execute: history.execute },
				onMode: preview.onMode,
				onRequest,
				onError: (error: unknown): void => {
					reportSdkFailure(error, failureReporter, isHeld, onHeldFailure, isReady);
				},
				onQueue: ({ count }: { count: number }): void => lifecycle.markDirty(count > 0),
			},
		}) as SharedEditor;
		preview.attach(editor);

		return editor;
	}
	catch
	{
		// eslint-disable-next-line no-throw-literal -- The page uses structured startup refusals.
		throw { errors: [{ code: 'sdk_failure' }] };
	}
}

async function resumeInitialSession(editor: SharedEditor, expiresAt: string | null): Promise<void>
{
	if (expiresAt === null)
	{
		return;
	}
	const remainingMs = Date.parse(expiresAt) - Date.now();
	const resumed = await editor.ai.resume(remainingMs > 0 ? { requestTimeoutMs: remainingMs } : {});
	if (!resumed.ok)
	{
		throw new Error(resumed.code);
	}
}

function createInitialAdmission(locked: boolean): Promise<'idle'>
{
	return new Promise<'idle'>((resolve) => {
		if (!locked)
		{
			resolve('idle');
		}
	});
}

async function getFileChatId(options: HtmlEditorPageOptions): Promise<number>
{
	const chatId = await options.getFileChatEntry?.()?.getChatIdForOpen?.();
	if (!Number.isSafeInteger(chatId) || (chatId ?? 0) <= 0)
	{
		throw new Error('File chat was not confirmed.');
	}

	return chatId as number;
}

async function disposeEditor(
	editor: SharedEditor | null,
	integration: BitrixGptIntegration | null,
	lifecycle: SessionLifecycle,
	preview: Preview,
): Promise<void>
{
	preview.attach(null);
	await integration?.destroy().catch(() => {});
	await Promise.resolve(editor?.destroy()).catch(() => {});
	lifecycle.stop();
	await lifecycle.finish().catch(() => {});
}

async function loadEditorExtensions(): Promise<{
	mount: typeof mountEditor,
	Integration: typeof BitrixGptIntegration,
}>
{
	const [editorExtension, gptExtension] = await Promise.all([
		Runtime.loadExtension('visualeditor.editor'),
		Runtime.loadExtension('visualeditor.integration.bitrixgpt'),
	]).catch(() => {
		// eslint-disable-next-line no-throw-literal -- The page uses structured startup refusals.
		throw { errors: [{ code: 'sdk_failure' }] };
	});
	const { mount } = editorExtension as unknown as { mount: typeof mountEditor };
	const { BitrixGptIntegration: Integration } = gptExtension as unknown as {
		BitrixGptIntegration: typeof BitrixGptIntegration,
	};

	return { mount, Integration };
}

async function attachSaveRecovery(
	editor: SharedEditor,
	application: EditorApplication,
	isUnavailable: () => boolean,
): Promise<void>
{
	await editor.subscribeSaveStatus?.('index.html', async (status) => {
		if (isUnavailable() || !application.isReady || editor.ai.activeCycleId !== null
			|| status.status !== 'stopped' || !['refused', 'paused'].includes(status.reason ?? '')
			|| ['session_expired', 'access_denied', 'content_version_conflict', 'stale-version'].includes(status.code ?? ''))
		{
			return;
		}
		const state: unknown = await editor.getState?.().catch(() => null);
		if (!isUnavailable() && application.isReady && editor.ai.activeCycleId === null
			&& Type.isPlainObject(state) && Type.isPlainObject(state.save) && Type.isString(state.save.status)
			&& ['failed', 'paused'].includes(state.save.status) && Type.isPlainObject(state.editing)
			&& state.editing.allowed === false && state.editing.stopped === false
			&& Type.isArray(state.editing.reasons) && state.editing.reasons.includes('document'))
		{
			application.refuse('document_recovery');
		}
	});
}

function reportSdkFailure(
	error: unknown,
	reporter: { handle(code: string): void },
	isHeld: () => boolean,
	onHeldFailure: () => void,
	isReady: () => boolean,
): void
{
	if (Type.isPlainObject(error) && ['invalid-argument', 'feature-off'].includes(String(error.code)))
	{
		return;
	}
	const code = getSdkRefusalCode(error);
	if (isReady() && !isHeld() && ['file_locked', 'content_too_large', 'inline_image_too_large'].includes(code ?? ''))
	{
		return;
	}

	if (code === null)
	{
		return;
	}

	if (isHeld() && code !== 'sdk_failure' && code !== 'session_expired')
	{
		onHeldFailure();
	}
	else
	{
		reporter.handle(code);
	}
}

function normalizeAcquire(value: unknown): {
	state: EditorSessionState,
	aiLock: { operationId: string, expiresAt: string } | null,
}
{
	if (!Type.isPlainObject(value) || !Type.isPlainObject(value.state))
	{
		throw new TypeError('HTML editor acquire response is invalid.');
	}
	const state = value.state;
	if (
		!Type.isStringFilled(state.sessionHash)
		|| !Type.isInteger(state.globalContentVersion)
		|| !Type.isStringFilled(state.expiresAt)
		|| !['active', 'expired'].includes(String(state.status))
	)
	{
		throw new TypeError('HTML editor session state is invalid.');
	}
	const aiLock = Object.hasOwn(value, 'aiLock') ? value.aiLock : null;
	if (
		aiLock !== null
		&& (!Type.isPlainObject(aiLock)
			|| !Type.isStringFilled(aiLock.operationId)
			|| !Type.isStringFilled(aiLock.expiresAt)
			|| !Number.isFinite(Date.parse(aiLock.expiresAt)))
	)
	{
		throw new TypeError('HTML editor AI lock is invalid.');
	}

	return {
		state: state as EditorSessionState,
		aiLock: aiLock as { operationId: string, expiresAt: string } | null,
	};
}

function isBusyAcquire(error: unknown): boolean
{
	if (!Type.isPlainObject(error))
	{
		return false;
	}
	const errors = (error as AjaxResponse<unknown>).errors;

	return Type.isArrayFilled(errors) && Type.isPlainObject(errors[0]) && errors[0].code === 'session_busy';
}

function replaceWithBusyPage(busyUrl?: string): boolean
{
	if (!Type.isStringFilled(busyUrl))
	{
		return false;
	}

	try
	{
		const url = new URL(busyUrl, window.location.origin);
		if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin)
		{
			return false;
		}
		window.location.replace(url.href);

		return true;
	}
	catch
	{
		return false;
	}
}

async function acquireInitialSession(
	source: HtmlEditorSource,
	options: HtmlEditorPageOptions,
): Promise<AjaxResponse<unknown> | null>
{
	try
	{
		return await ajax.runAction('disk.api.file.acquireHtmlEditingSession', {
			data: {
				fileId: source.fileId,
				attachedObjectId: source.attachedObjectId,
				...(source.uniqueCode ? { uniqueCode: source.uniqueCode } : {}),
			},
		});
	}
	catch (error)
	{
		if (isBusyAcquire(error) && replaceWithBusyPage(options.busyUrl))
		{
			return null;
		}
		throw error;
	}
}

export { createHtmlChatIntent, consumeHtmlChatIntent } from './application/chat-intent';
export { mountFileChatHeaderButton } from './application/file-chat-header-button';
export { createHtmlFileChatEntry } from './application/file-chat-entry';
export type { HtmlEditorStartupResult } from './editor-application';
