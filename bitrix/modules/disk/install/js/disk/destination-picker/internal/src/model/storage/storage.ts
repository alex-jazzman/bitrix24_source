import { defineStore } from 'ui.vue3.pinia';

import {
	type RestrictionCodeValue,
	type StorageSectionValue,
	type StorageTypeValue,
} from '../../const/types';

export type StorageAvatar = {
	type: string,
	url: string,
};

// A tariff lock, not a rights denial: the row stays in its section and opens the
// tariff slider by `helperId` instead of a folder tree (DTO-01). The server may know
// of no slider for the feature, and then the lock arrives without a helper.
export type StorageRestriction = {
	code: RestrictionCodeValue,
	helperId: string | null,
};

export type DestinationStorage = {
	id: number,
	rootFolderId: number,
	name: string,
	type: StorageTypeValue,
	avatar: StorageAvatar | null,
	restriction: StorageRestriction | null,
};

export type DestinationStorageGroup = {
	type: StorageSectionValue,
	title: string,
	storages: DestinationStorage[],
};

// The name the search compares against, folded once per answer instead of once per
// storage on every keystroke.
type SearchableStorage = DestinationStorage & {
	searchName: string,
};

type SearchableStorageGroup = DestinationStorageGroup & {
	storages: SearchableStorage[],
};

type StorageState = {
	groups: SearchableStorageGroup[],
	loading: boolean,
	// Whether the list of disks has ever been answered. An empty list means "nowhere to
	// move to" only after an answer; before it the same emptiness is just a store that
	// has not been filled yet, and the work area has nothing to say about it.
	answered: boolean,
	error: string | null,
	selectedStorageId: number | null,
	searchQuery: string,
};

function toSearchable(group: DestinationStorageGroup): SearchableStorageGroup
{
	return {
		...group,
		storages: group.storages.map((storage: DestinationStorage) => ({
			...storage,
			searchName: storage.name.toLowerCase(),
		})),
	};
}

// Storages the object may be moved or copied into, grouped into the sections the
// server built. A storage the person cannot write to is absent from the answer
// altogether, so the list is never filtered by rights on the client.
export const useStorageStore = defineStore('diskDestinationStorage', {
	state: (): StorageState => ({
		groups: [],
		loading: false,
		answered: false,
		error: null,
		selectedStorageId: null,
		searchQuery: '',
	}),
	getters: {
		storages(): DestinationStorage[]
		{
			return this.groups.flatMap((group: DestinationStorageGroup) => group.storages);
		},
		selectedStorage(): DestinationStorage | null
		{
			const selectedId = this.selectedStorageId;

			return this.storages.find((storage: DestinationStorage) => storage.id === selectedId) ?? null;
		},
		// Search runs over the answer already in the store; it never asks the server
		// again. A section left without rows drops out of the result.
		visibleGroups(): DestinationStorageGroup[]
		{
			const query = this.searchQuery.trim().toLowerCase();
			if (query === '')
			{
				return this.groups;
			}

			return this.groups
				.map((group: SearchableStorageGroup) => ({
					...group,
					storages: group.storages.filter(
						(storage: SearchableStorage) => storage.searchName.includes(query),
					),
				}))
				.filter((group: SearchableStorageGroup) => group.storages.length > 0)
			;
		},
		isEmpty(): boolean
		{
			return this.storages.length === 0;
		},
	},
	actions: {
		setGroups(groups: DestinationStorageGroup[]): void
		{
			this.answered = true;
			this.groups = groups.map((group: DestinationStorageGroup) => toSearchable(group));
		},
		setLoading(loading: boolean): void
		{
			this.loading = loading;
		},
		setError(code: string | null): void
		{
			this.error = code;
		},
		// Picking a restricted storage is refused by the interface, not here: the
		// store keeps what the server sent and does not judge it.
		selectStorage(storageId: number | null): void
		{
			this.selectedStorageId = storageId;
		},
		setSearchQuery(query: string): void
		{
			this.searchQuery = query;
		},
		reset(): void
		{
			this.$reset();
		},
	},
});
