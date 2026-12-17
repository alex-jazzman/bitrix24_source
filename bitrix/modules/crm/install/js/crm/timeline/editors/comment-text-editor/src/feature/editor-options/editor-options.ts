import { Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { BasicEditor, type TextEditorOptions } from 'ui.text-editor';

import { type CommentEditorConfig } from '../../infrastructure/service/comment-editor-config/types';

export const COMMENT_EXTRA_PLUGINS: string[] = ['Quote', 'Code', 'Table', 'Video', 'Spoiler', 'Smiley', 'InlineCode'];

// mention tags of the comment format, the editor escapes the tags of entities it does not know
const COMMENT_MENTION_ENTITIES: string[] = ['user', 'department', 'project'];

/**
 * The look of the comment field: 'message' is the add form of the menu bar and the comment edited in the feed,
 * laid out as the editor of the message tab; 'default' is the former view of the field, the value by default.
 */
export type CommentTextAreaLayout = 'default' | 'message';

export const COMMENT_LAYOUT_DEFAULT: CommentTextAreaLayout = 'default';
export const COMMENT_LAYOUT_MESSAGE: CommentTextAreaLayout = 'message';

const COMMENT_TOOLBAR: string[] = [
	'bold', 'italic', 'underline', 'strikethrough', '|', 'bulleted-list', 'numbered-list', '|', 'link',
];
const COMMENT_FLOATING_TOOLBAR: string[] = ['bold', 'italic', 'underline', 'strikethrough', '|', 'link'];

export type CommentEditorOverrides = {
	events?: { [eventName: string]: (event: BaseEvent) => void },
	layout?: CommentTextAreaLayout,
};

export function buildCommentEditorOptions(
	config: CommentEditorConfig,
	overrides: CommentEditorOverrides = {},
): TextEditorOptions
{
	const hasCopilot: boolean = Type.isPlainObject(config.copilot);
	const isMessageLayout: boolean = overrides?.layout === COMMENT_LAYOUT_MESSAGE;
	// the add form has no toolbar, so its floating toolbar carries everything the toolbar had
	// and the inline code next to the link, as the format panel of the chat
	const floatingToolbar: string[] = (
		isMessageLayout
			? [...COMMENT_TOOLBAR, 'inline-code']
			: [...COMMENT_FLOATING_TOOLBAR]
	);
	if (hasCopilot)
	{
		floatingToolbar.push('copilot');
	}

	const options: TextEditorOptions = {
		content: config.text,
		removePlugins: ['BlockToolbar'],
		maxHeight: 600,
		toolbar: [...COMMENT_TOOLBAR],
		hideToolbar: false,
		floatingToolbar,
		placeholder: Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER') ?? undefined,
		paragraphPlaceholder: 'auto',
		file: {
			mode: 'disk',
			files: config.files,
		},
		mention: buildMentionOptions(config.mention),
		copilot: (
			hasCopilot
				? { ...config.copilot, triggerBySpace: true }
				: { copilotOptions: null }
		) as TextEditorOptions['copilot'],
		extraPlugins: [...COMMENT_EXTRA_PLUGINS],
	};

	// as in the todo editor, the formatting is offered by the floating toolbar over a selected text only
	if (isMessageLayout)
	{
		options.toolbar = [];
		// as in the message tab, one hint both out of focus and in an empty focused field
		options.placeholder = getMessageLayoutPlaceholder();
		delete options.paragraphPlaceholder;
	}

	if (Type.isPlainObject(overrides?.events))
	{
		options.events = overrides.events;
	}

	return options;
}

// a portal without the translation of the phrase yet keeps the hint of the comment
function getMessageLayoutPlaceholder(): string | undefined
{
	const placeholder: string | null | undefined = Loc.getMessage('CRM_TIMELINE_COMMENT_EDITOR_PLACEHOLDER');
	if (Type.isStringFilled(placeholder))
	{
		return placeholder;
	}

	return Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER') ?? undefined;
}

function buildMentionOptions(mention: Object): TextEditorOptions['mention']
{
	const options: { entities?: unknown, dialogOptions?: { entities?: unknown } } = (
		Type.isPlainObject(mention) ? mention : {}
	);
	const entities: unknown[] = Type.isArray(options.entities) ? options.entities : [];
	const dialogEntities: unknown[] = (
		Type.isPlainObject(options.dialogOptions) && Type.isArray(options.dialogOptions.entities)
			? options.dialogOptions.entities
			: []
	);
	const declaredEntities: Set<unknown> = new Set([
		...entities,
		...dialogEntities.map((entity: unknown) => (Type.isPlainObject(entity) ? entity.id : null)),
	]);
	if (COMMENT_MENTION_ENTITIES.every((entityId: string) => declaredEntities.has(entityId)))
	{
		return mention as TextEditorOptions['mention'];
	}

	return {
		...options,
		entities: [...new Set([...entities, ...COMMENT_MENTION_ENTITIES])],
	} as TextEditorOptions['mention'];
}

export function createCommentTextEditor(
	config: CommentEditorConfig,
	overrides: CommentEditorOverrides = {},
): BasicEditor
{
	return new BasicEditor(buildCommentEditorOptions(config, overrides));
}
