import {
	type AcquireData,
	type HeartbeatData,
	type ReleaseData,
	type SaveData,
} from '../../infrastructure/service/markdown-editor/markdown-editor';
import {
	type EditTarget,
	type ServiceResult,
	type SessionStateModel,
} from '../../infrastructure/service/markdown-editor/types';
import { type Scheduler } from '../../lib/scheduler/scheduler';
import { type DecodedSource, decodeSource, encodeSource } from '../../lib/source-codec/source-codec';
import { type DocumentState } from '../../model/page-state/types';
import { type WriteOutcome } from '../autosave/autosave';

/** The actions of API-01 the session needs (`markdownEditorService`). */
export type EditSessionService = {
	acquire(target: EditTarget): Promise<ServiceResult<AcquireData>>,
	heartbeat(target: EditTarget, sessionHash: string, idleSeconds: number): Promise<ServiceResult<HeartbeatData>>,
	save(
		target: EditTarget,
		sessionHash: string,
		baseVersion: number,
		contentBase64: string,
	): Promise<ServiceResult<SaveData>>,
	release(target: EditTarget, sessionHash: string): Promise<ServiceResult<ReleaseData>>,
	sendReleaseBeacon(target: EditTarget, sessionHash: string): boolean,
};

export type EditSessionDeps = {
	service: EditSessionService,
	scheduler: Scheduler,
};

export type EditRefusalReason = {
	code: string,
	message: string,
	// what the server tells besides: whose the session is and when it goes out by itself (`session_busy`)
	customData: Record<string, unknown> | null,
};

export type OpenResult = {
	success: true,
	session: EditSession,
	source: DecodedSource,
} | {
	success: false,
	refusal: EditRefusalReason,
};

/** The result of one pulse: the session lives (maybe expired, AC-058), or the server refuses it. */
export type PulseOutcome = {
	success: true,
	isExpired: boolean,
} | {
	success: false,
	code: string,
	message: string,
};

/** What the server tells after the release: the readiness of the document and its newest revision. */
export type ReleasedDocument = {
	document: DocumentState,
	contentUrl: string | null,
};

export const EncodingRefusalCode = 'encoding';

/**
 * The exclusive editing session of one Markdown file: the server holds it while the page pulses and
 * writes. The source is written back as the same bytes it was read (BOM, line breaks); every write is
 * based on the version the previous one made.
 */
export class EditSession
{
	#target: EditTarget;
	#service: EditSessionService;
	#scheduler: Scheduler;
	#hash: string;
	#baseVersion: number;
	#hasBom: boolean;
	#isExpired: boolean;
	#lastActivityAt: number;
	#lastWriteAt: number | null = null;
	#writeCount: number = 0;

	static async open(target: EditTarget, deps: EditSessionDeps): Promise<OpenResult>
	{
		const acquired = await deps.service.acquire(target);
		if (!acquired.success)
		{
			return {
				success: false,
				refusal: {
					code: acquired.error.code,
					message: acquired.error.message,
					customData: acquired.error.customData,
				},
			};
		}

		const { state, contentBase64 } = acquired.data;
		let source: DecodedSource | null = null;
		try
		{
			source = decodeSource(contentBase64);
		}
		catch
		{
			await deps.service.release(target, state.sessionHash);

			return { success: false, refusal: { code: EncodingRefusalCode, message: '', customData: null } };
		}

		return {
			success: true,
			session: new EditSession(target, state, source.hasBom, deps),
			source,
		};
	}

	constructor(target: EditTarget, state: SessionStateModel, hasBom: boolean, deps: EditSessionDeps)
	{
		this.#target = target;
		this.#service = deps.service;
		this.#scheduler = deps.scheduler;
		this.#hash = state.sessionHash;
		this.#baseVersion = state.baseVersion;
		this.#isExpired = state.status === 'expired';
		this.#hasBom = hasBom;
		this.#lastActivityAt = this.#scheduler.now();
	}

	get hash(): string
	{
		return this.#hash;
	}

	get lastWriteAt(): number | null
	{
		return this.#lastWriteAt;
	}

	get isExpired(): boolean
	{
		return this.#isExpired;
	}

	async write(text: string): Promise<WriteOutcome>
	{
		const saved = await this.#service.save(
			this.#target,
			this.#hash,
			this.#baseVersion,
			encodeSource(text, this.#hasBom),
		);
		if (!saved.success)
		{
			return { success: false, code: saved.error.code, message: saved.error.message };
		}

		this.#applyState(saved.data.state);
		this.#lastWriteAt = this.#scheduler.now();
		this.#writeCount++;

		return { success: true, revision: { ...saved.data.revision } };
	}

	/** A pulse of the session: carries how long the user has done nothing in the editor. */
	async pulse(idleSeconds: number = this.idleSeconds()): Promise<PulseOutcome>
	{
		const writeCount = this.#writeCount;
		const hash = this.#hash;
		const answer = await this.#service.heartbeat(this.#target, hash, idleSeconds);
		if (!answer.success)
		{
			return { success: false, code: answer.error.code, message: answer.error.message };
		}

		// a write which ended after the pulse was sent knows the session better; a session taken anew meanwhile
		// is not the one the pulse was about. The base is never taken from a pulse: it is the version the text
		// of the editor was read or written at, and a session taken anew may be based on a newer one.
		if (writeCount === this.#writeCount && hash === this.#hash)
		{
			this.#isExpired = answer.data.state.status === 'expired';
		}

		return { success: true, isExpired: this.#isExpired };
	}

	/**
	 * The session the tab released while it stayed in the cache of the browser is replaced by one taken anew.
	 * The base stays the version the text was read at: a file changed meanwhile is refused by the next write
	 * (`content_changed`), never written over.
	 */
	resume(state: SessionStateModel): void
	{
		this.#hash = state.sessionHash;
		this.#isExpired = state.status === 'expired';
	}

	/** An input, a move of the cursor or a selection (not a scroll or a hover). */
	noteActivity(): void
	{
		this.#lastActivityAt = this.#scheduler.now();
	}

	idleSeconds(): number
	{
		return Math.max(0, Math.floor((this.#scheduler.now() - this.#lastActivityAt) / 1000));
	}

	/** The fresh readiness of the document after the release; null - the release failed. */
	async release(): Promise<ReleasedDocument | null>
	{
		const released = await this.#service.release(this.#target, this.#hash);

		return released.success
			? { document: released.data.document, contentUrl: released.data.contentUrl ?? null }
			: null;
	}

	releaseByBeacon(): boolean
	{
		return this.#service.sendReleaseBeacon(this.#target, this.#hash);
	}

	#applyState(state: SessionStateModel): void
	{
		this.#hash = state.sessionHash;
		this.#baseVersion = state.baseVersion;
		this.#isExpired = state.status === 'expired';
	}
}
