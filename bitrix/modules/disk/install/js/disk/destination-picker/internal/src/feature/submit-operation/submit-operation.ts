import { DestinationErrorCode, NameConflictPolicy } from '../../const/destination';
import { type NameConflictPolicyValue } from '../../const/types';
import {
	applyDestination,
	applySelection,
	DestinationRequestError,
	destinationErrorCode,
} from '../../infrastructure/service/destination/destination-service';
import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';
import { expandFolder } from '../expand-folder/expand-folder';

// Reads the level the refused target stood in again, so the folder that is gone leaves
// the tree along with whatever else changed in that level. The level is given back
// first: one already answered is refused a second request (folder-tree.ts). A target
// without a parent is the root of the storage itself, and the level to read then is
// its own - the tree draws no row above it.
async function rereadLevelOf(folderId: number): Promise<void>
{
	const tree = useFolderTreeStore();
	const parentId = tree.parents[folderId] ?? tree.rootFolderId;
	if (parentId === null)
	{
		return;
	}

	tree.releaseLevel(tree.epoch, parentId);
	await expandFolder(parentId);
}

/**
 * Runs the picked operation and hands its outcome to the host.
 *
 * The confirmation always starts under the `report` policy: a name the target folder
 * already holds is a question for the person, not something the popup decides on its
 * own (ADR sec. 3). Answering that question repeats the very same call under `keep_both` -
 * nothing else about the pick changes, so the answer is a policy argument rather
 * than a state of its own.
 *
 * The conflict is recognized by the code of the refused request, not by the hint the
 * precheck carried: the name may have been taken while the person was choosing, and
 * the hint may have been taken by someone else. The hint only lets the wording be
 * ready before the dialog is shown.
 *
 * A target the server answers `folder_gone` for is dropped with its verdict and its
 * level is read again: the popup knows the folder is not there, so it neither offers
 * it for confirmation again nor keeps drawing its row. The host is told on top of the
 * refusal, because its own view of that folder went stale in the same way.
 *
 * A selection goes under one policy, so a taken name asks once for the whole of it. A
 * partial outcome - some objects refused, the rest done - is a success: it goes to the
 * host as it came, `failures` included, and the popup closes. A refusal reaches the
 * popup only when nothing was done, and names the object of the selection it belongs to.
 */
export async function submitOperation(
	policy: NameConflictPolicyValue = NameConflictPolicy.Report,
): Promise<void>
{
	const session = useSessionStore();
	const folderId = session.targetFolderId;
	if (!session.canConfirm || session.submitting || folderId === null)
	{
		return;
	}

	session.beginOperation();

	try
	{
		const request = {
			objectIds: session.objectIds,
			folderId,
			operation: session.operation,
			conflictPolicy: policy,
		};
		const result = session.isGroup ? await applySelection(request) : await applyDestination(request);

		// An outcome of a session the facade has already closed changes nothing: after
		// notifyClosing() there is nobody left to hand it to.
		if (session.callbacks === null)
		{
			return;
		}

		session.finishOperation();
		session.callbacks.emitApply(result);
	}
	catch (error)
	{
		if (session.callbacks === null)
		{
			return;
		}

		const code = destinationErrorCode(error);
		if (code === DestinationErrorCode.NameConflict)
		{
			session.raiseNameConflict();

			return;
		}

		const details = error instanceof DestinationRequestError ? { objectId: error.objectId } : undefined;
		session.failOperation(code, details);

		if (code === DestinationErrorCode.FolderGone)
		{
			session.dropMissingTarget();
			session.callbacks.emitTargetGone?.({ objectId: session.objectId, folderId });
			await rereadLevelOf(folderId);
		}
	}
}
