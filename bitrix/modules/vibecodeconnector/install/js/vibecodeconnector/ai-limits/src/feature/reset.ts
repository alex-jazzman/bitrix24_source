import { Type } from 'main.core';
import {
	type ResetBody,
	type ResetOffer,
	type ResetOutcome,
	type ResetResult,
	type ResetWindow,
	type Scope,
} from '../const/types';
import { matchesCommand, ResetService, validBody } from '../infrastructure/service/reset-service';

type ResetOptions = {
	service: ResetService;
	uuid: () => string;
	now?: () => number;
};

type PendingReset = {
	body: ResetBody;
	operationId: string | null;
	retryAt: number;
};

export class Reset
{
	#disposed = false;
	#active = new Map<Scope, PendingReset>();
	#pending = new Map<Scope, Promise<ResetOutcome>>();
	#rejectedRevision = new Map<Scope, string>();
	#now: () => number;

	constructor(private options: ResetOptions)
	{
		this.#now = options.now ?? Date.now;
	}

	hasPending(scope: Scope): boolean
	{
		return this.#active.has(scope);
	}

	confirm(scope: Scope, offer: ResetOffer): Promise<ResetOutcome>
	{
		return this.run(scope, async () => {
			const current = this.#active.get(scope);
			if (current)
			{
				return this.read(scope, current);
			}
			if (!validOffer(offer, this.#now()) || this.#rejectedRevision.get(scope) === offer.revision)
			{
				return { kind: 'unavailable' };
			}

			const body: ResetBody = {
				requestId: this.options.uuid().toLowerCase(),
				expectedWindows: (['5h', 'day', 'week', 'month'] as ResetWindow[])
					.filter((window) => offer.resetWindows.includes(window)),
				expectedRevision: offer.revision,
			};
			if (!validBody(body))
			{
				return { kind: 'unavailable' };
			}
			const active = { body, operationId: null, retryAt: 0 };
			this.#active.set(scope, active);

			return this.request(scope, active, this.options.service.reset(scope, body));
		});
	}

	recover(scope: Scope): Promise<ResetOutcome>
	{
		return this.run(scope, async () => {
			const active = this.#active.get(scope);

			return active ? this.read(scope, active) : { kind: 'unavailable' };
		});
	}

	retryDelay(scope: Scope): number | null
	{
		const active = this.#active.get(scope);

		return active ? Math.max(0, active.retryAt - this.#now()) : null;
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#active.clear();
		this.#pending.clear();
		this.#rejectedRevision.clear();
	}

	private run(scope: Scope, action: () => Promise<ResetOutcome>): Promise<ResetOutcome>
	{
		if (this.#disposed || !['personal', 'company'].includes(scope))
		{
			return Promise.resolve({ kind: 'unavailable' });
		}
		const pending = this.#pending.get(scope);
		if (pending)
		{
			return pending;
		}

		const task = action().catch((): ResetOutcome => ({ kind: 'unavailable' })).finally(() => {
			this.#pending.delete(scope);
		});
		this.#pending.set(scope, task);

		return task;
	}

	private async read(scope: Scope, active: PendingReset): Promise<ResetOutcome>
	{
		if (active.retryAt > this.#now())
		{
			return { kind: 'unresolved' };
		}

		const selector = active.operationId ? { operationId: active.operationId } : { requestId: active.body.requestId };

		return this.request(scope, active, this.options.service.operation(scope, selector));
	}

	private async request(scope: Scope, active: PendingReset, response: Promise<ResetResult>): Promise<ResetOutcome>
	{
		try
		{
			const result = await response;
			if (this.#disposed)
			{
				return { kind: 'unavailable' };
			}
			if (!matchesCommand(result, active.body, active.operationId))
			{
				return { kind: 'unresolved' };
			}
			active.operationId = result.operation.operationId;
			active.retryAt = 0;
			if (result.operation.state !== 'PROCESSING')
			{
				this.#active.delete(scope);
				if (result.operation.decisionReason === 'OFFER_CHANGED')
				{
					this.#rejectedRevision.set(scope, active.body.expectedRevision);
				}
			}

			return { kind: 'operation', ...result };
		}
		catch (error)
		{
			if (this.#disposed)
			{
				return { kind: 'unavailable' };
			}
			const codes = errorCodes(error);
			if (codes.includes('AI_LIMITS_RESULT_UNAVAILABLE'))
			{
				this.#active.delete(scope);

				return { kind: 'unavailable', reason: 'result-unavailable' };
			}
			if (codes.some((code) => ['ACCESS_DENIED', 'NOT_ADMIN', 'AUTHENTICATION_REQUIRED',
				'AI_LIMITS_UNAVAILABLE', 'OPERATION_NOT_FOUND'].includes(code)))
			{
				this.#active.delete(scope);

				return { kind: 'unavailable' };
			}
			const details = error as { errors?: { customData?: { retryAfterSeconds?: number } }[];
				retryAfterSeconds?: number; retryAfterMs?: number };
			const delay = Math.max(0, details?.retryAfterMs ?? 0, 1000 * (details?.retryAfterSeconds ?? 0),
				...(details?.errors ?? []).map((item) => 1000 * (item.customData?.retryAfterSeconds ?? 0)));
			if (Number.isFinite(delay) && delay > 0)
			{
				active.retryAt = this.#now() + delay;
			}

			return { kind: 'unresolved' };
		}
	}
}

function validOffer(offer: ResetOffer, now: number): boolean
{
	return offer && Array.isArray(offer.resetWindows) && offer.resetWindows.length > 0
		&& offer.resetWindows.every((window) => ['5h', 'day', 'week', 'month'].includes(window))
		&& new Set(offer.resetWindows).size === offer.resetWindows.length
		&& Type.isString(offer.revision) && offer.revision.trim().length > 0 && offer.revision.length <= 512
		&& [offer.expiresAt, offer.validUntil].every((value) => value === null
			|| (Type.isString(value) && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value) && Date.parse(value) > now));
}

function errorCodes(error: unknown): string[]
{
	const source = error as { code?: string; errors?: { code?: string }[] };

	return [source?.code, ...(source?.errors?.map((item) => item.code) ?? [])].filter(Boolean) as string[];
}
