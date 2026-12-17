import { Loc, Text, Type } from 'main.core';

import {
	type AiCompleted, type AiDocument, type AiFailure, type AiHistoryStep, type AiOptions, type AiPrepared,
	type AiResumed, type EditorAi, type SdkEditor, type SdkReply,
} from '../ai-types';
import { type EditorAdapter } from '../editor-adapter';

type PreparationReader = Pick<EditorAdapter, 'beginPreparationRead' | 'endPreparationRead'>;

type AiResult = AiPrepared | AiResumed | AiCompleted | AiFailure;
type Cycle = {
	id: string,
	lockId?: string,
	operationId?: string,
	external: boolean,
	cancelRequested: boolean,
	completion?: Promise<AiCompleted | AiFailure>,
	historyStep?: AiHistoryStep,
	syncedWithoutHistory?: boolean,
	syncId?: string,
	pending: Promise<AiResult> | null,
	timer?: ReturnType<typeof setTimeout>,
	requestTimeoutMs?: number,
	preparation?: { id: string, read?: { meta?: unknown } },
	beforeVersion?: string,
	selection?: { path: string, selectors: string[] },
};

export function validateAiOptions(options: AiOptions = {}): void
{
	for (const value of [options.features?.selectionContext, options.features?.requestTimeout])
	{
		if (value !== undefined && !Type.isBoolean(value))
		{
			throw new TypeError('VisualEditor AI features must be boolean');
		}
	}

	if (options.features?.requestTimeout === true
		&& (!Type.isNumber(options.requestTimeoutMs) || !Number.isFinite(options.requestTimeoutMs)
			|| options.requestTimeoutMs <= 0 || !Type.isFunction(options.onTimeout)))
	{
		throw new TypeError('VisualEditor AI timeout requires a positive duration and handler');
	}
}

export class AiCycle implements EditorAi
{
	#sdk: SdkEditor;
	#options: AiOptions;
	#pendingAdmission: () => boolean;
	#openAdmission: () => void;
	#cycle: Cycle | null = null;
	#completed: Set<string> = new Set();
	#destroyed = false;
	#preparationReader?: PreparationReader;

	constructor(
		sdk: SdkEditor,
		options: AiOptions = {},
		pendingAdmission: () => boolean = () => false,
		openAdmission: () => void = () => {},
		preparationReader?: PreparationReader,
	)
	{
		validateAiOptions(options);
		this.#sdk = sdk;
		this.#options = { ...options, features: { ...options.features } };
		this.#pendingAdmission = pendingAdmission;
		this.#openAdmission = openAdmission;
		this.#preparationReader = preparationReader;
	}

	get activeCycleId(): string | null
	{
		return this.#cycle?.id ?? null;
	}

