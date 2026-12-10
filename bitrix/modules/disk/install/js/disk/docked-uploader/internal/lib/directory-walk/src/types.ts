/** A file discovered while walking a folder, with its path relative to the root. */
export type WalkedFile = {
	file: File;
	relativePath: string;
};

/** The outcome of a folder walk: its files plus every directory of the tree. */
export type WalkedFolder = {
	files: WalkedFile[];
	/**
	 * Every directory the walk visited, relative to the drop (root name included, so
	 * the root itself is the first entry). A directory holding no file anywhere below
	 * it is carried by no WalkedFile, so without this list it would be invisible to
	 * the caller and would silently vanish from the upload.
	 */
	directories: string[];
};

/**
 * Synchronous snapshot of a drop gesture (P17.T1).
 *
 * `entries` are the FileSystem entries of the dropped items - the only way to reach a
 * dropped FOLDER - and `files` the flat fallback for a browser without the entry API.
 * Both are read while the drop event is still being handled: the browser empties the
 * DataTransfer as soon as the handler returns, so anything read after an await (a lazy
 * `Runtime.loadExtension`, say) finds nothing there. The entries themselves outlive the
 * event and can be walked later.
 */
export type DropCapture = {
	entries: FsEntry[];
	files: File[];
};

// Minimal structural view of the FileSystem entry API (webkitGetAsEntry). Declared
// locally so the lib does not depend on lib.dom's experimental FileSystemEntry types.
export type FsEntry = {
	isFile: boolean;
	isDirectory: boolean;
	name: string;
};

export type FsFileEntry = FsEntry & {
	file: (onSuccess: (file: File) => void, onError?: (error: unknown) => void) => void;
};

export type FsDirectoryReader = {
	readEntries: (onSuccess: (entries: FsEntry[]) => void, onError?: (error: unknown) => void) => void;
};

export type FsDirectoryEntry = FsEntry & {
	createReader: () => FsDirectoryReader;
};

// Minimal structural view of the File System Access handle API (showDirectoryPicker),
// declared locally for the same reason as the entry API above. `kind` tells the two
// handles apart, where the entry API uses the isFile / isDirectory pair.
export type FsHandle = {
	kind: string;
	name: string;
};

export type FsFileHandle = FsHandle & {
	getFile: () => Promise<File>;
};

export type FsDirectoryHandle = FsHandle & {
	values: () => AsyncIterable<FsHandle>;
};
