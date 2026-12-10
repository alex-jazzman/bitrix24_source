import { StorageSection } from '../../const/destination';
import { type SelectionObject } from '../../const/types';
import {
	destinationErrorCode,
	getSelectionStorages,
	getStorages,
} from '../../infrastructure/service/destination/destination-service';
import { useSessionStore } from '../../model/session/session';
import {
	type DestinationStorage,
	type DestinationStorageGroup,
	useStorageStore,
} from '../../model/storage/storage';
import { switchStorage } from '../switch-storage/switch-storage';

function firstAvailable(storages: DestinationStorage[]): DestinationStorage | null
{
	return storages.find((storage: DestinationStorage) => storage.restriction === null) ?? null;
}

/**
 * The storage the popup opens on: the personal disk, as the mockup opens it.
 *
 * A tariff-locked storage is never opened by itself - it offers the tariff slider
 * instead of a tree. If the personal section is missing or locked, the first storage
 * of the answer that can be opened is taken, in the order the server sent; if there
 * is none, nothing is picked and the tree waits for a choice.
 */
function pickInitialStorage(groups: DestinationStorageGroup[]): DestinationStorage | null
{
	const personal = groups.find((group: DestinationStorageGroup) => group.type === StorageSection.User);

	return firstAvailable(personal?.storages ?? [])
		?? firstAvailable(groups.flatMap((group: DestinationStorageGroup) => group.storages))
	;
}

/**
 * Fills the destination column for the operation the facade started.
 *
 * The popup leaves its skeletons on the answer whatever it says: a refusal the person
 * can see and retry beats a frame that loads forever. A second call while a request is
 * in flight is ignored, so the retry control cannot stack requests.
 */
export async function loadStorages(): Promise<void>
{
	const session = useSessionStore();
	const storage = useStorageStore();
	if (!session.isStarted || storage.loading)
	{
		return;
	}

	storage.setLoading(true);
	storage.setError(null);

	let groups: DestinationStorageGroup[] = [];
	let sourceIsFolder: boolean | null = null;
	let objects: SelectionObject[] | null = null;
	let failure: string | null = null;
	const request = { objectIds: session.objectIds, operation: session.operation };
	try
	{
		// A selection is named by the answer; a single object is only described by it.
		if (session.isGroup)
		{
			const answer = await getSelectionStorages(request);
			groups = answer.groups;
			objects = answer.objects;
		}
		else
		{
			const answer = await getStorages(request);
			groups = answer.groups;
			sourceIsFolder = answer.object.isFolder;
		}
	}
	catch (error)
	{
		failure = destinationErrorCode(error);
	}

	storage.setLoading(false);

	// An answer to a session the facade has already closed changes nothing: after
	// notifyClosing() the callbacks are gone and the popup is on its way out.
	if (session.callbacks === null)
	{
		return;
	}

	storage.setGroups(groups);
	storage.setError(failure);

	if (sourceIsFolder !== null)
	{
		session.setObjectIsFolder(sourceIsFolder);
	}

	if (objects !== null)
	{
		session.setObjects(objects);
	}

	// Only ever an opening move: a retry after a failure must not throw away the
	// storage the person has picked in the meantime.
	if (storage.selectedStorageId === null)
	{
		const initial = pickInitialStorage(groups);
		if (initial !== null)
		{
			switchStorage(initial);
		}
	}

	session.markInitialized();
}
