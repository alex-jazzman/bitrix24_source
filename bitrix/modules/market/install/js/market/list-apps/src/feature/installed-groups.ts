import {
	createGroupState, replaceGroup,
	type GroupName, type GroupsState, type GroupsResult, type ListFilter, type ListParams,
} from '../model/installed-groups';
import { InstalledGroupsService } from '../infrastructure/service/installed-groups';

type GroupsLoader = {
	load: (filter: ListFilter, order: ListFilter, page: number, group?: GroupName) => Promise<GroupsResult>;
};

export class InstalledGroups
{
	#state: GroupsState;
	#service: GroupsLoader;
	#filter: ListFilter = {};
	#order: ListFilter = {};
	#disposed: boolean = false;

	constructor(state: GroupsState, getParams: () => ListParams, service?: GroupsLoader)
	{
		this.#state = state;
		this.#service = service ?? new InstalledGroupsService(getParams);
	}

	applyInitial(result: GroupsResult, filter?: ListFilter, order?: ListFilter): boolean
	{
		this.#filter = filter ? { ...filter } : this.#filter;
		this.#order = order ? { ...order } : this.#order;
		this.#state.generation++;
		this.#state.grouped = Boolean(result.groups?.main && result.groups?.immune);
		for (const group of ['main', 'immune'] as const)
		{
			const page = this.#state.grouped ? result.groups?.[group] : null;
			replaceGroup(this.#state[group], page ?? createGroupState());
		}

		return this.#state.grouped;
	}

	async reset(filter: ListFilter, order: ListFilter): Promise<GroupsResult | null>
	{
		const generation = ++this.#state.generation;
		const previousFilter = this.#filter;
		const previousOrder = this.#order;
		this.#filter = { ...filter };
		this.#order = { ...order };
		for (const group of ['main', 'immune'] as const)
		{
			this.#state[group].loading = true;
			this.#state[group].error = false;
		}

		try
		{
			const result = await this.#service.load(this.#filter, this.#order, 1);
			if (!this.#isCurrent(generation))
			{
				return null;
			}
			this.applyInitial(result);

			return result;
		}
		catch
		{
			if (this.#isCurrent(generation))
			{
				this.#filter = previousFilter;
				this.#order = previousOrder;
				this.#state.main.error = true;
				this.#state.immune.error = true;
			}

			return null;
		}
		finally
		{
			if (this.#isCurrent(generation))
			{
				this.#state.main.loading = false;
				this.#state.immune.loading = false;
			}
		}
	}

	async loadNext(group: GroupName): Promise<boolean>
	{
		const state = this.#state[group];
		if (this.#disposed || !this.#state.grouped || state.loading || state.cur_page >= state.pages)
		{
			return false;
		}

		const generation = this.#state.generation;
		state.loading = true;
		try
		{
			const result = await this.#service.load(this.#filter, this.#order, state.cur_page + 1, group);
			if (!this.#isCurrent(generation))
			{
				return false;
			}
			const page = result.groups?.[group];
			if (!page)
			{
				throw new Error('Missing installed group page');
			}
			replaceGroup(state, { ...page, apps: [...state.apps, ...page.apps] });

			return true;
		}
		catch
		{
			if (this.#isCurrent(generation))
			{
				state.error = true;
			}

			return false;
		}
		finally
		{
			if (this.#isCurrent(generation))
			{
				state.loading = false;
			}
		}
	}

	destroy(): void
	{
		this.#disposed = true;
		this.#state.generation++;
	}

	#isCurrent(generation: number): boolean
	{
		return !this.#disposed && generation === this.#state.generation;
	}
}
