import { Type } from 'main.core';
import { type CompanyUsage, type CompanyUsageState, type CompanyWindowId } from '../const/types';
import { CompanyUsageService, normalizeUsage } from '../infrastructure/service/company-usage-service';

type Source = { load(windowId: CompanyWindowId, refresh?: boolean): Promise<CompanyUsage> };
type ReadStatus = 'success' | 'error';
type ReportRead = (status: ReadStatus) => void;

export class LoadCompanyUsage
{
	#generation = 0;

	#disposed = false;

	constructor(
		public readonly state: CompanyUsageState = {
			status: 'idle', refreshing: false, selectedWindow: null, usage: null,
		},
		private service: Source = new CompanyUsageService(),
	)
	{}

	hydrate(windowId: CompanyWindowId, value: unknown): void
	{
		if (this.#disposed)
		{
			return;
		}

		if (!['day', 'week', 'month'].includes(windowId))
		{
			throw new Error('Invalid company usage window');
		}

		let usage: CompanyUsage = {
			windowId,
			availability: 'unavailable',
			actualAt: null,
			totalUsedPercent: null,
			groups: [],
		};
		try
		{
			usage = normalizeUsage(value, windowId);
		}
		catch
		{
			// Invalid bootstrap data stays unavailable until an explicit retry.
		}
		this.#generation++;
		this.state.selectedWindow = windowId;
		this.state.refreshing = false;
		this.state.usage = usage;
		this.state.status = 'ready';
	}

	async open(windowId: CompanyWindowId, refresh = false, onResult?: ReportRead): Promise<void>
	{
		if (this.#disposed)
		{
			return;
		}

		if (!['day', 'week', 'month'].includes(windowId))
		{
			throw new Error('Invalid company usage window');
		}

		if ((this.state.status === 'loading' || this.state.refreshing) && this.state.selectedWindow === windowId)
		{
			return;
		}
		const generation = ++this.#generation;
		const previous = this.state.selectedWindow === windowId ? this.state.usage : null;
		this.#begin(windowId);

		let status: ReadStatus | null = null;
		try
		{
			const usage = await this.service.load(windowId, refresh);
			if (this.#current(generation))
			{
				this.#accept(usage, previous);
				status = usage.refreshStatus ?? null;
			}
		}
		catch (error)
		{
			if (this.#current(generation))
			{
				this.#reject(error);
				status = 'error';
			}
		}
		finally
		{
			if (this.#current(generation))
			{
				this.state.refreshing = false;
				if (refresh && status !== null)
				{
					onResult?.(status);
				}
			}
		}
	}

	retry(onResult?: ReportRead): Promise<void>
	{
		const windowId = this.state.selectedWindow;

		return windowId !== null && this.canRetry() ? this.open(windowId, true, onResult) : Promise.resolve();
	}

	canRetry(): boolean
	{
		return !this.#disposed && this.state.selectedWindow !== null && this.state.status !== 'loading'
			&& !this.state.refreshing;
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#generation++;
	}

	#begin(windowId: CompanyWindowId): void
	{
		const sameWindow = this.state.selectedWindow === windowId;
		const background = sameWindow && this.state.status !== 'idle';
		this.state.selectedWindow = windowId;
		this.state.refreshing = false;
		if (!sameWindow)
		{
			this.state.usage = null;
		}

		this.state.refreshing = background;
		if (!background)
		{
			this.state.status = 'loading';
		}
	}

	#accept(usage: CompanyUsage, previous: CompanyUsage | null): void
	{
		if (usage.availability === 'unavailable' && previous !== null && previous.availability !== 'unavailable')
		{
			this.state.status = 'error';
		}
		else
		{
			this.state.usage = usage;
			this.state.status = 'ready';
		}
	}

	#reject(error: unknown): void
	{
		if (Type.isObject(error) && 'accessDenied' in error && error.accessDenied === true)
		{
			this.state.usage = null;
		}
		this.state.status = 'error';
	}

	#current(generation: number): boolean
	{
		return !this.#disposed && generation === this.#generation;
	}
}
