import { Type } from 'main.core';

import {
	CLOUD_STAGE,
	ErrorCode,
	ObjectTypeFilter,
	PageSize,
	SearchQueryLength,
	StageType,
} from '../../const/picker';
import { type NormalizedFilterValues, type StageTypeValue } from '../../const/types';
import {
	loadInitialStage as requestInitialStage,
	pickerErrorCode,
	search as requestSearch,
} from '../../infrastructure/service/file-picker/file-picker';
import {
	type InitialStageResult,
	type SearchResult,
} from '../../infrastructure/service/file-picker/types';
import { applyLocalFilters, withLocalMatches } from '../../lib/filter-items/filter-items';
import { useItemStore } from '../../model/item/item';
import { useSelectionStore } from '../../model/selection/selection';
import { useSessionStore } from '../../model/session/session';
import { type PickerConstraints, type PickerFeed, type SessionFilters } from '../../model/session/types';
import { loadSourceOverview, reloadSources } from '../source-list/source-list';

export const FOLDER_NOT_FOUND_MESSAGE = 'DISK_PICKER_NOTIFY_FOLDER_NOT_FOUND';

export type InitialStageDeps = {
	constraints: PickerConstraints,
	restoredFilter: NormalizedFilterValues,
	notify: (messageCode: string) => void,
	onContextInvalid: () => void,
};

type SessionStore = ReturnType<typeof useSessionStore>;
type ItemStore = ReturnType<typeof useItemStore>;

// A feed this feature can load: every feed but the one of an external drive.
type DiskFeed = PickerFeed & { stageType: StageTypeValue };

function isDiskFeed(feed: PickerFeed): feed is DiskFeed
{
	return feed.stageType !== CLOUD_STAGE;
}

function resolveStartFeed(initialStage: PickerConstraints['initialStage']): DiskFeed
{
	if (initialStage !== null && initialStage.type === StageType.Folder)
	{
		return {
			stageType: StageType.Folder,
			storageId: initialStage.storageId,
			folderId: initialStage.folderId,
		};
	}

	if (initialStage !== null && initialStage.type === StageType.Sources)
	{
		return { stageType: StageType.Sources, storageId: null, folderId: null };
	}

	return { stageType: StageType.Recent, storageId: null, folderId: null };
}

function applyInitialStageResult(
	session: SessionStore,
	item: ItemStore,
	result: InitialStageResult,
	recentLocalFilters: SessionFilters | null,
): void
{
	session.setFeed(result.stage);
	session.setBreadcrumbsFromContext(result.context);
	if (recentLocalFilters === null)
	{
		item.replace(result.items);
		session.setEmptyReason(result.emptyReason);
	}
	else
	{
		// Recent: keep the full snapshot for later local re-filtering; the local
		// filter can empty the visible list, so the empty marker follows it.
		item.setRecentSnapshot(result.items);
		const visible = applyLocalFilters(result.items, recentLocalFilters);
		item.replace(visible);
		session.setEmptyReason(visible.length === 0 ? 'empty' : null);
	}
	const visibleIds = item.items.map((entry) => entry.objectId);
	useSelectionStore().pruneActive(visibleIds);
	session.setHasMore(result.stage.stageType === StageType.Sources ? false : result.pagination.hasMore);
	session.setLoading(false);
	session.markInitialized();
}

function applySearchResult(
	session: SessionStore,
	item: ItemStore,
	result: SearchResult,
	query: string,
): void
{
	// Search does not change the feed and carries no navigation context.
	session.setBreadcrumbsFromContext(null);
	const items = session.stageType === StageType.Recent
		? withLocalMatches(result.items, item.recentSnapshot, session.filters, query)
		: result.items;
	item.replace(items);
	useSelectionStore().pruneActive(items.map((entry) => entry.objectId));
	session.setHasMore(result.pagination.hasMore);
	session.setEmptyReason(items.length === 0 ? result.emptyReason : null);
	session.setLoading(false);
	session.markInitialized();
}

// A vanished folder costs the feed, not the picked set: it belongs to the picker
// session, so only the active preview object is reset with the feed.
async function runRecovery(deps: InitialStageDeps, session: SessionStore, item: ItemStore): Promise<void>
{
	const recentFeed: DiskFeed = { stageType: StageType.Recent, storageId: null, folderId: null };
	session.setFeed(recentFeed);
	useSelectionStore().setActive(null);
	session.resetSearchQuery();

	await runMainStart(deps, session, item, recentFeed, '', false);
}

function requestSearchPage(session: SessionStore, startFeed: DiskFeed, query: string): Promise<SearchResult>
{
	return requestSearch({
		query,
		storageId: startFeed.stageType === StageType.Folder ? startFeed.storageId : null,
		filters: session.filters,
		allowedFileTypes: session.constraints.allowedFileTypes,
		page: 1,
		pageSize: PageSize.Default,
		signedConfig: session.constraints.signedConfig,
	});
}

