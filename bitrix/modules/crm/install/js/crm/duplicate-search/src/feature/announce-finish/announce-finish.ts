// Use-case: react to EVT-02 (`duplicateSearch.runFinished`, pull). The event is not the source of
// truth — it can be missed, arrive twice, or arrive late — but it always fires *after* the server
// has saved the final state, so applying it here is safe. "Приравнивается к успешному опросу": the
// state/foundGroups it carries are merged onto the run exactly as a poll response would be; the
// caller (which owns the poller) is the one that stops polling since there is nothing left to
// watch for.
import { Loc } from 'main.core';
import { Center } from 'ui.notification';

import { FinalRunStates, type RunStateValue } from '../../const/run-state';
import { searchService } from '../../infrastructure/service/search/search';
import type { Run } from '../../model/run/run';
import type { RunSnapshotOrNone } from '../../types';

/**
 * Which runs this page has already announced. Page-level on purpose, not per `Run` model: a list
 * page carries two independent `DuplicateSearch` instances — the one the group-action panel keeps
 * per grid (`crm.entity-list.panel`'s `OpenDuplicateSearch.items`) and the one the gear menu makes
 * on its first click (`crm.settings-button-extender`) — each with its own model, its own EVT-02
 * subscription and, until this moved out of the model, its own idea of what had been announced.
 * Both got the same event and both spoke: the user was told twice that the same run had finished.
 *
 * "Уже извещали" is a fact about the run and the page that saw it, so that is where it is kept.
 * Deliberately *not* persisted (unlike `feature/close-run`'s dismissal): a second browser tab is a
 * second page and must get its own notification — the balloon is transient and only reaches the
 * tab that shows it, so letting one tab consume the fact would silently rob the other.
 *
 * Keyed by runId, not a single flag. "Do not notify again on every list reload" covers only half
 * the requirement, the other half being that a *new* run must always notify once it finishes too.
 * A single boolean does the first and breaks the second.
 */
const announcedRunIds: Set<number> = new Set();

export type RunFinishedPayload = {
	runId: number,
	entityTypeId: number,
	state: RunStateValue,
	foundGroups: number,
};

/** Returns true only after an authoritative terminal snapshot was applied and announced. */
export async function applyRunFinished(
	run: Run,
	entityTypeId: number,
	payload: RunFinishedPayload,
	openResult: () => void,
): Promise<boolean>
{
	if (payload.entityTypeId !== entityTypeId || run.runId !== payload.runId)
	{
		return false;
	}

	const snapshot: RunSnapshotOrNone | null = await searchService.getState(payload.runId, null).catch(() => null);
	if (snapshot === null)
	{
		return false;
	}

	if (run.runId !== payload.runId || snapshot.runId !== payload.runId)
	{
		return false;
	}

	run.update(snapshot);
	if (!FinalRunStates.includes(snapshot.state))
	{
		return false;
	}

	announce(run, openResult);

	return true;
}

function announce(run: Run, openResult: () => void): void
{
	const { runId } = run;
	if (runId === null || announcedRunIds.has(runId))
	{
		return;
	}

	announcedRunIds.add(runId);

	Center.notify({
		content: Loc.getMessage('CRM_DUPLICATE_SEARCH_NOTIFICATION_FINISHED') ?? '',
		actions: [{
			title: Loc.getMessage('CRM_DUPLICATE_SEARCH_PROGRESS_RESULT_LINK') ?? '',
			events: {
				click: (event, balloon): void => {
					balloon.close();
					openResult();
				},
			},
		}],
	});
}
