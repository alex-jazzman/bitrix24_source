import { Event as EventManager, Loc } from 'main.core';

import { type HtmlEditorSource } from '../editor-application';
import { EditorSession, type EditorSessionState } from '../model/editor-session';

type FinishSession = (data: { fileId: number, sessionHash: string }) => Promise<unknown>;

export class SessionLifecycle
{
	#source: HtmlEditorSource;
	#session: EditorSession;
	#onExpired: () => void;
	#finishSession: FinishSession;
	#finishPromise: Promise<unknown> | null = null;
	#dirty = false;
	#saving = false;
	#expired = false;
	#aiBlocked = false;
	#refusalCode: string | null = null;

	constructor(
		source: HtmlEditorSource,
		session: EditorSession,
		onExpired: () => void = () => {},
		finishSession: FinishSession = finishHtmlEditorSession,
	)
	{
		this.#source = source;
		this.#session = session;
		this.#onExpired = onExpired;
		this.#finishSession = finishSession;
		this.#expired = session.state.status === 'expired';
	}

	get canSave(): boolean
	{
		return !this.#expired && !this.#saving && !this.#aiBlocked;
	}

	get isDirty(): boolean
	{
		return this.#dirty;
	}

	get refusalCode(): string | null
	{
		return this.#refusalCode;
	}

	start(): void
	{
		EventManager.bind(window, 'beforeunload', this.handleBeforeUnload);
		EventManager.bind(window, 'pagehide', this.handlePageHide);
	}

	stop(): void
	{
		EventManager.unbind(window, 'beforeunload', this.handleBeforeUnload);
		EventManager.unbind(window, 'pagehide', this.handlePageHide);
	}

	markDirty(dirty: boolean = true): void
	{
		this.#dirty = dirty;
	}

	setAiBlocked(blocked: boolean): void
	{
		this.#aiBlocked = blocked;
	}

	markSaving(): boolean
	{
		if (!this.canSave)
		{
			return false;
		}

		this.#saving = true;

		return true;
	}

	saveSucceeded(state: EditorSessionState): void
	{
		this.#session.update(state);
		this.#saving = false;
		this.#dirty = false;
		this.#expired = state.status === 'expired';
	}

	saveFailed(code?: string): void
	{
		this.#saving = false;
		this.#dirty = true;
		if (this.#expired && code !== undefined)
		{
			this.#refusalCode = code;
		}

		if (code === 'session_expired')
		{
			this.#expire();
		}
		else if (code === 'file_locked')
		{
			this.#refusalCode = code;
			this.#expired = true;
			this.#session.update({ ...this.#session.state, status: 'expired' });
		}
	}

	recoverSession(state: EditorSessionState): void
	{
		this.#finishPromise = null;
		this.#session.update(state);
		this.#expired = state.status === 'expired';
		this.#refusalCode = null;
	}

	preserveDraft<Draft>(draft: Draft): Draft
	{
		return draft;
	}

	handleBeforeUnload = (event: Event): void => {
		if (!this.#dirty && !this.#saving)
		{
			return;
		}

		event.preventDefault();
		if ('returnValue' in event)
		{
			const unloadEvent = event as BeforeUnloadEvent;
			unloadEvent.returnValue = '';
		}
	};

	handlePageHide = (event: PageTransitionEvent): void => {
		if (event.persisted)
		{
			return;
		}

		void this.finish().catch(() => {});
	};

	finish(): Promise<unknown>
	{
		const state = this.#session.state;

		this.#finishPromise ??= this.#finishSession({
			fileId: this.#source.fileId,
			sessionHash: state.sessionHash,
		});

		return this.#finishPromise;
	}

	#expire(): void
	{
		if (this.#expired)
		{
			return;
		}
		this.#expired = true;
		this.#refusalCode = 'session_expired';
		this.#saving = false;
		this.#session.update({ ...this.#session.state, status: 'expired' });
		this.#onExpired();
	}
}

function finishHtmlEditorSession(data: { fileId: number, sessionHash: string }): Promise<unknown>
{
	const body = new URLSearchParams({
		fileId: String(data.fileId),
		sessionHash: data.sessionHash,
		sessid: Loc.getMessage('bitrix_sessid') ?? '',
	});

	return window.fetch('/bitrix/services/main/ajax.php?action=disk.api.file.finishHtmlEditingSession', {
		method: 'POST',
		credentials: 'same-origin',
		keepalive: true,
		body,
	});
}
