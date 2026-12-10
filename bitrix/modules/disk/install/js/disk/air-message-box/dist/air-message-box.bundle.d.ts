/* eslint-disable */
declare global {
	namespace BX.Disk.AirMessageBox {
		type AirMessageBoxOptions = {
			title: string;
			message: string;
			maxWidth?: number;
			className?: string | null;
			popupOptions?: Object;
			buttonsFactory?: (messageBox: BX.UI.Dialogs.MessageBox) => Array<BX.UI.Button> | null;
		};

		type FileNameParts = {
			head: string;
			tail: string;
		};

		function showAirMessageBox(options: AirMessageBoxOptions): BX.UI.Dialogs.MessageBox | null;

		/**
		 * Splits a file or folder name for a middle ellipsis: the head is the part allowed to shrink,
		 * the tail - the end of the name with the extension - always stays visible. Plain text, not
		 * encoded: the caller decides how it is rendered.
		 */
		function splitFileName(name: string): FileNameParts;

		/**
		 * Replaces the #NAME# placeholder with an overflow-safe file name: the head shrinks with an
		 * ellipsis while the tail with the extension stays visible. Screen readers get the whole name.
		 */
		function formatFileName(message: string, name: string): string;
	}
}

export {};
