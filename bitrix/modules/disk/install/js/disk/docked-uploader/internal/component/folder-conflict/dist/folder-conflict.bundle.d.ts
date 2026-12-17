/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
		/**
		 * Handle of an open dialog: `choice` resolves the chosen policy or null when the user
		 * declines, `close` calls the dialog off from the outside (the widget is being closed)
		 * and declines through that very same promise.
		 */
		type FolderConflictRequest = {
			choice: Promise<BX.Disk.DockedUploaderInternal.Const.ConflictPolicyValue | null>;
			close: () => void;
		};

		/**
		 * Folder name-conflict policy choice (AC-071), asked once per enqueue that carries at
		 * least one folder and BEFORE the queue is created - the matches themselves are only
		 * found at commit time (AC-072), so the wording states the rule instead of a count.
		 * Resolves the chosen policy, or null when the dialog is closed without a choice (cross /
		 * Esc / overlay, or the widget being closed), which means "do not enqueue". Vanilla
		 * ui.system.dialog injected as a callback, like the dismiss confirmation.
		 */
		function showFolderConflictDialog(folderNames: string[]): FolderConflictRequest;
	}
}

export {};
