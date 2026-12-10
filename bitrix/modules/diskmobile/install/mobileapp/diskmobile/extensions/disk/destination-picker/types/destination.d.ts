// Shapes of the destination domain of `disk` (DTO-01), as the five released actions answer them, plus
// the closed outcome this extension reduces every answer to. The server owns the shapes: nothing here
// is a contract of its own.

// Operation the picker is opened for. Anything else is refused with `invalid_operation`.
type DestinationOperation = 'move' | 'copy';

// What the operation does with a name the target folder already holds. `report` never renames: it hands
// the conflict back and the person decides.
type DestinationConflictPolicy = 'report' | 'keep_both';

// Sections of the storage list, in the order the server groups them.
type DestinationStorageSection = 'user' | 'common' | 'group' | 'collab';

// Type of one storage row. `group` and `project` both live in the `group` section.
type DestinationStorageType = 'user' | 'common' | 'group' | 'project' | 'collab';

type DestinationStorageAvatar = {
	type: string;
	url: string;
};

// A tariff lock, not a denial of rights: the row stays in its section and leads to the tariff slider by
// `helperId`. The server may know of no slider for the feature, and then the lock arrives without one.
type DestinationStorageRestriction = {
	code: 'tariff';
	helperId: string | null;
};

type DestinationStorage = {
	id: number;
	rootFolderId: number;
	name: string;
	type: DestinationStorageType;
	avatar: DestinationStorageAvatar | null;
	restriction: DestinationStorageRestriction | null;
};

type DestinationStorageGroup = {
	type: DestinationStorageSection;
	title: string;
	storages: Array<DestinationStorage>;
};

// Reasons a denying verdict names, as the server sends them. `folder_gone` is one of them, but it leaves
// this layer as an event rather than as a denial - see DestinationGoneOutcome.
type DestinationVerdictReason = DestinationDeniedReason | 'folder_gone';

// The verdict of the domain for one folder: whether the object may go there, and the hint about a name
// the folder already holds. The client never derives a verdict of its own.
type DestinationVerdict = {
	allowed: boolean;
	reason: DestinationVerdictReason | null;
	nameConflict: boolean;
};

// One folder of a level. The level carries a fresh verdict on every row; the order is the server's.
type DestinationFolder = {
	id: number;
	name: string;
	hasSubFolders: boolean;
	isLink: boolean;
	verdict: DestinationVerdict;
};

// One folder of a search. The row of a level plus the place it was found at: the path runs from the root
// folder of the disk down to the folder itself, through those folders of that way the user may read, so its
// last segment is the folder the row speaks about.
type DestinationFoundFolder = DestinationFolder & {
	path: Array<DestinationPathSegment>;
};

// One step of a path as the server names it. The picker calls the root of a disk by the disk, so the name
// of the first segment is the only one it does not show as it arrived.
type DestinationPathSegment = {
	id: number;
	name: string;
};

// What the operation did, not what was picked: after `keep_both` the object carries the name the server
// generated for it.
type DestinationAppliedObject = {
	id: number;
	name: string;
	isFolder: boolean;
};

// The folder the object ended up in. A chosen link reports the folder it points at.
type DestinationAppliedFolder = {
	id: number;
	name: string;
};

// Denials the interface draws a card from. `folder_gone` is deliberately absent: a folder that is gone is
// an event of the picker, not a state of the current place.
type DestinationDeniedReason =
	| 'no_rights'
	| 'storage_restricted'
	| 'no_space'
	| 'already_here'
	| 'source_subtree';

// What disappeared while the picker was open.
type DestinationGoneTarget = 'folder' | 'storage' | 'object';

// Three distinct refusals of a typed folder name: the field says which rule the name broke instead of one
// blanket message.
type DestinationNameRejection = 'name_empty' | 'invalid_characters' | 'name_taken';

// The call went through and nothing denies it. `nameConflict` is a hint for the keep-both retry and never
// a denial of its own; it is false for every call that answers without a verdict.
type DestinationAllowedOutcome = {
	status: 'allowed';
	nameConflict: boolean;
};

type DestinationDeniedOutcome = {
	status: 'denied';
	reason: DestinationDeniedReason;
};

type DestinationGoneOutcome = {
	status: 'gone';
	target: DestinationGoneTarget;
};

type DestinationNameRejectedOutcome = {
	status: 'name_rejected';
	reason: DestinationNameRejection;
};

// The place already holds the name of the object carried there, and the policy of the run was to report
// it. It says nothing about a typed name, so it never arrives as a DestinationNameRejectedOutcome.
type DestinationNameConflictOutcome = {
	status: 'name_conflict';
};

// Everything the closed lists above do not name: a reason the server invented, a refusal that belongs to
// the object instead of the verdict, a broken transport, being offline. It carries no text - the wording
// belongs to the interface.
type DestinationFailedOutcome = {
	status: 'failed';
};

type DestinationOutcome =
	| DestinationAllowedOutcome
	| DestinationDeniedOutcome
	| DestinationGoneOutcome
	| DestinationNameRejectedOutcome
	| DestinationNameConflictOutcome
	| DestinationFailedOutcome;

// The rejection of a refused action as the transport hands it over. For every answer outside 2xx the
// transport puts a code of its own into `errors` and keeps the original rejection beside it, so the body
// the action really sent survives only inside `data.ajaxRejectData`.
type DestinationRejection = {
	errors?: Array<{ code?: string | number }>;
	data?: {
		ajaxRejectData?: {
			xhr?: { responseText?: string };
		};
	};
};

type DestinationStoragesParams = {
	objectId: number;
	operation: DestinationOperation;
};

type DestinationLevelParams = DestinationStoragesParams & {
	folderId: number;
};

// The search runs over a whole disk instead of one folder, so it is asked about the storage and not about
// a parent. An empty query is refused by the server: there is nothing to search for.
type DestinationSearchParams = DestinationStoragesParams & {
	storageId: number;
	query: string;
};

type DestinationApplyParams = DestinationLevelParams & {
	conflictPolicy: DestinationConflictPolicy;
};

type DestinationCreateFolderParams = DestinationStoragesParams & {
	parentFolderId: number;
	// goes as typed: what counts as a legal name is the server's rule, not the field's
	name: string;
};

// Payload of every call travels beside the outcome and is empty unless the outcome allows it.
type DestinationStoragesResult = {
	outcome: DestinationOutcome;
	groups: Array<DestinationStorageGroup>;
};

type DestinationLevelResult = {
	outcome: DestinationOutcome;
	items: Array<DestinationFolder>;
};

// Rows of a search carry the path each of them was found at; everything else about them is the row of a
// level. The answer holds no page of its own: past the limit of the server the query is narrowed instead.
type DestinationSearchResult = {
	outcome: DestinationOutcome;
	items: Array<DestinationFoundFolder>;
};

type DestinationApplyResult = {
	outcome: DestinationOutcome;
	object: DestinationAppliedObject | null;
	destination: DestinationAppliedFolder | null;
};

// Two answers about different things. `outcome` answers for the creation alone; `placeOutcome` is the
// verdict the new folder arrived with, reduced the same way the pre-check of a place is - which is what
// saves the level a second request and the place a second question.
type DestinationCreateFolderResult = {
	outcome: DestinationOutcome;
	folder: DestinationFolder | null;
	placeOutcome: DestinationOutcome;
};
