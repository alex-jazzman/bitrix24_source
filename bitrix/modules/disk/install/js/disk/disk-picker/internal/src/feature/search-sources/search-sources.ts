import { ErrorCode, SEARCH_DEBOUNCE_MS, SourceListLimit, SourceQueryLength } from '../../const/picker';
import { type CloudService, getCloudSources } from '../../infrastructure/service/cloud/cloud';
import { listSources, pickerErrorCode } from '../../infrastructure/service/file-picker/file-picker';
import { RequestGuard } from '../../lib/request-guard/request-guard';
import { useCloudStore } from '../../model/cloud/cloud';
import { useSessionStore } from '../../model/session/session';
import { useSourceStore } from '../../model/source/source';

// Only the answer of the newest disk search is shown; the guard is never invalidated,
// a new token retires the previous search.
const guard = new RequestGuard();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

function cancelTimer(): void
{
	if (debounceTimer !== null)
	{
		clearTimeout(debounceTimer);
		debounceTimer = null;
	}
}

function normalizeQuery(raw: string): string
{
	return [...raw.trim()].slice(0, SourceQueryLength.Max).join('').trim();
}

// External drives are searched only when the picker has them: without the group the
// request would be wasted. Until the list of drives arrives, the picker's constraints decide.
// A failure of that search costs only the external drives.
function searchCloud(query: string): Promise<CloudService[]>
{
	const cloud = useCloudStore();
	const hasDrives = cloud.servicesLoaded
		? cloud.services.length > 0
		: Boolean(useSessionStore().constraints.cloudSources);
	if (!hasDrives)
	{
		return Promise.resolve([]);
	}

	return getCloudSources(query)
		.then((catalogue) => catalogue.sources)
		.catch((): CloudService[] => []);
}

// Searches disks of every group and external drives by name.
export async function runSourceSearch(query: string): Promise<void>
{
	const session = useSessionStore();
	if (!session.isSessionActive())
	{
		return;
	}

	const source = useSourceStore();
	const token = guard.next();
	source.startSearch(query);

	try
	{
		const [result, cloudServices] = await Promise.all([
			listSources({
				query,
				group: null,
				offset: 0,
				limit: SourceListLimit.Head,
				signedConfig: session.constraints.signedConfig,
			}),
			searchCloud(query),
		]);
		if (guard.isCurrent(token) && session.isSessionActive())
		{
			source.applySearch(result, cloudServices);
		}
	}
	catch (error)
	{
		const code = pickerErrorCode(error);
		if (code === ErrorCode.InvalidContext)
		{
			if (session.isSessionActive())
			{
				session.invalidateRequests();
				session.callbacks.onContextInvalid();
			}

			return;
		}

		if (guard.isCurrent(token) && session.isSessionActive())
		{
			source.setSearchError(code);
		}
	}
}

// Typing into the disk search field. An empty field returns to the overview at once.
export function setSourceQuery(raw: string): void
{
	const query = normalizeQuery(raw);
	const source = useSourceStore();
	// The same query is already waiting for the pause or for the answer: both must go on.
	if (source.search?.query === query && source.search.error === null)
	{
		return;
	}

	cancelTimer();
	if (query === '')
	{
		guard.next();
		source.clearSearch();

		return;
	}

	// The answer to the previous query must not land while this one waits for the pause.
	guard.next();
	source.startSearch(query);
	debounceTimer = setTimeout(() => {
		debounceTimer = null;
		void runSourceSearch(query);
	}, SEARCH_DEBOUNCE_MS);
}

export function disposeSourceSearch(): void
{
	cancelTimer();
	guard.next();
}
