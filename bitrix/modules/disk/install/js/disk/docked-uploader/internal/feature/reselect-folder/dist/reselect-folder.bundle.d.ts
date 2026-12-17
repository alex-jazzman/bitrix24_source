/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		const ReselectFolder: ReselectFolderManager;
	}
}

/**
 * Reselect-folder use-case (P10.T1), the folder half of the reselect pair. A folder row
 * shows `interrupted_needs_file` because a leaf below it lost its File on reload, and the
 * backend offers the same `selectFile` token there as on a file row (item actions are
 * derived from the blocking leaf). Picking a single FILE for a folder element is
 * meaningless, so the folder row opens the folder picker instead: the user hands the
 * original folder back, its tree is walked and the files are matched against the leaves
 * that are still waiting for bytes.
 *
 * Nothing is created and nothing is re-uploaded: the elements exist server-side already,
 * so an extra file of the pick is dropped, a leaf left without a file keeps waiting, and
 * only the freshly bound leaves are handed to UploadTransport.
 *
 * Where the File System Access API is available the picker is the native
 * showDirectoryPicker, elsewhere it is the `<input webkitdirectory>` every browser has.
 * The handle of the picked folder is not persisted (unlike a file handle): a folder is
 * re-picked, never resumed.
 */
declare class ReselectFolderManager {
	execute(item: BX.Disk.DockedUploaderInternal.ItemView): void;
}

export {};
