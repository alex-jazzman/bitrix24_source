// Use-case: hand a group's checked records to the existing `BatchMergeManager`. The tool draws
// none of its own confirmation or result messaging: the manager does all of that itself (BRIEF 11)
// — this only gets or creates the manager for this grid and hands it the selection, the same way
// `crm.entity-list.panel`'s `ExecuteMerge` does
// (`crm/install/js/crm/entity-list/panel/src/event/handlers/batch-manager/execute-merge.js`).
import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BatchMergeManager } from 'crm.merger.batchmergemanager';
import { Center } from 'ui.notification';

export type MergeGroupParams = {
	gridId: string,
	entityTypeId: number,
	mergerUrl: string,
	runId: number,
	groupId: number,
	successorEntityId: number,
	donorEntityIds: number[],
	onStaleMerge?: boolean,
};

/** Slicing is one at a time and one call apart, but merging needs at least a pair — one record has
 * nothing to merge into: merging is offered from two checked records up. */
export const MIN_MERGE_SELECTION = 2;
export const STALE_MERGE_EVENT = 'CrmDuplicateSearch:staleMerge';

/** The successor goes first, the donors follow — that ordering is the whole mechanism by which
 * the recommendation shown on screen actually decides anything. `MergeBatchAction` makes the
 * surviving record the first element of the list it receives (`array_shift($effectiveEntityIDs)`,
 * `crm/lib/controller/action/entity/mergebatchaction.php`), with no rule of its own and nothing
 * else consulted, and `BatchMergeManager` passes `setEntityIds()` through verbatim without sorting
 * it. Sending the selection in whatever order it happened to be checked is what used to leave the
 * fate of the cards in an irreversible operation to an order the user never saw
 * (SPEC-successor-and-merge-notice-2026-08-24.md). The batch action itself is deliberately not
 * touched: it is shared with every other caller of merge.
 *
 * Taking the successor as its own parameter rather than a pre-ordered array makes the malformed
 * state unrepresentable — there is no way to hand this a selection whose first element is not the
 * record meant to survive.
 *
 * Returns `false` synchronously for both guarded cases — fewer than two records to merge, and a
 * merge for this grid already running — so the caller does not send a second request on a
 * repeated click while the first is in flight; `true` once the attempt has been handed to
 * `BatchMergeManager.execute()`. A successor of `0` (nothing checked) folds into the first guard
 * instead of adding a third failure branch: it can only arise where the caller already refuses to
 * merge.
 *
 * `execute()` itself returns nothing to wait on (it only opens its confirmation dialog and, once
 * the user confirms, fires the request — a fire-and-forget call, same as `crm.entity-list.panel`'s
 * `ExecuteMerge`, which never tracks it either), so this function does not manufacture a "waiting"
 * promise out of it. That is deliberate, not an oversight: the caller is not meant to track when
 * merging "ends" at all — see `component/group-card`'s `handleMerge()` for why Re-entrancy is the
 * manager's own job regardless — `execute()` no-ops while its confirmation dialog is still open,
 * `startRequest()` no-ops while a request is in flight — so a repeated click here never reaches a
 * second request no matter what the caller does or does not track locally. */
export function mergeGroup(params: MergeGroupParams): boolean
{
	const { gridId, entityTypeId, mergerUrl, runId, groupId, successorEntityId, donorEntityIds, onStaleMerge } = params;

	const entityIds = successorEntityId > 0
		? [successorEntityId, ...donorEntityIds.filter((id: number): boolean => id !== successorEntityId)]
		: []
	;

	if (entityIds.length < MIN_MERGE_SELECTION || runId <= 0 || groupId <= 0)
	{
		return false;
	}
	if (BatchMergeManager.isDuplicateSearchRunning(runId))
	{
		return false;
	}

	const manager = getOrCreateManager(gridId, entityTypeId, mergerUrl, runId, groupId, onStaleMerge);
	if (manager.isRunning())
	{
		return false;
	}

	manager.setEntityIds(entityIds);
	manager.execute();

	return true;
}

function getOrCreateManager(
	gridId: string,
	entityTypeId: number,
	mergerUrl: string,
	runId: number,
	groupId: number,
	onStaleMerge?: boolean,
): BatchMergeManager
{
	const managerId = `${gridId}_duplicate_search_run_${runId}_group_${groupId}`;
	const existing = BatchMergeManager.getItem(managerId);
	if (existing)
	{
		existing._settings.onStaleMerge = onStaleMerge
			? (): void => {
				EventEmitter.emit(STALE_MERGE_EVENT, { gridId, runId, groupId });
			}
			: null;
		return existing;
	}

	const settings: {
		gridId: string,
		entityTypeId: number,
		mergerUrl?: string,
		extras: { duplicateSearch: { runId: number, groupId: number } },
		isDuplicateSearchGroupManager: true,
		onStaleMerge?: () => void,
		canStartRequest: () => boolean,
		onRequestBlocked: () => void,
	} = {
		gridId,
		entityTypeId,
		extras: { duplicateSearch: { runId, groupId } },
		isDuplicateSearchGroupManager: true,
		canStartRequest: () => !BatchMergeManager.isDuplicateSearchRunning(runId),
		onRequestBlocked: () => Center.notify({
			content: Loc.getMessage('CRM_DUPLICATE_SEARCH_RESULT_MERGE_BUSY_HINT') ?? '',
		}),
	};

	// A set-but-empty `mergerUrl` is not "unset" to the manager — `BX.prop.getString()` returns
	// whatever is there, including an empty string, so passing one through would silently replace
	// the manager's own correct default with a broken address for every ordinary type (deal,
	// contact) that never needed this field: the manual-merge address comes from the server.
	if (Type.isStringFilled(mergerUrl))
	{
		settings.mergerUrl = mergerUrl;
	}

	if (onStaleMerge)
	{
		settings.onStaleMerge = (): void => {
			EventEmitter.emit(STALE_MERGE_EVENT, { gridId, runId, groupId });
		};
	}

	return BatchMergeManager.create(managerId, settings);
}
