// Use-case: fetch one page of result groups (API-04, read half). `limit` is always the caller's
// page size, passed through as-is — the server default (20) is never relied on, so the caller is
// the single place that owns the page size, matching `feature/stop-run`'s division of labour
// (transport call here, decision about what it means one level up).
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import type { GetResultResponse } from '../../infrastructure/service/search/types';

// Re-exported for `component/result-list`, which is handed this very shape in the outcome below but
// may not import `infrastructure` to name it (architecture.md § 3).
export type { GetResultResponse };

export type LoadResultOutcome =
	| { type: 'success', result: GetResultResponse }
	// The run's result is gone — expired past its 30-day retention or someone else's run the
	// same code either way, on purpose, so the response never hints whether a run with this id
	// ever existed. Kept apart from `error` so the caller shows the "результат больше не
	// хранится" screen, not a red error banner.
	| { type: 'expired' }
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export async function loadResult(
	runId: number,
	afterGroupId: number,
	afterGroupOrderId: number,
	limit: number,
): Promise<LoadResultOutcome>
{
	try
	{
		const result = await searchService.loadResult(runId, afterGroupId, afterGroupOrderId, limit);

		return { type: 'success', result };
	}
	catch (error)
	{
		return classify(error);
	}
}

function classify(error: unknown): LoadResultOutcome
{
	if (!(error instanceof SearchServiceError))
	{
		return { type: 'error', message: String(error) };
	}

	const view = resolveErrorView(error);

	if (view.branch === ErrorBranch.RunNotFound)
	{
		return { type: 'expired' };
	}

	if (view.branch === ErrorBranch.Restricted)
	{
		return { type: 'restricted', message: view.message };
	}

	return { type: 'error', message: view.message };
}
