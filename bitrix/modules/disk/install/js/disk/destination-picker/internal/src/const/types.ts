export type DestinationOperation = 'move' | 'copy';

// Outcome of `disk.Destination.apply` (API-04) as the facade hands it to the host:
// what the operation did, not what was picked in the popup.
export type AppliedResult = {
	object: AppliedObject,
	destination: AppliedDestination,
	skippedFilesCount: number,
};

export type AppliedObject = {
	id: number,
	name: string,
	isFolder: boolean,
};

export type AppliedDestination = {
	id: number,
	name: string,
};

// An object of a selection the operation refused while the rest went on: `code` is the
// reason the server names, `message` its own wording of it.
export type SelectionFailure = {
	objectId: number,
	name: string,
	code: string,
	message: string,
};

// The outcome of `apply` for a selection, a partial one included: the objects as the
// operation left them and the ones it refused, both in the order of the selection, and
// `total` - the size of that selection. An empty `failures` means all of it was done.
export type GroupApplyResult = {
	objects: AppliedObject[],
	destination: AppliedDestination,
	total: number,
	failures: SelectionFailure[],
	skippedFilesCount: number,
};

// An object of the selection as `getStorages` names it: the popup learns the names
// of what it carries from the server, the host hands over ids only.
export type SelectionObject = {
	id: number,
	name: string,
	isFolder: boolean,
};

// Whether a request carries one object or a selection. The answers of the two differ:
// only a selection names the object a refusal belongs to.
export type SelectionModeValue = 'single' | 'group';

// The pair the refused operation was sent for, as the target gone signal names it.
export type TargetGonePayload = {
	objectId: number,
	folderId: number,
};

// The folder the popup has just created and the folder it was created in.
export type FolderCreatedPayload = {
	folderId: number,
	parentFolderId: number,
};

// `emitTargetGone` and `emitFolderCreated` are optional the same way the public callbacks
// behind them are: a host that does not care is not a reason to refuse the session.
// `emitApply` hands over the outcome of the form the session was started with.
export type SessionCallbacks = {
	emitApply: (result: AppliedResult | GroupApplyResult) => void,
	emitTargetGone?: (payload: TargetGonePayload) => void,
	emitFolderCreated?: (payload: FolderCreatedPayload) => void,
	requestCancel: () => void,
};

// What the facade passes to `start()` once the popup is on screen. `objectName` is
// optional in the public contract: a host that names nothing leaves the header and the
// name conflict dialog without a name.
export type SessionStartOptions = {
	// One id for a single object, two or more for a selection.
	objectIds: number[],
	operation: DestinationOperation,
	objectName?: string,
	callbacks: SessionCallbacks,
};

export type NameConflictPolicyValue = 'report' | 'keep_both';

export type StorageSectionValue = 'user' | 'common' | 'group' | 'collab';

export type StorageTypeValue = 'user' | 'common' | 'group' | 'project' | 'collab';

export type RestrictionCodeValue = 'tariff';

export type VerdictReasonValue =
	| 'no_rights'
	| 'storage_restricted'
	| 'no_space'
	| 'folder_gone'
	| 'already_here'
	| 'source_subtree'
	| 'link_unsupported';

// Loading state of one tree level, kept per parent folder. `loaded` is what makes
// a re-expansion free: the level is answered from the store, without a request.
export type LevelStatusValue = 'idle' | 'loading' | 'loaded' | 'error';

// DTO-03 as it arrives from the server. The client stores the verdict and never
// computes one of its own: whether a folder fits is the server's answer.
// `blockingObjectId` is the object of a selection the refusal belongs to; null for a
// refusal of the folder itself and always null for a single object.
export type DestinationVerdict = {
	allowed: boolean,
	reason: VerdictReasonValue | null,
	nameConflict: boolean,
	blockingObjectId: number | null,
};
