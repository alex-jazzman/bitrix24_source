import { Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { BasicEditor, type TextEditorOptions } from 'ui.text-editor';

import { type CommentEditorConfig } from '../../infrastructure/service/comment-editor-config/types';

export const COMMENT_EXTRA_PLUGINS: string[] = ['Quote', 'Code', 'Table', 'Video', 'Spoiler', 'Smiley', 'InlineCode'];

// mention tags of the comment format, the editor escapes the tags of entities it does not know
const COMMENT_MENTION_ENTITIES: string[] = ['user', 'department', 'project'];

export type CommentEditorOverrides = {
	events?: { [eventName: string]: (event: BaseEvent) => void },
};

export function buildCommentEditorOptions(
	config: CommentEditorConfig,
	overrides: CommentEditorOverrides = {},
): TextEditorOptions
{
	const hasCopilot: boolean = Type.isPlainObject(config.copilot);
	const floatingToolbar: string[] = ['bold', 'italic', 'underline', 'strikethrough', '|', 'link'];
	if (hasCopilot)
	{
		floatingToolbar.push('copilot');
	}

	const options: TextEditorOptions = {
		content: config.text,
		removePlugins: ['BlockToolbar'],
		maxHeight: 600,
		toolbar: [
			'bold', 'italic', 'underline', 'strikethrough', '|', 'bulleted-list', 'numbered-list', '|', 'link',
		],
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

	if (Type.isPlainObject(overrides?.events))
	{
		options.events = overrides.events;
	}

	return options;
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
