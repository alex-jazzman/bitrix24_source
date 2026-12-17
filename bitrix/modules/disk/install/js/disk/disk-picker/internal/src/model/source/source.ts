import { defineStore } from 'ui.vue3.pinia';

import { SOURCE_GROUP_IDS } from '../../const/picker';
import { type SourceGroupIdValue } from '../../const/types';
import { type CloudService } from '../../infrastructure/service/cloud/cloud';
import { type SourceListGroup, type SourceListResult } from '../../infrastructure/service/file-picker/types';

import {
	type PickerSource,
	type SourceGroups,
	type SourceGroupState,
	type SourceListMode,
	type SourceSearchState,
} from './types';

type SourceState = {
	sources: PickerSource[],
	overview: SourceGroups,
	search: SourceSearchState | null,
	sourcesRevision: string | null,
	sourcesLoading: boolean,
	sourcesValidating: boolean,
	sourcesError: string | null,
	escapeClaimed: boolean,
};

function mergeSources(current: PickerSource[], incoming: PickerSource[]): PickerSource[]
{
	const merged = current.map((source) => ({ ...source }));
	const indexes = new Map(merged.map((source, index) => [source.storageId, index]));
	incoming.forEach((source) => {
		const index = indexes.get(source.storageId);
		if (index === undefined)
		{
			indexes.set(source.storageId, merged.length);
			merged.push({ ...source });

			return;
		}

		merged[index] = { ...source };
	});

	return merged;
}

function emptyGroup(): SourceGroupState
{
	return { sources: [], total: 0, hasMore: false, loadingMore: false, error: null };
}

function emptyGroups(): SourceGroups
{
	return Object.fromEntries(SOURCE_GROUP_IDS.map((group) => [group, emptyGroup()])) as SourceGroups;
}

function groupsOf(result: SourceListResult): SourceGroups
{
	const groups = emptyGroups();
	result.groups.forEach((entry: SourceListGroup) => {
		groups[entry.group] = {
			...emptyGroup(),
			sources: mergeSources([], entry.sources),
			total: entry.total,
			hasMore: entry.hasMore,
		};
	});

	return groups;
}

function sourcesOf(result: SourceListResult): PickerSource[]
{
	return result.groups.flatMap((entry) => entry.sources);
}

function groupStateOf(state: SourceState, mode: SourceListMode, group: SourceGroupIdValue): SourceGroupState | null
{
	if (mode === 'overview')
	{
		return state.overview[group];
	}

	return state.search?.groups[group] ?? null;
}

function initialState(): SourceState
{
	return {
		sources: [],
		overview: emptyGroups(),
		search: null,
		sourcesRevision: null,
		sourcesLoading: false,
		sourcesValidating: false,
		sourcesError: null,
		escapeClaimed: false,
	};
}

// Disk sources shown in the sidebar: the overview of every group and, while the user
// searches, the search answer next to it. `sources` keeps every descriptor received in
// the session, so a disk found by search or loaded by "More" is known by its storage id.
// Its loading/error state is fully independent of the main feed: a failed sources request
// must not remove the main output.
export const useSourceStore = defineStore('diskPickerSource', {
	state: (): SourceState => initialState(),
	getters: {
		searchCount(): number
		{
			if (this.search === null)
			{
				return 0;
			}

			const disks = Object.values(this.search.groups).reduce((sum, group) => sum + group.total, 0);

			return disks + this.search.cloudServices.length;
		},
	},
	actions: {
		setSources(sources: PickerSource[]): void
		{
			this.sources = [...sources];
		},
		setLoading(loading: boolean): void
		{
			this.sourcesLoading = loading;
		},
		setError(code: string | null): void
		{
			this.sourcesError = code;
		},
		setValidating(validating: boolean): void
		{
			this.sourcesValidating = validating;
		},
		replaceOverview(result: SourceListResult): void
		{
			this.overview = groupsOf(result);
			this.sources = mergeSources(this.sources, sourcesOf(result));
			this.sourcesRevision = result.sourceRevision;
			this.sourcesError = null;
		},
		appendGroup(
			mode: SourceListMode,
			group: SourceGroupIdValue,
			sources: PickerSource[],
			total: number,
			hasMore: boolean,
			revision: string,
		): boolean
		{
			const expected = mode === 'overview' ? this.sourcesRevision : this.search?.revision ?? null;
			const state = groupStateOf(this, mode, group);
			if (state === null || revision !== expected)
			{
				return false;
			}

			state.sources = mergeSources(state.sources, sources);
			state.total = total;
			state.hasMore = hasMore;
			state.loadingMore = false;
			state.error = null;
			this.sources = mergeSources(this.sources, sources);

			return true;
		},
		setGroupLoading(mode: SourceListMode, group: SourceGroupIdValue, loading: boolean): void
		{
			const state = groupStateOf(this, mode, group);
			if (state !== null)
			{
				state.loadingMore = loading;
			}
		},
		setGroupError(mode: SourceListMode, group: SourceGroupIdValue, code: string | null): void
		{
			const state = groupStateOf(this, mode, group);
			if (state !== null)
			{
				state.error = code;
				state.loadingMore = false;
			}
		},
		// The previous answer stays shown while the next one loads, so the list does not blink.
		startSearch(query: string): void
		{
			this.search = {
				query,
				groups: this.search?.groups ?? emptyGroups(),
				loading: true,
				error: null,
				cloudServices: this.search?.cloudServices ?? [],
				revision: this.search?.revision ?? null,
			};
		},
		applySearch(result: SourceListResult, cloudServices: CloudService[]): void
		{
			this.search = {
				query: this.search?.query ?? result.query,
				groups: groupsOf(result),
				loading: false,
				error: null,
				cloudServices: cloudServices.map((service) => ({ ...service })),
				revision: result.sourceRevision,
			};
			this.sources = mergeSources(this.sources, sourcesOf(result));
		},
		setSearchError(code: string): void
		{
			if (this.search !== null)
			{
				this.search.loading = false;
				this.search.error = code;
			}
		},
		clearSearch(): void
		{
			this.search = null;
		},
		// Escape that cleared the disk search must not close the picker: the field claims
		// it on keydown, the application releases it on the following keyup.
		claimEscape(): void
		{
			this.escapeClaimed = true;
		},
		releaseEscape(): boolean
		{
			const claimed = this.escapeClaimed;
			this.escapeClaimed = false;

			return claimed;
		},
		reset(): void
		{
			Object.assign(this, initialState());
		},
	},
});
