// Use-case: stop a run (API-03). The response carries the two outcomes the ADR names explicitly:
// `stopped` (the run had not been picked up by an agent yet, it is gone immediately) and
// `stopping` (an agent already holds it; the stop is cooperative and takes effect at the start of
// its next pass). Both are wire states — the interface does not invent a third "stopping in
// progress" state of its own, and does not pretend the run stopped instantly.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import { RunState, FinalRunStates } from '../../const/run-state';
import type { RunStateValue } from '../../const/run-state';
import type { Run } from '../../model/run/run';
import type { RunSnapshot } from '../../types';

export type StopRunOutcome =
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export type StopRunResult =
	| { status: 'success', state: 'stopped' | 'stopping' }
	| { status: 'alreadyFinished' }
	// The run is gone, not merely un-stoppable — the same case `feature/watch-run` already special
	// -cases on a poll. Kept apart from `failure`/`error` so the caller drops the panel instead of
	// showing a red banner under a run it no longer has.
	| { status: 'runNotFound' }
	| { status: 'failure', outcome: StopRunOutcome }
;

// Keyed by runId, not per-caller: a second `stopRun()` for a run that is already being stopped
// joins the same in-flight request instead of sending a duplicate one: pressing stop twice must
// not send a second request. Module-level rather than on `Run` because it is a transport-level
// guard, not run state — a runId is unique across the portal, so there is no cross-instance risk.
const inFlightStops: Map<number, Promise<StopRunResult>> = new Map();

export async function stopRun(run: Run): Promise<StopRunResult>
{
	const { runId } = run;
	if (runId === null)
	{
		return { status: 'failure', outcome: { type: 'error', message: '' } };
	}

	const existing = inFlightStops.get(runId);
	if (existing !== undefined)
	{
		return existing;
	}

	const request = performStop(run, runId);
	inFlightStops.set(runId, request);

	try
	{
		return await request;
	}
	finally
	{
		inFlightStops.delete(runId);
	}
}

async function performStop(run: Run, runId: number): Promise<StopRunResult>
{
	let isCurrent = run.runId === runId && run.state !== null && !FinalRunStates.includes(run.state);
	const unsubscribe = run.subscribe(() => {
		if (run.runId !== runId || run.state === null || FinalRunStates.includes(run.state))
		{
			isCurrent = false;
		}
	});

	try
	{
		const response = await searchService.stop(runId);

		if (isCurrent)
		{
			run.update(mergeState(run, runId, response.state));
		}

		return { status: 'success', state: response.state === RunState.Stopped ? 'stopped' : 'stopping' };
	}
	catch (error)
	{
		return classify(error);
	}
	finally
	{
		unsubscribe();
	}
}

/** Only `state` comes from the stop response; every other field keeps the run's last known value
 * — none of them is shown for `stopped`/`stopping` anyway (`lib/run-state-view`), except
 * `isStalled`: `stopping` is exactly where that message matters most, since with the agent off
 * the user hangs there with no explanation, so the run's last known value is kept rather than
 * hard-zeroed — API-03 does not return the field, and that is not the same as "known false". */
function mergeState(run: Run, runId: number, state: RunStateValue): RunSnapshot
{
	return {
		runId,
		state,
		processedItems: run.processedItems,
		totalItems: run.totalItems,
		totalEntities: run.totalEntities,
		processedEntities: run.processedEntities ?? undefined,
		resultIncomplete: run.resultIncomplete,
		incompleteBuckets: run.incompleteBuckets,
		foundGroups: run.foundGroups,
		skippedBuckets: run.skippedBuckets,
		updatedAt: run.updatedAt,
		isStalled: run.isStalled,
		isAgentAlive: run.isAgentAlive,
		errorCode: run.errorCode,
		phaseTimings: run.phaseTimings,
	};
}

function classify(error: unknown): StopRunResult
{
	if (!(error instanceof SearchServiceError))
	{
		return { status: 'failure', outcome: { type: 'error', message: String(error) } };
	}

	const view = resolveErrorView(error);

	if (view.branch === ErrorBranch.RunAlreadyFinished)
	{
		return { status: 'alreadyFinished' };
	}

	if (view.branch === ErrorBranch.RunNotFound)
	{
		return { status: 'runNotFound' };
	}

	if (view.branch === ErrorBranch.Restricted)
	{
		return { status: 'failure', outcome: { type: 'restricted', message: view.message } };
	}

	return { status: 'failure', outcome: { type: 'error', message: view.message } };
}
