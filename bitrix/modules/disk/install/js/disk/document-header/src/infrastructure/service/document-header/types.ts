/**
 * Wire shapes of the `disk.api.documentHeader` controller: what leaves the header and what the
 * server answers with. The client model of the composition lives in `model/composition/types`.
 */

export type CompositionRequest = {
	documentSessionHash: string,
	/** The proof of holding the unified link, under the name the server reads it by. */
	_uls?: string,
	/** The code of the short public address the opening stays on; the server resolves it again. */
	shortLinkCode?: string,
};

export type PresenceRequest = {
	documentSessionHash: string,
	_uls?: string,
};

export type RenameRequest = {
	documentSessionHash: string,
	newName: string,
};

/** Renaming of an opening which has no session of a document: the object is named by its unified link. */
export type UnifiedLinkRenameRequest = {
	uniqueCode: string,
	newName: string,
	autoCorrect: boolean,
	generateUniqueName: boolean,
};

export type EditorDto = {
	code: string,
	name: string,
	isDefault: boolean,
};

/** The description of one concrete opening. */
export type CompositionDto = {
	elements: string[],
	objectType: string,
	mode: string,
	object: {
		/** `null` for an opening which offers the object none: a public one, a version, an attachment,
		    and the minimal header of a page whose description was refused. */
		id: number | null,
		name: string,
		/** `null` for the same openings, for the same reason. */
		uniqueCode: string | null,
		extension: string,
	},
	urls: {
		unifiedLink: string,
		download: string,
	},
	access: {
		controlType: string,
	},
	editors: EditorDto[],
	presence: {
		enabled: boolean,
	},
	boost: {
		containerRequired: boolean,
	},
	/** Why the portal itself keeps the opening from editing; `null` or absent when nothing does. */
	fileChat?: { fileId: number } | null,
	editRefusal?: {
		code: string,
		message: string,
	} | null,
};

export type ParticipantDto = {
	id: number,
	name: string,
	avatar: string,
	isGuest: boolean,
	isConfirming: boolean,
};

/** The starting roster of the opening. */
export type PresenceDto = {
	revision: number,
	participants: ParticipantDto[],
};

export type RenameDto = {
	name: string,
	editorSynchronized: boolean,
};

/** Code comes from the server as is; the two codes below are the ones the service adds itself. */
export type HeaderServiceError = {
	code: string,
	message: string,
};

export type HeaderServiceResult<TData> = { success: true, data: TData }
	| { success: false, error: HeaderServiceError }
;
