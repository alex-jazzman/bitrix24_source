import { Type } from 'main.core';
import { type EditorAi, type MountedEditor } from 'visualeditor.editor';

import { type HtmlEditorSource } from '../../editor-application';
import { AiMessage, type AiMessageEvent } from '../../infrastructure/messenger/ai-message';
import { AiLockService, type AiHistorySnapshot, type AiLockState } from '../../infrastructure/service/ai-lock/ai-lock';
import { createHistoryStepId } from '../../infrastructure/service/external-history/external-history';
import { AiLockPull, type AiLockHint } from '../../infrastructure/pull/ai-lock/ai-lock';

type Editor = { ai: EditorAi } & Pick<MountedEditor, 'getState' | 'lockEditing' | 'unlockEditing'>;
type AiLockControls = {
	getSessionHash(): string,
	getEditor(): Editor | null,
	hasFileChat?: boolean,
	isDirty(): boolean,
	block(code: 'ai_lock_error' | 'ai_unavailable' | 'ai_reopen' | null): void,
	release(isCurrent: () => boolean): void | Promise<void>,
	expire(): void,
	isFileChat(chatId: number): boolean,
	takePreparedSnapshot?(cycleId: string): AiHistorySnapshot | null,
};

type HistoryStep = NonNullable<NonNullable<Parameters<EditorAi['finish']>[1]>['historyStep']>;
type ReadState = (
	source: HtmlEditorSource,
	sessionHash: string,
	includeHistorySnapshot?: boolean,
) => Promise<AiLockState>;
type Subscribe = (fileId: number, onHint: (hint: AiLockHint) => void) => { start(): void, dispose(): void };
type SubscribeMessages = (listener: (event: AiMessageEvent) => void) => () => void;

export type AiOperation = {
	cycleId: string,
	operationId: string,
	fileId: number,
	sessionHash: string,
	chatId: number | null,
	editor: Editor,
	accepted: boolean,
	resumed: boolean,
	messageId: number | null,
	terminal: boolean,
	timedOut: boolean,
	beforeSnapshot: AiHistorySnapshot | null,
	historyStep?: HistoryStep | null,
};

export class AiLock
{
	#source: HtmlEditorSource;
	#controls: AiLockControls;
	#read: ReadState;
	#subscribe: Subscribe;
	#subscribeMessages: SubscribeMessages;
	#pull: ReturnType<Subscribe> | null = null;
	#unsubscribeMessages: (() => void) | null = null;
	#operation: AiOperation | null = null;
	#pending: Promise<boolean> | null = null;
	#deadlineTimer: ReturnType<typeof setTimeout> | null = null;
	#recheck = false;
	#disposed = false;
	#recoveryLockId: string | null = null;
	#manualRecovery: Promise<boolean> | null = null;

	constructor(
		source: HtmlEditorSource,
		controls: AiLockControls,
		read: ReadState = (file, hash, includeSnapshot) => new AiLockService().read(file, hash, includeSnapshot),
		subscribe: Subscribe = (fileId, onHint) => new AiLockPull(fileId, onHint),
		subscribeMessages: SubscribeMessages = (listener) => new AiMessage().subscribe(listener),
	)
	{
		this.#source = { ...source };
		this.#controls = controls;
		this.#read = read;
		this.#subscribe = subscribe;
		this.#subscribeMessages = subscribeMessages;
	}

	get operation(): Readonly<AiOperation> | null
	{
		return this.#operation === null ? null : { ...this.#operation };
	}

	async start(initialState: {
		aiLock: AiLockState['aiLock'], session: { status: 'active' | 'expired', expiresAt: string } | null,
	}): Promise<void>
	{
		if (this.#controls.hasFileChat !== false)
		{
			this.#unsubscribeMessages = this.#subscribeMessages(this.#onMessage);
		}
		const editor = this.#controls.getEditor();
		if (initialState.aiLock !== null && editor?.ai.activeCycleId)
		{
			this.#capture(editor, initialState.aiLock.operationId, null, true, true);
		}
		this.#pull = this.#subscribe(this.#source.fileId, this.#onHint);
		this.#pull.start();
		if (initialState.session?.status !== 'active')
		{
			this.#controls.expire();
		}
		else if (this.#operation !== null)
		{
			await this.check();
		}
		else if (initialState.aiLock === null && editor?.ai.activeCycleId === null)
		{
			await this.#controls.release(() => !this.#disposed);
		}
	}

	#capture(
		editor: Editor,
		operationId: string,
		chatId: number | null,
		accepted: boolean,
		resumed: boolean = false,
	): void
	{
		this.#clearDeadline();
		const cycleId = editor.ai.activeCycleId!;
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
			beforeSnapshot: resumed ? null : this.#controls.takePreparedSnapshot?.(cycleId) ?? null,
		};
	}

