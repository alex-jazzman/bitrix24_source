/* eslint-disable */
declare global {
	namespace BX.Disk.DestinationPickerInternal {
		type DestinationPickerAppHandle = {
			start: (options: SessionStartOptions) => void;
			notifyClosing: () => void;
			unmount: () => void;
		};

		type SessionStartOptions = {
			objectIds: number[];
			operation: DestinationOperation;
			objectName?: string;
			callbacks: SessionCallbacks;
		};

		type DestinationOperation = 'move' | 'copy';

		type SessionCallbacks = {
			emitApply: (result: AppliedResult | GroupApplyResult) => void;
			emitTargetGone?: (payload: TargetGonePayload) => void;
			emitFolderCreated?: (payload: FolderCreatedPayload) => void;
			requestCancel: () => void;
		};

		type AppliedResult = {
			object: AppliedObject;
			destination: AppliedDestination;
			skippedFilesCount: number;
		};

		/**
		 * Mounts the popup application into the node the facade owns.
		 *
		 * `props` seeds the initial session state; the facade opens on the loading state
		 * and leaves it at its default.
		 */
		function mountDestinationPickerApp(container: HTMLElement, props?: {
			initialized?: boolean;
		}): DestinationPickerAppHandle;
	}
}

type AppliedObject = {
	id: number;
	name: string;
	isFolder: boolean;
};

type AppliedDestination = {
	id: number;
	name: string;
};

type GroupApplyResult = {
	objects: AppliedObject[];
	destination: AppliedDestination;
	total: number;
	failures: SelectionFailure[];
	skippedFilesCount: number;
};

type SelectionFailure = {
	objectId: number;
	name: string;
	code: string;
	message: string;
};

type TargetGonePayload = {
	objectId: number;
	folderId: number;
};

type FolderCreatedPayload = {
	folderId: number;
	parentFolderId: number;
};

export {};
