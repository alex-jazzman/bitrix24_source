import { type RightsStore } from '../../model/rights/rights';

export function changeShowExtendedRights(store: RightsStore, showExtendedRights: boolean): boolean
{
	if (store.showExtendedRights === showExtendedRights)
	{
		return false;
	}

	store.setShowExtendedRights(showExtendedRights);

	return true;
}

/**
 * The server applies the rights to the system folders only while it takes the rights themselves,
 * so the flag sends the rights anew.
 */
export function changeApplyToSystemFolders(store: RightsStore, applyToSystemFolders: boolean): boolean
{
	if (store.applyToSystemFolders === applyToSystemFolders)
	{
		return false;
	}

	store.setApplyToSystemFolders(applyToSystemFolders);
	store.markChanged();

	return true;
}
