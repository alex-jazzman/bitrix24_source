/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		/** A picked file together with its persistable File System Access handle. */
		type FileHandlePick = {
			file: File;
			handle: FsFileHandle;
		};

		const FileHandleResume: FileHandleResumeManager;
	}
}

type FsFileHandle = FileSystemFileHandle & {
	queryPermission?: (descriptor: {
		mode: FsPermissionMode;
	}) => Promise<FsPermissionState>;
	requestPermission?: (descriptor: {
		mode: FsPermissionMode;
	}) => Promise<FsPermissionState>;
};

type FsPermissionMode = 'read' | 'readwrite';

type FsPermissionState = 'granted' | 'denied' | 'prompt';

/**
 * File System Access docking (P4.T3): a progressive enhancement over the guaranteed
 * reselect path (P3.T3). Where the browser supports it (Chromium), a FileSystemFileHandle
 * captured at pick time is persisted by server itemId and, after a reload, re-permissioned
 * so an interrupted_needs_file element continues without a fresh file pick. Where it is not
 * supported, or permission is refused, everything falls back to reselect - the server
 * contract is untouched (ADR Q-002).
 *
 * The permission prompt must run inside a user gesture (browser rule), so resume is only
 * ever driven from the reselect click, never silently on restore.
 *
 * The same window API carries the FOLDER picker the reselect of a folder element opens.
 * That handle is walked once and dropped - the handle store below keeps file handles.
 *
 * Which items have a stored handle is mirrored in localStorage, so the question "is there
 * anything to delete?" is answered without opening the store: every successful commit calls
 * forget(), and the store would otherwise pull ui.dexie into the ordinary upload path.
 */
declare class FileHandleResumeManager {
	isSupported(): boolean;
	openPicker(): Promise<BX.Disk.DockedUploaderInternal.Feature.FileHandlePick | null>;
	isDirectorySupported(): boolean;
	openDirectoryPicker(): Promise<BX.Disk.DockedUploaderInternal.Lib.FsDirectoryHandle | null>;
	persist(itemId: string, handle: FsFileHandle): Promise<void>;
	forget(itemId: string): Promise<void>;
	/**
	 * Attempts to resume from a stored handle under the current user gesture. Returns the
	 * file (handle re-permissioned) or null when there is no handle, permission is refused,
	 * or the underlying file is gone - every null is a signal to fall back to reselect.
	 */
	tryResume(itemId: string): Promise<BX.Disk.DockedUploaderInternal.Feature.FileHandlePick | null>;
}

export {};
