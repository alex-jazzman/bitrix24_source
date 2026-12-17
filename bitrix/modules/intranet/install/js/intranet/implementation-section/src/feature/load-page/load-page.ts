import { implementationSectionClient, type ImplementationSectionClient }
	from '../../infrastructure/service/implementation-section-client/implementation-section-client';
import { type useImplementationSectionStore } from '../../model/implementation-section/implementation-section-store';
import { type PageModel } from '../../model/implementation-section/types';
import { tryApplyStepUpdate } from '../apply-step-update/apply-step-update';

export class LoadPage
{
	#pendingRead: Promise<void> | null = null;
	#mutations: Promise<void> = Promise.resolve();
	#generation = 0;
	#pointGeneration = 0;
	#disposed = false;
	#recover = false;
	#mutationCount = 0;

	constructor(
		readonly store: ReturnType<typeof useImplementationSectionStore>,
		readonly client: ImplementationSectionClient = implementationSectionClient,
		private readonly onConfirmed: (page: PageModel) => void = () => {},
	)
	{}

	load(): Promise<void>
	{
		if (this.#disposed)
		{
			return Promise.resolve();
		}

		if (this.#pendingRead)
		{
			return this.#pendingRead;
		}

		const generation = this.#generation;
		this.store.setLoading(true);
		this.store.setError(null);
		this.#pendingRead = this.client.fetchPageData().then((page) => {
			if (this.#disposed)
			{
				return;
			}

			if (generation !== this.#generation || this.#mutationCount > 0)
			{
				this.#recover = true;

				return;
			}

			this.store.replacePage(page);
			this.onConfirmed(page);
		}).catch(() => {
			if (!this.#disposed && generation === this.#generation)
			{
				this.store.setError('LOAD_ERROR');
			}
		}).then(async () => {
			this.#pendingRead = null;
			if (!this.#disposed)
			{
				this.store.setLoading(false);
				if (this.#recover && this.#mutationCount === 0)
				{
					this.#recover = false;
					await this.load();
				}
			}
		});

		return this.#pendingRead;
	}

	async handleUpdate(payload: unknown): Promise<void>
	{
		if (this.#disposed)
		{
			return;
		}

		if (!this.store.page && this.#pendingRead)
		{
			await this.#pendingRead;
		}

		if (this.#disposed)
		{
			return;
		}

		if (tryApplyStepUpdate(payload, this.store))
		{
			this.#generation++;
			this.#pointGeneration++;
			this.confirm();

			return;
		}

		if (this.#pendingRead)
		{
			this.#generation++;
			this.#recover = true;
		}
		await this.load();
	}

	async joinChat(): Promise<number | null>
	{
		if (this.#disposed)
		{
			return null;
		}

		try
		{
			const { chatId } = await this.client.joinChat();
			if (this.#disposed)
			{
				return null;
			}
			this.store.setError(null);

			return chatId;
		}
		catch (error: unknown)
		{
			if (!this.#disposed)
			{
				this.store.setError('ACTION_ERROR');
			}
			throw error;
		}
	}

	runMutation<T>(
		request: () => Promise<T>,
		apply: (value: T) => boolean,
		isCompatibleWithPoints: (value: T) => boolean = () => false,
	): Promise<void>
	{
		this.#mutationCount++;
		const operation = this.#mutations.then(async () => {
			if (this.#disposed)
			{
				return;
			}
			const generation = this.#generation;
			const pointGeneration = this.#pointGeneration;
			const value = await request();
			if (this.#disposed)
			{
				return;
			}

			const compatibleOverlap = this.#generation - generation === this.#pointGeneration - pointGeneration
				&& isCompatibleWithPoints(value);
			if ((generation !== this.#generation && !compatibleOverlap) || !apply(value))
			{
				this.#recover = true;
			}
			else
			{
				this.#generation++;
				this.store.setError(null);
				this.confirm();
			}
		}).catch((error: unknown) => {
			if (!this.#disposed)
			{
				this.store.setError('ACTION_ERROR');
			}
			throw error;
		}).finally(async () => {
			this.#mutationCount--;
			if (this.#recover && this.#mutationCount === 0 && !this.#disposed)
			{
				this.#recover = false;
				await this.load();
			}
		});
		this.#mutations = operation.catch(() => {});

		return operation;
	}

	destroy(): void
	{
		this.#disposed = true;
		this.#generation++;
		this.#recover = false;
		this.store.clear();
	}

	private confirm(): void
	{
		if (this.store.page)
		{
			this.onConfirmed(this.store.page);
		}
	}
}
