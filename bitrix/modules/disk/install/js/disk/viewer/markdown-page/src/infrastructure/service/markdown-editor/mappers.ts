import { Type } from 'main.core';

import {
	type DocumentState,
	type EditOptions,
	type EditRefusal,
	type WatchOptions,
} from '../../../model/page-state/types';
import {
	type EditTarget,
	type ErrorDto,
	NetworkErrorCode,
	type ReadinessModel,
	type SavedRevisionModel,
	type ServiceError,
	type SessionStateDto,
	type SessionStateModel,
} from './types';

// DTO-02 timings for a block which carries none of its own, in seconds.
const DefaultHeartbeatSeconds = 20;
const DefaultLivenessSeconds = 60;
const DefaultIdleSeconds = 300;

/** The common parameters of API-01: the links are sent only when the file was opened by one. */
export function mapTargetToDto(target: EditTarget): Record<string, string | number>
{
	const data: Record<string, string | number> = { fileId: target.fileId };
	if (Type.isStringFilled(target.uniqueCode))
	{
		data.uniqueCode = target.uniqueCode;
	}

	if (Type.isStringFilled(target.externalLinkHash))
	{
		data.externalLinkHash = target.externalLinkHash;
	}

	return data;
}

/** null - not a state of a session at all: the answer is treated as an empty one. */
export function mapSessionStateDtoToModel(dto: SessionStateDto | unknown): SessionStateModel | null
{
	if (!Type.isPlainObject(dto))
	{
		return null;
	}

	const state = dto as SessionStateDto;
	const baseVersion = toInteger(state.baseVersion);
	if (!Type.isStringFilled(state.sessionHash) || baseVersion === null)
	{
		return null;
	}

	return {
		sessionHash: state.sessionHash,
		baseVersion,
		status: state.status === 'expired' ? 'expired' : 'active',
		expiresAt: Type.isString(state.expiresAt) ? state.expiresAt : '',
		idleExpiresAt: Type.isString(state.idleExpiresAt) ? state.idleExpiresAt : '',
	};
}

export function mapRevisionDtoToModel(dto: unknown): SavedRevisionModel | null
{
	if (!Type.isPlainObject(dto))
	{
		return null;
	}

	const revision = dto as Record<string, unknown>;
	const id = toPositiveInteger(revision.id);
	if (id === null)
	{
		return null;
	}

	return {
		id,
		contentUrl: Type.isString(revision.contentUrl) ? revision.contentUrl : '',
		downloadUrl: Type.isString(revision.downloadUrl) ? revision.downloadUrl : '',
	};
}

/** DTO-02 `DOCUMENT_STATE` in the shape of the page state (the rules of the page state). */
export function mapDocumentStateDtoToModel(dto: unknown): DocumentState
{
	const document = Type.isPlainObject(dto) ? dto as Record<string, unknown> : {};
	const lock = Type.isPlainObject(document.lock) ? document.lock as Record<string, unknown> : {};

	return {
		versionId: toPositiveInteger(document.versionId),
		canEdit: document.canEdit === true,
		lock: {
			isLocked: lock.isLocked === true,
			lockedBy: toPositiveInteger(lock.lockedBy),
		},
		editRefusal: mapEditRefusal(document.editRefusal),
		edit: mapEditOptions(document.edit),
		pullTag: Type.isStringFilled(document.pullTag) ? document.pullTag : null,
		watch: mapWatchOptions(document.watch),
	};
}

/** The answer of `checkReadiness`: whether the viewer may enter editing now, and why not. */
export function mapReadinessDtoToModel(dto: unknown): ReadinessModel | null
{
	if (!Type.isPlainObject(dto) || !Type.isBoolean((dto as Record<string, unknown>).canEdit))
	{
		return null;
	}

	const readiness = dto as Record<string, unknown>;

	return {
		canEdit: readiness.canEdit as boolean,
		refusal: mapEditRefusal(readiness.editRefusal),
	};
}

/** The first error of the envelope of the core; anything else is a failure of the network. */
export function mapErrorResponseToModel(response: unknown): ServiceError
{
	const errors = Type.isPlainObject(response) ? (response as Record<string, unknown>).errors : null;
	const error: ErrorDto = Type.isArrayFilled(errors) && Type.isPlainObject(errors[0]) ? errors[0] : {};
	if (!Type.isStringFilled(error.code) || error.code === 'NETWORK_ERROR')
	{
		return createNetworkError();
	}

	return {
		code: error.code,
		message: Type.isString(error.message) ? error.message : '',
		customData: Type.isPlainObject(error.customData) ? error.customData as Record<string, unknown> : null,
	};
}

export function createNetworkError(): ServiceError
{
	return { code: NetworkErrorCode, message: '', customData: null };
}

function mapWatchOptions(dto: unknown): WatchOptions | null
{
	if (!Type.isPlainObject(dto))
	{
		return null;
	}

	const watch = dto as Record<string, unknown>;
	const fileId = toPositiveInteger(watch.fileId);

	return fileId === null
		? null
		: { fileId, uniqueCode: Type.isStringFilled(watch.uniqueCode) ? watch.uniqueCode : null };
}

function mapEditOptions(dto: unknown): EditOptions | null
{
	if (!Type.isPlainObject(dto))
	{
		return null;
	}

	const edit = dto as Record<string, unknown>;
	const fileId = toPositiveInteger(edit.fileId);
	const maxSize = toInteger(edit.maxSize);
	if (fileId === null || maxSize === null || maxSize < 0)
	{
		return null;
	}

	return {
		fileId,
		uniqueCode: Type.isStringFilled(edit.uniqueCode) ? edit.uniqueCode : null,
		externalLinkHash: Type.isStringFilled(edit.externalLinkHash) ? edit.externalLinkHash : null,
		maxSize,
		heartbeatSeconds: toPositiveInteger(edit.heartbeatSeconds) ?? DefaultHeartbeatSeconds,
		livenessSeconds: toPositiveInteger(edit.livenessSeconds) ?? DefaultLivenessSeconds,
		idleSeconds: toPositiveInteger(edit.idleSeconds) ?? DefaultIdleSeconds,
	};
}

function mapEditRefusal(dto: unknown): EditRefusal | null
{
	if (!Type.isPlainObject(dto) || !Type.isStringFilled((dto as Record<string, unknown>).code))
	{
		return null;
	}

	const refusal = dto as Record<string, unknown>;

	return {
		code: refusal.code as string,
		message: Type.isString(refusal.message) ? refusal.message : '',
		customData: Type.isPlainObject(refusal.customData) ? refusal.customData as Record<string, unknown> : null,
	};
}

function toInteger(value: unknown): number | null
{
	const number = Type.isStringFilled(value) ? Number(value) : value;

	return Type.isInteger(number) ? number : null;
}

function toPositiveInteger(value: unknown): number | null
{
	const number = toInteger(value);

	return number !== null && number > 0 ? number : null;
}
