import {
	type GrantLevelValue,
	type GrantScopeValue,
	type PermissionsKindValue,
	type PermissionsModeValue,
} from '../../const';

export type MemberModel = {
	// The key the window files the subject under: one tag, one grant per level, whichever spelling
	// the grant arrived in.
	subjectCode: string,
	/**
	 * The codes the grant is held under on the server, and the ones a save hands back. A grant made
	 * in the window has the single code it is filed under; one written by the wiki import can hold
	 * several at once (SG7_K, SG7_E, SG7_A), and those name different circles of people inside the
	 * group, so sending `subjectCode` in their place would silently widen the access.
	 */
	wireCodes: string[],
	title: string,
	entityId: string,
	entityItemId: string,
	// Document-scope grants only; collections leave it at the 'document' default.
	scope: GrantScopeValue,
	/**
	 * Inherited rows (derived from an ancestor) are read-only: kept apart from the editable grants
	 * and never sent back on save; the selector renders them as non-removable tags.
	 * sourceDocumentId names the originating document.
	 */
	inherited: boolean,
	sourceDocumentId: number | null,
	sourceDocumentTitle: string,
};

export type GrantsByLevel = Record<GrantLevelValue, Record<string, MemberModel>>;

export type PermissionsModel = {
	byLevel: GrantsByLevel,
	inheritedByLevel: GrantsByLevel,
};

/** Where the window stands with its last batch; what the status row under the sections says. */
export const WriteState = Object.freeze({
	Idle: 'idle',
	Writing: 'writing',
	Saved: 'saved',
	Failed: 'failed',
});

export type WriteStateValue = (typeof WriteState)[keyof typeof WriteState];

/** Everything a batch can change, taken before it leaves and put back when it is refused. */
export type PermissionsSnapshot = {
	byLevel: GrantsByLevel,
	name: string,
	subtreeScopeEnabled: boolean,
};

export type LevelSection = {
	level: GrantLevelValue,
	title: string,
	hintText: string,
	required: boolean,
};

export type NotePermissionsState = {
	kind: PermissionsKindValue,
	mode: PermissionsModeValue,
	targetId: number | null,
	name: string,
	initialName: string,
	byLevel: GrantsByLevel,
	inheritedByLevel: GrantsByLevel,
	subtreeScopeEnabled: boolean,
	// Fingerprint of the grants as they were hydrated; what isDirty compares against.
	initialSignature: string,
	// The set the server last confirmed; where a refused batch puts the window back.
	confirmed: PermissionsSnapshot,
	isLoading: boolean,
	error: string | null,
	writeState: WriteStateValue,
	// The words of a refusal: the requirement that keeps a batch home, or the refusal of the server.
	writeError: string | null,
};
