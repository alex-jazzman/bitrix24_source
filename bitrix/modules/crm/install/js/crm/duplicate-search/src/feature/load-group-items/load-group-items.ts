// Use-case: fetch the next page of one group's members (API-06). A cursor (`afterEntityId`), not
// an offset — the group's composition can shift between pages (a record gets deleted or merged)
// — and its own `limit`/default, unrelated to the group -list page size in `feature/load-result`
// (50 there vs. 50 default / 100 cap here, on purpose).
//
// A missing group answers with the same `DUPLICATE_SEARCH_RUN_NOT_FOUND` as a missing run — no
// separate code, so the response never hints at the composition of someone else's result. For this
// feature that means the group may simply have been merged away since the page loaded, and the
// right reaction is to reload the whole result page, not show an error inside one card.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import type { GetGroupItemsResponse } from '../../infrastructure/service/search/types';

export type LoadGroupItemsOutcome =
	| { type: 'success', result: GetGroupItemsResponse }
	| { type: 'reloadResult' }
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export async function loadGroupItems(
	runId: number,
	groupId: number,
	afterEntityId: number,
	limit: number,
): Promise<LoadGroupItemsOutcome>
{
	try
	{
		const result = await searchService.loadGroupItems(runId, groupId, afterEntityId, limit);

		return { type: 'success', result };
	}
	catch (error)
	{
		return classify(error);
	}
}

function classify(error: unknown): LoadGroupItemsOutcome
{
	if (!(error instanceof SearchServiceError))
	{
		return { type: 'error', message: String(error) };
	}

	const view = resolveErrorView(error);

	if (view.branch === ErrorBranch.RunNotFound)
	{
		return { type: 'reloadResult' };
	}

	if (view.branch === ErrorBranch.Restricted)
	{
		return { type: 'restricted', message: view.message };
	}

	return { type: 'error', message: view.message };
}
