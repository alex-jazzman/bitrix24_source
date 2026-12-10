import { ajax, Type } from 'main.core';

import { DestinationAction, DestinationErrorCode } from '../../../const/destination';
import {
	type GroupApplyResult,
	type SelectionModeValue,
} from '../../../const/types';

import {
	DestinationContractError,
	mapApply,
	mapCheck,
	mapCreateFolder,
	mapFolderLevel,
	mapGroupApply,
	mapGroupStorages,
	mapStorages,
} from './mappers';
import {
	type ApplyRequest,
	type ApplyResult,
	type CreateFolderRequest,
	type CreateFolderResult,
	type FolderLevelRequest,
	type FolderLevelResult,
	type GroupStoragesResult,
	type StoragesRequest,
	type StoragesResult,
	type VerdictResult,
} from './types';

// A refusal that reached the client as a code: either the server's own reason or
// the transport failure normalized here. The wording is chosen by the interface,
// never by this layer. A refusal of a selection names the object it belongs to.
export class DestinationRequestError extends Error
{
	constructor(
		readonly code: string,
		readonly objectId: number | null = null,
	)
	{
		super(`Destination request failed: ${code}`);
		this.name = 'DestinationRequestError';
	}
}

/**
 * The selection part of a request. One object goes as `objectId`, exactly as before
 * selections existed; more go as `objectIds`. The server accepts one form or the
 * other, never both.
 */
export function selectionPayload(objectIds: number[]): { objectId: number } | { objectIds: number[] }
{
	return objectIds.length === 1
		? { objectId: objectIds[0] }
		: { objectIds: [...objectIds] };
}

function selectionMode(objectIds: number[]): SelectionModeValue
{
	return objectIds.length === 1 ? 'single' : 'group';
}

// Reduces anything thrown by the adapter to a stable code the interface can
// branch on. An unrecognized failure reads as a transport one.
export function destinationErrorCode(error: unknown): string
{
	if (error instanceof DestinationRequestError || error instanceof DestinationContractError)
	{
		return error.code;
	}

	return DestinationErrorCode.Transport;
}

function assertEngineSuccess(response: unknown): unknown
{
	if (
		!Type.isPlainObject(response)
		|| (response as { status?: unknown }).status !== 'success'
		|| !Type.isPlainObject((response as { data?: unknown }).data)
	)
	{
		throw new DestinationRequestError(DestinationErrorCode.Transport);
	}

	return (response as { data: unknown }).data;
}

function isPositiveInteger(value: unknown): boolean
{
	return Type.isNumber(value) && Number.isInteger(value) && (value as number) > 0;
}

function toRequestError(rejection: unknown): DestinationRequestError
{
	const errors = Type.isPlainObject(rejection) ? (rejection as { errors?: unknown }).errors : null;
	if (Type.isArrayFilled(errors))
	{
		const error = (errors as unknown[])[0] as { code?: unknown, customData?: unknown };
		if (Type.isStringFilled(error?.code))
		{
			// The object only adds to the code: a malformed one is dropped, the code still
			// reaches the interface.
			const customData = Type.isPlainObject(error.customData)
				? error.customData as { objectId?: unknown }
				: {};

			return new DestinationRequestError(
				error.code as string,
				isPositiveInteger(customData.objectId) ? customData.objectId as number : null,
			);
		}
	}

	return new DestinationRequestError(DestinationErrorCode.Transport);
}

async function callAction<T>(
	action: string,
	payload: { [key: string]: unknown },
	map: (data: unknown) => T,
): Promise<T>
{
	// The transport failure is normalized first, so a contract violation raised by
	// the mapper afterwards never reads as a transport one.
	const response = await ajax.runAction(action, { data: payload }).catch((rejection: unknown) => {
		throw toRequestError(rejection);
	});

	const data = assertEngineSuccess(response);
	try
	{
		return map(data);
	}
	catch (error)
	{
		if (error instanceof DestinationContractError)
		{
			// Log the action and the field path only, never the answer itself.
			console.error('DestinationPicker: contract violation', { method: error.method, path: error.path });
		}

		throw error;
	}
}

export function getStorages(request: StoragesRequest): Promise<StoragesResult>
{
	return callAction(
		DestinationAction.GetStorages,
		{ ...selectionPayload(request.objectIds), operation: request.operation },
		mapStorages,
	);
}

// The answer for a selection names its objects instead of describing a single one.
export function getSelectionStorages(request: StoragesRequest): Promise<GroupStoragesResult>
{
	return callAction(
		DestinationAction.GetStorages,
		{ ...selectionPayload(request.objectIds), operation: request.operation },
		mapGroupStorages,
	);
}

export function listFolders(request: FolderLevelRequest): Promise<FolderLevelResult>
{
	return callAction(
		DestinationAction.ListFolders,
		{ ...selectionPayload(request.objectIds), folderId: request.folderId, operation: request.operation },
		(data: unknown) => mapFolderLevel(data, selectionMode(request.objectIds)),
	);
}

// The precheck is asked on every pick and its answer is never cached: rights and
// free space may have changed while the person was choosing (ADR, risk 2).
export function checkDestination(request: FolderLevelRequest): Promise<VerdictResult>
{
	return callAction(
		DestinationAction.Check,
		{ ...selectionPayload(request.objectIds), folderId: request.folderId, operation: request.operation },
		(data: unknown) => mapCheck(data, selectionMode(request.objectIds)),
	);
}

/**
 * Creates a folder inside the chosen one (API-05).
 *
 * The name is not judged here: `name_empty`, `invalid_characters` and `name_taken`
 * are three distinct refusals of the server, and the field shows the one that came
 * back. Free space is not among the outcomes - a new folder weighs nothing
 * (SDD-backend [P4.T2]).
 */
export function createFolder(request: CreateFolderRequest): Promise<CreateFolderResult>
{
	return callAction(
		DestinationAction.CreateFolder,
		{
			...selectionPayload(request.objectIds),
			parentFolderId: request.parentFolderId,
			name: request.name,
			operation: request.operation,
		},
		(data: unknown) => mapCreateFolder(data, selectionMode(request.objectIds)),
	);
}

/**
 * Runs the operation on the chosen pair.
 *
 * The verdict of the precheck is not carried along and would not be trusted anyway:
 * the server resolves rights, tariff, free space and the name again. A refusal comes
 * back as the reason of that resolution, a taken name as `name_conflict` - and only
 * under the `report` policy, which is why the policy is an explicit argument rather
 * than a default of this layer.
 */
export function applyDestination(request: ApplyRequest): Promise<ApplyResult>
{
	return callAction(
		DestinationAction.Apply,
		{
			...selectionPayload(request.objectIds),
			folderId: request.folderId,
			operation: request.operation,
			conflictPolicy: request.conflictPolicy,
		},
		mapApply,
	);
}

/**
 * Runs the operation on a selection.
 *
 * The policy covers the whole selection: one answer to a taken name settles it for
 * every object. An object the server refuses is skipped and the rest go on: the answer
 * is a success that lists the refused ones under `failures`. Only a selection none of
 * which was done comes back as a refusal, naming the object of its first reason
 * (`objectId` of the error, null for a taken name or a refusal of the folder).
 */
export function applySelection(request: ApplyRequest): Promise<GroupApplyResult>
{
	return callAction(
		DestinationAction.Apply,
		{
			...selectionPayload(request.objectIds),
			folderId: request.folderId,
			operation: request.operation,
			conflictPolicy: request.conflictPolicy,
		},
		mapGroupApply,
	);
}
