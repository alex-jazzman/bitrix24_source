/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		const ReselectFile: ReselectFileManager;
	}
}

/**
 * Reselect-file use-case (P3.T3). An `interrupted_needs_file` element lost its live
 * File on reload (a File cannot cross a reload), so restore classified it as needing
 * one. The user picks a local file; it is checked by name/size against the element
 * metadata, bound to the element and the transfer is started from scratch through
 * UploadTransport (P2.T2). A file that does not match is refused (ERR-003): the user is
 * told which file the element waits for, and the element stays `interrupted_needs_file`
 * with its reselect action - another file never lands under the element's name.
 *
 * Where the File System Access API is available (P4.T3) the picker is the native
 * showOpenFilePicker, which yields a persistable handle: a stored handle is re-permissioned
 * and resumed WITHOUT a fresh pick, and a fresh pick's handle is persisted so the next
 * reload can resume. Browsers without FSA (Firefox/Safari) keep the guaranteed `<input>`
 * path - the only one available everywhere, and the server contract is identical either way.
 *
 * There is deliberately no token-resume here: an `interrupted_needs_file` element has
 * no live temp/token on the server (ADR recovery section), so a full re-upload is the
 * only path.
 */
declare class ReselectFileManager {
	execute(item: BX.Disk.DockedUploaderInternal.ItemView): void;
}

export {};
