import { type CopyDraftError } from 'tasks.v2.provider.service.check-list-service';

import { type CopyTargetConfig } from './copy-target-config';

export type CopyErrorPresentation = {
	group: string,
	labelKey: string,
	useServerMessage: boolean,
	retryable: boolean,
};

export const CopyErrorCode = Object.freeze({
	AccessDenied: 'access_denied',
	SourceNotFound: 'SOURCE_NOT_FOUND',
	InvalidTaskId: 'INVALID_TASK_ID',
	InvalidTemplateId: 'INVALID_TEMPLATE_ID',
	SourceChanged: 'SOURCE_CHANGED',
	ActionNotAllowed: 'ACTION_NOT_ALLOWED',
	CopyFailed: 'COPY_FAILED',
	InvalidRequest: 'INVALID_REQUEST',
	InvalidDraft: 'INVALID_DRAFT',
});

export const CopyErrorGroup = Object.freeze({
	AccessDenied: 'accessDenied',
	NotFound: 'notFound',
	SourceChanged: 'sourceChanged',
	PartiallyDenied: 'partiallyDenied',
	Failed: 'failed',
});

const accessDenied: CopyErrorPresentation = Object.freeze({
	group: CopyErrorGroup.AccessDenied,
	labelKey: 'TASKS_V2_CHECK_LIST_COPY_ERROR_ACCESS',
	useServerMessage: false,
	retryable: false,
});

const notFound: CopyErrorPresentation = Object.freeze({
	group: CopyErrorGroup.NotFound,
	labelKey: 'TASKS_V2_CHECK_LIST_COPY_ERROR_NOT_FOUND',
	useServerMessage: false,
	retryable: false,
});

const sourceChanged: CopyErrorPresentation = Object.freeze({
	group: CopyErrorGroup.SourceChanged,
	labelKey: 'TASKS_V2_CHECK_LIST_COPY_ERROR_SOURCE_CHANGED',
	useServerMessage: false,
	retryable: false,
});

const partiallyDenied: CopyErrorPresentation = Object.freeze({
	group: CopyErrorGroup.PartiallyDenied,
	labelKey: 'TASKS_V2_CHECK_LIST_COPY_ERROR_PARTIAL',
	useServerMessage: true,
	retryable: false,
});

const failed: CopyErrorPresentation = Object.freeze({
	group: CopyErrorGroup.Failed,
	labelKey: 'TASKS_V2_CHECK_LIST_COPY_ERROR_FAILED',
	useServerMessage: false,
	retryable: true,
});

const clientDefect: CopyErrorPresentation = Object.freeze({ ...failed, retryable: false });

export const copyErrorPresentations: { [code: string]: CopyErrorPresentation } = Object.freeze({
	[CopyErrorCode.AccessDenied]: accessDenied,
	[CopyErrorCode.SourceNotFound]: notFound,
	[CopyErrorCode.InvalidTaskId]: notFound,
	[CopyErrorCode.InvalidTemplateId]: notFound,
	[CopyErrorCode.SourceChanged]: sourceChanged,
	[CopyErrorCode.ActionNotAllowed]: partiallyDenied,
	[CopyErrorCode.CopyFailed]: failed,
	[CopyErrorCode.InvalidRequest]: clientDefect,
	[CopyErrorCode.InvalidDraft]: clientDefect,
});

export function getCopyErrorPresentation(
	error: ?CopyDraftError,
	config: ?CopyTargetConfig = null,
): CopyErrorPresentation
{
	const code = error?.code ?? '';
	const presentation = Object.hasOwn(copyErrorPresentations, code) ? copyErrorPresentations[code] : failed;

	if (presentation.group !== CopyErrorGroup.AccessDenied || !config?.labels?.errorAccess)
	{
		return presentation;
	}

	return Object.freeze({ ...presentation, labelKey: config.labels.errorAccess });
}