function requestStagePage(session: SessionStore, startFeed: DiskFeed): Promise<InitialStageResult>
{
	const isRecent = startFeed.stageType === StageType.Recent;

	return requestInitialStage({
		initialStage: { type: startFeed.stageType, storageId: startFeed.storageId, folderId: startFeed.folderId },
		filters: isRecent ? { objectTypeFilter: ObjectTypeFilter.All, fileTypeFilters: [] } : session.filters,
		allowedFileTypes: session.constraints.allowedFileTypes,
		page: 1,
		pageSize: isRecent ? PageSize.Recent : PageSize.Default,
		signedConfig: session.constraints.signedConfig,
	});
}

type MainErrorContext = {
	token: number,
	searchActive: boolean,
	startFeed: DiskFeed,
	allowRecovery: boolean,
};

async function handleMainError(
	deps: InitialStageDeps,
	session: SessionStore,
	item: ItemStore,
	error: unknown,
	context: MainErrorContext,
): Promise<void>
{
	const code = pickerErrorCode(error);
	if (code === ErrorCode.InvalidContext)
	{
		// The sidebar request may have closed the session on the same context already.
		if (session.isSessionActive())
		{
			session.invalidateRequests();
			deps.onContextInvalid();
		}

		return;
	}

	if (!session.isCurrentRequest(context.token))
	{
		return;
	}

	const isRecoverable = context.allowRecovery
		&& !context.searchActive
		&& context.startFeed.stageType === StageType.Folder
		&& code === ErrorCode.NotFound;
	if (isRecoverable)
	{
		deps.notify(FOLDER_NOT_FOUND_MESSAGE);
		await runRecovery(deps, session, item);

		return;
	}

	session.setContentError(code);
	session.setLoading(false);
	session.markInitialized();
}

async function runMainStart(
	deps: InitialStageDeps,
	session: SessionStore,
	item: ItemStore,
	startFeed: DiskFeed,
	query: string,
	allowRecovery: boolean,
): Promise<void>
{
	const token = session.nextRequestToken();
	session.setLoading(true);
	session.clearContentError();

	const searchActive = [...query].length >= SearchQueryLength.Min;

	try
	{
		if (searchActive)
		{
			// A query restored onto the recent feed needs that feed loaded as well: chat files are
			// outside the server search and are matched against the snapshot, which nothing else on
			// this path fetches. Its failure only costs those matches, so it never fails the search.
			const recentRequest = startFeed.stageType === StageType.Recent
				? requestStagePage(session, startFeed).catch(() => null)
				: null;
			const result = await requestSearchPage(session, startFeed, query);
			const recent = recentRequest === null ? null : await recentRequest;
			if (session.isCurrentRequest(token))
			{
				if (recent !== null)
				{
					item.setRecentSnapshot(recent.items);
				}
				applySearchResult(session, item, result, query);
			}

			return;
		}

		const result = await requestStagePage(session, startFeed);
		if (session.isCurrentRequest(token))
		{
			const localFilters = startFeed.stageType === StageType.Recent ? session.filters : null;
			applyInitialStageResult(session, item, result, localFilters);
		}
	}
	catch (error)
	{
		await handleMainError(deps, session, item, error, { token, searchActive, startFeed, allowRecovery });
	}
}

// Raises the picker from closed to working. The sidebar loads its overview by its own
// request in parallel with the feed or search, the sources stage included.
// The main request is chosen by the restored filter (length >= 3 searches,
// otherwise the start stage loads).
export async function loadInitialStage(deps: InitialStageDeps): Promise<void>
{
	const session = useSessionStore();
	const item = useItemStore();

	session.setConstraints(deps.constraints);
	session.setFilters({
		objectTypeFilter: deps.restoredFilter.objectTypeFilter,
		fileTypeFilters: deps.restoredFilter.fileTypeFilters,
	});

	const query = deps.restoredFilter.find.trim();
	session.setFilterFind(query);
	session.setSearchQuery(query);

	const startFeed = resolveStartFeed(deps.constraints.initialStage);
	session.setFeed(startFeed);

	void loadSourceOverview(deps.onContextInvalid);

	// The main feed of a start on an external drive belongs to the drive: only the sidebar loads here.
	if (Type.isStringFilled(deps.constraints.cloudSources?.initialServiceId))
	{
		return;
	}

	await runMainStart(deps, session, item, startFeed, query, true);
}

export async function retrySources(): Promise<void>
{
	await reloadSources();
}

export async function retryInitialStage(): Promise<void>
{
	const session = useSessionStore();
	const item = useItemStore();
	const feed = session.feed;
	// An external drive reloads its own level; this retry only knows the Disk feeds.
	if (!isDiskFeed(feed))
	{
		return;
	}

	const deps: InitialStageDeps = {
		constraints: session.constraints,
		restoredFilter: {
			find: session.searchQuery,
			objectTypeFilter: session.objectTypeFilter,
			fileTypeFilters: session.fileTypeFilters,
		},
		notify: session.callbacks.notify,
		onContextInvalid: session.callbacks.onContextInvalid,
	};

	await runMainStart(deps, session, item, feed, '', false);
}
