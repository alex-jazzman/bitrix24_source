import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';
import { type DestinationStorage, useStorageStore } from '../../model/storage/storage';
import { expandFolder } from '../expand-folder/expand-folder';
import { selectFolder } from '../select-folder/select-folder';

/**
 * Re-roots the destination tree on the picked storage and points the operation at its root.
 *
 * Everything the previous storage stood behind goes with it: the cached levels, the
 * path the breadcrumbs are built from and the chosen target with its verdict (LBS
 * item 2). The root has no row of its own in the tree, so picking the storage is what
 * chooses it, through the same precheck as any folder. Picking the storage that is
 * already picked keeps the tree as it is, so a second click does not collapse what the
 * person has opened; it only points at the root again and asks about it anew.
 *
 * The precheck of a new root waits for the answer to its first level: the tree is what
 * the person waits for, and a server that answers one request of the session at a time
 * would otherwise hold it behind the precheck. The root is the target from the start,
 * so the confirm button stays down in between. The tree asks for the same level when
 * it sees the new root; the store refuses a level already in flight, so that costs no
 * second request.
 */
export function switchStorage(target: DestinationStorage): void
{
	const storage = useStorageStore();
	if (storage.selectedStorageId !== target.id)
	{
		storage.selectStorage(target.id);
		useFolderTreeStore().setRoot({ folderId: target.rootFolderId, name: target.name });
		useSessionStore().clearTarget();
		const level = expandFolder(target.rootFolderId);
		void selectFolder(target.rootFolderId, { after: level });

		return;
	}

	void selectFolder(target.rootFolderId);
}
