/* eslint-disable */
declare global {
	namespace BX.Note {
		type CopilotAdapterOptions = {
			category: string;
			ports: CopilotPorts;
			mode?: CopilotAdapterModeValue;
			withImage?: boolean;
			onClose?: () => void;
		};

		/**
		 * PORT-01: everything content related is implemented by note.editor and passed in.
		 * Only `collectContext` is required: a missing port means the action is unavailable,
		 * so the matching result event is ignored instead of failing.
		 */
		type CopilotPorts = {
			collectContext: () => CopilotRequestContext;
			applyText?: (text: string, mode: ApplyTextMode) => void;
			saveImage?: (url: string, mode: SaveImageMode) => Promise<void>;
		};

		type CopilotRequestContext = {
			selectedText: string;
			context: string;
		};

		type ApplyTextMode = 'replace' | 'below';

		type SaveImageMode = 'save' | 'above' | 'below';

		type CopilotAdapterModeValue = 'edit' | 'readonly';

		type CopilotShowOptions = CopilotShellShowOptions & {
			/**
			 * Where the dialog should stand, asked for at the moment it is shown rather than when it was
			 * called for: the shell is loaded between the two, and what the request is about can move - and
			 * the page under it be scrolled - while that runs. A null answer means there is no such place on
			 * screen any more, and `bindElement` is what is left - the element that was pressed, which is on
			 * screen whenever it can be pressed at all.
			 */
			resolveBindRect?: (() => CopilotBindRect | null) | null;
		};

		type CopilotReadonlyMenuOptions = {
			category: string;
			ports: CopilotReadonlyPorts;
		};

		/**
		 * PORT-01 in view mode. The list is deliberately shorter than `CopilotPorts`: there is no port that
		 * writes to the document, so the view mode has no way of changing a document the user may not edit.
		 * The guarantee is structural, not a check that could be forgotten.
		 */
		type CopilotReadonlyPorts = {
			collectContext: () => CopilotRequestContext;
		};

		/**
		 * Owns the lifecycle of a single ai.copilot dialog and nothing else: the document itself is
		 * reached only through PORT-01. One adapter instance means one dialog, so the editor keeps
		 * a single instance per application.
		 *
		 * @memberof BX.Note
		 */
		class CopilotAdapter {
			constructor(options: CopilotAdapterOptions);
			/**
			 * Resolves once the dialog is on screen, so the caller can show a loader while it opens.
			 * A repeated call neither shows a second dialog nor starts a second load; a press that comes
			 * after a close reopens the shell that is already built rather than building another.
			 */
			open(showOptions?: CopilotShowOptions): Promise<void>;
			close(): void;
			/**
			 * The end of the adapter, not of a dialog. The kept shell holds our subscriptions, and those
			 * close over the ports and through them over the whole editor; ai.copilot never lets go of a
			 * shell it has shown, so dropping the subscriptions here is what keeps a torn down editor from
			 * being held alive by it.
			 */
			destroy(): void;
		}

		const CopilotAdapterMode: Readonly<{
			EDIT: "edit";
			READONLY: "readonly";
		}>;

		/**
		 * Owns the lifecycle of the command menu shown over a selection in a document the user may only
		 * read. The answer stays inside the menu: nothing here reaches the document, and no claim of
		 * [P2.T1] is made, because there is nothing to apply.
		 *
		 * One instance means one menu, so the editor keeps a single instance per application - the same
		 * arrangement `CopilotAdapter` has for the full dialog.
		 *
		 * @memberof BX.Note
		 */
		class CopilotReadonlyMenuAdapter {
			constructor(options: CopilotReadonlyMenuOptions);
			/**
			 * Resolves once the menu is on screen, so the caller can show a loader while it opens. A repeated
			 * call reopens the menu that is already built rather than building a second one, and two presses
			 * that overlap start one load.
			 */
			open(showOptions?: CopilotShowOptions): Promise<void>;
			close(): void;
		}
	}
}

/**
 * What `ai.copilot` itself is shown with. Where the dialog stands is settled before the call; how it
 * was arrived at is no business of the shell.
 */
type CopilotShellShowOptions = {
	bindElement?: HTMLElement | CopilotBindRect | null;
	width?: number;
};

/**
 * A place on the page instead of an element, in page coordinates - the form main.popup takes as a
 * bind target as it is. Both edges are given because the popup reads both: `bottom` is what it opens
 * below, `top` what it flips above when there is no room (popup.ts, TargetPosition). Nothing else of
 * a rectangle is read, so nothing else is part of the form.
 */
type CopilotBindRect = {
	left: number;
	top: number;
	bottom: number;
};

export {};
