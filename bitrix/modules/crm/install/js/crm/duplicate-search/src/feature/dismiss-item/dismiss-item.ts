// Use-case: exclude a single entity from new duplicate-search results and refresh the saved group.
// `runId` and `groupId` identify the current result to recalculate; the server persists the
// exclusion before refreshing, so a refresh error must reload the possibly partial saved result.
//
// The optimistic hide/restore itself is the caller's job (`component/group-card`, following the
// same division as `component/run-progress`'s `doStop()`) — this function only calls the transport
// and classifies the response, same shape as `feature/stop-run`.
import { Loc } from 'main.core';

import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';

export type DismissItemOutcome =
	| { type: 'success', totalGroups: number }
	// Same treatment as `feature/load-group-items`'s `reloadResult`: the run/result is gone
	// (expired past retention, or someone else's) and the right reaction is to reload the whole
	// result page, not show an error under one record.
	| { type: 'reloadResult', message?: string }
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export async function dismissItem(
	entityTypeId: number,
	runId: number,
	groupId: number,
	entityId: number,
): Promise<DismissItemOutcome>
{
	try
	{
		const response = await searchService.dismiss(entityTypeId, runId, groupId, entityId);

		return { type: 'success', totalGroups: response.totalGroups };
	}
	catch (error)
	{
		return classify(error);
	}
}

export type RefreshGroupOutcome =
	| { type: 'success', totalGroups: number }
	| { type: 'reloadResult', message?: string }
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export async function refreshGroup(runId: number, groupId: number): Promise<RefreshGroupOutcome>
{
	try
	{
		const response = await searchService.refreshGroup(runId, groupId);

		return { type: 'success', totalGroups: response.totalGroups };
	}
	catch (error)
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

		if (view.branch === ErrorBranch.RefreshLimitExceeded)
		{
			return { type: 'reloadResult', message: refreshLimitMessage(view.message) };
		}

		return { type: 'reloadResult', message: view.message };
	}
}

function classify(error: unknown): DismissItemOutcome
{
	if (!(error instanceof SearchServiceError))
	{
		return { type: 'error', message: String(error) };
	}

	if (error.code === 'DUPLICATE_SEARCH_RESULT_REFRESH_FAILED')
	{
		return { type: 'reloadResult', message: error.message };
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

	if (view.branch === ErrorBranch.RefreshLimitExceeded)
	{
		return { type: 'reloadResult', message: refreshLimitMessage(view.message) };
	}

	return { type: 'error', message: view.message };
}

function refreshLimitMessage(serverMessage: string): string
{
	return Loc.getMessage('CRM_DUPLICATE_SEARCH_RESULT_REFRESH_LIMIT_EXCEEDED') ?? serverMessage;
}
