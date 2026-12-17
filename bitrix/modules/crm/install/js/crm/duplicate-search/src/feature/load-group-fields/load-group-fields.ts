// Use-case: fetch the full display catalog of a set of the group's records (API-07), so the
// screen can show what a matched-fields view hides — everything the records differ on, not only
// the field the group matched on. A dynamic type carries dozens of fields and a group is never
// capped in size, so this is only ever called for records the caller already has on screen, never
// for a whole group; the client-side guard against an oversized request lives one level up, in
// `component/field-compare`, the only caller — this stays a thin transport call plus error
// classification, same shape as `feature/load-group-items`.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import type { CompareItem } from '../../types';

export type LoadGroupFieldsOutcome =
	| { type: 'success', items: CompareItem[] }
	// Same treatment as `feature/load-group-items`'s `reloadResult`: no separate code for a
	// vanished run or group, so the right reaction is reloading the whole result page.
	| { type: 'reloadResult' }
	| { type: 'restricted', message: string }
	// The server's own count check rejected the request — a defensive echo of the guard the caller
	// is expected to apply before ever getting here (a race between the count shown and the count
	// sent, not the normal path).
	| { type: 'limitExceeded', message: string }
	| { type: 'error', message: string }
;

export async function loadGroupFields(
	runId: number,
	groupId: number,
	entityIds: number[],
): Promise<LoadGroupFieldsOutcome>
{
	try
	{
		const response = await searchService.loadGroupFields(runId, groupId, entityIds);

		return { type: 'success', items: response.items };
	}
	catch (error)
	{
		return classify(error);
	}
}

function classify(error: unknown): LoadGroupFieldsOutcome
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

	if (view.branch === ErrorBranch.ItemsLimitExceeded)
	{
		return { type: 'limitExceeded', message: view.message };
	}

	return { type: 'error', message: view.message };
}
