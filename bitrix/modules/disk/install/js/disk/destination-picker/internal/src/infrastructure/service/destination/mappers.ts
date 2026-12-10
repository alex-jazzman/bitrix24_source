import { Type } from 'main.core';

import { RestrictionCode, StorageSection, StorageType, VerdictReason } from '../../../const/destination';
import {
	type AppliedDestination,
	type AppliedObject,
	type DestinationVerdict,
	type GroupApplyResult,
	type RestrictionCodeValue,
	type SelectionFailure,
	type SelectionModeValue,
	type SelectionObject,
	type StorageSectionValue,
	type StorageTypeValue,
	type VerdictReasonValue,
} from '../../../const/types';
import { type DestinationFolder } from '../../../model/folder-tree/folder-tree';
import { type DestinationStorage, type DestinationStorageGroup } from '../../../model/storage/storage';

import {
	type ApplyResult,
	type CreateFolderResult,
	DestinationContractError,
	type FolderLevelResult,
	type GroupStoragesResult,
	type StoragesResult,
	type VerdictResult,
} from './types';

export { DestinationContractError } from './types';

const GROUP_KEYS = Object.freeze(['type', 'title', 'storages']);
const STORAGE_KEYS = Object.freeze(['id', 'rootFolderId', 'name', 'type', 'avatar', 'restriction']);
const AVATAR_KEYS = Object.freeze(['type', 'url']);
const RESTRICTION_KEYS = Object.freeze(['code', 'helperId']);
const FOLDER_KEYS = Object.freeze(['id', 'name', 'hasSubFolders', 'isLink', 'verdict']);
const VERDICT_KEYS = Object.freeze(['allowed', 'reason', 'nameConflict']);
const GROUP_VERDICT_KEYS = Object.freeze([...VERDICT_KEYS, 'blockingObjectId']);
const APPLY_KEYS = Object.freeze(['object', 'destination', 'skippedFilesCount']);
const GROUP_APPLY_KEYS = Object.freeze(['objects', 'destination', 'total', 'failures', 'skippedFilesCount']);
const FAILURE_KEYS = Object.freeze(['objectId', 'name', 'code', 'message']);
const APPLIED_OBJECT_KEYS = Object.freeze(['id', 'name', 'isFolder']);
const SOURCE_OBJECT_KEYS = Object.freeze(['isFolder']);
const APPLIED_DESTINATION_KEYS = Object.freeze(['id', 'name']);

const SECTIONS: readonly string[] = Object.freeze(Object.values(StorageSection));
const STORAGE_TYPES: readonly string[] = Object.freeze(Object.values(StorageType));
const RESTRICTION_CODES: readonly string[] = Object.freeze(Object.values(RestrictionCode));
const VERDICT_REASONS: readonly string[] = Object.freeze(Object.values(VerdictReason));

type RawObject = { [key: string]: unknown };

// Checks the answer field by field and refuses the whole response on the first
// deviation: a half-understood level is worse than none.
class Schema
{
	constructor(private readonly method: string)
	{}

	fail(path: string): never
	{
		throw new DestinationContractError(this.method, path);
	}

	object(value: unknown, path: string, allowedKeys: readonly string[]): RawObject
	{
		if (!Type.isPlainObject(value))
		{
			this.fail(path);
		}

		const raw = value as RawObject;
		Object.keys(raw).forEach((key: string) => {
			if (!allowedKeys.includes(key))
			{
				this.fail(`${path}.${key}`);
			}
		});
		allowedKeys.forEach((key: string) => {
			if (!Object.prototype.hasOwnProperty.call(raw, key))
			{
				this.fail(`${path}.${key}`);
			}
		});

		return raw;
	}

	array(value: unknown, path: string): unknown[]
	{
		if (!Type.isArray(value))
		{
			this.fail(path);
		}

		return value as unknown[];
	}

	id(value: unknown, path: string): number
	{
		if (!Type.isNumber(value) || !Number.isInteger(value) || (value as number) <= 0)
		{
			this.fail(path);
		}

		return value as number;
	}

	name(value: unknown, path: string): string
	{
		if (!Type.isStringFilled(value) || (value as string).trim() === '')
		{
			this.fail(path);
		}

		return value as string;
	}

	bool(value: unknown, path: string): boolean
	{
		if (!Type.isBoolean(value))
		{
			this.fail(path);
		}

		return value as boolean;
	}

	oneOf<T extends string>(value: unknown, path: string, allowed: readonly string[]): T
	{
		if (!Type.isStringFilled(value) || !allowed.includes(value as string))
		{
			this.fail(path);
		}

		return value as T;
	}
}

