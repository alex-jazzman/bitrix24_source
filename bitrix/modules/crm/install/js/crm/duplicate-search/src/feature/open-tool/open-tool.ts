// Decides what screen a run snapshot leads to — the same decision at menu-click time and at
// `DuplicateSearch.restore()` time. Reused as-is for the DUPLICATE_SEARCH_RUN_ALREADY_ACTIVE
// branch of startRun: its `customData.activeRun` is the same snapshot shape as getRunState, so
// that race collapses onto this same "openRunProgress" branch instead of a second one.
import { ActiveRunStates, RunState } from '../../const/run-state';
import type { RunSnapshot, RunSnapshotOrNone } from '../../types';

export type OpenToolAction =
	| { type: 'openRuleEditor' }
	| { type: 'openRunProgress', run: RunSnapshot }
	| { type: 'openResult', runId: number }
;

/**
 * The decision table:
 * 1. `runId === null` -> rule editor (nothing to resume).
 * 2. active state (`waiting`, `collecting_keys`, `grouping`, `auto_merging`, `deferred`, `stopping`) -> run progress.
 * 3. final state (`done`, `stopped`, `failed`) -> result screen.
 * 4. `cancelled` -> rule editor.
 */
export function decideOpenToolAction(snapshot: RunSnapshotOrNone): OpenToolAction
{
	if (snapshot.runId === null)
	{
		return { type: 'openRuleEditor' };
	}

	if (ActiveRunStates.includes(snapshot.state))
	{
		return { type: 'openRunProgress', run: snapshot };
	}

	if (snapshot.state === RunState.Cancelled)
	{
		return { type: 'openRuleEditor' };
	}

	return { type: 'openResult', runId: snapshot.runId };
}
