import
{
	type NavigationOwner,
	type NavigationSnapshotV2,
}
	from '../../model/navigation-snapshot';
import { type PublicTypeRow } from '../../const/type-registry';
export type HistoryResponse = {
	available: false
} |
{
	available: true,
	normalizedSnapshot: NavigationSnapshotV2,
	snapshotFingerprint: string,
	items: Object[],
	fixedItems: Object[] | null,
	cursor: string | null,
	hasMore: boolean,
};
export type CatalogResponse = {
	available: false
} |
{
	available: true,
	done: boolean,
	cursor: string | null,
	types: PublicTypeRow[],
	selectedTypes: PublicTypeRow[],
	technicalPresent: boolean,
};
export type HistoryItemResponse = {
	available: false
} |
{
	available: true,
	item: Object | null,
	fixedItem: Object | null,
	insertHistoryItem: boolean,
};
export type BootstrapResponse = {
	available: boolean,
	mode: 'native',
	scopeId: string,
	native: Object,
	items: Object[],
	fixedItems: Object[],
	navigation: Object,
};
export type BootstrapRequest = {
	owner: NavigationOwner,
	scopeId: string,
	viewId: string
};
