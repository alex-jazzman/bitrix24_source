/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Lib {
		type FsDirectoryEntry = FsEntry & {
			createReader: () => FsDirectoryReader;
		};

		type FsEntry = {
			isFile: boolean;
			isDirectory: boolean;
			name: string;
		};

		type FsDirectoryReader = {
			readEntries: (onSuccess: (entries: FsEntry[]) => void, onError?: (error: unknown) => void) => void;
		};

		/** The outcome of a folder walk: its files plus every directory of the tree. */
		type WalkedFolder = {
			files: WalkedFile[];
			/**
			 * Every directory the walk visited, relative to the drop (root name included, so
			 * the root itself is the first entry). A directory holding no file anywhere below
			 * it is carried by no WalkedFile, so without this list it would be invisible to
			 * the caller and would silently vanish from the upload.
			 */
			directories: string[];
		};

		/** A file discovered while walking a folder, with its path relative to the root. */
		type WalkedFile = {
			file: File;
			relativePath: string;
		};

		type FsDirectoryHandle = FsHandle & {
			values: () => AsyncIterable<FsHandle>;
		};

		type FsHandle = {
			kind: string;
			name: string;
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
		type DropCapture = {
			entries: FsEntry[];
			files: File[];
		};

		type FsFileEntry = FsEntry & {
			file: (onSuccess: (file: File) => void, onError?: (error: unknown) => void) => void;
		};

		type FsFileHandle = FsHandle & {
			getFile: () => Promise<File>;
		};

		/**
		 * ALG-F1 (NORMATIVE): path-preserving traversal of a dropped folder.
		 *
		 * The base path is seeded with the ROOT NAME (not ""), so the root is kept and no
		 * leading slash appears - walking `a/b/c.txt` yields relativePath `a/b/c.txt`. The
		 * server (API-04) builds the tree from these relative paths under rootFolderId, so
		 * the root must be part of the path. Unlike the legacy get-files-in-directory helper
		 * (which drops relative paths), the mechanics are the same but the path is preserved.
		 *
		 * Directories are reported alongside the files: a folder whose sub-tree holds no file
		 * at all is a legitimate upload and must reach API-04 too, and only this list carries
		 * it (the files are the sole source of paths otherwise).
		 *
		 * `fileLimit` stops the traversal one file past the bound the caller can still queue, so a
		 * pick that is going to be refused wholesale is not walked to its end first, and
		 * `countsTowardLimit` says which files that bound counts {@see WalkBudget}. Left out, the whole
		 * tree is read and every file counts.
		 */
		function walkFolder(rootEntry: FsDirectoryEntry, fileLimit?: number, countsTowardLimit?: (name: string) => boolean): Promise<WalkedFolder>;

		/**
		 * ALG-F1 over a File System Access directory handle - what showDirectoryPicker answers,
		 * where the entry API above answers a drop. The contract is the same one: the base path
		 * is seeded with the ROOT NAME, so a relativePath keeps the root and carries no leading
		 * slash, the directories are reported beside the files, and `fileLimit` with
		 * `countsTowardLimit` bounds the traversal the same way.
		 */
		function walkDirectoryHandle(rootHandle: FsDirectoryHandle, fileLimit?: number, countsTowardLimit?: (name: string) => boolean): Promise<WalkedFolder>;

		/**
		 * Takes the snapshot of a drop while the event is still live (P17.T1).
		 *
		 * `dataTransfer.items` is emptied by the browser the moment the drop handler returns, so
		 * `webkitGetAsEntry` has to be called here and now - a caller that awaits anything first
		 * (a lazy bundle load between the gesture and the parsing) would find an empty list and
		 * lose every dropped folder. The flat files are taken along in the same breath: they are
		 * the fallback for a browser without the entry API and die with the same object.
		 */
		function captureDrop(dataTransfer: DataTransfer): DropCapture;

		/**
		 * Takes the snapshot of an `<input>` selection (P17.T1).
		 *
		 * A FileList is a live view of the input: `input.value = ''` (which the folder.list
		 * template does right after handing the selection over, so the same file can be picked
		 * twice) empties it. The File objects themselves are independent and survive, so copying
		 * the list out is all it takes to make the selection outlive the change event.
		 */
		function captureFileList(fileList: FileList): File[];
	}
}

export {};
