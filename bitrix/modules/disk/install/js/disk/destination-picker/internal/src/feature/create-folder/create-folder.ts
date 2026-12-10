import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import {
	createFolder as requestFolder,
	destinationErrorCode,
} from '../../infrastructure/service/destination/destination-service';
import { suggestFolderName } from '../../lib/folder-name/folder-name';
import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';
import { expandFolder } from '../expand-folder/expand-folder';
import { selectFolder } from '../select-folder/select-folder';

const DEFAULT_NAME_MESSAGE = 'DISK_DESTINATION_PICKER_NEW_FOLDER';
const CREATED_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_CREATED';
const CREATED_IN_STORAGE_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_CREATED_IN_STORAGE';

// Says that a folder was created where it can no longer be seen. The tree it belongs
// to has been dropped, so there is no row to draw it in and no live region of the
// popup it would fall into (WCAG 4.1.3).
function announceCreatedOutOfSight(name: string, storageName: string): void
{
	const phrase = storageName === ''
		? Loc.getMessage(CREATED_MESSAGE, { '#NAME#': name })
		: Loc.getMessage(CREATED_IN_STORAGE_MESSAGE, { '#NAME#': name, '#STORAGE#': storageName })
	;

	LiveAnnouncer.announce(phrase ?? '');
}

/**
 * Opens the row a new folder is typed in, inside the chosen folder - or inside the
 * root of the storage while nothing is chosen (AC-022).
 *
 * The level is waited for before the row appears: the row belongs inside it, and
 * the name offered is the first one free of those already there. A level that could
 * not be listed gets no row at all - there is nowhere to put it and no way to tell
 * which names are taken; the tree says so where the level is, and the control that
 * opens the row goes down for as long as it says it.
 *
 * A storage picked while the level was on its way ends the whole thing: the folder
 * the row was meant for belongs to a tree that is gone, and a row inside it would be
 * drawn nowhere while keeping the control down.
 */
export async function startFolderCreation(): Promise<void>
{
	const tree = useFolderTreeStore();
	const parentId = useSessionStore().targetFolderId ?? tree.rootFolderId;
	if (parentId === null || tree.draft !== null)
	{
		return;
	}

	// The row is of no use where it cannot be seen: a folder chosen before its parent
	// was folded away still is the destination, so the path down to it is opened again.
	tree.pathTo(parentId).forEach((crumb) => tree.expand(crumb.id));

	const epoch = tree.epoch;
	await expandFolder(parentId);
	if (tree.epoch !== epoch)
	{
		return;
	}

	// Another folder picked while the level was on its way is the same answer as a storage
	// picked then: the row would open inside the folder the click started from and point at
	// a place the choice has already left.
	if ((useSessionStore().targetFolderId ?? tree.rootFolderId) !== parentId)
	{
		return;
	}

	// The refusal is already on screen and already spoken by the tree that carries it,
	// and the control the click came from is down by now.
	if (tree.levelError(parentId) !== null)
	{
		return;
	}

	const taken = tree.childrenOf(parentId).map((folder) => folder.name);
	const base = Loc.getMessage(DEFAULT_NAME_MESSAGE) ?? '';

	tree.openDraft(parentId, suggestFolderName(base, taken));
}

/**
 * Creates the folder being typed (API-05) and points the operation at it.
 *
 * The name is sent as typed and judged by the server alone: an empty one, a
 * forbidden character and a name the level already holds come back as three
 * distinct codes, and the row shows the one that came instead of closing (AC-023,
 * AC-025). The row stays open on any other refusal too - nothing about the pick
 * behind it has changed.
 *
 * A folder that was created is put straight into the level at hand and becomes the
 * destination, precheck and all: the popup never assumes a fresh folder is allowed.
 *
 * A storage picked while the folder was being created takes that level away with the
 * tree it belonged to, and the folder stays where it was created. It is neither put
 * into the tree that replaced it nor made the destination - it belongs to neither -
 * and the person is told it exists and on which disk, so a folder that was created is
 * never reported as nothing at all.
 */
export async function createFolder(): Promise<void>
{
	const tree = useFolderTreeStore();
	const session = useSessionStore();
	const draft = tree.draft;
	if (draft === null || !tree.beginDraftSave())
	{
		return;
	}

	const epoch = tree.epoch;
	// The disk the folder is being created on, named while the tree still stands on it.
	const storageName = tree.root?.name ?? '';
	// Where the operation pointed when the name was sent. A fresh folder takes the pick as
	// a rule - it is usually what it was created for - but not over a folder the person
	// chose while the answer was on its way.
	const targetOnSend = session.targetFolderId;

	try
	{
		const { folder } = await requestFolder({
			objectIds: session.objectIds,
			parentFolderId: draft.parentId,
			name: draft.name,
			operation: session.operation,
		});

		// The folder exists from now on whatever the popup does next, so the host is told
		// at once: the list it shows may be the level the folder was created in.
		session.callbacks?.emitFolderCreated?.({ folderId: folder.id, parentFolderId: draft.parentId });

		if (tree.epoch !== epoch)
		{
			announceCreatedOutOfSight(folder.name, storageName);

			return;
		}

		tree.appendToLevel(draft.parentId, folder);
		tree.closeDraft();

		if (session.targetFolderId !== targetOnSend)
		{
			return;
		}

		await selectFolder(folder.id);
	}
	catch (error)
	{
		tree.failDraftSave(destinationErrorCode(error));
	}
}

// Escape drops the row and nothing else: the popup stays open and the pick behind
// the row stays as it was (AC-024).
export function cancelFolderCreation(): void
{
	useFolderTreeStore().closeDraft();
}
