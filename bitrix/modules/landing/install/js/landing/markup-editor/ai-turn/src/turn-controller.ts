import { Event, Loc, Text, Type } from 'main.core';

import { AnswerWatcher, type FinalAnswerStatus } from './answer-watcher';
import { ChatGate } from './chat-gate';
import { SendDecision } from './send-decision';
import { SelectionContext, toMarkupSelection } from './selection-context';
import { TurnRecord, type TurnRecordData } from './turn-record';
import { TurnStatus } from './turn-status';

export type AiFailure = { ok: false, code: string, message: string, cycleId?: string };
type AiPrepared = { ok: true, cycleId: string, context?: unknown };
type AiDone = { ok: true, cycleId: string };

// The part of editor.ai of visualeditor the turn uses; the editor lives in the preview frame.
export type EditorAi = {
	readonly activeCycleId: string | null,
	prepare(options?: { cycleId?: string }): Promise<AiPrepared | AiFailure>,
	resume(options?: { requestTimeoutMs?: number }): Promise<AiDone | AiFailure>,
	finish(cycleId: string): Promise<AiDone | AiFailure>,
	cancel(cycleId: string, options?: { finished?: true }): Promise<AiDone | AiFailure>,
};

export type AiOptions = {
	features: { selectionContext: true, requestTimeout: true },
	requestTimeoutMs: number,
	onTimeout: (event: { cycleId: string }) => void,
	initialAdmission: Promise<'idle'>,
};

export type TurnOptions = {
	landingId: number,
	timeoutMs: number,
	answerAction: string,
};

export type EditorPort = {
	ai: EditorAi,
	reload(): Promise<unknown>,
	reloadHistory(): Promise<void>,
	// starts the preview document over with a new editor: the only way out of a cycle the SDK keeps
	restart?(): void,
};

export interface TurnView
{
	showActive(): void;
	showApplied(): void;
	showStalled(onUnlock: () => void): void;
	hide(): void;
	notify(text: string): void;
	// speaks the text to a screen reader only
	announce(text: string): void;
	setHistoryLock(locked: boolean): void;
}

export type GateLike = {
	attach(): Promise<void>,
	detach(): void,
};

export type TurnDeps = {
	record: TurnRecord,
	watcher: Pick<AnswerWatcher, 'watch' | 'nudge' | 'stop'>,
	selection: Pick<SelectionContext, 'publish' | 'clear'>,
	view: TurnView,
	window: Window,
	now: () => number,
	createTurnId: () => string,
	editorWaitMs: number,
	createGate: (controller: TurnController, win: Window) => GateLike | null,
};

type Deferred<T> = { promise: Promise<T>, resolve: (value: T) => void };

// A follow-up of the turn on its way: the final status of the earlier question waits for its fate.
type FollowUp = { turnId: string, final: { questionId: number, status: FinalAnswerStatus } | null };

const EDITOR_WAIT_MS = 10000;
// the messenger adds a sent message to its store at once: a send not seen by then did not go (an edit, a cancel)
const SEND_START_WAIT_MS = 10000;
const MIN_RESUME_MS = 1000;
const CODE_CYCLE_NOT_FOUND = 'cycle-not-found';
const CODE_EDITOR_GONE = 'editor-gone';
// refusals of prepare while the editor has not caught up with the page yet
const NOT_READY_CODES: Set<string> = new Set(['editing-not-ready', 'editing-preparation-stale']);

const registry: Map<number, TurnController> = new Map();

const orEmpty = (text: string | null | undefined): string => text ?? '';

const createDeferred = <T>(): Deferred<T> => {
	let resolveDeferred: (value: T) => void = () => {};
	const promise = new Promise<T>((resolve) => {
		resolveDeferred = resolve;
	});

	return { promise, resolve: resolveDeferred };
};

// the text of a thrown error is technical: it goes to the console, the person is told the refusal without a reason
const toFailure = (error: unknown): AiFailure => {
	console.error('landing.markup-editor.ai-turn: the editor did not answer', error);

	return { ok: false, code: 'ai-unavailable', message: '' };
};

// A promise of another window may reject or never settle: the outcome is always a result.
const settle = <T>(call: () => Promise<T>, fallback: (error: unknown) => T): Promise<T> => {
	try
	{
		return Promise.resolve(call()).catch(fallback);
	}
	catch (error)
	{
		return Promise.resolve(fallback(error));
	}
};

const getTopWindow = (win: Window): Window | null => {
	try
	{
		return win.top;
	}
	catch
	{
		return null;
	}
};

