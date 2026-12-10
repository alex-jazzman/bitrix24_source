export { fetchCommentEditorConfig } from './infrastructure/service/comment-editor-config/comment-editor-config';
export { mapConfigDto } from './infrastructure/service/comment-editor-config/mappers';
export {
	COMMENT_EXTRA_PLUGINS,
	buildCommentEditorOptions,
	createCommentTextEditor,
} from './feature/editor-options/editor-options';
export { resolveAttachmentIds, isEditBlocked } from './feature/attachments/attachments';
export { ALLOW_EDIT_FIELD } from './feature/allow-edit/allow-edit';
export { CommentTextArea } from './component/comment-text-area/comment-text-area';
export type {
	CommentEditorConfig,
	CommentEditorConfigError,
	CommentEditorConfigParams,
} from './infrastructure/service/comment-editor-config/types';
export type { CommentEditorOverrides } from './feature/editor-options/editor-options';
