import { type Scope, type LimitsView } from '../const/types';
import { type LimitsSource } from '../infrastructure/service/types';
import { LimitsService } from '../infrastructure/service/limits-service';
import { HISTORY_MAX_AGE_MS, mapDtoToModel, instant, record } from '../infrastructure/service/mappers';

type Store = { scope: Scope; view: LimitsView | null; loading: boolean; error: boolean };
type ReadStatus = 'success' | 'error';
type OnReadResult = (status: ReadStatus) => void;

export class LoadLimits
{
	#generation = 0;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#disposed = false;
	#paused = false;
	#refreshAt: number | null = null;
	constructor(
		private store: Store,
		private service: LimitsSource = new LimitsService(),
		private options: { retryDelayMs?: number; silentRefresh?: boolean; autoRefresh?: boolean;
			onLoaded?: (view: LimitsView) => void } = {},
	)
	{}

	load(scope: Scope, refresh = false, onResult?: OnReadResult): Promise<void>
	{
		return this.#load(scope, refresh, undefined, onResult);
	}

	async #load(scope: Scope, refresh: boolean, previous?: LimitsView, onResult?: OnReadResult): Promise<void>
	{
		if (this.#disposed || this.#paused)
		{
			return;
		}

		if (scope !== 'personal' && scope !== 'company')
		{
			throw new Error('Invalid AI limits scope');
		}
		const generation = ++this.#generation;
		this.#clearTimer();
		if (this.store.scope !== scope)
		{
			this.store.view = null;
		}
		this.store.scope = scope;
		if (!previous)
		{
			this.store.loading = true;
			this.store.error = false;
		}
		let status: ReadStatus | null = null;
		try
		{
			const dto = await this.service.load(scope, refresh);
			if (!this.#current(generation))
			{
				return;
			}
			const view = mapDtoToModel(dto);
			if (view.scope !== scope)
			{
				throw new Error('AI limits response scope mismatch');
			}
			if (previous && !acceptBackgroundView(view, dto))
			{
				this.#schedule(previous);
				return;
			}
			this.store.view = view;
			this.#schedule(view);
			this.options.onLoaded?.(view);
			const refreshStatus = record(dto).refreshStatus;
			if (refreshStatus === 'success' || refreshStatus === 'error')
			{
				status = refreshStatus;
			}
		}
		catch (error)
		{
			status = 'error';
			if (this.#current(generation))
			{
				if (previous && !accessDenied(error))
				{
					this.#schedule(previous);
					return;
				}
				this.store.error = true;
				this.store.view = this.#failedView(scope, error);
				this.#schedule(this.store.view);
			}
		}
		finally
		{
			if (this.#current(generation))
			{
				this.store.loading = false;
				if (refresh && status !== null)
				{
					onResult?.(status);
				}
			}
		}
	}

	hydrate(dto: unknown): void
	{
		if (this.#disposed)
		{
			return;
		}
		const view = mapDtoToModel(dto);
		this.#generation++;
		this.#clearTimer();
		this.store.scope = view.scope;
		this.store.view = view;
		this.store.loading = false;
		this.store.error = false;
		this.#schedule(view);
	}

	refresh(scope: Scope = this.store.scope): Promise<void>
	{
		return this.load(scope);
	}

	pause(): void
	{
		this.#paused = true;
		this.#generation++;
		this.#clearTimer();
		if (this.store.loading)
		{
			this.#refreshAt = Date.now();
			this.store.loading = false;
		}
	}

	resume(): void
	{
		if (this.#disposed || !this.#paused)
		{
			return;
		}
		this.#paused = false;
		if (this.#refreshAt !== null && this.#refreshAt <= Date.now() && this.options.autoRefresh !== false)
		{
			void this.refresh();
		}
		else if (this.store.view)
		{
			if (this.#refreshAt !== null && this.#refreshAt <= Date.now())
			{
				this.#expire();
			}
			this.#schedule(this.store.view);
		}
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#generation++;
		this.#clearTimer();
		this.store.loading = false;
	}

	#current(generation: number): boolean
	{
		return !this.#disposed && !this.#paused && generation === this.#generation;
	}

	#clearTimer(): void
	{
		if (this.#timer !== null)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}
	}

	#failedView(scope: Scope, error: unknown): LimitsView
	{
		const eligible = scope === 'company' && this.options.autoRefresh === false
			&& this.store.view?.ui.eligible === true && !accessDenied(error);

		return mapDtoToModel({ scope, availability: 'unavailable', ui: { eligible } });
	}

	#expire(): void
	{
		// A timer can revoke an offer, but only the server can change quota consumption.
		const current = this.store.view;
		if (current)
		{
			const manualCompany = current.scope === 'company' && this.options.autoRefresh === false;
			const expired = Date.now() >= instant(current.receivedAt) + 300_000
				|| current.windows.some((window) => instant(window.resetAt) <= Date.now());
			const source = manualCompany && current.availability === 'fresh' && expired
				? { ...current, availability: 'stale' } : current;
			const mapped = mapDtoToModel(source);
			this.store.view = {
				...mapped,
				windows: manualCompany || current.availability === 'stale' ? mapped.windows : current.windows,
				actions: { ...mapped.actions, reset: false, request: false },
				reset: null,
			};
		}
	}

	#automaticBoundaries(view: LimitsView, pending: boolean, now: number): number[]
	{
		if (this.options.autoRefresh === false)
		{
			return [];
		}

		if (view.scope === 'personal' && view.availability === 'fresh' && !pending)
		{
			return [now + 300_000];
		}

		if (view.availability === 'stale')
		{
			return [now + (this.options.retryDelayMs ?? 300_000)];
		}

		if (!pending && view.availability === 'unavailable'
			&& (this.options.retryDelayMs || (view.scope === 'personal' && view.ui.eligible)))
		{
			return [now + (this.options.retryDelayMs ?? 60_000)];
		}

		return [];
	}

	#schedule(view: LimitsView, pending = false): void
	{
		this.#clearTimer();
		const generation = this.#generation;
		const now = Date.now();
		const snapshotExpiresAt = instant(view.receivedAt) + 300_000;
		const boundaries = [instant(view.reset?.validUntil),
			instant(view.reset?.offer?.expiresAt), instant(view.presentation.billingActualAt) + 300_000,
			instant(view.presentation.balanceActualAt) + 300_000,
			instant(view.displayTier?.actualAt) + HISTORY_MAX_AGE_MS,
			...view.windows.map((window) => instant(window.resetAt))].filter((time) => time > now);
		if (snapshotExpiresAt > now && (view.scope === 'company' || view.reset?.available))
		{
			boundaries.push(snapshotExpiresAt);
		}
		boundaries.push(...this.#automaticBoundaries(view, pending, now));
		if (view.availability === 'stale')
		{
			boundaries.push(instant(view.actualAt) + HISTORY_MAX_AGE_MS);
		}

		this.#refreshAt = boundaries.length > 0 ? Math.min(...boundaries) : null;
		if (this.#paused || this.#refreshAt === null)
		{
			return;
		}
		const timer = setTimeout(() => {
			if (!this.#current(generation) || this.#timer !== timer || this.store.scope !== view.scope)
			{
				return;
			}
			this.#timer = null;
			if (this.options.autoRefresh !== false && this.options.silentRefresh && view.availability === 'fresh')
			{
				void this.#load(view.scope, false, view);
				return;
			}
			this.#expire();
			if (this.options.autoRefresh !== false && !this.store.loading)
			{
				void this.refresh(view.scope);
			}
			if (this.store.view)
			{
				this.#schedule(this.store.view, true);
			}
		}, this.#refreshAt - now);
		this.#timer = timer;
	}
}

function acceptBackgroundView(view: LimitsView, dto: unknown): boolean
{
	const source = record(dto);

	return record(source.ui).eligible === false || source.state === 'blocked' || Boolean(view.displayTier)
		|| (view.availability === 'fresh' && view.state !== 'unavailable' && view.ui.eligible);
}

function accessDenied(error: unknown): boolean
{
	const errors = record(error).errors;

	return Array.isArray(errors) && errors.some((item) =>
		['ACCESS_DENIED', 'AUTHENTICATION_REQUIRED'].includes(record(item).code as string));
}