	prepare(options: { cycleId?: string } = {}): Promise<AiPrepared | AiFailure>
	{
		const refused = this.#availability();
		if (refused || this.#pendingAdmission())
		{
			return Promise.resolve(refused ?? this.#failure('initial-admission-pending'));
		}
		let cycle = this.#cycle;
		if (cycle && options.cycleId !== cycle.id)
		{
			return Promise.resolve(this.#failure(options.cycleId ? 'cycle-not-found' : 'cycle-active', cycle));
		}

		if (!cycle && options.cycleId)
		{
			return Promise.resolve(this.#failure('cycle-not-found'));
		}

		if (cycle && (cycle.pending || cycle.external || cycle.operationId || cycle.cancelRequested))
		{
			return Promise.resolve(this.#failure('cycle-active', cycle));
		}
		cycle ??= this.#newCycle('drain');

		return this.#run(async () => {
			const result = await this.#prepare();
			if (!result.ok && result.code === 'editing-preparation-stale')
			{
				cycle.selection = undefined;
			}

			return result;
		}) as Promise<AiPrepared | AiFailure>;
	}

	resume(options: { requestTimeoutMs?: number } = {}): Promise<AiResumed | AiFailure>
	{
		const requestTimeoutMs = options.requestTimeoutMs === undefined
			? this.#options.requestTimeoutMs : options.requestTimeoutMs;
		try
		{
			validateAiOptions({ ...this.#options, requestTimeoutMs });
		}
		catch (error)
		{
			return Promise.reject(error);
		}
		const refused = this.#availability();
		if (refused || this.#cycle)
		{
			return Promise.resolve(refused ?? this.#failure('cycle-active', this.#cycle));
		}
		const cycle = this.#newCycle('hold', requestTimeoutMs);

		return this.#run(async () => {
			const lock = await this.#sdk.lockEditing!({ mode: 'hold' });
			if (!lock.ok || !lock.lockId)
			{
				return this.#failedLock(lock, cycle);
			}
			cycle.lockId = lock.lockId;
			cycle.operationId = lock.operationId ?? undefined;
			if (this.#destroyed || this.#cycle !== cycle)
			{
				return this.#failure('editor-destroyed');
			}

			if (!cycle.operationId)
			{
				return this.#failure('ai-unavailable', cycle);
			}
			this.#openAdmission();
			if (cycle.cancelRequested)
			{
				return this.#failure('cycle-active', cycle);
			}
			this.#startTimer();

			return { ok: true, cycleId: cycle.id };
		}) as Promise<AiResumed | AiFailure>;
	}

	finish(cycleId: string, options: { historyStep?: AiHistoryStep } = {}): Promise<AiCompleted | AiFailure>
	{
		return this.#complete(cycleId, true, false, options.historyStep);
	}

	cancel(cycleId: string, options: { finished?: true } = {}): Promise<AiCompleted | AiFailure>
	{
		return this.#complete(cycleId, options.finished === true, true);
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#preparationReader?.endPreparationRead();
		if (this.#cycle)
		{
			this.#clearTimer(this.#cycle);
		}
		this.#cycle = null;
		this.#completed.clear();
	}

	async #prepare(): Promise<AiResult>
	{
		const cycle = this.#cycle!;
		if (!cycle.lockId)
		{
			const lock = await this.#sdk.lockEditing!({ mode: 'drain' });
			if (!lock.ok || !lock.lockId)
			{
				return this.#failedLock(lock, cycle);
			}
			cycle.lockId = lock.lockId;
		}
		let inactive = this.#inactive(cycle);
		if (inactive)
		{
			return inactive;
		}

		if (cycle.selection === undefined && this.#options.features?.selectionContext !== false
			&& Type.isFunction(this.#sdk.getState) && Type.isFunction(this.#sdk.select))
		{
			const state = await this.#sdk.getState!();
			inactive = this.#inactive(cycle);
			if (inactive)
			{
				return inactive;
			}

			if (Type.isStringFilled(state.path) && Type.isArray(state.selection))
			{
				cycle.selection = {
					path: state.path!,
					selectors: state.selection!.map((item) => item.selector)
						.filter((selector) => Type.isStringFilled(selector)),
				};
			}
		}
		const prepared = await this.#prepareDocument();
		inactive = this.#inactive(cycle);
		if (inactive)
		{
			return inactive;
		}

		if (!prepared.ok || !prepared.preparationId || !prepared.document)
		{
			return this.#failure(prepared, cycle);
		}

		if (cycle.selection?.selectors.length)
		{
			if (cycle.selection.path !== prepared.document.path)
			{
				return this.#failure('editing-preparation-stale', cycle);
			}
			// Preparation rereads the page; restore only targets before collecting its fresh quote.
			const selected = await this.#sdk.select!(cycle.selection.selectors);
			inactive = this.#inactive(cycle);
			if (inactive)
			{
				return inactive;
			}

			if (!selected.ok || selected.found !== cycle.selection.selectors.length)
			{
				return this.#failure(selected.ok ? 'editing-preparation-stale' : selected, cycle);
			}
		}
		const context = await this.#selection(prepared, cycle);
		inactive = this.#inactive(cycle);
		if (inactive)
		{
			return inactive;
		}

		if ((context as AiFailure | null)?.ok === false)
		{
			return context as AiFailure;
		}

		return this.#begin(prepared, context);
	}

	async #begin(prepared: SdkReply, context: unknown): Promise<AiPrepared | AiFailure>
	{
		const cycle = this.#cycle!;
		const begun = await this.#sdk.beginEditingOperation!(cycle.lockId!, {
			preparationId: prepared.preparationId!,
		});
		const read = cycle.preparation?.read;
		if (begun.ok && begun.operationId)
		{
			cycle.operationId = begun.operationId;
			cycle.preparation = undefined;
		}
		const inactive = this.#inactive(cycle);
		if (inactive)
		{
			return inactive;
		}

		if (!begun.ok || !cycle.operationId || !this.#sameDocument(prepared.document!, begun.document))
		{
			return this.#failure(begun, cycle);
		}
		cycle.beforeVersion = read && Object.hasOwn(read, 'meta') ? begun.document!.version : undefined;
		cycle.external = true;
		this.#startTimer();

		return { ok: true, cycleId: cycle.id, document: prepared.document!, context, ...read };
	}

	async #prepareDocument(): Promise<SdkReply>
	{
		const cycle = this.#cycle!;
		let prepared: SdkReply | null = null;
		this.#preparationReader?.beginPreparationRead();
		try
		{
			prepared = await this.#sdk.prepareEditing!(cycle.lockId!);

			return prepared;
		}
		finally
		{
			const id = prepared?.ok && prepared.document ? prepared.preparationId : undefined;
			const read = this.#preparationReader?.endPreparationRead(id);
			if (id && !this.#inactive(cycle) && (read || cycle.preparation?.id !== id))
			{
				cycle.preparation = { id, read };
			}
		}
	}

	async #selection(prepared: SdkReply, cycle: Cycle): Promise<unknown>
	{
		if (this.#options.features?.selectionContext === false)
		{
			return null;
		}
		const context = await this.#sdk.getSelection!({ preparationId: prepared.preparationId! });
		const inactive = this.#inactive(cycle);
		if (inactive)
		{
			return inactive;
		}

		if (!Type.isPlainObject(context) || (context as SdkReply).ok === false)
		{
			return this.#failure(context, cycle);
		}
		const selectedDocument = (context as Record<string, unknown>).documentId;
		if (selectedDocument !== undefined && selectedDocument !== prepared.document!.documentId)
		{
			return this.#failure('ai-unavailable', cycle);
		}
		const selection = { ...context as Record<string, unknown> };
		delete selection.preparationId;

		return selection;
	}

	#complete(
		cycleId: string,
		finished: boolean,
		cancelling: boolean,
		requestedStep?: AiHistoryStep,
	): Promise<AiCompleted | AiFailure>
	{
		if (this.#destroyed)
		{
			return Promise.resolve(this.#failure('editor-destroyed'));
		}

		if (this.#completed.has(cycleId))
		{
			return Promise.resolve({ ok: true, cycleId });
		}
		const cycle = this.#cycle;
		if (!cycle || cycle.id !== cycleId)
		{
			return Promise.resolve(this.#failure('cycle-not-found'));
		}

		if (cycle.completion)
		{
			return cycle.completion;
		}

		if (cycle.external && !finished)
		{
			return Promise.resolve(this.#failure('external-completion-required', cycle));
		}

		let historyStep = cancelling || cycle.syncedWithoutHistory ? undefined : cycle.historyStep;
		if (requestedStep !== undefined)
		{
			const validated = this.#validateHistoryStep(cycle, requestedStep);
			if (!validated)
			{
				return Promise.resolve(this.#failure('invalid-argument', cycle));
			}

			historyStep = validated;
		}

		cycle.cancelRequested = true;
		this.#clearTimer(cycle);
		cycle.completion = Promise.resolve(cycle.pending)
			.then(() => this.#release(cycle.id, historyStep))
			.catch((error: unknown) => this.#failure(error, cycle))
			.finally(() => {
				cycle.completion = undefined;
			})
		;

		return cycle.completion;
	}

	#validateHistoryStep(cycle: Cycle, requestedStep: AiHistoryStep): AiHistoryStep | null
	{
		if (!cycle.beforeVersion || cycle.syncedWithoutHistory || !Type.isPlainObject(requestedStep))
		{
			return null;
		}

		const { id, expectedVersion, label } = requestedStep;
		if (!Type.isString(id) || id.length === 0
			|| !Type.isString(expectedVersion) || !/^[\da-f]{12}$/.test(expectedVersion)
			|| (label !== undefined && (!Type.isString(label) || label.length === 0)))
		{
			return null;
		}

		const previous = cycle.historyStep;
		if (previous && (id !== previous.id || expectedVersion !== previous.expectedVersion || label !== previous.label))
		{
			return null;
		}

		return previous ?? { id, expectedVersion, ...(label === undefined ? {} : { label }) };
	}

	async #release(cycleId: string, historyStep?: AiHistoryStep): Promise<AiCompleted | AiFailure>
	{
		const cycle = this.#cycle;
		if (this.#destroyed || cycle?.id !== cycleId)
		{
			return this.#failure(this.#destroyed ? 'editor-destroyed' : 'cycle-not-found');
		}

		if (cycle.lockId)
		{
			const unlocked = await this.#releaseLock(historyStep);
			if (this.#destroyed || this.#cycle !== cycle)
			{
				return this.#failure('editor-destroyed');
			}

			if (!unlocked.ok)
			{
				return this.#failure(unlocked, cycle);
			}
		}

		this.#completed.add(cycle.id);
		this.#cycle = null;

		return { ok: true, cycleId: cycle.id };
	}

	async #releaseLock(historyStep?: AiHistoryStep): Promise<SdkReply>
	{
		const cycle = this.#cycle!;
		const unlocked = await this.#unlock(cycle, historyStep);
		if (!cycle.syncId || unlocked.ok || unlocked.code !== 'editing-sync-stale')
		{
			return unlocked;
		}

		cycle.syncId = undefined;
		const retried = await this.#unlock(cycle, historyStep);
		if (!retried.ok && retried.code === 'editing-sync-stale')
		{
			cycle.syncId = undefined;
		}

		return retried;
	}

	async #unlock(cycle: Cycle, historyStep?: AiHistoryStep): Promise<SdkReply>
	{
		if (this.#destroyed || this.#cycle !== cycle)
		{
			return { ok: false, code: 'editor-destroyed' };
		}

		if (cycle.operationId && !cycle.syncId)
		{
			const synced = await this.#sync(historyStep);
			if (!synced.ok || !cycle.syncId || this.#destroyed || this.#cycle !== cycle)
			{
				return { ...synced, ok: false };
			}
		}

		return this.#sdk.unlockEditing!(cycle.lockId!, cycle.syncId ? { syncId: cycle.syncId } : { cancel: true });
	}

	async #sync(historyStep?: AiHistoryStep): Promise<SdkReply>
	{
		const cycle = this.#cycle!;
		const previous = cycle.historyStep;
		if (historyStep)
		{
			cycle.historyStep = historyStep;
		}
		const synced = await this.#sdk.syncEditingLock!(cycle.lockId!, {
			operationId: cycle.operationId!,
			finished: true,
			...(historyStep && {
				expectedVersion: historyStep.expectedVersion,
				history: {
					id: historyStep.id,
					beforeVersion: cycle.beforeVersion!,
					...(historyStep.label === undefined ? {} : { label: historyStep.label }),
				},
			}),
		});
		// The SDK can return these errors after committing the history step.
		if (synced.ok === false && synced.code !== 'editing-sync-stale' && synced.code !== 'mount-failed')
		{
			cycle.historyStep = previous;
		}

		if (synced.ok && synced.syncId)
		{
			cycle.syncId = synced.syncId;
			cycle.syncedWithoutHistory = historyStep === undefined;
		}

		return synced;
	}

	#run(operation: () => Promise<AiResult>): Promise<AiResult>
	{
		const cycle = this.#cycle!;
		let settle: (result: AiResult) => void = () => {};
		const pending = new Promise<AiResult>((resolve) => {
			settle = resolve;
		});
		cycle.pending = pending;
		void operation().catch((error: unknown) => {
			if (!cycle.lockId && this.#cycle === cycle)
			{
				this.#cycle = null;
			}

			return this.#failure(error, cycle);
		}).then((result) => {
			if (cycle.pending === pending)
			{
				cycle.pending = null;
			}
			settle(result);
		});

		return pending;
	}

	#newCycle(mode: 'drain' | 'hold', requestTimeoutMs = this.#options.requestTimeoutMs): Cycle
	{
		const cycle: Cycle = {
			id: Text.getRandom(32),
			external: mode === 'hold',
			cancelRequested: false,
			pending: null,
			requestTimeoutMs,
		};
		this.#cycle = cycle;

		return cycle;
	}

	#availability(): AiFailure | null
	{
		if (this.#destroyed)
		{
			return this.#failure('editor-destroyed');
		}
		const methods: (keyof SdkEditor)[] = [
			'lockEditing', 'prepareEditing', 'getSelection', 'beginEditingOperation', 'syncEditingLock', 'unlockEditing',
		];

		return methods.every((method) => Type.isFunction(this.#sdk[method]))
			? null : this.#failure('ai-unavailable');
	}

	#inactive(cycle: Cycle): AiFailure | null
	{
		if (this.#destroyed)
		{
			return this.#failure('editor-destroyed');
		}

		if (this.#cycle !== cycle)
		{
			return this.#failure('cycle-not-found');
		}

		return cycle.cancelRequested ? this.#failure('cycle-active', cycle) : null;
	}

	#failedLock(result: SdkReply, cycle: Cycle): AiFailure
	{
		if (this.#cycle === cycle)
		{
			this.#cycle = null;
		}

		return this.#failure(this.#destroyed ? 'editor-destroyed' : result);
	}

	#failure(reason: unknown, cycle?: Cycle | null): AiFailure
	{
		const error = Type.isObjectLike(reason) ? reason as SdkReply : null;

		return {
			ok: false,
			code: Type.isString(reason) ? reason : error?.code ?? 'ai-unavailable',
			message: error?.message ?? Loc.getMessage('VISUALEDITOR_REQUEST_ERROR') as string,
			...(cycle && this.#cycle === cycle ? { cycleId: cycle.id } : {}),
		};
	}

	#sameDocument(expected: AiDocument, actual?: AiDocument): boolean
	{
		return actual?.documentId === expected.documentId
			&& actual.path === expected.path && actual.version === expected.version;
	}

	#startTimer(): void
	{
		const cycle = this.#cycle!;
		if (this.#options.features?.requestTimeout !== true || cycle.timer !== undefined)
		{
			return;
		}
		const deadline = Date.now() + cycle.requestTimeoutMs!;
		const notify = (): void => {
			if (this.#destroyed || this.#cycle !== cycle)
			{
				return;
			}
			const remaining = deadline - Date.now();
			if (remaining > 0)
			{
				cycle.timer = setTimeout(notify, Math.min(remaining, 2_147_483_647));

				return;
			}
			cycle.timer = undefined;
			void Promise.resolve().then(() => {
				if (!this.#destroyed && this.#cycle === cycle)
				{
					return this.#options.onTimeout!({ cycleId: cycle.id });
				}

				return null;
			}).catch(() => {});
		};
		cycle.timer = setTimeout(notify, Math.min(cycle.requestTimeoutMs!, 2_147_483_647));
	}

	#clearTimer(cycle: Cycle): void
	{
		if (cycle.timer !== undefined)
		{
			clearTimeout(cycle.timer);
		}
	}
}
