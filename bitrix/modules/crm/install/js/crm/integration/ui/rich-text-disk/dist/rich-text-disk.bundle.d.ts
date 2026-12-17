/* eslint-disable */
type SaveGuardOptions = {
	blockingEvent: string;
	autoRegisterForms?: boolean;
	editorPrototype?: EditorPrototype;
	onBlocked?: () => void;
};

type EditorPrototype = EntityEditor & Record<string, EditorMethod>;

type EntityEditor = {
	getFormElement?: () => HTMLFormElement | null;
	getSchemeElementByName?: (name: string) => {
		getDataParam: (name: string, fallback: unknown) => unknown;
		setDataParam: (name: string, value: unknown) => void;
	} | null;
	release?: (...args: any[]) => any;
};

type EditorMethod = (this: EntityEditor, ...args: any[]) => any;

type SaveGuard = {
	register: (options: RegisterOptions) => () => void;
	unregister: (controlId: string) => void;
	destroy: () => void;
};

type RegisterOptions = {
	controlId: string;
	form: HTMLFormElement | null;
	editor?: EntityEditor | null;
};

type RegisterEditorOptions = {
	controlId: string;
	editor: EntityEditor;
	richTextDiskConfig: unknown;
	editorPrototype?: EditorPrototype;
	onBlocked?: () => void;
};

declare namespace BX.Crm.Integration.UI {
	function getSaveGuard(options: SaveGuardOptions): SaveGuard;

	function registerRichTextDiskSaveGuard(options: RegisterEditorOptions): () => void;

	const RICH_TEXT_DISK_BLOCKING_EVENT = "EVENT-CRM-RTF-DISK-BLOCKING-01";
}
