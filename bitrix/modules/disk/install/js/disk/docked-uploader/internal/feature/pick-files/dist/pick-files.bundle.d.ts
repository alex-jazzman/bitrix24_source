/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		type AskConflictPolicy = (folderNames: string[]) => ConflictPolicyRequest;

		/**
		 * Injected folder-conflict policy choice (AC-071): `choice` resolves the policy to apply
		 * to every folder of this enqueue, or null when the user declines and nothing is queued.
		 * `close` calls the open dialog off from the outside, which declines through `choice`.
		 */
		type ConflictPolicyRequest = {
			choice: Promise<BX.Disk.DockedUploaderInternal.Const.ConflictPolicyValue | null>;
			close: () => void;
		};

		/**
		 * File/folder selection use-case (P2.T1) and the public entry of the P2 chain
		 * (pick-files -> enqueue -> upload-transport). Sources: an `<input>` FileList (flat
		 * or `webkitdirectory`) and a drag&drop DataTransfer (`webkitGetAsEntry`). A lone
		 * file becomes a flat element; a folder is traversed path-preserving (ALG-F1) so its
		 * structure survives - the legacy get-files-in-directory helper loses it.
		 *
		 * Both sources come in two entries: one taking the live browser object (snapshotted right
		 * here) and one taking an already taken snapshot, for a caller that has to await something
		 * between the gesture and the chain.
		 */
		class PickFiles {
			static fromFileList(fileList: FileList): BX.Disk.DockedUploaderInternal.Feature.PickedTop[];
			static readEntries(dataTransfer: DataTransfer): BX.Disk.DockedUploaderInternal.Lib.FsEntry[];
			static fromEntries(entries: BX.Disk.DockedUploaderInternal.Lib.FsEntry[]): Promise<BX.Disk.DockedUploaderInternal.Feature.PickedTop[]>;
			static enqueue(picks: BX.Disk.DockedUploaderInternal.Feature.PickedTop[], context: BX.Disk.DockedUploaderInternal.Feature.EnqueueContext, askConflictPolicy: AskConflictPolicy, openBizProcDrawer?: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer): Promise<string | null>;
			/**
			 * Calls off every enqueue that has not created anything yet (P3, close-widget): while
			 * a folder is being walked or the policy dialog is up, closing the widget means "do not
			 * queue this". The open dialog is closed - its promise declines through the same path
			 * as the user's own decline - and the transient rows go with it. Not an error: the user
			 * called their own pick off.
			 */
			static cancelPending(): void;
			/**
			 * Selection entry taking an already captured snapshot (P17.T1): the File objects
			 * outlive the change event that produced them, so the caller is free to await
			 * anything - a lazy bundle load - between the gesture and this call.
			 */
			static handleFiles(files: File[], context: BX.Disk.DockedUploaderInternal.Feature.EnqueueContext, askConflictPolicy: AskConflictPolicy, openBizProcDrawer?: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer): Promise<string | null>;
			static handleInput(fileList: FileList, context: BX.Disk.DockedUploaderInternal.Feature.EnqueueContext, askConflictPolicy: AskConflictPolicy, openBizProcDrawer?: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer): Promise<string | null>;
			/**
			 * Drop entry taking an already captured snapshot (P17.T1). A dropped folder gets its
			 * row as soon as it lands (AC-013): walking it is local work that runs before `create`,
			 * so until the traversal is over there is no element to show and the widget would stay
			 * empty. The state is transient and lives only in this tab - a reload during it leaves
			 * nothing behind.
			 */
			static handleCapture(capture: BX.Disk.DockedUploaderInternal.Lib.DropCapture, context: BX.Disk.DockedUploaderInternal.Feature.EnqueueContext, askConflictPolicy: AskConflictPolicy, openBizProcDrawer?: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer): Promise<string | null>;
			static handleDrop(dataTransfer: DataTransfer, context: BX.Disk.DockedUploaderInternal.Feature.EnqueueContext, askConflictPolicy: AskConflictPolicy, openBizProcDrawer?: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer): Promise<string | null>;
		}
	}
}

export {};
