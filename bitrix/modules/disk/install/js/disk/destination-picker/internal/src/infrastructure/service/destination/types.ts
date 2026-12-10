import { DestinationErrorCode } from '../../../const/destination';
import {
	type AppliedResult,
	type DestinationOperation,
	type DestinationVerdict,
	type NameConflictPolicyValue,
	type SelectionObject,
} from '../../../const/types';
import { type DestinationFolder } from '../../../model/folder-tree/folder-tree';
import { type DestinationStorageGroup } from '../../../model/storage/storage';

// Thrown on the first field the answer got wrong. Carries the action and the path
// only - the payload itself is never attached, so the error is safe to log.
export class DestinationContractError extends Error
{
	readonly code: string = DestinationErrorCode.ContractViolation;

	constructor(readonly method: string, readonly path: string)
	{
		super(`Destination contract violation at ${method}: ${path}`);
		this.name = 'DestinationContractError';
	}
}

// One id is the single form of the request, more are a selection: the service picks
// the parameter the server expects for either.
export type StoragesRequest = {
	objectIds: number[],
	operation: DestinationOperation,
};

export type FolderLevelRequest = StoragesRequest & {
	folderId: number,
};

export type StoragesResult = {
	groups: DestinationStorageGroup[],
	object: {
		isFolder: boolean,
	},
};

export type GroupStoragesResult = {
	groups: DestinationStorageGroup[],
	objects: SelectionObject[],
};

export type FolderLevelResult = {
	items: DestinationFolder[],
};

export type VerdictResult = {
	verdict: DestinationVerdict,
};

// API-05: a folder asked for inside `parentFolderId`. The name goes as typed -
// what counts as a legal name is the server's rule, not the field's.
export type CreateFolderRequest = StoragesRequest & {
	parentFolderId: number,
	name: string,
};

export type CreateFolderResult = {
	folder: DestinationFolder,
};

export type ApplyRequest = FolderLevelRequest & {
	conflictPolicy: NameConflictPolicyValue,
};

// API-04 answers with what the operation did, not with what was picked: after a
// "keep both" the object carries the name the server generated for it.
export type ApplyResult = AppliedResult;
