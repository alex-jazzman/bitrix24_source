export type DestinationOperation = 'move' | 'copy';

export type DestinationPickerErrorCode =
	| 'invalid_params'
	| 'already_open'
	| 'bootstrap_failed';

// `message` is a stable non-localized diagnostic for the host log, not a text to
// render: the in-popup states own everything the person reads.
export type DestinationPickerError = {
	code: DestinationPickerErrorCode,
	message: string,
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

// Mirrors the response of `disk.Destination.apply` (API-04): the outcome of the
// operation, not the selection made in the popup.
export type DestinationPickerResult = {
	object: AppliedObject,
	destination: AppliedDestination,
};

/**
 * What the target gone signal names: the object the operation was sent for and the
 * folder it was sent to. Not a server error code - the mapping of refusal codes to
 * this signal stays inside the popup (ADR, risk 2).
 *
 * The signal means one thing only: the confirmed operation was refused because the
 * folder it was aimed at is no longer there. It is raised on the `apply` path and
 * nowhere else, so the host may read it as "the destination of this very attempt is
 * gone" and not as a general notice that its own view went stale.
 *
 * Two neighbouring cases are deliberately outside it. A folder the server calls gone
 * in the verdict of `check` or `listFolders` is drawn as such inside the popup and
 * never reaches the host: nothing was applied. And an object that is gone itself
 * (`object_gone`) is not this signal either - it names a target, and the target of
 * that refusal is intact.
 */
export type DestinationPickerTargetGone = {
	objectId: number,
	folderId: number,
};

/**
 * A folder the person created in the popup and the folder it was created in. The folder
 * exists whether the session ends with an apply or not, so a host showing that parent
 * folder has to read it again once the popup is closed.
 */
export type DestinationPickerFolderCreated = {
	folderId: number,
	parentFolderId: number,
};

export type DestinationPickerParams = DestinationPickerSingleParams | DestinationPickerGroupParams;

export type DestinationPickerSingleParams = {
	objectId: number,
	operation: DestinationOperation,
	// Name of what is being moved or copied, as the popup header and the name conflict
	// dialog quote it. Optional: without it both of them stay nameless.
	objectName?: string,
	// The control the popup was opened from, to give the focus back to when it closes
	// (WCAG 2.4.3). Optional: without it the facade falls back to whatever held the
	// focus at open(), which is nothing when the popup comes out of a row menu.
	initiator?: HTMLElement | null,
	onOpen?: (payload: { container: HTMLElement }) => void,
	onApply?: (result: DestinationPickerResult) => void,
	onCancel?: () => void,
	// The operation was refused because the picked target is no longer there, so the
	// view of the host is stale and has to be read from the server again. The popup
	// stays open with the refusal shown and drops the pick behind it: this is neither
	// a close nor a cancel.
	onTargetGone?: (payload: DestinationPickerTargetGone) => void,
	// Optional: raised while the popup is open, before any apply or close.
	onFolderCreated?: (payload: DestinationPickerFolderCreated) => void,
	onClose?: () => void,
	onError?: (error: DestinationPickerError) => void,
};

// An object of a selection the operation refused while the rest went on. `code` is the
// reason the server names; `message` is its own wording of it, ready to be shown as text.
export type DestinationPickerFailure = {
	objectId: number,
	name: string,
	code: string,
	message: string,
};

/**
 * The outcome of an operation on a selection, a partial one included: `objects` - what
 * was done, `failures` - what was refused, both in the order of the selection, `total` -
 * the size of that selection. An empty `failures` means all of it was done; a selection
 * none of which was done never gets here, the popup shows the refusal instead.
 */
export type DestinationPickerGroupResult = {
	objects: AppliedObject[],
	destination: AppliedDestination,
	total: number,
	failures: DestinationPickerFailure[],
};

/**
 * A selection of 2 to DESTINATION_PICKER_MAX_SELECTION objects. Exactly one of `objectId`
 * and `objectIds` is passed. There is no name: the popup learns the names of the
 * selection from the server.
 */
export type DestinationPickerGroupParams = {
	objectIds: number[],
	operation: DestinationOperation,
	initiator?: HTMLElement | null,
	onOpen?: (payload: { container: HTMLElement }) => void,
	onApply?: (result: DestinationPickerGroupResult) => void,
	onCancel?: () => void,
	// Names the first object of the selection.
	onTargetGone?: (payload: DestinationPickerTargetGone) => void,
	// Optional: raised while the popup is open, before any apply or close.
	onFolderCreated?: (payload: DestinationPickerFolderCreated) => void,
	onClose?: () => void,
	onError?: (error: DestinationPickerError) => void,
};
