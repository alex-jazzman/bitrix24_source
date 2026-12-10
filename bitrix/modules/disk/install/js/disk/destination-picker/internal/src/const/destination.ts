// Server action names of the destination surface (API-01, API-02, API-03, API-04, API-05).
export const DestinationAction = Object.freeze({
	GetStorages: 'disk.Destination.getStorages',
	ListFolders: 'disk.Destination.listFolders',
	Check: 'disk.Destination.check',
	Apply: 'disk.Destination.apply',
	CreateFolder: 'disk.Destination.createFolder',
});

// What the operation does with a name the target folder already holds. The default
// is to report it back and let the person decide: the new surface never renames
// silently (ADR sec. 3).
export const NameConflictPolicy = Object.freeze({
	Report: 'report',
	KeepBoth: 'keep_both',
});

// Sections of the storage list, in the order the server groups them (DTO-01).
export const StorageSection = Object.freeze({
	User: 'user',
	Common: 'common',
	Group: 'group',
	Collab: 'collab',
});

// Storage type of a single row. `group` and `project` share the `group` section.
export const StorageType = Object.freeze({
	User: 'user',
	Common: 'common',
	Group: 'group',
	Project: 'project',
	Collab: 'collab',
});

export const RestrictionCode = Object.freeze({
	Tariff: 'tariff',
});

// Reasons of a denying verdict (DTO-03). The client never derives a verdict of
// its own: it renders the reason the server sent.
export const VerdictReason = Object.freeze({
	NoRights: 'no_rights',
	StorageRestricted: 'storage_restricted',
	NoSpace: 'no_space',
	FolderGone: 'folder_gone',
	AlreadyHere: 'already_here',
	SourceSubtree: 'source_subtree',
	LinkUnsupported: 'link_unsupported',
});

// Failure codes the service hands to its callers: the two it produces itself and
// the server codes the interface branches on.
export const DestinationErrorCode = Object.freeze({
	Transport: 'transport',
	ContractViolation: 'contract_violation',
	FeatureDisabled: 'feature_disabled',
	AccessDenied: 'access_denied',
	ObjectGone: 'object_gone',
	FolderGone: 'folder_gone',
	StorageGone: 'storage_gone',
	StorageRestricted: 'storage_restricted',
	NameConflict: 'name_conflict',
	OperationFailed: 'operation_failed',
	InvalidSelection: 'invalid_selection',
	// Refusals of a folder name (API-05). The server tells the three apart, so the
	// input field says which rule the name broke instead of one blanket message.
	NameEmpty: 'name_empty',
	InvalidCharacters: 'invalid_characters',
	NameTaken: 'name_taken',
});

// How long a level is given to answer before the row it was asked for shows a
// placeholder. An answer faster than that draws the level straight away: the
// placeholder would only flicker for a frame or two (ADR sec. 3).
export const LEVEL_PENDING_DELAY = 250;

// How long the cursor has to rest on a row before the level behind it is worth
// asking for. A cursor crossing the row on its way somewhere else declares no
// intent, and the level it crossed costs nothing (ADR sec. 3).
export const PREFETCH_INTENT_DELAY = 100;

// Levels fetched ahead at the same time. Nothing queues behind the limit: an intent
// that does not fit is dropped, so a level fetched ahead never competes for the
// connection the person is waiting on (ADR sec. 3).
export const PREFETCH_MAX_IN_FLIGHT = 2;

export const LevelStatus = Object.freeze({
	Idle: 'idle',
	Loading: 'loading',
	Loaded: 'loaded',
	Error: 'error',
});
