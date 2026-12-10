/* eslint-disable */
type TextEditorExports = {
	RichText: new (options: EditorOptions) => EditorInstance;
	Plugins?: {
		File?: {
			FilePlugin?: unknown;
			ADD_FILE_COMMAND?: unknown;
			INSERT_FILE_COMMAND?: unknown;
			GET_INSERTED_FILES_COMMAND?: unknown;
			REMOVE_FILE_COMMAND?: unknown;
		};
	};
};

type EditorOptions = {
	toolbar: string[];
	placeholder: string;
	ariaLabel: string;
	minHeight: number;
	newLineMode: 'paragraph';
	copilot?: CopilotConfig;
	extraPlugins: unknown[];
	file?: {
		mode: 'disk';
		files: Record<string, unknown>[];
	};
};

type CopilotConfig = {
	copilotOptions: Record<string, unknown>;
	triggerBySpace?: boolean;
};

type EditorInstance = {
	renderTo: (container: HTMLElement) => void;
	setText: (text: string) => void;
	getText: () => string;
	subscribe: (event: string, handler: () => void) => void;
	destroy?: () => void;
};

type DiskUploadOptions = {
	editor: BX.UI.TextEditor.TextEditor;
	container: HTMLElement;
	label: string;
	dropLabel: string;
	selectionErrorLabel: string;
	uploader: {
		controller: string;
		controllerOptions: {
			signedScope: string;
		};
	};
	selection: {
		action: string;
		signedScope: string;
	};
	proofFields: {
		scope: string;
		proofs: string;
	};
	fieldIdentity: {
		ufId: number;
		valueIndex: number;
	};
	savedFiles: Record<string, unknown>[];
	maxFileCount: number;
	commands: FileCommands;
	stateToken: UploadStateToken;
	onFileNodesChanged: () => void;
};

type FileCommands = {
	ADD_FILE_COMMAND: unknown;
	INSERT_FILE_COMMAND: unknown;
	GET_INSERTED_FILES_COMMAND: unknown;
	REMOVE_FILE_COMMAND: unknown;
};

type UploadStateToken = {
	update: (reasons: RichTextBlockingReasonValue[]) => void;
	destroy: () => void;
};

type RichTextBlockingReasonValue = (typeof BX.UI.UserField.RichTextBlockingReason)[keyof typeof BX.UI.UserField.RichTextBlockingReason];

type DiskEditorExports = {
	DiskUploadSurface: typeof BX.UI.UserField.DiskUploadSurface;
	PendingPasteImagePlugin: typeof BX.UI.UserField.PendingPasteImagePlugin;
};

type PasteImageIdentity = object;

declare namespace BX.UI.UserField {
	class RichTextControl {
		static loadLibrary(): Promise<TextEditorExports>;
		static createEditor: (options: EditorOptions) => Promise<EditorInstance>;
		static createDiskUploadSurface(options: ConstructorParameters<typeof DiskUploadSurface>[0]): Promise<DiskUploadSurface>;
		static loadDiskLibrary(): Promise<DiskEditorExports>;
		constructor(textarea: HTMLTextAreaElement);
		init(): Promise<boolean>;
		destroy(): void;
		static boot(): void;
		static initWrap(wrap: HTMLElement): Promise<void>;
		static initField(textarea: HTMLTextAreaElement): Promise<boolean>;
	}

	class DiskUploadSurface {
		constructor(options: DiskUploadOptions);
		syncProofs(): void;
		destroy(): void;
	}

	const RichTextBlockingReason: Readonly<{
		LOADING: "loading";
		PREPARING: "preparing";
		UPLOADING: "uploading";
		WAITING_INSERTION: "waiting-insertion";
		ERROR: "error";
	}>;

	class PendingPasteImagePlugin extends BX.UI.TextEditor.BasePlugin {
		static getName(): string;
		static getNodes(): Array<typeof PendingPasteImageNode>;
		exportBBCode(): BX.UI.TextEditor.BBCodeExportConversion;
	}

	class PendingPasteImageNode extends BX.UI.Lexical.Core.ElementNode {
		$config(): import("ui.lexical.core").BaseStaticNodeConfig & {
			readonly "disk-pending-image"?: {
				readonly extends: typeof BX.UI.Lexical.Core.ElementNode;
			} | undefined;
		} & import("ui.lexical.core").StaticNodeTypeAccessor<"disk-pending-image"> & import("ui.lexical.core").StaticNodeConfigAccessor<{
			readonly extends: typeof BX.UI.Lexical.Core.ElementNode;
		}>;
		static importDOM(): BX.UI.Lexical.Core.DOMConversionMap;
		getIdentity(): PasteImageIdentity | null;
		createDOM(): HTMLElement;
		updateDOM(): false;
		isInline(): true;
		excludeFromCopy(): true;
		exportDOM(): BX.UI.Lexical.Core.DOMExportOutput;
	}
}
