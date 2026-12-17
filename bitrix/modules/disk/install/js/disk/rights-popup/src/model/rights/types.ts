import { type RightsPopupModeValue } from '../../const/rights-popup';

/**
 * A row of the rights list. The server gives no avatars, so a row carries none and is drawn
 * with a stub. A hidden row is not shown but still goes to the server on save.
 */
export type RightsMember = {
	accessCode: string,
	name: string,
	taskId: string,
	isReadOnly: boolean,
	isHidden: boolean,
};

/**
 * A level the server no longer offers comes from a right already granted: it names the row
 * but is not offered in the menu.
 */
export type RightsLevel = {
	id: string,
	title: string,
	isAssignable: boolean,
};

export type RightsSnapshot = {
	mode: RightsPopupModeValue,
	title: string,
	objectName: string,
	isFolder: boolean,
	// the levels of `tasks` in the order of their keys, then the ones of the granted rights only;
	// the first assignable level is the level of a new member
	levels: RightsLevel[],
	members: RightsMember[],
	showExtendedRights: boolean,
	systemFolderNames: string[],
};

export type RightsTarget = {
	storageId: number,
	objectId: number | null,
	isBitrix24: boolean,
};

/**
 * What the server has last confirmed: a refused save puts the popup back to it.
 */
export type SavedRights = {
	members: RightsMember[],
	showExtendedRights: boolean,
	applyToSystemFolders: boolean,
};

export type RightsState = RightsSnapshot & RightsTarget & {
	// removed rows of the object popup: a member picked again before saving gets its record back
	detached: Record<string, RightsMember>,
	// the rows changed since the last save, so the storage has to take its rights anew
	isChanged: boolean,
	applyToSystemFolders: boolean,
	saved: SavedRights,
	// the value the window opened with: the list is built again once a saved switch has changed it
	openedShowExtendedRights: boolean,
	// a save is running and covers the state it started with; the changes made since wait for the next one
	isSaving: boolean,
	hasPendingChanges: boolean,
	// the entity selector opens on top of the popup and owns the keyboard while it is there
	isSelectorOpen: boolean,
	// the menu of the levels of a row lies on top of the popup the same way
	isLevelMenuOpen: boolean,
};
