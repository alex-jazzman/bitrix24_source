import { LEVEL_PENDING_DELAY } from '../../const/destination';
import { destinationErrorCode, listFolders } from '../../infrastructure/service/destination/destination-service';
import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';

type FolderTreeStore = ReturnType<typeof useFolderTreeStore>;

// One timer per level rather than per call: two scenarios can be waiting for the same
// level, and the placeholder they wait for is one and the same.
//
// The tree the timer was armed for is kept beside it, because the folder id alone does
// not name a level: every popup hands the same ids back, and its tree keeps the epoch it
// went down with, so the token of an answer left on its way still matches it.
type LevelPendingTimer = {
	tree: FolderTreeStore,
	timer: number,
};

const pendingTimers: Map<number, LevelPendingTimer> = new Map();

// Takes down a timer of this tree alone: a level of the tree that replaced it is not
// this scenario's to touch.
function stopLevelPendingTimer(tree: FolderTreeStore, folderId: number): void
{
	const pending = pendingTimers.get(folderId);
	if (pending === undefined || pending.tree !== tree)
	{
		return;
	}

	clearTimeout(pending.timer);
	pendingTimers.delete(folderId);
}

// The store the scenario took when it started is the one the timer writes to: a popup
// torn down in between leaves the timer without an active store to ask for.
function startLevelPending(tree: FolderTreeStore, folderId: number): void
{
	stopLevelPendingTimer(tree, folderId);

	const timer = setTimeout(() => {
		pendingTimers.delete(folderId);
		if (tree.isLevelLoading(folderId))
		{
			tree.showLevelPending(folderId);
		}
	}, LEVEL_PENDING_DELAY);

	pendingTimers.set(folderId, { tree, timer });
}

/**
 * Takes the placeholder of a level down: the flag that draws it and the timer that
 * would raise it.
 *
 * Both belong to the level and not to the scenario that armed them, so the scenario
 * the level answers to takes both down whichever of the two armed them - the prefetch
 * included, which is why this is not private to the expansion. Both belong to one tree
 * as well: a tree re-rooted since owns neither, and neither does a tree the popup took
 * down with it - the token of an answer to a popup that is gone still matches the epoch
 * its tree stopped at, so it is the tree itself the timer is asked about.
 */
export function stopLevelPending(tree: FolderTreeStore, token: number, folderId: number): void
{
	if (!tree.hideLevelPending(token, folderId))
	{
		return;
	}

	stopLevelPendingTimer(tree, folderId);
}

/**
 * Drops the placeholder timers of a popup that is going down.
 *
 * The flags they would raise go down with the store of the popup; the timers live above
 * it and do not, and one armed a moment before the close would fire with nothing left
 * to draw the placeholder on.
 */
export function resetLevelPendingTimers(): void
{
	pendingTimers.forEach((pending: LevelPendingTimer) => clearTimeout(pending.timer));
	pendingTimers.clear();
}

/**
 * Opens a node and fills its level.
 *
 * A level is asked for once: one already answered or already in flight is refused by
 * the store, so re-expanding a node costs no request (LBS item 8). A failed level is
 * offered again - that is what makes the retry of the row work.
 *
 * The root level is loaded by the same call: the root of the picked storage is an
 * expanded node whose own row the tree does not draw.
 *
 * The placeholder of the level is put off by the threshold instead of drawn in the
 * frame the request leaves in: an answer that comes back inside it draws the level
 * straight away, and the row does not flicker on the way there (ADR sec. 3). Every way
 * out of the scenario takes the timer down along with the placeholder, so neither is
 * left standing over a level nobody is waiting for. An answer discarded by the token
 * takes down neither: the tree it was asked for is gone and took its own placeholder
 * with it, while the timer of the tree that replaced it is not this scenario's to
 * touch.
 *
 * A node whose level another scenario already sent for is expanded without a request
 * of its own, and it still owes the person feedback: the placeholder is put on the
 * same timer, and the scenario holding the request takes it away.
 *
 * The answer is written under the token of the tree the level was asked for, so a
 * storage picked while the request was on its way leaves the answer nowhere to land:
 * the store refuses it, the way it refuses a precheck of an abandoned target.
 */
export async function expandFolder(folderId: number): Promise<void>
{
	const tree = useFolderTreeStore();
	const session = useSessionStore();

	tree.expand(folderId);
	const token = tree.beginLevelLoad(folderId);
	if (token === null)
	{
		// A level already answered is refused the same way, and there is nothing to wait
		// for on it.
		if (tree.isLevelLoading(folderId))
		{
			startLevelPending(tree, folderId);
		}

		return;
	}

	startLevelPending(tree, folderId);

	try
	{
		const { items } = await listFolders({
			objectIds: session.objectIds,
			folderId,
			operation: session.operation,
		});
		tree.applyLevel(token, folderId, items);
	}
	catch (error)
	{
		tree.failLevel(token, folderId, destinationErrorCode(error));
	}
	finally
	{
		stopLevelPending(tree, token, folderId);
	}
}
