import { ajax, Type } from 'main.core';

import { CloudAction, ErrorCode } from '../../../const/picker';
import { PickerRequestError } from '../file-picker/file-picker';
import { ContractViolationError } from '../file-picker/mappers';

const TRANSPORT_ERROR_CODE = 'transport';

export type CloudService = {
	serviceId: string,
	title: string,
};

export type CloudCatalogue = {
	sources: CloudService[],
	connectable: CloudService[],
	allServices: CloudService[],
};

// `id` is the handler's own id, kept unchanged: the import expects exactly it.
export type CloudItem = {
	id: string,
	name: string,
	isFolder: boolean,
	size: number | null,
	extension: string | null,
	fileType: string | null,
	updateTime: number | null,
	selectable: boolean,
};

export type ListCloudFolderRequest = {
	serviceId: string,
	path: string,
	folderId: string,
	allowedFileTypes: string[],
};

// An outcome of a cloud action. `authUrl` is set only for auth_required: the drive
// asks the user to sign in at that address before it lists anything.
export class CloudRequestError extends PickerRequestError
{
	constructor(code: string, readonly authUrl: string | null = null)
	{
		super(code);
		this.name = 'CloudRequestError';
	}
}

type RawObject = { [key: string]: unknown };

function toRequestError(rejection: unknown): CloudRequestError
{
	const errors = Type.isPlainObject(rejection) ? (rejection as { errors?: unknown }).errors : null;
	const first = Type.isArray(errors) && errors.length > 0 ? errors[0] : null;
	const code = Type.isPlainObject(first) ? (first as RawObject).code : null;
	if (!Type.isStringFilled(code))
	{
		return new CloudRequestError(TRANSPORT_ERROR_CODE);
	}

	if (code !== ErrorCode.AuthRequired)
	{
		return new CloudRequestError(code);
	}

	const customData = (first as RawObject).customData;
	const authUrl = Type.isPlainObject(customData) ? (customData as RawObject).authUrl : null;

	return new CloudRequestError(code, Type.isStringFilled(authUrl) ? authUrl : null);
}

function assertEngineSuccess(response: unknown): RawObject
{
	if (
		!Type.isPlainObject(response)
		|| (response as RawObject).status !== 'success'
		|| !Type.isPlainObject((response as RawObject).data)
	)
	{
		throw new CloudRequestError(TRANSPORT_ERROR_CODE);
	}

	return (response as RawObject).data as RawObject;
}

function isNullableString(value: unknown): boolean
{
	return value === null || Type.isString(value);
}

function isNullableNonNegativeInteger(value: unknown): boolean
{
	return value === null || (Type.isInteger(value) && (value as number) >= 0);
}

function violation(method: string, path: string): never
{
	// Log only the method and field path - never the payload.
	console.error('DiskPicker: contract violation', { method, path });

	throw new ContractViolationError(method, path);
}

function listOf(method: string, data: RawObject, key: string): unknown[]
{
	const list = data[key];
	if (!Type.isArray(list))
	{
		violation(method, key);
	}

	return list;
}

function mapService(raw: unknown, path: string): CloudService
{
	const method = CloudAction.GetSources;
	if (!Type.isPlainObject(raw))
	{
		violation(method, path);
	}

	const { serviceId, title } = raw as RawObject;
	if (!Type.isStringFilled(serviceId))
	{
		violation(method, `${path}.serviceId`);
	}

	if (!Type.isString(title))
	{
		violation(method, `${path}.title`);
	}

	return { serviceId, title };
}

function serviceList(data: RawObject, key: string): CloudService[]
{
	return listOf(CloudAction.GetSources, data, key)
		.map((raw, index) => mapService(raw, `${key}[${index}]`));
}

function mapItem(raw: unknown, path: string): CloudItem
{
	const method = CloudAction.ListFolder;
	if (!Type.isPlainObject(raw))
	{
		violation(method, path);
	}

	const item = raw as RawObject;
	const checks: Array<[string, boolean]> = [
		['id', Type.isStringFilled(item.id)],
		['name', Type.isStringFilled(item.name)],
		['isFolder', Type.isBoolean(item.isFolder)],
		['size', isNullableNonNegativeInteger(item.size)],
		['extension', isNullableString(item.extension)],
		['fileType', isNullableString(item.fileType)],
		['updateTime', isNullableNonNegativeInteger(item.updateTime)],
		['selectable', Type.isBoolean(item.selectable)],
	];
	const failed = checks.find(([, valid]) => !valid);
	if (failed)
	{
		violation(method, `${path}.${failed[0]}`);
	}

	return {
		id: item.id as string,
		name: item.name as string,
		isFolder: item.isFolder as boolean,
		size: item.size as number | null,
		extension: item.extension as string | null,
		fileType: item.fileType as string | null,
		updateTime: item.updateTime as number | null,
		selectable: item.selectable as boolean,
	};
}

async function callAction(action: string, payload: RawObject): Promise<RawObject>
{
	const response = await ajax.runAction(action, { data: payload }).catch((rejection: unknown) => {
		throw toRequestError(rejection);
	});

	return assertEngineSuccess(response);
}

export async function getCloudSources(query: string = ''): Promise<CloudCatalogue>
{
	const data = await callAction(CloudAction.GetSources, query === '' ? {} : { query });

	return {
		sources: serviceList(data, 'sources'),
		connectable: serviceList(data, 'connectable'),
		allServices: serviceList(data, 'allServices'),
	};
}

export async function listCloudFolder(request: ListCloudFolderRequest): Promise<CloudItem[]>
{
	const data = await callAction(CloudAction.ListFolder, {
		serviceId: request.serviceId,
		path: request.path,
		folderId: request.folderId,
		allowedFileTypes: request.allowedFileTypes,
	});

	return listOf(CloudAction.ListFolder, data, 'items')
		.map((raw, index) => mapItem(raw, `items[${index}]`));
}
