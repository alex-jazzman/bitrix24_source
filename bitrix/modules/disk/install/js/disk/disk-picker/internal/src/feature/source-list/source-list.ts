import { ErrorCode, SOURCE_GROUP_IDS, SourceListLimit } from '../../const/picker';
import { type SourceGroupIdValue } from '../../const/types';
import { listSources, pickerErrorCode } from '../../infrastructure/service/file-picker/file-picker';
import { type SourceListResult } from '../../infrastructure/service/file-picker/types';
import { useSessionStore } from '../../model/session/session';
import { useSourceStore } from '../../model/source/source';
import { getSourceCache, setSourceCache, type SourceCacheSnapshot } from '../../model/source/source-cache';
import { type SourceListMode } from '../../model/source/types';
import { runSourceSearch } from '../search-sources/search-sources';

type SourceStore = ReturnType<typeof useSourceStore>;
type SessionStore = ReturnType<typeof useSessionStore>;

function persistOverview(source: SourceStore): void
{
	if (source.sourcesRevision === null)
	{
		return;
	}

	setSourceCache({
		revision: source.sourcesRevision,
		groups: SOURCE_GROUP_IDS.map((id) => {
			const group = source.overview[id as SourceGroupIdValue];

			return {
				group: id as SourceGroupIdValue,
				sources: group.sources,
				total: group.total,
				hasMore: group.hasMore,
			};
		}),
	});
}

// A request of a closed session is answered by nobody; the first invalid context closes it once.
function handleInvalidContext(session: SessionStore, onContextInvalid: () => void): void
{
	if (!session.isSessionActive())
	{
		return;
	}

	session.invalidateRequests();
	onContextInvalid();
}

function prepareOverview(source: SourceStore): SourceCacheSnapshot | null
{
	const cached = getSourceCache();
	source.setError(null);
	if (cached === null)
	{
		source.setLoading(true);
		source.setValidating(false);

		return null;
	}

	source.replaceOverview({ sourceRevision: cached.revision, query: '', groups: cached.groups });
	source.setLoading(false);
	source.setValidating(true);

	return cached;
}

// Loads the overview of the sidebar: the first disks of every group. A cached overview is
// shown at once and silently checked against the catalogue revision.
export async function loadSourceOverview(
	onContextInvalid: (() => void) | null = null,
): Promise<void>
{
	const session = useSessionStore();
	if (!session.isSessionActive())
	{
		return;
	}

	const source = useSourceStore();
	const hadOverview = source.sourcesRevision !== null;
	const cached = prepareOverview(source);

	try
	{
		const result = await listSources({
			query: '',
			group: null,
			offset: 0,
			limit: SourceListLimit.Head,
			signedConfig: session.constraints.signedConfig,
		});
		if (!session.isSessionActive())
		{
			return;
		}

		if (cached === null || cached.revision !== result.sourceRevision)
		{
			source.replaceOverview(result);
			persistOverview(source);
		}
	}
	catch (error)
	{
		const code = pickerErrorCode(error);
		if (code === ErrorCode.InvalidContext)
		{
			handleInvalidContext(session, onContextInvalid ?? session.callbacks.onContextInvalid);

			return;
		}

		if (!session.isSessionActive())
		{
			return;
		}

		// Disks already shown stay: only an empty sidebar shows the error.
		if (cached === null && !hadOverview)
		{
			source.setError(code);
		}
	}
	finally
	{
		if (session.isSessionActive())
		{
			source.setLoading(false);
			source.setValidating(false);
		}
	}
}

// Reloads the mode shown: the current disk search or the overview.
export async function reloadSources(): Promise<void>
{
	const search = useSourceStore().search;
	if (search !== null)
	{
		await runSourceSearch(search.query);

		return;
	}

	await loadSourceOverview();
}

function isModeShown(source: SourceStore, mode: SourceListMode, query: string): boolean
{
	return mode === 'overview' ? source.search === null : source.search?.query === query;
}

type MoreRequest = {
	mode: SourceListMode,
	query: string,
	revision: string,
	offset: number,
	total: number,
};

// What "More" of the group asks for in the mode shown, or null when there is nothing to ask.
function describeMore(source: SourceStore, group: SourceGroupIdValue): MoreRequest | null
{
	const search = source.search;
	const state = search === null ? source.overview[group] : search.groups[group];
	const revision = search === null ? source.sourcesRevision : search.revision;
	// A search waiting for its answer still shows the disks of the previous query.
	if (state.loadingMore || !state.hasMore || revision === null || search?.loading === true)
	{
		return null;
	}

	return {
		mode: search === null ? 'overview' : 'search',
		query: search?.query ?? '',
		revision,
		offset: state.sources.length,
		total: state.total,
	};
}

async function applyMore(
	source: SourceStore,
	group: SourceGroupIdValue,
	request: MoreRequest,
	result: SourceListResult,
): Promise<void>
{
	if (result.sourceRevision !== request.revision)
	{
		source.setGroupLoading(request.mode, group, false);
		await reloadSources();

		return;
	}

	const page = result.groups.find((entry) => entry.group === group);
	const appended = source.appendGroup(
		request.mode,
		group,
		page?.sources ?? [],
		page?.total ?? request.total,
		page?.hasMore ?? false,
		result.sourceRevision,
	);
	if (appended && request.mode === 'overview')
	{
		persistOverview(source);
	}
}

// "More" of one group: the next disks after those shown, in the mode shown.
export async function loadMoreSources(group: SourceGroupIdValue): Promise<void>
{
	const session = useSessionStore();
	const source = useSourceStore();
	const request = session.isSessionActive() ? describeMore(source, group) : null;
	if (request === null)
	{
		return;
	}

	source.setGroupError(request.mode, group, null);
	source.setGroupLoading(request.mode, group, true);

	try
	{
		const result = await listSources({
			query: request.query,
			group,
			offset: request.offset,
			limit: SourceListLimit.Step,
			signedConfig: session.constraints.signedConfig,
		});
		if (!session.isSessionActive())
		{
			return;
		}

		if (isModeShown(source, request.mode, request.query))
		{
			await applyMore(source, group, request, result);
		}
		else if (request.mode === 'overview')
		{
			// A search opened meanwhile: the overview keeps what it had, without a stuck "More".
			source.setGroupLoading('overview', group, false);
		}
	}
	catch (error)
	{
		const code = pickerErrorCode(error);
		if (code === ErrorCode.InvalidContext)
		{
			handleInvalidContext(session, session.callbacks.onContextInvalid);

			return;
		}

		if (session.isSessionActive() && isModeShown(source, request.mode, request.query))
		{
			source.setGroupError(request.mode, group, code);
		}
		else if (session.isSessionActive() && request.mode === 'overview')
		{
			source.setGroupLoading('overview', group, false);
		}
	}
}
