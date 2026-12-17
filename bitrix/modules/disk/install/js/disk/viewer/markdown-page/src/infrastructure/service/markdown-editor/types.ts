import { type EditOptions, type EditRefusal } from '../../../model/page-state/types';

/** What an action of API-01 acts upon: the file and the link it was opened by. */
export type EditTarget = Pick<EditOptions, 'fileId' | 'uniqueCode' | 'externalLinkHash'>;

export type ServiceError = {
	// the code of the envelope; `network` - no answer or an empty one
	code: string,
	message: string,
	customData: Record<string, unknown> | null,
};

export type ServiceResult<T> = {
	success: true,
	data: T,
} | {
	success: false,
	error: ServiceError,
};

export const NetworkErrorCode = 'network';

// the file got a revision of another source: the user has to reload the page to go on
export const ContentChangedErrorCode = 'content_changed';

/** API-PREVIEW: the codes the server refuses a render of the preview with. */
export const PreviewErrorCode = Object.freeze({
	accessDenied: 'access_denied',
	featureDisabled: 'feature_disabled',
	rateLimited: 'preview_rate_limited',
	sizeLimit: 'DISK_MARKDOWN_RENDER_SIZE_LIMIT',
	encodingUnsupported: 'encoding_unsupported',
	renderUnavailable: 'DISK_MARKDOWN_RENDER_UNAVAILABLE',
	// the text is over the threshold of the preview, not over the limit of the render
	previewTooLarge: 'preview_too_large',
});

/** The render of the unsaved text, in the form of the view: the html and the sources of its diagrams in order. */
export type PreviewData = {
	html: string,
	diagrams: string[],
};

export type SessionStatus = 'active' | 'expired';

export type SessionStateModel = {
	sessionHash: string,
	// GLOBAL_CONTENT_VERSION the next `save` is based on
	baseVersion: number,
	status: SessionStatus,
	// ISO 8601, UTC
	expiresAt: string,
	idleExpiresAt: string,
};

/** Whether the viewer may enter editing now; the refusal is told only to one holding the right. */
export type ReadinessModel = {
	canEdit: boolean,
	refusal: EditRefusal | null,
};

export type SavedRevisionModel = {
	id: number,
	contentUrl: string,
	downloadUrl: string,
};

// DTO-01: the answers of disk.markdownEditor.* as the server sends them.

export type SessionStateDto = {
	sessionHash?: unknown,
	baseVersion?: unknown,
	status?: unknown,
	expiresAt?: unknown,
	idleExpiresAt?: unknown,
};

export type AcquireResponseDto = {
	state?: SessionStateDto,
	contentBase64?: unknown,
	sessid?: unknown,
};

export type HeartbeatResponseDto = {
	state?: SessionStateDto,
};

export type SaveResponseDto = {
	state?: SessionStateDto,
	revision?: {
		id?: unknown,
		contentUrl?: unknown,
		downloadUrl?: unknown,
	},
};

export type ReleaseResponseDto = {
	released?: unknown,
	document?: unknown,
	contentUrl?: unknown,
};

export type PreviewResponseDto = {
	html?: unknown,
	diagrams?: unknown,
};

export type ErrorDto = {
	code?: unknown,
	message?: unknown,
	customData?: unknown,
};