// A selection names the object its refusal belongs to, the single form never does:
// the key is required in one mode and refused in the other, so an answer of the wrong
// form does not slip through.
function mapVerdict(schema: Schema, value: unknown, path: string, mode: SelectionModeValue): DestinationVerdict
{
	const raw = schema.object(value, path, mode === 'group' ? GROUP_VERDICT_KEYS : VERDICT_KEYS);
	const allowed = schema.bool(raw.allowed, `${path}.allowed`);
	const reason: VerdictReasonValue | null = raw.reason === null
		? null
		: schema.oneOf<VerdictReasonValue>(raw.reason, `${path}.reason`, VERDICT_REASONS);

	// The two halves of DTO-03 must agree: a refusal names its reason, a permission
	// carries none.
	if (allowed === (reason !== null))
	{
		schema.fail(`${path}.reason`);
	}

	const blockingObjectId = mode === 'group' && raw.blockingObjectId !== null
		? schema.id(raw.blockingObjectId, `${path}.blockingObjectId`)
		: null;
	// Only a refusal is caused by an object.
	if (allowed && blockingObjectId !== null)
	{
		schema.fail(`${path}.blockingObjectId`);
	}

	return {
		allowed,
		reason,
		nameConflict: schema.bool(raw.nameConflict, `${path}.nameConflict`),
		blockingObjectId,
	};
}

function mapFolder(schema: Schema, value: unknown, path: string, mode: SelectionModeValue): DestinationFolder
{
	const raw = schema.object(value, path, FOLDER_KEYS);

	return {
		id: schema.id(raw.id, `${path}.id`),
		name: schema.name(raw.name, `${path}.name`),
		hasSubFolders: schema.bool(raw.hasSubFolders, `${path}.hasSubFolders`),
		isLink: schema.bool(raw.isLink, `${path}.isLink`),
		verdict: mapVerdict(schema, raw.verdict, `${path}.verdict`, mode),
	};
}

function mapStorage(schema: Schema, value: unknown, path: string): DestinationStorage
{
	const raw = schema.object(value, path, STORAGE_KEYS);
	const avatar = raw.avatar === null
		? null
		: schema.object(raw.avatar, `${path}.avatar`, AVATAR_KEYS);
	const restriction = raw.restriction === null
		? null
		: schema.object(raw.restriction, `${path}.restriction`, RESTRICTION_KEYS);

	return {
		id: schema.id(raw.id, `${path}.id`),
		rootFolderId: schema.id(raw.rootFolderId, `${path}.rootFolderId`),
		name: schema.name(raw.name, `${path}.name`),
		type: schema.oneOf<StorageTypeValue>(raw.type, `${path}.type`, STORAGE_TYPES),
		avatar: avatar === null ? null : {
			type: schema.name(avatar.type, `${path}.avatar.type`),
			url: schema.name(avatar.url, `${path}.avatar.url`),
		},
		// `helperId` is never assembled on the client: the map of features and sliders
		// lives on the server, and it may hold no slider for this feature. A lock without
		// a helper is an answer, not a violation; an empty one still is a violation.
		restriction: restriction === null ? null : {
			code: schema.oneOf<RestrictionCodeValue>(
				restriction.code,
				`${path}.restriction.code`,
				RESTRICTION_CODES,
			),
			helperId: restriction.helperId === null
				? null
				: schema.name(restriction.helperId, `${path}.restriction.helperId`),
		},
	};
}

function mapStorageGroups(schema: Schema, value: unknown): DestinationStorageGroup[]
{
	const seenSections: string[] = [];
	const seenStorages = new Set<number>();

	return schema.array(value, 'data.groups').map((groupValue: unknown, index: number) => {
		const path = `data.groups[${index}]`;
		const group = schema.object(groupValue, path, GROUP_KEYS);
		const type = schema.oneOf<StorageSectionValue>(group.type, `${path}.type`, SECTIONS);
		if (seenSections.includes(type))
		{
			schema.fail(`${path}.type`);
		}
		seenSections.push(type);

		const storages = schema.array(group.storages, `${path}.storages`)
			.map((storageValue: unknown, storageIndex: number) => {
				const storage = mapStorage(schema, storageValue, `${path}.storages[${storageIndex}]`);
				if (seenStorages.has(storage.id))
				{
					schema.fail(`${path}.storages[${storageIndex}].id`);
				}
				seenStorages.add(storage.id);

				return storage;
			})
		;

		return {
			type,
			title: schema.name(group.title, `${path}.title`),
			storages,
		};
	});
}

// Objects of a selection, each named once: the popup speaks about them by these ids.
function mapObjects(schema: Schema, value: unknown, path: string): AppliedObject[]
{
	const seen = new Set<number>();

	const objects = schema.array(value, path).map((objectValue: unknown, index: number) => {
		const object = mapObject(schema, objectValue, `${path}[${index}]`);
		if (seen.has(object.id))
		{
			schema.fail(`${path}[${index}].id`);
		}
		seen.add(object.id);

		return object;
	});

	if (objects.length === 0)
	{
		schema.fail(path);
	}

	return objects;
}

