import { type UploaderFileInfo } from 'ui.uploader.core';

export type CommentEditorConfigParams = {
	ownerTypeId: number,
	ownerId: number,
	commentId: number,
};

export type CommentEditorConfig = {
	text: string,
	attachedIds: number[],
	files: UploaderFileInfo[],
	missingAttachedIds: number[],
	missingInlineReferences: string[],
	sizedStubInlineReferences: string[],
	mention: Object,
	copilot?: Object,
};

export type CommentEditorConfigDto = {
	text?: string,
	attachedIds?: Array<number | string>,
	files?: UploaderFileInfo[],
	missingAttachedIds?: Array<number | string>,
	missingInlineReferences?: Array<number | string>,
	sizedStubInlineReferences?: Array<number | string>,
	mention?: Object,
	copilot?: Object | null,
};

export type CommentEditorConfigError = {
	code: string,
	message: string,
};