	#onMessage = (event: AiMessageEvent): void => {
		if (this.#disposed)
		{
			return;
		}

		if (event.type === 'unavailable')
		{
			this.#controls.block('ai_unavailable');

			return;
		}

		if (event.type === 'outgoing')
		{
			const editor = this.#controls.getEditor();
			if (this.#operation === null && editor?.ai.activeCycleId
				&& event.fileId === this.#source.fileId && this.#controls.isFileChat(event.chatId))
			{
				this.#capture(editor, event.operationId, event.chatId, false);
				this.#controls.block(null);
			}
		}
		else
		{
			const operation = this.#operation;
			if (operation !== null && event.operationId === operation.operationId && this.#isCurrent(operation)
				&& event.type === 'accepted')
			{
				operation.accepted = true;
				operation.messageId = event.messageId;
			}
		}
	};

	#onHint = (hint: AiLockHint): void => {
		const operation = this.#operation;
		if (operation === null)
		{
			if (hint.command === 'htmlAiLockSet')
			{
				void this.check();
			}

			return;
		}

		if (hint.command === 'htmlAiLockSet' && hint.operationId !== operation.operationId
			&& this.#isCurrent(operation, true))
		{
			this.#clearDeadline();
			this.#operation = null;
			this.#controls.block('ai_reopen');

			return;
		}

		if (!this.#isCurrent(operation))
		{
			return;
		}

		if ('chatId' in hint && hint.chatId !== operation.chatId)
		{
			return;
		}

		if (hint.command === 'htmlAiLockRemoved' && hint.operationId === operation.operationId)
		{
			this.#recheck ||= !operation.terminal && this.#pending !== null;
			operation.terminal = true;
		}

		if (hint.command === 'copilotGenerationState' && hint.chatId === operation.chatId
			&& operation.messageId !== null && hint.messageId === operation.messageId)
		{
			this.#recheck ||= !operation.terminal && this.#pending !== null;
			operation.terminal = true;
		}
		void this.check();
	};

	onTimeout(cycleId: string): Promise<boolean>
	{
		const operation = this.#operation;
		if (operation === null || operation.cycleId !== cycleId || !this.#isCurrent(operation))
		{
			return Promise.resolve(false);
		}
		this.#recheck ||= !operation.timedOut && this.#pending !== null;
		operation.timedOut = true;

		return this.check();
	}

	check(): Promise<boolean>
	{
		if (this.#pending !== null)
		{
			return this.#pending;
		}
		const operation = this.#operation;
		if (this.#disposed || (operation !== null && !this.#isCurrent(operation)))
		{
			return Promise.resolve(false);
		}
		const recovery = operation === null ? this.#recoverUnbound() : this.#recoverPending(operation);
		this.#pending = recovery.finally(() => {
			this.#pending = null;
		});

		return this.#pending;
	}

	recoverEditing(): Promise<boolean>
	{
		if (this.#manualRecovery !== null)
		{
			return this.#manualRecovery;
		}
		this.#manualRecovery = this.#recoverAfterPending().finally(() => {
			this.#manualRecovery = null;
		});

		return this.#manualRecovery;
	}

	async #recoverAfterPending(): Promise<boolean>
	{
		await this.#pending;
		if (this.#operation !== null)
		{
			return this.check();
		}
		this.#pending = this.#recoverDocument().finally(() => {
			this.#pending = null;
		});

		return this.#pending;
	}

	#canRecoverDocument(editor: Editor, sessionHash: string): boolean
	{
		return !this.#disposed && this.#operation === null && editor === this.#controls.getEditor()
			&& sessionHash === this.#controls.getSessionHash() && editor.ai.activeCycleId === null;
	}

	async #recoverDocument(): Promise<boolean>
	{
		const editor = this.#controls.getEditor();
		const sessionHash = this.#controls.getSessionHash();
		if (editor === null || !this.#canRecoverDocument(editor, sessionHash))
		{
			return false;
		}

		try
		{
			const state = await this.#read(this.#source, sessionHash);
			if (!this.#canRecoverDocument(editor, sessionHash))
			{
				return false;
			}

			if (state.session?.status !== 'active' || Date.parse(state.session.expiresAt) <= Date.now())
			{
				this.#controls.expire();

				return false;
			}

			if (state.aiLock !== null)
			{
				this.#controls.block('ai_reopen');

				return false;
			}
			const sdkState: unknown = await editor.getState?.();
			if (!this.#canRecoverDocument(editor, sessionHash) || !Type.isPlainObject(sdkState)
				|| !Type.isPlainObject(sdkState.editing) || !Type.isArray(sdkState.editing.locks)
				|| sdkState.editing.locks.some((lock: unknown) => !Type.isPlainObject(lock)
					|| lock.lockId !== this.#recoveryLockId))
			{
				return false;
			}

			if (Type.isPlainObject(sdkState.save) && Type.isString(sdkState.save.code)
				&& ['session_expired', 'access_denied', 'content_version_conflict', 'stale-version'].includes(sdkState.save.code))
			{
				return false;
			}

			if (this.#recoveryLockId === null)
			{
				if (sdkState.editing.stopped === true)
				{
					return false;
				}
				const locked = await editor.lockEditing!({ mode: 'drain' });
				if (!locked.ok || !locked.lockId)
				{
					return false;
				}
				this.#recoveryLockId = locked.lockId;
			}

			if (!this.#canRecoverDocument(editor, sessionHash))
			{
				return false;
			}
			const unlocked = await editor.unlockEditing!(this.#recoveryLockId, { cancel: true });
			if (!this.#canRecoverDocument(editor, sessionHash) || !unlocked.ok)
			{
				return false;
			}
			this.#recoveryLockId = null;
			if ('stopped' in unlocked && unlocked.stopped === true)
			{
				return false;
			}
			await this.#controls.release(() => this.#canRecoverDocument(editor, sessionHash));

			return this.#canRecoverDocument(editor, sessionHash);
		}
		catch
		{
			return false;
		}
	}

	async #recoverPending(operation: AiOperation): Promise<boolean>
	{
		do
		{
			this.#recheck = false;
			// eslint-disable-next-line no-await-in-loop -- Recheck must wait for the current cycle recovery to settle.
			if (await this.#recover(operation))
			{
				return true;
			}
		}
		while (this.#recheck && this.#isCurrent(operation));

		return false;
	}

	async #recoverUnbound(): Promise<boolean>
	{
		const editor = this.#controls.getEditor();
		const sessionHash = this.#controls.getSessionHash();
		if (editor === null)
		{
			return false;
		}

		try
		{
			const state = await this.#read(this.#source, sessionHash);
			if (!this.#disposed && this.#operation === null && editor === this.#controls.getEditor()
				&& sessionHash === this.#controls.getSessionHash() && state.aiLock !== null)
			{
				this.#controls.block('ai_reopen');
			}
		}
		catch
		{
			if (!this.#disposed && this.#operation === null && editor === this.#controls.getEditor())
			{
				this.#controls.block('ai_unavailable');
			}
		}

		return false;
	}

	async #recover(operation: AiOperation): Promise<boolean>
	{
		try
		{
			if (this.#controls.isDirty())
			{
				this.#controls.block('ai_lock_error');

				return false;
			}

			const includeSnapshot = this.#wantsHistorySnapshot(operation);
			const state = await this.#getFinishState(operation, includeSnapshot);
			if (state === null || !this.#isCurrent(operation)
				|| (!includeSnapshot && this.#wantsHistorySnapshot(operation)))
			{
				return false;
			}

			if (this.#controls.isDirty())
			{
				this.#controls.block('ai_lock_error');

				return false;
			}

			if (operation.historyStep === undefined)
			{
				const before = operation.beforeSnapshot;
				const after = includeSnapshot ? state.historySnapshot : undefined;
				this.#operation!.historyStep = before && after && before.diskVersionId !== after.diskVersionId
					&& before.expectedVersion !== after.expectedVersion
					? {
						id: createHistoryStepId(before.diskVersionId, after.diskVersionId),
						expectedVersion: after.expectedVersion,
					}
					: null;
			}

			const result = await this.#finish(operation);
			const { cycleId } = operation;
			if (!this.#isCurrent(operation, result.ok) || !result.ok || result.cycleId !== cycleId)
			{
				if (this.#isCurrent(operation))
				{
					if (!result.ok && result.code === 'session_expired')
					{
						this.#controls.expire();
					}
					else
					{
						this.#controls.block('ai_lock_error');
					}
				}

				return false;
			}
			await this.#controls.release(() => this.#isCurrent(operation, true));
			if (!this.#isCurrent(operation, true))
			{
				return false;
			}
			this.#clearDeadline();
			this.#operation = null;

			return true;
		}
		catch (error)
		{
			if (this.#isCurrent(operation))
			{
				if (isExpiredError(error))
				{
					this.#controls.expire();
				}
				else
				{
					this.#controls.block('ai_lock_error');
				}
			}

			return false;
		}
	}

	async #finish(operation: AiOperation): ReturnType<EditorAi['finish']>
	{
		const { cycleId, editor, historyStep } = operation;
		if (!historyStep)
		{
			return editor.ai.finish(cycleId);
		}

		const result = await editor.ai.finish(cycleId, { historyStep });
		if (!result.ok && result.code === 'stale-version' && this.#isCurrent(operation) && !this.#controls.isDirty())
		{
			this.#operation!.historyStep = null;

			return editor.ai.finish(cycleId);
		}

		return result;
	}

	#wantsHistorySnapshot(operation: AiOperation): boolean
	{
		return operation.terminal && operation.beforeSnapshot !== null && operation.historyStep === undefined;
	}

	async #getFinishState(operation: AiOperation, includeSnapshot: boolean): Promise<AiLockState | null>
	{
		const state = includeSnapshot
			? await this.#read(this.#source, operation.sessionHash, true)
			: await this.#read(this.#source, operation.sessionHash);
		if (!this.#isCurrent(operation))
		{
			return null;
		}

		if (state.session?.status !== 'active')
		{
			this.#clearDeadline();
			this.#controls.expire();

			return null;
		}

		if (state.aiLock !== null)
		{
			if (operation.terminal || operation.timedOut)
			{
				this.#scheduleDeadline(operation, state.aiLock.expiresAt);
			}

			return null;
		}
		this.#clearDeadline();

		return operation.terminal || operation.timedOut || operation.resumed ? state : null;
	}

	#scheduleDeadline(operation: AiOperation, expiresAt: string): void
	{
		this.#clearDeadline();
		const delay = Math.max(1000, Date.parse(expiresAt) - Date.now());
		this.#deadlineTimer = setTimeout(() => {
			this.#deadlineTimer = null;
			if (this.#isCurrent(operation))
			{
				this.#recheck ||= this.#pending !== null;
				void this.check();
			}
		}, delay);
	}

	#clearDeadline(): void
	{
		if (this.#deadlineTimer !== null)
		{
			clearTimeout(this.#deadlineTimer);
			this.#deadlineTimer = null;
		}
	}

	#isCurrent(operation: AiOperation, completed: boolean = false): boolean
	{
		const activeCycleId = operation.editor.ai.activeCycleId;

		return !this.#disposed && this.#operation === operation
			&& operation.fileId === this.#source.fileId
			&& operation.sessionHash === this.#controls.getSessionHash()
			&& operation.editor === this.#controls.getEditor()
			&& (activeCycleId === operation.cycleId || (completed && activeCycleId === null));
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#clearDeadline();
		this.#pull?.dispose();
		this.#pull = null;
		this.#unsubscribeMessages?.();
		this.#unsubscribeMessages = null;
	}
}

function isExpiredError(error: unknown): boolean
{
	return Type.isPlainObject(error) && Type.isArray(error.errors)
		&& error.errors.some((item: unknown) => Type.isPlainObject(item) && item.code === 'session_expired');
}
