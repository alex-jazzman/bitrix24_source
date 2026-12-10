import { LevelStatus, PREFETCH_INTENT_DELAY, PREFETCH_MAX_IN_FLIGHT } from '../../const/destination';
import { destinationErrorCode, listFolders } from '../../infrastructure/service/destination/destination-service';
import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';
import { stopLevelPending } from '../expand-folder/expand-folder';

type FolderTreeStore = ReturnType<typeof useFolderTreeStore>;
type SessionStore = ReturnType<typeof useSessionStore>;

// What the reach was about: the row, the tree the row belonged to and the stores of
// the popup that was open then. The delay is long enough for any of it to be replaced,
// so all of it is taken at the moment of the reach and looked at again when the timer
// fires.
type Intent = {
	folderId: number,
	epoch: number,
	tree: FolderTreeStore,
	session: SessionStore,
};

// One timer per row: the cursor rests on one row at a time, and the intent it holds
// belongs to that row.
const timers: Map<number, number> = new Map();

// Levels on their way ahead of the click right now. Nothing waits behind the limit:
// an intent that does not fit is dropped, so a level fetched ahead never queues in
// front of the level the person is waiting for (ADR sec. 3).
let inFlight = 0;

// Which popup the counter belongs to. A popup gives its slots up when it goes down, so
// an answer to a request it left on its way must not take a slot off the counter of the
// popup that replaced it.
let generation = 0;

// A level is worth fetching ahead only while nobody else has anything on it. Answered
// and in-flight levels have an owner already; a failed one has one too - its refusal
// is the retry the row offers, and claiming the level again would wipe that refusal
// and leave the opened row with no children, no placeholder and no way to try again,
// the one outcome the tree may never show (ADR, invariant).
//
// A row this scenario has already been refused is left alone too. Giving the level
// back leaves the row idle and so indistinguishable from one never asked about, while
// a refusal that holds will hold for every reach that follows: the cursor wandering
// over the tree would pay a request per crossing, exactly when the server can least
// afford it. The tree remembers the refusal for the prefetch alone - the person opening
// the row is owed an answer either way and still gets the request.
function isWorthFetching(tree: FolderTreeStore, folderId: number): boolean
{
	const folder = tree.nodeById(folderId);
	if (folder === null || !folder.hasSubFolders || tree.isPrefetchRefused(folderId))
	{
		return false;
	}

	return tree.levelStatus(folderId) === LevelStatus.Idle;
}

/**
 * Fetches the level of a row before it is clicked.
 *
 * Same request as an expansion, minus the three things an expansion does for the
 * person who asked: the node is not opened, the placeholder is not raised and a
 * refusal is not shown. Nobody asked for this level, so nobody is owed an answer
 * about it.
 *
 * The level is claimed through the same `beginLevelLoad()` the expansion claims it
 * through, so a row cannot be asked about twice however the two scenarios interleave,
 * and the answer is written under the token of the tree it was asked for.
 *
 * A refusal is settled by the state of the row at the moment it arrives. A row nobody
 * opened gives the level back, says nothing and is not reached for again for as long
 * as the tree it belongs to lives. A row opened while the request was on its way gets
 * the ordinary failure with its retry: expanding is a request of the person, and it has
 * to end in children or in a way to try again - an expanded node with neither, and with
 * no placeholder either, is the one outcome the tree may never show (ADR, invariant).
 */
export function onIntent(folderId: number): void
{
	const tree = useFolderTreeStore();
	if (!isWorthFetching(tree, folderId))
	{
		return;
	}

	onIntentCancelled(folderId);

	// The stores and the epoch are taken now and not when the timer fires: the intent
	// belongs to the tree it was declared in, and a popup torn down in between leaves
	// the timer without an active store of its own to ask for.
	const intent: Intent = {
		folderId,
		epoch: tree.epoch,
		tree,
		session: useSessionStore(),
	};

	timers.set(folderId, setTimeout(() => {
		timers.delete(folderId);
		void startPrefetch(intent);
	}, PREFETCH_INTENT_DELAY));
}

/**
 * Takes back the intent of a row the cursor has left or that has been taken out from
 * under it.
 *
 * Only the timer is cancelled. A request already on its way is left alone: its answer
 * either lands in the store and makes the level free, or is refused by the token of a
 * tree that is gone.
 */
export function onIntentCancelled(folderId: number): void
{
	const timer = timers.get(folderId);
	if (timer !== undefined)
	{
		clearTimeout(timer);
		timers.delete(folderId);
	}
}

/**
 * Drops what the scenario holds on behalf of a popup that is going down: the intents
 * waiting out their delay and the slots of the requests already sent.
 *
 * A request on its way is not called back - there is nothing to call it back with - but
 * its slot is given up here instead of when it answers. Otherwise a request that never
 * answers would hold a slot for the life of the page, and two of them would leave every
 * popup after this one with no fetching ahead at all.
 */
export function resetPrefetchState(): void
{
	timers.forEach((timer: number) => clearTimeout(timer));
	timers.clear();
	inFlight = 0;
	generation += 1;
}

async function startPrefetch(intent: Intent): Promise<void>
{
	const { folderId, epoch, tree, session } = intent;

	// The delay is long enough for another storage to be picked and for the row to be
	// gone from the tree that replaced it: the reach was about a row of the tree it was
	// made in, and it dies with that tree.
	if (tree.epoch !== epoch || !isWorthFetching(tree, folderId))
	{
		return;
	}

	if (inFlight >= PREFETCH_MAX_IN_FLIGHT)
	{
		return;
	}

	const token = tree.beginLevelLoad(folderId);
	if (token === null)
	{
		return;
	}

	const sentIn = generation;
	inFlight += 1;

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
		if (tree.isExpanded(folderId))
		{
			tree.failLevel(token, folderId, destinationErrorCode(error));
		}
		else
		{
			tree.releaseLevel(token, folderId);
			tree.rememberPrefetchRefusal(token, folderId);
		}
	}
	finally
	{
		// Nothing of a popup that has gone down is put back into the state of the one that
		// replaced it: the slot of this request was given up at the teardown, and so were
		// the placeholder timers it could have taken down.
		if (sentIn === generation)
		{
			inFlight -= 1;
			// An expansion that landed on this request raised the placeholder; whoever holds
			// the request takes it away, and here that is this scenario.
			stopLevelPending(tree, token, folderId);
		}
	}
}
