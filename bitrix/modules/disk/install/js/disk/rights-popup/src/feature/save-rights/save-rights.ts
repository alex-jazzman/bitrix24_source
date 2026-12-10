import { Loc } from 'main.core';

import { RightsPopupMode } from '../../const/rights-popup';
import { mapMembersToRightsMap } from '../../infrastructure/service/rights/mappers';
import { rightsService } from '../../infrastructure/service/rights/rights';
import { type RightsResult } from '../../infrastructure/service/rights/types';
import { notifyError } from '../../lib/notify/notify';
import { type RightsStore } from '../../model/rights/rights';
import { loadRights, type RightsPopupParams } from '../load-rights/load-rights';

/**
 * `queued` means the change waits for the save that is running: that one sends it when it is done.
 * `ignored` means no request has been sent: there is no object to save.
 */
export type SaveRightsResult =
	| { status: 'saved' }
	| { status: 'error', errorMessage: string }
	| { status: 'queued' }
	| { status: 'ignored' };

/**
 * A `denied` response and a transport failure may carry no text at all, and neither does the error
 * the server gives when every member of a storage has been removed.
 */
const FallbackPhrase = Object.freeze({
	denied: 'JS_DISK_RIGHTS_POPUP_ERROR_ACCESS_DENIED',
	error: 'JS_DISK_RIGHTS_POPUP_ERROR_SAVE',
});

function toErrorMessage(status: 'error' | 'denied', errorMessage: string): string
{
	if (errorMessage !== '')
	{
		return errorMessage;
	}

	return Loc.getMessage(FallbackPhrase[status]) ?? '';
}

function toParams(store: RightsStore, objectId: number | null): RightsPopupParams
{
	if (objectId === null)
	{
		return { mode: RightsPopupMode.Storage, storageId: store.storageId, isBitrix24: store.isBitrix24 };
	}

	return {
		mode: RightsPopupMode.Object,
		storageId: store.storageId,
		objectId,
		objectName: store.objectName,
		isFolder: store.isFolder,
		isBitrix24: store.isBitrix24,
	};
}

// hidden members go too: the server replaces the whole set of rights
function send(store: RightsStore, objectId: number | null): Promise<RightsResult<unknown>>
{
	if (objectId === null)
	{
		return rightsService.saveStorage({
			storageId: store.storageId,
			isChangedRights: store.isChanged ? 1 : 0,
			showExtendedRights: store.showExtendedRights ? 1 : 0,
			setRightsOnPseudoSystemFolders: store.applyToSystemFolders && store.systemFolderNames.length > 0 ? 1 : 0,
			storageNewRights: mapMembersToRightsMap(store.members, store.levels),
		});
	}

	return rightsService.saveObject({
		objectId,
		objectNewRights: mapMembersToRightsMap(store.members, store.levels),
		detachedRights: mapMembersToRightsMap(Object.values(store.detached), store.levels),
	});
}

/**
 * One round: the request, then the reading. A change that came while either was on the way starts
 * the next round, so a reading never overwrites a change that has not reached the server.
 */
async function saveRound(store: RightsStore, objectId: number | null): Promise<SaveRightsResult>
{
	store.setPendingChanges(false);

	const sent = store.getSavedRights();
	const sentDetached = Object.keys(store.detached);
	// the service turns every failure into a result
	const result = await send(store, objectId);

	if (result.status !== 'success')
	{
		store.restoreSaved();
		store.setPendingChanges(false);

		const errorMessage = toErrorMessage(result.status, result.errorMessage);
		notifyError(errorMessage);

		return { status: 'error', errorMessage };
	}

	store.commitSaved(sent, sentDetached);

	if (store.hasPendingChanges)
	{
		return saveRound(store, objectId);
	}

	const reading = await loadRights(toParams(store, objectId));

	if (store.hasPendingChanges)
	{
		return saveRound(store, objectId);
	}

	// the rights are stored all the same, so a failed reading leaves the state that was sent
	if (reading.isLoaded)
	{
		store.refill(reading.snapshot);
	}

	return { status: 'saved' };
}

/**
 * The save running for a store, with every round it takes. A window closed while it saves leaves it
 * running, so the popup opened next waits for it before it reads the rights.
 */
const runningSaves: WeakMap<RightsStore, Promise<SaveRightsResult>> = new WeakMap();

// null when nothing is on the way: the caller goes on at once
export function whenSaved(store: RightsStore): Promise<void> | null
{
	return runningSaves.get(store)?.then(() => {}) ?? null;
}

/**
 * The menu of the files offers the rights of an object by the extended rights of the storage, so the
 * list is built again once the server has taken another value of the flag. A refused switch counts
 * nothing: the confirmed value is the one the window opened with.
 */
export function isExtendedRightsChanged(store: RightsStore): boolean
{
	return store.mode === RightsPopupMode.Storage
		&& store.saved.showExtendedRights !== store.openedShowExtendedRights;
}

/**
 * Stores the state of the popup at once, as the link sharing popup does: a single request with the whole
 * set of rights, then the rights are read again to show what the server keeps.
 *
 * The saves go one after another. A change made while a save is running is kept in the state and marked
 * as pending, and the running save sends it next. A refused save puts the state back to the last one
 * the server confirmed, the pending changes with it, and tells why.
 */
export async function saveRights(store: RightsStore): Promise<SaveRightsResult>
{
	const objectId = store.mode === RightsPopupMode.Object ? store.objectId : null;

	if (store.mode === RightsPopupMode.Object && objectId === null)
	{
		return { status: 'ignored' };
	}

	if (store.isSaving)
	{
		store.setPendingChanges(true);

		return { status: 'queued' };
	}

	store.setSaving(true);

	const saving = saveRound(store, objectId).finally(() => {
		store.setSaving(false);
		runningSaves.delete(store);
	});
	runningSaves.set(store, saving);

	return saving;
}
