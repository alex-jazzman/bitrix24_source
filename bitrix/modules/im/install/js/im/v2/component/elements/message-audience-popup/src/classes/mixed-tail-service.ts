import {
	REACTIONS_DESCRIPTOR,
	TailService,
	VIEWERS_DESCRIPTOR,
	type AudienceRow,
	type TailSource,
} from './tail-service';

type MixedTailServiceOptions = {
	includeReactions?: boolean,
	reactionsSource?: TailSource,
	viewersSource?: TailSource,
};

const SOURCE_PAGES_PER_LOAD = 3;

export class MixedTailService
{
	#includeReactions: boolean;
	#reactions: TailSource;
	#viewers: TailSource;
	#reactorUserIds: Set<number> = new Set();
	#viewersStarted: boolean = false;
	#buffer: AudienceRow[] = [];

	constructor(options: MixedTailServiceOptions = {})
	{
		this.#includeReactions = options.includeReactions !== false;
		this.#reactions = options.reactionsSource ?? new TailService(REACTIONS_DESCRIPTOR);
		this.#viewers = options.viewersSource ?? new TailService(VIEWERS_DESCRIPTOR);
	}

	hasMoreItemsToLoad(): boolean
	{
		if (this.#buffer.length > 0)
		{
			return true;
		}

		if (this.#includeReactions && this.#reactions.hasMoreItemsToLoad())
		{
			return true;
		}

		return !this.#viewersStarted || this.#viewers.hasMoreItemsToLoad();
	}

	async loadFirstPage(messageId: number): Promise<AudienceRow[]>
	{
		this.#reactorUserIds.clear();
		this.#viewersStarted = false;
		this.#buffer = [];

		if (this.#includeReactions)
		{
			const rows = await this.#reactions.loadFirstPage(messageId);
			this.#registerReactors(rows);
			this.#buffer.push(...rows);
		}
		const remainingSourcePages = this.#includeReactions ? SOURCE_PAGES_PER_LOAD - 1 : SOURCE_PAGES_PER_LOAD;
		await this.#fillBuffer(messageId, remainingSourcePages);

		return this.#takePage();
	}

	async loadNextPage(messageId: number): Promise<AudienceRow[]>
	{
		await this.#fillBuffer(messageId, SOURCE_PAGES_PER_LOAD);

		return this.#takePage();
	}

	#registerReactors(rows: AudienceRow[]): void
	{
		rows.forEach((row) => this.#reactorUserIds.add(row.userId));
	}

	async #fillBuffer(messageId: number, remainingSourcePages: number): Promise<void>
	{
		if (this.#buffer.length >= this.#getPageSize() || remainingSourcePages === 0)
		{
			return;
		}

		const rows = await this.#loadSourcePage(messageId);
		if (rows === null)
		{
			return;
		}

		this.#buffer.push(...rows);
		await this.#fillBuffer(messageId, remainingSourcePages - 1);
	}

	async #loadSourcePage(messageId: number): Promise<AudienceRow[] | null>
	{
		if (this.#includeReactions && this.#reactions.hasMoreItemsToLoad())
		{
			const rows = await this.#reactions.loadNextPage(messageId);
			this.#registerReactors(rows);

			return rows;
		}

		return this.#loadViewerPage(messageId);
	}

	async #loadViewerPage(messageId: number): Promise<AudienceRow[] | null>
	{
		if (this.#viewersStarted && !this.#viewers.hasMoreItemsToLoad())
		{
			return null;
		}

		const page = this.#viewersStarted
			? await this.#viewers.loadNextPage(messageId)
			: await this.#viewers.loadFirstPage(messageId);
		this.#viewersStarted = true;

		return page.filter((row) => !this.#reactorUserIds.has(row.userId));
	}

	#takePage(): AudienceRow[]
	{
		return this.#buffer.splice(0, this.#getPageSize());
	}

	#getPageSize(): number
	{
		return this.#viewers.getItemsPerPage();
	}
}
