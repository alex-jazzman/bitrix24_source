// Use-case: ask API-02 what is going on for this entity type — for the menu click's screen
// decision, and for the probe every list load fires. The transport call and the reading of its
// errors live here for the same reason they do in every other feature:
// `application/duplicate-search` may not reach into `infrastructure` (architecture.md § 3), and the
// caller has no business knowing what a `SearchServiceError` is.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import type { RunSnapshotOrNone } from '../../types';

export type FetchRunStateOutcome =
	| { type: 'success', snapshot: RunSnapshotOrNone }
	// The tool is closed for this portal or this user. Kept apart from `error` because the caller
	// reacts to it structurally — it gates itself for the whole type — rather than by showing text.
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export async function fetchRunState(entityTypeId: number): Promise<FetchRunStateOutcome>
{
	try
	{
		const snapshot = await searchService.getState(null, entityTypeId);

		return { type: 'success', snapshot };
	}
	catch (error)
	{
		return classify(error);
	}
}

function classify(error: unknown): FetchRunStateOutcome
{
	if (!(error instanceof SearchServiceError))
	{
		return { type: 'error', message: String(error) };
	}

	const view = resolveErrorView(error);

	if (view.branch === ErrorBranch.Restricted)
	{
		return { type: 'restricted', message: view.message };
	}

	return { type: 'error', message: view.message };
}
