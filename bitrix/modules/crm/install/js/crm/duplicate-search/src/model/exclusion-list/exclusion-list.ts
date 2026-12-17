import { type ExclusionItem, type ExclusionPage, type ExclusionQuery, type PreparedExclusionSelection } from './types';

export class ExclusionList
{
	static readonly MAX_PAGE_SELECTION = 100;

	items: ExclusionItem[] = [];

	query: ExclusionQuery = { filter: {}, sortBy: 'id', direction: 'asc', pageSize: 20, cursor: null };

	hasMore: boolean = false;

	readGeneration: number = 0;

	viewGeneration: number = 0;

	loading: boolean = false;

	count: number | null = null;

	error: string | null = null;

	pendingEntityIds: Set<number> = new Set();

	selectedPageIds: Set<number> = new Set();

	selectionMode: 'page' | 'all' | null = null;

	preparedSelection: PreparedExclusionSelection | null = null;

	batchSnapshot: unknown = null;

	#disposed: boolean = false;

	#removedEntityIds: Set<number> = new Set();

	get isDisposed(): boolean
	{
		return this.#disposed;
	}

	reset(query: ExclusionQuery = this.query): number
	{
		this.readGeneration++;
		this.viewGeneration++;
		this.items = [];
		this.query = { ...query, cursor: null };
		this.hasMore = false;
		this.loading = false;
		this.error = null;
		this.selectedPageIds.clear();
		this.#removedEntityIds.clear();
		this.selectionMode = null;
		this.#disposed = false;

		return this.readGeneration;
	}

	applyPage(page: ExclusionPage, generation: number = this.readGeneration): boolean
	{
		if (this.#disposed || generation !== this.readGeneration)
		{
			return false;
		}

		this.items = [...this.items, ...page.items.filter((item) => !this.#removedEntityIds.has(item.entityId))];
		this.hasMore = page.hasMore;
		this.query = { ...this.query, cursor: page.nextCursor };
		this.loading = false;
		this.error = null;
		this.viewGeneration++;

		return true;
	}

	removeItem(entityId: number): void
	{
		this.#removedEntityIds.add(entityId);
		this.items = this.items.filter((item) => item.entityId !== entityId);
		this.selectedPageIds.delete(entityId);
		this.viewGeneration++;
	}

	togglePage(entityIds: number[], checked: boolean, canSelect: (item: ExclusionItem) => boolean = () => true): void
	{
		const currentPage = new Map(this.items.map((item) => [item.entityId, item]));
		for (const entityId of entityIds)
		{
			const item = currentPage.get(entityId);
			if (!item || !canSelect(item))
			{
				continue;
			}

			if (checked)
			{
				if (!this.selectedPageIds.has(entityId) && this.selectedPageIds.size >= ExclusionList.MAX_PAGE_SELECTION)
				{
					continue;
				}
				this.selectedPageIds.add(entityId);
			}
			else
			{
				this.selectedPageIds.delete(entityId);
			}
		}

		this.selectionMode = this.selectedPageIds.size > 0 ? 'page' : null;
	}

	clearSelection(): void
	{
		this.selectedPageIds.clear();
		this.selectionMode = null;
		this.preparedSelection = null;
		this.batchSnapshot = null;
	}

	prepareSelection(mode: 'page' | 'all', filter: string = ''): PreparedExclusionSelection
	{
		const value = Object.freeze({
			mode,
			entityIds: Object.freeze(mode === 'page' ? [...this.selectedPageIds] : []),
			filter,
		});
		this.preparedSelection = value;
		this.selectionMode = mode;

		return value;
	}

	applyBatch(snapshot: unknown): void
	{
		this.batchSnapshot = snapshot;
	}

	beginSingle(entityId: number): boolean
	{
		if (this.pendingEntityIds.has(entityId))
		{
			return false;
		}

		this.pendingEntityIds.add(entityId);

		return true;
	}

	endSingle(entityId: number): void
	{
		this.pendingEntityIds.delete(entityId);
	}

	dispose(): void
	{
		this.#disposed = true;
		this.readGeneration++;
		this.viewGeneration++;
		this.items = [];
		this.loading = false;
		this.error = null;
		this.count = null;
		this.pendingEntityIds.clear();
		this.#removedEntityIds.clear();
		this.clearSelection();
	}
}
