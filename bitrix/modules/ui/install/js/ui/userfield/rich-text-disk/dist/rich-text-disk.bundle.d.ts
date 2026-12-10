/* eslint-disable */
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

type PasteImageIdentity = object;

declare namespace BX.UI.UserField {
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

	class PendingPasteImageNode extends BX.UI.Lexical.Core.DecoratorNode<null> {
		$config(): import("ui.lexical.core").BaseStaticNodeConfig & {
			readonly "disk-pending-image"?: {
				readonly extends: typeof BX.UI.Lexical.Core.DecoratorNode;
			} | undefined;
		} & import("ui.lexical.core").StaticNodeTypeAccessor<"disk-pending-image"> & import("ui.lexical.core").StaticNodeConfigAccessor<{
			readonly extends: typeof BX.UI.Lexical.Core.DecoratorNode;
		}>;
		static importDOM(): BX.UI.Lexical.Core.DOMConversionMap;
		getIdentity(): PasteImageIdentity | null;
		createDOM(): HTMLElement;
		updateDOM(): false;
		isInline(): true;
		decorate(): null;
		isKeyboardSelectable(): false;
		isSelected(): false;
		exportDOM(): BX.UI.Lexical.Core.DOMExportOutput;
	}
}
