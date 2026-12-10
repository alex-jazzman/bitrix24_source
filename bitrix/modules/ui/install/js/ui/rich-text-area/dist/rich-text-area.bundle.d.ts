/* eslint-disable */
type RichTextAreaOptions = {
	editorOptions?: BX.UI.TextEditor.TextEditorOptions;
	editorInstance?: BX.UI.TextEditor.TextEditor;
	uploaderOptions?: BX.UI.Uploader.UploaderOptions;
	uploaderInstance?: BX.UI.Uploader.Uploader;
	widgetOptions: RichTextAreaWidgetOptions;
	files?: BX.UI.Uploader.UploaderFileInfo[];
};

type RichTextAreaWidgetOptions = {
	tileWidgetOptions?: BX.UI.Uploader.TileWidgetOptions;
	insertIntoText?: boolean;
	events?: {
		[eventName: string]: (event: BX.Event.BaseEvent) => void;
	};
};

declare namespace BX.UI.RichTextArea {
	/**
	 * @memberof BX.UI.RichTextArea
	 */
	const RichTextAreaComponent: BX.Vue3.BitrixVueComponentProps;

	const FileButton: BX.Vue3.BitrixVueComponentProps;

	const ActionButton: BX.Vue3.BitrixVueComponentProps;

	const CreateDocumentButton: BX.Vue3.BitrixVueComponentProps;

	const RecordVideoButton: BX.Vue3.BitrixVueComponentProps;

	class RichTextArea extends BX.Event.EventEmitter {
		constructor(richTextAreaOptions: RichTextAreaOptions);
		getUploaderAdapter(): BX.UI.Uploader.VueUploaderAdapter;
		getUploader(): BX.UI.Uploader.Uploader;
		getFileCount(): number;
		getEditor(): BX.UI.TextEditor.TextEditor;
		isFilePluginEnabled(): boolean;
		canDropFiles(): boolean;
		insertFile(fileInfo: BX.UI.Uploader.TileWidgetItem | BX.UI.Uploader.UploaderFileInfo): void;
		removeFile(serverFileId: string | number | null): void;
		isDestroyed(): boolean;
		destroy(): void;
	}
}