function mapObject(schema: Schema, value: unknown, path: string): AppliedObject
{
	const raw = schema.object(value, path, APPLIED_OBJECT_KEYS);

	return {
		id: schema.id(raw.id, `${path}.id`),
		name: schema.name(raw.name, `${path}.name`),
		isFolder: schema.bool(raw.isFolder, `${path}.isFolder`),
	};
}

function mapDestination(schema: Schema, value: unknown, path: string): AppliedDestination
{
	const raw = schema.object(value, path, APPLIED_DESTINATION_KEYS);

	return {
		id: schema.id(raw.id, `${path}.id`),
		name: schema.name(raw.name, `${path}.name`),
	};
}

export function mapStorages(data: unknown): StoragesResult
{
	const schema = new Schema('getStorages');
	const raw = schema.object(data, 'data', ['groups', 'object']);
	const groups = mapStorageGroups(schema, raw.groups);
	const object = schema.object(raw.object, 'data.object', SOURCE_OBJECT_KEYS);

	return {
		groups,
		object: {
			isFolder: schema.bool(object.isFolder, 'data.object.isFolder'),
		},
	};
}

export function mapGroupStorages(data: unknown): GroupStoragesResult
{
	const schema = new Schema('getStorages');
	const raw = schema.object(data, 'data', ['groups', 'objects']);
	const groups = mapStorageGroups(schema, raw.groups);
	const objects: SelectionObject[] = mapObjects(schema, raw.objects, 'data.objects');

	return { groups, objects };
}

export function mapFolderLevel(data: unknown, mode: SelectionModeValue = 'single'): FolderLevelResult
{
	const schema = new Schema('listFolders');
	const raw = schema.object(data, 'data', ['items']);
	const seen = new Set<number>();

	const items = schema.array(raw.items, 'data.items').map((value: unknown, index: number) => {
		const folder = mapFolder(schema, value, `data.items[${index}]`, mode);
		if (seen.has(folder.id))
		{
			schema.fail(`data.items[${index}].id`);
		}
		seen.add(folder.id);

		return folder;
	});

	return { items };
}

// The created folder is a level item like any other: it goes straight into the
// cached level and becomes the destination, so it is checked as strictly as one
// that arrived with a level.
export function mapCreateFolder(data: unknown, mode: SelectionModeValue = 'single'): CreateFolderResult
{
	const schema = new Schema('createFolder');
	const raw = schema.object(data, 'data', ['folder']);

	return { folder: mapFolder(schema, raw.folder, 'data.folder', mode) };
}

export function mapCheck(data: unknown, mode: SelectionModeValue = 'single'): VerdictResult
{
	const schema = new Schema('check');
	const raw = schema.object(data, 'data', ['verdict']);

	return { verdict: mapVerdict(schema, raw.verdict, 'data.verdict', mode) };
}

// The outcome goes on to the host through the facade, so it is checked as strictly
// as the rest: a half-understood outcome would tell the list to redraw a row that
// may not have moved at all.
export function mapApply(data: unknown): ApplyResult
{
	const schema = new Schema('apply');
	const raw = schema.object(data, 'data', APPLY_KEYS);

	return {
		object: mapObject(schema, raw.object, 'data.object'),
		destination: mapDestination(schema, raw.destination, 'data.destination'),
		skippedFilesCount: mapSkippedFilesCount(schema, raw.skippedFilesCount),
	};
}

function mapSkippedFilesCount(schema: Schema, value: unknown): number
{
	if (!Type.isNumber(value))
	{
		schema.fail('data.skippedFilesCount');
	}

	return value as number;
}

function mapFailure(schema: Schema, value: unknown, path: string): SelectionFailure
{
	const raw = schema.object(value, path, FAILURE_KEYS);
	if (!Type.isString(raw.message))
	{
		schema.fail(`${path}.message`);
	}

	return {
		objectId: schema.id(raw.objectId, `${path}.objectId`),
		name: schema.name(raw.name, `${path}.name`),
		code: schema.name(raw.code, `${path}.code`),
		message: raw.message as string,
	};
}

// A partial outcome is still a success: the objects done and the ones refused together
// make up the selection, and `total` has to say so, or the host would count wrong.
export function mapGroupApply(data: unknown): GroupApplyResult
{
	const schema = new Schema('apply');
	const raw = schema.object(data, 'data', GROUP_APPLY_KEYS);
	const objects = mapObjects(schema, raw.objects, 'data.objects');
	const failures = schema.array(raw.failures, 'data.failures')
		.map((value: unknown, index: number) => mapFailure(schema, value, `data.failures[${index}]`))
	;
	if (!Type.isNumber(raw.total) || raw.total !== objects.length + failures.length)
	{
		schema.fail('data.total');
	}

	return {
		objects,
		destination: mapDestination(schema, raw.destination, 'data.destination'),
		total: raw.total as number,
		failures,
		skippedFilesCount: mapSkippedFilesCount(schema, raw.skippedFilesCount),
	};
}
