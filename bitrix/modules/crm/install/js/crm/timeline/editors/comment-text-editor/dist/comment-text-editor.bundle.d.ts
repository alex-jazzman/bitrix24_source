/* eslint-disable */
type CommentEditorConfigParams = {
	ownerTypeId: number;
	ownerId: number;
	commentId: number;
};

type CommentEditorConfig = {
	text: string;
	attachedIds: number[];
	files: BX.UI.Uploader.UploaderFileInfo[];
	missingAttachedIds: number[];
	missingInlineReferences: string[];
	sizedStubInlineReferences: string[];
	mention: Object;
	copilot?: Object;
};

type CommentEditorConfigDto = {
	text?: string;
	attachedIds?: Array<number | string>;
	files?: BX.UI.Uploader.UploaderFileInfo[];
	missingAttachedIds?: Array<number | string>;
	missingInlineReferences?: Array<number | string>;
	sizedStubInlineReferences?: Array<number | string>;
	mention?: Object;
	copilot?: Object | null;
};

type CommentEditorOverrides = {
	events?: {
		[eventName: string]: (event: BX.Event.BaseEvent) => void;
	};
};

type AttachmentId = number | string;

type CommentEditorConfigError = {
	code: string;
	message: string;
};

declare namespace BX.Crm.Timeline.Editors {
	function fetchCommentEditorConfig(params: CommentEditorConfigParams): Promise<CommentEditorConfig>;

	function mapConfigDto(dto: CommentEditorConfigDto): CommentEditorConfig;

	const COMMENT_EXTRA_PLUGINS: string[];

	function buildCommentEditorOptions(config: CommentEditorConfig, overrides?: CommentEditorOverrides): BX.UI.TextEditor.TextEditorOptions;

	function createCommentTextEditor(config: CommentEditorConfig, overrides?: CommentEditorOverrides): BX.UI.TextEditor.BasicEditor;

	function resolveAttachmentIds(attachedIds: AttachmentId[], removedIds: AttachmentId[], addedIds: AttachmentId[]): AttachmentId[];

	function isEditBlocked(config: CommentEditorConfig): boolean;

	const ALLOW_EDIT_FIELD = "CRM_TIMELINE_DISK_ATTACHED_OBJECT_ALLOW_EDIT";

	const CommentTextArea: BX.Vue3.BitrixVueComponentProps;
}
