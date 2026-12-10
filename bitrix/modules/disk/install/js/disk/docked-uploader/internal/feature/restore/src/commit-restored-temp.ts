import { Type } from 'main.core';

import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { OwnershipThresholds } from 'disk.docked-uploader.internal.const.ownership';
import { getTabId } from 'disk.docked-uploader.internal.lib.tab-id';
import { useQueueStore, type ItemView } from 'disk.docked-uploader.internal.model';
import { QueueActions } from 'disk.docked-uploader.internal.feature.queue-actions';

type PiniaArg = Parameters<typeof useQueueStore>[0];

/**
 * An owner that may be committing this very row right now: a foreign tab whose SERVER
 * heartbeat is younger than the server's own stale threshold. Its commit is the one that
 * should land, so the row is left to it. Everything else is a row nobody is carrying: no
 * owner at all, an owner the server itself would already release, or this very tab - the
 * id outlives the reload, so a row the page life that died left owned comes back under it
 * while nothing here is transferring it, and finishing it from temp is exactly the point.
 */
function hasLiveOwner(item: ItemView): boolean
{
	return item.ownerClientId !== null
		&& item.ownerClientId !== getTabId()
		&& item.ownerHeartbeatAgeSeconds !== null
		&& item.ownerHeartbeatAgeSeconds < OwnershipThresholds.serverOwnerStaleSeconds;
}

/**
 * A row the reload stranded ONE STEP SHORT of its commit. The bytes are through - the
 * restore verified the token against temp and kept the row transferring on it - but the
 * updateItem that would have committed them never left the tab that died.
 *
 * Nothing else carries such a row on: the restore reclassifies it in memory only, the
 * server's own release leaves a row with live temp bytes exactly where it is, and the TTL
 * agent reconciles by INTENT_TOKEN - which is written inside the commit that never ran -
 * so it collects the temp instead of finishing it. Nor does anything ask the user: the row
 * renders as a transfer with `cancel` and no re-select, and the queue never drains.
 *
 * A File of this session excludes a row: that is this tab's own live transfer, which the
 * transport is already carrying. `restoreTempUnchecked` excludes it too - the per-request
 * ceiling left that token unverified, so its temp is unknown, not known to be there, and
 * the next restore re-services it.
 */
function isStrandedCommit(item: ItemView): boolean
{
	return item.displayStatus === DisplayStatus.Uploading
		&& Type.isStringFilled(item.tempToken)
		&& !item.restoreTempUnchecked
		&& item.localFile === null
		&& !hasLiveOwner(item);
}

/**
 * The last step of the restore chain (P3.T3): finishes the restored elements whose bytes
 * are already in temp, without moving a byte of them again.
 *
 * It runs AFTER the BizProc gate has adopted the sets of the session: the commit carries
 * the parameter set of its (storage, scenario) pair, and one sent ahead of the adoption
 * would fail the very rows it is here to save with error_bizproc_params.
 *
 * The re-commit itself is the shared one ({@see QueueActions.recommitFromTemp}): a batched,
 * byte-less updateItem that needs no ownership CAS (the commit transition is not gated on
 * the owner), idempotent on the server by INTENT_TOKEN - so a neighbour tab restoring the
 * same queue at the same moment costs a request, never a second file - and routing a row
 * whose temp turned out to be gone back to the re-select prompt.
 */
export class CommitRestoredTemp
{
	static run(pinia?: PiniaArg): void
	{
		const stranded = Object.values(useQueueStore(pinia).items).filter((item) => isStrandedCommit(item));
		if (stranded.length > 0)
		{
			void QueueActions.recommitFromTemp(stranded);
		}
	}
}
