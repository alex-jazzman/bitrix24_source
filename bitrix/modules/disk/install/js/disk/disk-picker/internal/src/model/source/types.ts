import { type SourceGroupIdValue, type StorageTypeValue } from '../../const/types';
import { type CloudService } from '../../infrastructure/service/cloud/cloud';

// DTO-06: a disk source used to open a storage root. `folderId` is the root
// folder id and is NOT derived from `storageId` - they are distinct ids.
export type PickerSource = {
	storageId: number,
	folderId: number,
	title: string,
	storageType: StorageTypeValue,
	entityId: number | string | null,
	avatarUrl: string | null,
};

// One sidebar group: the disks shown so far, the number of all matches and the state
// of its "More" request.
export type SourceGroupState = {
	sources: PickerSource[],
	total: number,
	hasMore: boolean,
	loadingMore: boolean,
	error: string | null,
};

export type SourceGroups = Record<SourceGroupIdValue, SourceGroupState>;

// The disk search shown instead of the overview. `revision` is the catalogue revision
// of the search answer; a "More" page of the search is checked against it.
export type SourceSearchState = {
	query: string,
	groups: SourceGroups,
	loading: boolean,
	error: string | null,
	cloudServices: CloudService[],
	revision: string | null,
};

export type SourceListMode = 'overview' | 'search';
