import { Type } from 'main.core';
import { type ApiError, type Preparation, type Progress, type Scope, type Selection } from '../../const/types';

const ERROR_CODES = new Set([
	'ACCESS_DENIED', 'INVALID_SESSID', 'INVALID_METHOD', 'INVALID_CONTEXT', 'INVALID_SELECTION',
	'EMPTY_SELECTION', 'CONTEXT_EXPIRED', 'BUSY', 'INVALID_STEP', 'OPERATION_FAILED',
]);
const REASON_CODES = new Set(['PROTECTED', 'NO_LONGER_VISIBLE', 'ALREADY_REMOVED', 'DELETE_DENIED', 'DELETE_FAILED']);

export class BulkDeleteError extends Error implements ApiError
{
	readonly code: string;
	readonly errors: ApiError[];

	constructor(code: string, errors: ApiError[] = [{ code }])
	{
		super(code);
		this.name = 'BulkDeleteError';
		this.code = code;
		this.errors = errors;
	}
}

export function requireRef(value: unknown): string
{
	if (!Type.isStringFilled(value) || value.trim().length === 0)
	{
		throw new BulkDeleteError('INVALID_CONTEXT');
	}

	return value;
}

function requireObject(value: unknown): Record<string, unknown>
{
	if (!Type.isPlainObject(value))
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	return value;
}

function mapRef(value: unknown): string
{
	if (!Type.isStringFilled(value) || value.trim().length === 0)
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	return value;
}

function mapCount(value: unknown): number
{
	if (!Type.isInteger(value) || !Number.isSafeInteger(value) || value < 0)
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	return value;
}

export function mapEnvelope(response: unknown): Record<string, unknown>
{
	const envelope = requireObject(response);
	if (!Type.isArray(envelope.errors))
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	if (envelope.errors.length > 0)
	{
		if (!Type.isNil(envelope.data))
		{
			throw new BulkDeleteError('INVALID_RESPONSE');
		}

		const errors = envelope.errors.map((value) => {
			const error = requireObject(value);
			const code = Type.isString(error.code) && ERROR_CODES.has(error.code) ? error.code : 'OPERATION_FAILED';

			return { code };
		});
		throw new BulkDeleteError(errors[0].code, errors);
	}

	return requireObject(envelope.data);
}

function mapScope(value: unknown): Scope
{
	const scope = requireObject(value);
	if ((scope.mode !== 'explicit' && scope.mode !== 'filter')
		|| scope.allPages !== (scope.mode === 'filter') || scope.protectedMayRemain !== true)
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	return {
		mode: scope.mode,
		count: mapCount(scope.count),
		allPages: scope.allPages,
		protectedMayRemain: true,
	};
}

export function mapSelection(data: Record<string, unknown>): Selection
{
	return { selectionRef: mapRef(data.selectionRef), scope: mapScope(data.scope) };
}

export function mapPrepared(data: Record<string, unknown>): Preparation
{
	if (data.done === false)
	{
		return {
			done: false,
			selectionRef: mapRef(data.selectionRef),
			processed: mapCount(data.processed),
			total: mapCount(data.total),
		};
	}

	if (data.done !== true)
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	return { done: true, operationRef: mapRef(data.operationRef), scope: mapScope(data.scope) };
}

export function mapProgress(data: Record<string, unknown>, operationRef: string): Progress
{
	const state = data.state;
	if (data.operationRef !== operationRef
		|| (state !== 'running' && state !== 'completed' && state !== 'failed' && state !== 'cancelled')
		|| data.done !== (data.state !== 'running') || !Type.isArray(data.reasons) || data.reasons.length > 10
		|| (!Type.isUndefined(data.uncertain) && !Type.isBoolean(data.uncertain))
		|| (data.uncertain === true && state !== 'failed'))
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	const progress: Progress = {
		operationRef,
		state,
		done: data.done as boolean,
		processed: mapCount(data.processed),
		deleted: mapCount(data.deleted),
		skipped: mapCount(data.skipped),
		failed: mapCount(data.failed),
		reasons: data.reasons.map((value) => {
			const reason = requireObject(value);
			if (!Type.isString(reason.code) || !REASON_CODES.has(reason.code))
			{
				throw new BulkDeleteError('INVALID_RESPONSE');
			}

			return { code: reason.code, count: mapCount(reason.count) };
		}),
	};
	if (progress.processed !== progress.deleted + progress.skipped + progress.failed)
	{
		throw new BulkDeleteError('INVALID_RESPONSE');
	}

	if (progress.state === 'running')
	{
		progress.nextStepRef = mapRef(data.nextStepRef);
	}

	if (!Type.isUndefined(data.uncertain))
	{
		progress.uncertain = data.uncertain as boolean;
	}

	return progress;
}