// The site chat is the one of the panel of the editor; it is created after the controller, so it is read at the send.
const getSiteDialogId = (win: Window): string => {
	try
	{
		const panel = (win as { BX?: any }).BX?.Landing?.AiAssistant?.WidgetPanel?.instance;
		const dialogId = Type.isFunction(panel?.getSiteDialogId) ? panel.getSiteDialogId() : '';

		return Type.isString(dialogId) ? dialogId : '';
	}
	catch
	{
		return '';
	}
};

const createDefaultGate = (controller: TurnController, win: Window): GateLike => new ChatGate({
	controller,
	getSiteDialogId: () => getSiteDialogId(win),
	windows: [win, getTopWindow(win)].filter((item) => item !== null) as Window[],
});

/**
 * Holds the Marta turn of one markup page in the root window of the Sites editor.
 *
 * The turn begins with a send to the site chat (prepare of the retouch editor in the preview frame) and ends
 * with the answer of the agent to the last question: finish on success, cancel with finished otherwise.
 * The record of the turn outlives a reload of the frame and of the root window: the next editor resumes it.
 */
export class TurnController
{
	#options: TurnOptions;
	#record: TurnRecord;
	#watcher: Pick<AnswerWatcher, 'watch' | 'nudge' | 'stop'>;
	#selection: Pick<SelectionContext, 'publish' | 'clear'>;
	#view: TurnView;
	#window: Window;
	#now: () => number;
	#createTurnId: () => string;
	#editorWaitMs: number;

	#port: EditorPort | null = null;
	#portGone: Deferred<void> | null = null;
	#portWaiters: Set<(port: EditorPort | null) => void> = new Set();
	#abandoned: boolean = false;
	#preparing: boolean = false;
	#admission: Deferred<'idle'> | null = null;
	#resuming: Promise<void> = Promise.resolve();
	#closingTurnId: string | null = null;
	#closing: Promise<void> | null = null;
	#followUp: FollowUp | null = null;
	#followUpTimer: ReturnType<typeof setTimeout> | null = null;
	#deadlineTimer: ReturnType<typeof setTimeout> | null = null;
	#sendSource: Window | null = null;
	#destroyed: boolean = false;
	#gate: GateLike | null;

	static create(options: TurnOptions, deps: Partial<TurnDeps> = {}): TurnController
	{
		registry.get(options.landingId)?.destroy();
		const controller = new TurnController(options, deps);
		registry.set(options.landingId, controller);

		return controller;
	}

	static find(landingId: number, win: Window = window): TurnController | null
	{
		if (win === window)
		{
			return registry.get(landingId) ?? null;
		}

		try
		{
			// the registry of another window belongs to the bundle loaded there
			const own = (win as { BX?: any }).BX?.Landing?.MarkupEditorAiTurn?.TurnController;
			if (!own || own === TurnController || !Type.isFunction(own.find))
			{
				return null;
			}

			return Reflect.apply(own.find, own, [landingId]);
		}
		catch
		{
			return null;
		}
	}

