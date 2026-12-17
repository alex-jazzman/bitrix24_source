import { Type } from 'main.core';

import { ErrorCode, ErrorKind, type ErrorKindValue } from '../../const/error-code';
import { type DocumentState, type EditOptions, type EditRefusal, type PageState, type WatchOptions } from './types';

/** DTO-02 timings of an editing session, in seconds, for a block which carries none of its own. */
export const EditTimingDefaults = Object.freeze({
	heartbeatSeconds: 20,
	livenessSeconds: 60,
	idleSeconds: 300,
});

export function normalizeDocumentState(raw: unknown): DocumentState
{
	const document = Type.isPlainObject(raw) ? raw as Record<string, unknown> : {};
	const lock = Type.isPlainObject(document.lock) ? document.lock as Record<string, unknown> : {};

	return {
		versionId: toIdOrNull(document.versionId),
		canEdit: document.canEdit === true,
		lock: {
			isLocked: lock.isLocked === true,
			lockedBy: toIdOrNull(lock.lockedBy),
		},
		editRefusal: normalizeEditRefusal(document.editRefusal),
		edit: normalizeEditOptions(document.edit),
		pullTag: Type.isStringFilled(document.pullTag) ? document.pullTag : null,
		watch: normalizeWatchOptions(document.watch),
	};
}

/** DTO-02 `watch`: an invalid block is no block at all, the page then renews nothing. */
export function normalizeWatchOptions(raw: unknown): WatchOptions | null
{
	if (!Type.isPlainObject(raw))
	{
		return null;
	}

	const watch = raw as Record<string, unknown>;
	const fileId = toIdOrNull(watch.fileId);

	return fileId === null
		? null
		: { fileId, uniqueCode: Type.isStringFilled(watch.uniqueCode) ? watch.uniqueCode : null };
}

/** DTO-02 `edit`: an invalid block is no block at all, the page then stays a viewer. */
export function normalizeEditOptions(raw: unknown): EditOptions | null
{
	if (!Type.isPlainObject(raw))
	{
		return null;
	}

	const edit = raw as Record<string, unknown>;
	const fileId = toIdOrNull(edit.fileId);
	const maxSize = toIntegerOrNull(edit.maxSize);
	if (fileId === null || maxSize === null || maxSize < 0)
	{
		return null;
	}

	const previewMaxSize = toIntegerOrNull(edit.previewMaxSize);

	return {
		fileId,
		uniqueCode: Type.isStringFilled(edit.uniqueCode) ? edit.uniqueCode : null,
		externalLinkHash: Type.isStringFilled(edit.externalLinkHash) ? edit.externalLinkHash : null,
		maxSize,
		heartbeatSeconds: toIdOrNull(edit.heartbeatSeconds) ?? EditTimingDefaults.heartbeatSeconds,
		livenessSeconds: toIdOrNull(edit.livenessSeconds) ?? EditTimingDefaults.livenessSeconds,
		idleSeconds: toIdOrNull(edit.idleSeconds) ?? EditTimingDefaults.idleSeconds,
		// only a server that offers the preview names it: an older one gives the editing without it
		...(edit.preview === true ? { preview: true } : {}),
		// an invalid threshold is no threshold: the preview then falls back to `maxSize`
		...(previewMaxSize !== null && previewMaxSize >= 0 ? { previewMaxSize } : {}),
	};
}

export function normalizeEditRefusal(raw: unknown): EditRefusal | null
{
	if (!Type.isPlainObject(raw) || !Type.isStringFilled((raw as Record<string, unknown>).code))
	{
		return null;
	}

	const refusal = raw as Record<string, unknown>;

	return {
		code: refusal.code as string,
		message: Type.isString(refusal.message) ? refusal.message : '',
		customData: Type.isPlainObject(refusal.customData) ? refusal.customData as Record<string, unknown> : null,
	};
}

export function createPageState(document: DocumentState): PageState
{
	return {
		mode: 'view',
		status: 'loading',
		errorCode: null,
		document,
	};
}

export function markReady(state: PageState): PageState
{
	return { ...state, status: 'ready', errorCode: null };
}

export function markFailed(state: PageState, errorCode: string | null): PageState
{
	return { ...state, status: 'error', errorCode: Type.isStringFilled(errorCode) ? errorCode : null };
}

/** The document as the server describes it now (after `release`, for one); the mode and the status stay. */
export function withDocument(state: PageState, document: DocumentState): PageState
{
	return { ...state, document };
}

/** The editing mode is reachable only for a document the server offers the editing of. */
export function enterEdit(state: PageState): PageState
{
	if (state.document.edit === null || state.mode === 'edit')
	{
		return state;
	}

	return { ...state, mode: 'edit' };
}

export function leaveEdit(state: PageState): PageState
{
	return state.mode === 'view' ? state : { ...state, mode: 'view' };
}

export function getErrorKind(state: PageState): ErrorKindValue
{
	switch (state.errorCode)
	{
		case ErrorCode.SizeLimit:
			return ErrorKind.SizeLimit;
		case ErrorCode.ViewerDisabled:
		case ErrorCode.RenderUnavailable:
			return ErrorKind.Unavailable;
		default:
			return ErrorKind.Generic;
	}
}

function toIdOrNull(value: unknown): number | null
{
	const id = toIntegerOrNull(value);

	return id !== null && id > 0 ? id : null;
}

function toIntegerOrNull(value: unknown): number | null
{
	const number = Type.isStringFilled(value) ? Number(value) : value;

	return Type.isInteger(number) ? number : null;
}
