export { fetchCommentEditorConfig } from './infrastructure/service/comment-editor-config/comment-editor-config';
// the add form of the menu bar takes this extension from the page, where the server puts it under the flag only
// (Item\Comment::loadAssets(), it is not in the rel of the menu bar), and gets the config of a new comment with
// the settings of its item, as getConfig answers it for commentId 0: it maps the config by mapConfigDto and asks
// for nothing
export { mapConfigDto, mapConfigError } from './infrastructure/service/comment-editor-config/mappers';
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
export type { CommentEditorOverrides, CommentTextAreaLayout } from './feature/editor-options/editor-options';
