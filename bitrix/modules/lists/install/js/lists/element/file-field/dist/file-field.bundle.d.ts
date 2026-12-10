/* eslint-disable */
/** The value of every mounted field under a root, keyed by `data-field-key` of its container. */
type FileFieldSnapshot = Record<string, string[]>;

type FileFieldSubscriber = {
	/** The value of a field changed: an upload finished, or a tile was taken away. */
	onChange?: () => void;
	/** Whether any field under the root is uploading turned over. */
	onUploadingChange?: (uploading: boolean) => void;
};

declare namespace BX.Lists.Element.FileField {
	/** One group per root, so that a consumer and the mount speak of the same one. */
	const getFileFieldGroup: (root: ParentNode) => FileFieldGroup;

	/**
	 * The file fields of a process form under one root. Live: it reads the containers under its root at every
	 * call, so a group taken before the mount, or before a container appeared, answers about what is mounted
	 * by the time it is asked.
	 */
	class FileFieldGroup {
		constructor(root: ParentNode);
		/** An upload of the person is still running in any field, so the form has no value to send yet. */
		isUploading(): boolean;
		/** Read off the controls and not off the DOM: the hidden inputs are written after the upload event. */
		getSnapshot(): FileFieldSnapshot;
		/** A file added, removed or replaced in any field. A field missing on either side counts as empty. */
		isSnapshotChanged(before: FileFieldSnapshot): boolean;
		/** The dropzone input of the field, the one control a person fills it with. A read-only field has none. */
		getFocusTarget(key: string): HTMLElement | null;
		/**
		 * The dropzone input of the first required field left without a file, the one a refusal naming no field
		 * points at. The input keeps no value of its own - the files are held by the control - so it cannot be
		 * weighed as an empty required control is. A read-only field has no dropzone and is passed by.
		 */
		getUnfilledRequiredTarget(): HTMLElement | null;
		subscribe(subscriber: FileFieldSubscriber): () => void;
		/**
		 * Takes every control under the root off its container, keeping the files on the server, and drops the
		 * subscriptions made on the root. The containers can be mounted again.
		 */
		destroy(): void;
	}

	/** Mounts every container under the root that is not mounted yet. Idempotent. */
	const mountFileFields: (root?: ParentNode) => FileFieldGroup;
}
