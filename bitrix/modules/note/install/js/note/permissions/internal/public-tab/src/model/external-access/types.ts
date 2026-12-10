import { type PasswordDraftModeValue, type WriteStateValue } from '../../const';

/** The link as the server last confirmed it: the answer of `get`, of a switch, or of the last `save`. */
export type ExternalAccessState = {
	isEnabled: boolean,
	url: string | null,
	expiresAt: string | null,
	hasPassword: boolean,
};

/**
 * What the fields hold right now. The term stays here until the server confirms it and goes back
 * here if it is refused; the password waits for the button beside it. The switch is not part of it:
 * it is an operation of its own and reaches the server the moment it is used.
 */
export type ExternalAccessDraft = {
	expiresAt: string | null,
	password: {
		mode: PasswordDraftModeValue,
		value: string,
	},
};

/** The fields of the card a write can carry; the switch is an operation of its own. */
export type WritableFieldValue = 'expiresAt' | 'password';

/**
 * Body of a write. One changed key at a time: an absent key tells the server to keep what it holds,
 * and an empty string is what clears it. `isEnabled` is required by the action and rides with every
 * write, carrying the state the server itself last confirmed.
 */
export type ExternalAccessSaveFields = {
	isEnabled: boolean,
	expiresAt?: string,
	password?: string,
};

export type NoteExternalAccessState = {
	collectionId: number | null,
	confirmed: ExternalAccessState,
	draft: ExternalAccessDraft,
	isLoading: boolean,
	isSaving: boolean,
	// A switch of the link is on its way to the server: a second gesture must not send a second one.
	isToggling: boolean,
	// The tab could not be read at all, so it shows this instead of the card.
	loadError: string | null,
	// A save was refused; the card stays on the screen and the words go to a notification.
	saveError: string | null,
	expiresError: string | null,
	// The right to manage the link is gone: nothing on this tab can be done any more.
	closeRequested: boolean,
	writeState: WriteStateValue,
};