	constructor(options: TurnOptions, deps: Partial<TurnDeps> = {})
	{
		this.#options = options;
		this.#record = deps.record ?? new TurnRecord(options.landingId);
		this.#watcher = deps.watcher ?? new AnswerWatcher({
			landingId: options.landingId,
			action: options.answerAction,
		});
		this.#selection = deps.selection ?? new SelectionContext();
		this.#window = deps.window ?? window;
		this.#view = deps.view ?? new TurnStatus({ root: this.#window.document });
		this.#now = deps.now ?? Date.now;
		this.#createTurnId = deps.createTurnId ?? (() => Text.getRandom(16));
		this.#editorWaitMs = deps.editorWaitMs ?? EDITOR_WAIT_MS;

		Event.bind(this.#window, 'pagehide', this.#handlePageHide);
		this.#restore();
		this.#watchDeadline();
		this.#gate = (deps.createGate ?? createDefaultGate)(this, this.#window);
		void this.#gate?.attach();
	}

	getMountAiOptions(): AiOptions
	{
		const admission = createDeferred<'idle'>();
		this.#admission = admission;
		if (this.#readLive() === null)
		{
			admission.resolve('idle');
		}

		return {
			features: { selectionContext: true, requestTimeout: true },
			requestTimeoutMs: this.#options.timeoutMs,
			onTimeout: this.#handleTimeout,
			initialAdmission: admission.promise,
		};
	}

	attachEditor(port: EditorPort): () => void
	{
		const gone = createDeferred<void>();
		this.#port = port;
		this.#portGone = gone;
		this.#abandoned = false;
		this.#clearDeadlineTimer();
		this.#releaseWaiters(port);

		const live = this.#readLive();
		if (live === null)
		{
			this.#resolveAdmission();
		}
		else
		{
			this.#resuming = this.#resume(port, live);
		}

		return () => {
			gone.resolve();
			if (this.#port === port)
			{
				this.#port = null;
				this.#portGone = null;
				this.#watchDeadline();
			}
		};
	}

	markEditorAbandoned(): void
	{
		this.#abandoned = true;
		this.#releaseWaiters(null);
		this.#watchDeadline();
	}

	// source: the window of the messenger the message leaves from
	async beforeSend(dialogId: string, source: Window | null = null): Promise<SendDecision>
	{
		// a message sent while the turn is being closed would be awaited by no one: it starts the next turn
		if (this.#closing !== null)
		{
			await this.#closing.catch(() => {});
		}

		if (this.#destroyed)
		{
			return SendDecision.proceed;
		}

		// K10: the editor is locked already, the new message becomes the awaited question
		const turn = this.#record.read();
		if (turn !== null)
		{
			this.#holdFinal(turn.turnId);
			this.#publishForSend(source);

			return SendDecision.proceed;
		}

		if (this.#preparing)
		{
			return SendDecision.cancelKeepText;
		}

		this.#preparing = true;
		try
		{
			const decision = await this.#begin(dialogId);
			if (decision === SendDecision.proceed)
			{
				this.#publishForSend(source);
			}

			return decision;
		}
		finally
		{
			this.#preparing = false;
		}
	}

	// the message of the turn is in the store of the messenger: its send ends with onQuestion or onSendFailed
	onSendStarted(): void
	{
		this.#clearFollowUpTimer();
	}

	onQuestion(questionId: number): void
	{
		this.#clearSendSelection();
		// the earlier question is not awaited any more: its final status says nothing of the new one
		this.#dropFollowUp();
		const turn = this.#record.update({ questionId });
		if (turn !== null)
		{
			this.#watcher.watch(questionId, this.#finalHandler(turn.turnId, questionId));
		}
	}

	onSendFailed(): void
	{
		this.#clearSendSelection();
		const turn = this.#record.read();
		if (turn !== null && turn.questionId === null)
		{
			this.#dropFollowUp();
			void this.#end(turn.turnId, 'cancel', null);

			return;
		}

		// a failed follow-up leaves the earlier question awaited
		this.#releaseFollowUp();
	}

	onBotMessage(): void
	{
		if (this.isTurnActive())
		{
			this.#watcher.nudge();
		}
	}

	async onPackageApplied(): Promise<void>
	{
		const turn = this.#record.read();
		if (turn === null)
		{
			return;
		}

		// the selectors describe the page before this version: a next message of the turn goes without them
		this.#selection.clear();
		if (turn.selection !== null)
		{
			this.#record.update({ selection: null });
		}

		await this.#reloadHistory();
		const current = this.#record.read();
		if (current?.turnId === turn.turnId && !current.stalled)
		{
			this.#view.showApplied();
		}
	}

	async onGenerationError(): Promise<void>
	{
		const turn = this.#record.read();
		if (turn !== null)
		{
			await this.#end(turn.turnId, 'cancel', orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_FAILED')));
		}
	}

	async unlock(): Promise<void>
	{
		const turn = this.#record.read();
		if (turn !== null)
		{
			await this.#end(turn.turnId, 'cancel', orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_UNLOCKED')));
		}
	}

	isTurnActive(): boolean
	{
		return this.#record.read() !== null;
	}

	getTurnId(): string | null
	{
		return this.#record.read()?.turnId ?? null;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		// the record stays: the next window resumes the turn (K8)
		this.#destroyed = true;
		// the record stays for the next window, a value in the page context of another window does not
		this.#clearSendSelection();
		this.#dropFollowUp();
		this.#clearDeadlineTimer();
		this.#watcher.stop();
		this.#gate?.detach();
		this.#releaseWaiters(null);
		Event.unbind(this.#window, 'pagehide', this.#handlePageHide);
		if (registry.get(this.#options.landingId) === this)
		{
			registry.delete(this.#options.landingId);
		}
	}

	async #begin(dialogId: string): Promise<SendDecision>
	{
		const port = this.#port ?? (this.#abandoned ? null : await this.#waitForPort());
		if (port === null || this.#destroyed)
		{
			if (this.#abandoned || this.#destroyed)
			{
				return SendDecision.proceed;
			}

			this.#view.notify(orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_EDITOR_LOADING')));

			return SendDecision.cancelKeepText;
		}

		const gone = this.#portGone?.promise ?? Promise.resolve();
		const result = await Promise.race([
			settle(() => port.ai.prepare(), toFailure),
			gone.then((): AiFailure => this.#editorGone()),
		]);
		if (this.#port !== port && result.ok)
		{
			return this.#refuse(this.#editorGone());
		}

		if (!result.ok)
		{
			const decision = this.#refuse(result);
			if (Type.isStringFilled(result.cycleId))
			{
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
			selection,
		});
		this.#view.setHistoryLock(true);
		this.#view.showActive();

		return SendDecision.proceed;
	}

	#editorGone(): AiFailure
	{
		return {
			ok: false,
			code: CODE_EDITOR_GONE,
			message: '',
		};
	}

	#refuse(failure: AiFailure): SendDecision
	{
		// the editor is not ready yet or has gone: the person is told to wait, the text of the SDK goes to the console
		if (failure.code === CODE_EDITOR_GONE || NOT_READY_CODES.has(failure.code))
		{
			if (Type.isStringFilled(failure.message))
			{
				console.error('landing.markup-editor.ai-turn: the editor is not ready', failure.code, failure.message);
			}

			this.#view.notify(orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_EDITOR_LOADING')));

			return SendDecision.cancelKeepText;
		}

		// the code of a refusal is not a text for a person: a refusal without a message is told without the reason
		this.#view.notify(
			Type.isStringFilled(failure.message)
				? orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_PREPARE_FAILED', { '#REASON#': failure.message }))
				: orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_PREPARE_FAILED_NO_REASON')),
		);

		return SendDecision.cancelKeepText;
	}

	// A refusal after the lock of prepare leaves its cycle active in the SDK: no turn knows that cycle,
	// so without the release every next prepare is refused with cycle-active.
	async #releaseRefusedCycle(port: EditorPort, cycleId: string): Promise<void>
	{
		if (!(await this.#cancelCycle(port, cycleId)))
		{
			return;
		}

		if (Type.isFunction(port.restart))
		{
			this.#restartEditor(port);

			return;
		}

		await this.#untilGone(port, () => settle(() => port.reload(), () => null), () => null);
	}

	// Cancels a cycle no turn awaits. True when the SDK refused and keeps the cycle with the editor locked.
	async #cancelCycle(port: EditorPort, cycleId: string): Promise<boolean>
	{
		const cancelled = await this.#untilGone(
			port,
			() => settle(() => port.ai.cancel(cycleId, { finished: true }), toFailure),
			(): AiFailure => this.#editorGone(),
		);

		return !cancelled.ok && cancelled.code !== CODE_CYCLE_NOT_FOUND && cancelled.code !== CODE_EDITOR_GONE;
	}

	#waitForPort(): Promise<EditorPort | null>
	{
		return new Promise((resolve) => {
			const waiter = (port: EditorPort | null): void => {
				clearTimeout(timer);
				this.#portWaiters.delete(waiter);
				resolve(port);
			};
			const timer = setTimeout(() => waiter(null), this.#editorWaitMs);
			this.#portWaiters.add(waiter);
		});
	}

	#releaseWaiters(port: EditorPort | null): void
	{
		[...this.#portWaiters].forEach((waiter) => waiter(port));
	}

	// The root window was reloaded during a turn: keep the lock and wait for the answer before the editor comes.
	#restore(): void
	{
		const turn = this.#readLive();
		if (turn === null)
		{
			return;
		}

		this.#showTurn(turn);
		this.#watchQuestion(turn);
	}

	async #resume(port: EditorPort, turn: TurnRecordData): Promise<void>
	{
		const requestTimeoutMs = Math.max(MIN_RESUME_MS, turn.deadline - this.#now());
		const result = await this.#untilGone(
			port,
			() => settle(() => port.ai.resume({ requestTimeoutMs }), toFailure),
			(): AiFailure => this.#editorGone(),
		);
		const current = this.#record.read();
		if (current?.turnId !== turn.turnId || this.#port !== port)
		{
			// the turn ended while the editor was resuming it: the new cycle must not stay locked
			if (result.ok && this.#port === port && await this.#cancelCycle(port, result.cycleId))
			{
				this.#restartEditor(port);
			}
			this.#resolveAdmission();

			return;
		}

		if (!result.ok)
		{
			// the question watched since the restore of the root window is not awaited any more
			this.#watcher.stop();
			await this.#finalize(turn.turnId, null);

			return;
		}

		const resumed = this.#record.update({ cycleId: result.cycleId });
		if (resumed === null || this.#closingTurnId === turn.turnId)
		{
			return;
		}

		this.#selection.publish(resumed.selection);
		this.#showTurn(resumed);
		this.#watchQuestion(resumed);
	}

	#showTurn(turn: TurnRecordData): void
	{
		this.#view.setHistoryLock(true);
		if (turn.stalled)
		{
			this.#view.showStalled(this.#handleUnlock);
		}
		else
		{
			this.#view.showActive();
		}
	}

	#watchQuestion(turn: TurnRecordData): void
	{
		if (turn.questionId !== null)
		{
			this.#watcher.watch(turn.questionId, this.#finalHandler(turn.turnId, turn.questionId));
			this.#watcher.nudge();
		}
	}

	#finalHandler(turnId: string, questionId: number): (status: FinalAnswerStatus) => void
	{
		return (status: FinalAnswerStatus): void => {
			// only the answer to the awaited question of the turn ends it
			if (this.#record.read()?.questionId !== questionId)
			{
				return;
			}

			// the answer to the earlier question must not unlock the editor under the follow-up being sent
			if (this.#followUp?.turnId === turnId)
			{
				this.#followUp.final = { questionId, status };

				return;
			}

			if (status === 'completed')
			{
				void this.#end(turnId, 'finish', null);
			}
			else
			{
				void this.#end(turnId, 'cancel', orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_FAILED')));
			}
		};
	}

	#end(turnId: string, mode: 'finish' | 'cancel', message: string | null): Promise<void>
	{
		const turn = this.#record.read();
		if (turn === null || turn.turnId !== turnId || this.#closingTurnId === turnId)
		{
			return Promise.resolve();
		}

		this.#closingTurnId = turnId;
		const closing = this.#close(turn, mode, message);
		this.#closing = closing;

		return closing.finally(() => {
			if (this.#closing === closing)
			{
				this.#closing = null;
			}
		});
	}

	async #close(turn: TurnRecordData, mode: 'finish' | 'cancel', message: string | null): Promise<void>
	{
		const turnId = turn.turnId;
		this.#watcher.stop();
		await this.#resuming;

		const port = this.#port;
		const cycleId = this.#record.read()?.cycleId ?? turn.cycleId;
		let stuck = false;
		if (port !== null && cycleId !== null)
		{
			const result = await this.#untilGone(
				port,
				() => settle(
					() => (mode === 'finish' ? port.ai.finish(cycleId) : port.ai.cancel(cycleId, { finished: true })),
					toFailure,
				),
				(): AiFailure => this.#editorGone(),
			);
			// a refused end leaves the cycle of the SDK active and the editor locked; a gone editor took its cycle away
			stuck = !result.ok && result.code !== CODE_CYCLE_NOT_FOUND && result.code !== CODE_EDITOR_GONE;
			if (stuck && !Type.isFunction(port.restart))
			{
				await this.#untilGone(port, () => settle(() => port.reload(), () => null), () => null);
			}
		}

		await this.#finalize(turnId, message);
		if (stuck && port !== null)
		{
			// the record is cleared already, so the new editor starts without the turn
			this.#restartEditor(port);
		}
	}

	// The messenger of another window reads the page context of its own window: the selection goes there
	// for the time of the send only, the page context of the editor window keeps it for the whole turn.
	#publishForSend(source: Window | null): void
	{
		this.#clearSendSelection();
		const selection = source === null || source === this.#window ? null : this.#record.read()?.selection;
		if (Type.isNil(selection))
		{
			return;
		}

		this.#selection.publish(selection, source);
		this.#sendSource = source;
	}

	#clearSendSelection(): void
	{
		if (this.#sendSource !== null)
		{
			this.#selection.clear(this.#sendSource);
			this.#sendSource = null;
		}
	}

	// A follow-up of the turn is being sent: a final status of the earlier question waits for its fate.
	#holdFinal(turnId: string): void
	{
		if (this.#followUp?.turnId !== turnId)
		{
			this.#followUp = { turnId, final: null };
		}

		this.#clearFollowUpTimer();
		this.#followUpTimer = setTimeout(() => {
			this.#followUpTimer = null;
			this.#releaseFollowUp();
		}, SEND_START_WAIT_MS);
	}

	// The follow-up did not go: a final status of the earlier question it held ends the turn now.
	#releaseFollowUp(): void
	{
		const followUp = this.#followUp;
		this.#dropFollowUp();
		if (followUp?.final)
		{
			this.#finalHandler(followUp.turnId, followUp.final.questionId)(followUp.final.status);
		}
	}

	#dropFollowUp(): void
	{
		this.#clearFollowUpTimer();
		this.#followUp = null;
	}

	#clearFollowUpTimer(): void
	{
		if (this.#followUpTimer !== null)
		{
			clearTimeout(this.#followUpTimer);
			this.#followUpTimer = null;
		}
	}

	async #finalize(turnId: string, message: string | null): Promise<void>
	{
		if (this.#followUp?.turnId === turnId)
		{
			this.#dropFollowUp();
		}
		await this.#reloadHistory();
		this.#selection.clear();
		this.#sendSource = null;
		if (this.#record.read()?.turnId === turnId)
		{
			this.#record.clear();
			this.#clearDeadlineTimer();
		}
		this.#view.setHistoryLock(false);
		this.#view.hide();
		if (Type.isStringFilled(message))
		{
			this.#view.notify(message);
		}
		else
		{
			this.#view.announce(orEmpty(Loc.getMessage('LANDING_MARKUP_AI_TURN_AVAILABLE_ARIA')));
		}
		this.#resolveAdmission();
		if (this.#closingTurnId === turnId)
		{
			this.#closingTurnId = null;
		}
	}

	#restartEditor(port: EditorPort): void
	{
		if (this.#port !== port || !Type.isFunction(port.restart))
		{
			return;
		}

		try
		{
			port.restart();
		}
		catch (error)
		{
			console.error('landing.markup-editor.ai-turn: the editor was not started over', error);
		}
	}

	async #reloadHistory(): Promise<void>
	{
		const port = this.#port;
		if (port !== null)
		{
			await this.#untilGone(port, () => settle(() => port.reloadHistory(), () => {}), () => {});
		}
	}

	// A call to the editor of a frame that has gone may never settle: the turn goes on with the fallback then.
	#untilGone<T>(port: EditorPort, call: () => Promise<T>, onGone: () => T): Promise<T>
	{
		const gone = this.#port === port ? this.#portGone : null;
		if (gone === null)
		{
			return Promise.resolve(onGone());
		}

		return Promise.race([call(), gone.promise.then(onGone)]);
	}

	#resolveAdmission(): void
	{
		this.#admission?.resolve('idle');
		this.#admission = null;
	}

	// A record of a turn that has no question past its deadline cannot be asked about any more.
	#readLive(): TurnRecordData | null
	{
		const turn = this.#record.read();
		if (turn !== null && turn.questionId === null && this.#now() >= turn.deadline)
		{
			this.#record.clear();

			return null;
		}

		return turn;
	}

	// Without an editor no SDK times the turn out: the deadline of the record brings the unlock button then.
	#watchDeadline(): void
	{
		this.#clearDeadlineTimer();
		const turn = this.#port === null && !this.#destroyed ? this.#record.read() : null;
		if (turn === null || turn.stalled)
		{
			return;
		}

		this.#deadlineTimer = setTimeout(() => {
			this.#deadlineTimer = null;
			this.#handleDeadline(turn.turnId);
		}, Math.max(0, turn.deadline - this.#now()));
	}

	#clearDeadlineTimer(): void
	{
		if (this.#deadlineTimer !== null)
		{
			clearTimeout(this.#deadlineTimer);
			this.#deadlineTimer = null;
		}
	}

	#handleDeadline(turnId: string): void
	{
		const turn = this.#record.read();
		if (this.#port !== null || turn?.turnId !== turnId || turn.stalled || this.#closingTurnId === turnId)
		{
			return;
		}

		this.#record.update({ stalled: true });
		this.#view.showStalled(this.#handleUnlock);
	}

	#handleTimeout = (event: { cycleId: string }): void => {
		const turn = this.#record.read();
		if (turn === null || turn.cycleId !== event?.cycleId)
		{
			return;
		}

		this.#record.update({ stalled: true });
		this.#view.showStalled(this.#handleUnlock);
	};

	#handleUnlock = (): void => {
		void this.unlock();
	};

	#handlePageHide = (): void => {
		this.destroy();
	};
}
