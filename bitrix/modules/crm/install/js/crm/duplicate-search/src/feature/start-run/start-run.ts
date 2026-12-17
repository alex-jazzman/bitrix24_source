// Use-case: post the rule (API-01) and turn the response — success or any of its eight documented
// failure codes — into an outcome the rule editor acts on without touching
// `SearchServiceError`/`ErrorView` itself.
//
// Both success paths ("started" and the `RUN_ALREADY_ACTIVE` race, whose branch is reused from
// `feature/open-tool`) resolve to the *same* `RunSnapshot` shape, so the caller has exactly one
// branch to mount the progress panel from, not two.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import type { RunStateValue } from '../../const/run-state';
import type { RunSnapshot, SearchRule } from '../../types';

export type StartRunOutcome =
	| { type: 'started', run: RunSnapshot }
	| { type: 'ruleEmpty', message: string }
	| { type: 'fieldUnknown', message: string, missingFieldIds: string[] }
	| { type: 'strictnessNotAllowed', message: string, fieldId: string, allowedStrictness: string[] }
	| { type: 'queueBusy', message: string }
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export async function startRun(
	entityTypeId: number,
	gridId: string,
	entityIds: number[] | null,
	rule: SearchRule,
	autoMerge: boolean,
): Promise<StartRunOutcome>
{
	try
	{
		const response = await searchService.queue(entityTypeId, gridId, entityIds, rule, autoMerge);

		return { type: 'started', run: toFreshRunSnapshot(response) };
	}
	catch (error)
	{
		return classify(error);
	}
}

/** API-01 answers only `runId`/`state`/`totalItems` — the rest is filled with the values a run
 * has the instant it is queued (nothing processed yet, agent presumed alive). */
function toFreshRunSnapshot(response: { runId: number, state: RunStateValue, totalItems: number }): RunSnapshot
{
	return {
		runId: response.runId,
		state: response.state,
		processedItems: 0,
		totalItems: response.totalItems,
		totalEntities: null,
		resultIncomplete: false,
		incompleteBuckets: 0,
		foundGroups: 0,
		skippedBuckets: 0,
		updatedAt: '',
		isStalled: false,
		isAgentAlive: true,
		errorCode: null,
	};
}

function classify(error: unknown): StartRunOutcome
{
	if (!(error instanceof SearchServiceError))
	{
		return { type: 'error', message: String(error) };
	}

	const view = resolveErrorView(error);

	switch (view.branch)
	{
		case ErrorBranch.Restricted:
			return { type: 'restricted', message: view.message };

		case ErrorBranch.RuleEmpty:
			return { type: 'ruleEmpty', message: view.message };

		case ErrorBranch.RuleFieldUnknown:
			return { type: 'fieldUnknown', message: view.message, missingFieldIds: view.missingFieldIds };

		case ErrorBranch.StrictnessNotAllowed:
			return {
				type: 'strictnessNotAllowed',
				message: view.message,
				fieldId: view.fieldId,
				allowedStrictness: view.allowedStrictness,
			};

		case ErrorBranch.RunAlreadyActive:
			return view.activeRun === null || view.activeRun.runId === null
				? { type: 'error', message: view.message }
				: {
					type: 'started',
					run: { ...view.activeRun, runId: view.activeRun.runId, state: view.activeRun.state as RunStateValue },
				}
			;

		case ErrorBranch.QueueBusy:
			return { type: 'queueBusy', message: view.message };

		default:
			return { type: 'error', message: view.message };
	}
}
