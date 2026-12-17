import type { RunStateValue } from '../../const/run-state';
import type { PhaseTiming } from '../../types';

// The model's fields are the API-02 response fields verbatim. Whether the run's completion has
// already been announced is deliberately not among them — it is a fact about the page, not about
// this model's copy of the run, and lives in `feature/announce-finish` (which explains why).
// `null` state/runId means "no active run", not any of the nine wire states.
export type RunFields = {
	runId: number | null,
	state: RunStateValue | null,
	processedItems: number,
	totalItems: number,
	totalEntities: number | null,
	processedEntities: number | null,
	resultIncomplete: boolean,
	incompleteBuckets: number,
	foundGroups: number,
	skippedBuckets: number,
	updatedAt: string,
	isStalled: boolean,
	isAgentAlive: boolean,
	errorCode: string | null,
	phaseTimings: PhaseTiming[],
};
