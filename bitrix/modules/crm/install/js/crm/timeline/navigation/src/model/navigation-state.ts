import
{
	type NavigationSnapshotV2,
}
	from './navigation-snapshot';
import { type PublicTypeRow } from '../const/type-registry';
export type NavigationState = {
	generation: number,
	conditionsEpoch: number,
	historyPullSerial: number,
	pendingRefresh: boolean,
	inFlight: boolean,
	snapshot: NavigationSnapshotV2,
	fingerprint: string | null,
	dateSelection: string,
	history:
	{
		items: Object[],
		fixedItems: Object[],
		cursor: string | null,
		hasMore: boolean,
		refreshing: boolean,
		filtering: boolean,
		error: unknown,
	},
	catalog:
	{
		rows: PublicTypeRow[],
		selectedRows: PublicTypeRow[],
		technicalPresent: boolean,
		cursor: string | null,
		done: boolean,
		error: unknown,
		open: boolean,
		dirty: boolean,
		passSerial: number,
	},
	giveCatalogTurn: boolean,
};
export function createNavigationState(snapshot: NavigationSnapshotV2, dateSelection: string = ''): NavigationState
{
	return {
		generation: 0,
		conditionsEpoch: 0,
		historyPullSerial: 0,
		pendingRefresh: false,
		inFlight: false,
		snapshot,
		fingerprint: null,
		dateSelection,
		history:
		{
			items: [],
			fixedItems: [],
			cursor: null,
			hasMore: false,
			refreshing: false,
			filtering: false,
			error: null,
		},
		catalog:
		{
			rows: [],
			selectedRows: [],
			technicalPresent: false,
			cursor: null,
			done: false,
			error: null,
			open: false,
			dirty: false,
			passSerial: 0,
		},
		giveCatalogTurn: false,
	};
}
