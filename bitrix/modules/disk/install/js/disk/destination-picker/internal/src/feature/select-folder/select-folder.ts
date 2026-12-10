import { VerdictReason } from '../../const/destination';
import {
	checkDestination,
	destinationErrorCode,
} from '../../infrastructure/service/destination/destination-service';
import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';

type SelectFolderOptions = {
	after?: Promise<unknown>,
};

/**
 * Whether the operation may be pointed at this folder at all.
 *
 * The one rule here is the one the server cannot walk back: a folder cannot be moved
 * into itself or into its own subtree (PRD FR-3). Everything else that stands in the
 * way - no write rights, the folder is gone, the object is already there - is picked
 * and answered by the precheck with a named reason instead of a silent nothing
 * (LBS item 3).
 *
 * A folder the tree has never seen - the root of the storage, which is no level item -
 * carries no verdict; only being an object of the operation itself rules it out, any
 * object of a selection included.
 */
export function isTargetableFolder(folderId: number): boolean
{
	if (useSessionStore().isSourceId(folderId))
	{
		return false;
	}

	const node = useFolderTreeStore().nodeById(folderId);

	return node === null || node.verdict.reason !== VerdictReason.SourceSubtree;
}

/**
 * Points the operation at a folder and asks the server what would happen.
 *
 * The verdict of the level is only a hint for the labels in the rows; the answer of
 * this precheck is the only thing the confirm button reads (ADR, invariant). It is
 * never cached and is asked again even for the folder that is already chosen: rights
 * and free space may have changed while the person was choosing (ADR, risk 2).
 *
 * The token is what keeps an answer to an abandoned target out: the store refuses it.
 *
 * `after` puts the request off until that promise settles, however it settles; the
 * target is set and the confirm button held down right away. A request put off is not
 * sent at all once the person has picked something else or the popup has closed.
 */
export async function selectFolder(folderId: number, options: SelectFolderOptions = {}): Promise<void>
{
	if (!isTargetableFolder(folderId))
	{
		return;
	}

	const session = useSessionStore();
	const tree = useFolderTreeStore();

	// The row of a new folder belongs to the folder it was opened in: another folder picked
	// while it stands there would leave the name being typed pointing at one place and the
	// choice at another. A row mid-save is left alone - the folder is already on its way.
	if (tree.draft !== null && !tree.draft.saving)
	{
		tree.closeDraft();
	}

	session.setTarget(folderId);
	const token = session.beginVerdictCheck();

	if (options.after)
	{
		await options.after.catch(() => {});
		if (!session.isVerdictCheckCurrent(token) || session.callbacks === null)
		{
			return;
		}
	}

	try
	{
		const { verdict } = await checkDestination({
			objectIds: session.objectIds,
			folderId,
			operation: session.operation,
		});
		session.applyVerdict(token, verdict);
	}
	catch (error)
	{
		session.failVerdict(token, destinationErrorCode(error));
	}
}
