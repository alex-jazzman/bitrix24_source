/* eslint-disable */
type DestinationPickerParams = DestinationPickerSingleParams | DestinationPickerGroupParams;

type DestinationPickerSingleParams = {
	objectId: number;
	operation: DestinationOperation;
	objectName?: string;
	initiator?: HTMLElement | null;
	onOpen?: (payload: {
		container: HTMLElement;
	}) => void;
	onApply?: (result: DestinationPickerResult) => void;
	onCancel?: () => void;
	onTargetGone?: (payload: DestinationPickerTargetGone) => void;
	onFolderCreated?: (payload: DestinationPickerFolderCreated) => void;
	onClose?: () => void;
	onError?: (error: DestinationPickerError) => void;
};

type DestinationOperation = 'move' | 'copy';

type DestinationPickerResult = {
	object: AppliedObject;
	destination: AppliedDestination;
};

type AppliedObject = {
	id: number;
	name: string;
	isFolder: boolean;
};

type AppliedDestination = {
	id: number;
	name: string;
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
type DestinationPickerTargetGone = {
	objectId: number;
	folderId: number;
};

/**
 * A folder the person created in the popup and the folder it was created in. The folder
 * exists whether the session ends with an apply or not, so a host showing that parent
 * folder has to read it again once the popup is closed.
 */
type DestinationPickerFolderCreated = {
	folderId: number;
	parentFolderId: number;
};

type DestinationPickerError = {
	code: DestinationPickerErrorCode;
	message: string;
};

type DestinationPickerErrorCode = 'invalid_params' | 'already_open' | 'bootstrap_failed';

/**
 * A selection of 2 to DESTINATION_PICKER_MAX_SELECTION objects. Exactly one of `objectId`
 * and `objectIds` is passed. There is no name: the popup learns the names of the
 * selection from the server.
 */
type DestinationPickerGroupParams = {
	objectIds: number[];
	operation: DestinationOperation;
	initiator?: HTMLElement | null;
	onOpen?: (payload: {
		container: HTMLElement;
	}) => void;
	onApply?: (result: DestinationPickerGroupResult) => void;
	onCancel?: () => void;
	onTargetGone?: (payload: DestinationPickerTargetGone) => void;
	onFolderCreated?: (payload: DestinationPickerFolderCreated) => void;
	onClose?: () => void;
	onError?: (error: DestinationPickerError) => void;
};

/**
 * The outcome of an operation on a selection, a partial one included: `objects` - what
 * was done, `failures` - what was refused, both in the order of the selection, `total` -
 * the size of that selection. An empty `failures` means all of it was done; a selection
 * none of which was done never gets here, the popup shows the refusal instead.
 */
type DestinationPickerGroupResult = {
	objects: AppliedObject[];
	destination: AppliedDestination;
	total: number;
	failures: DestinationPickerFailure[];
};

type DestinationPickerFailure = {
	objectId: number;
	name: string;
	code: string;
	message: string;
};

declare namespace BX.Disk.DestinationPicker {
	const DESTINATION_PICKER_MAX_SELECTION = 100;

	class DestinationPicker {
		open(params: DestinationPickerParams): void;
		close(): void;
	}
}
