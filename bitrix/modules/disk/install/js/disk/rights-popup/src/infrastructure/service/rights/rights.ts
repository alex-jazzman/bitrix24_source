import { ajax, Loc, Type } from 'main.core';

import {
	type ObjectRightsDto,
	type RightsRawError,
	type RightsRawResponse,
	type RightsResult,
	type SaveObjectDto,
	type SaveStorageDto,
	type StorageRightsDto,
} from './types';

const ajaxUrl = '/bitrix/components/bitrix/disk.folder.list/ajax.php';

function getLastErrorMessage(errors: RightsRawError[] | undefined): string
{
	const message = Type.isArrayFilled(errors) ? errors[errors.length - 1]?.message : '';

	return Type.isStringFilled(message) ? message : '';
}

function toResult<Data>(response: unknown): RightsResult<Data>
{
	if (!Type.isPlainObject(response))
	{
		return { status: 'error', errorMessage: '' };
	}

	const raw = response as RightsRawResponse;

	if (raw.status === 'success')
	{
		return { status: 'success', data: response as Data };
	}

	if (raw.status === 'denied')
	{
		return { status: 'denied', errorMessage: Type.isStringFilled(raw.message) ? raw.message : '' };
	}

	return { status: 'error', errorMessage: getLastErrorMessage(raw.errors) };
}

/**
 * The only place talking to the `disk.folder.list` rights actions.
 */
class RightsService
{
	loadStorage(storageId: number): Promise<RightsResult<StorageRightsDto>>
	{
		return this.#request('showRightsOnStorageDetail', { storageId });
	}

	loadObject(objectId: number, storageId: number): Promise<RightsResult<ObjectRightsDto>>
	{
		return this.#request('showRightsOnObjectDetail', { objectId, storageId });
	}

	// a successful save carries no data the popup reads, so only the status of the result matters
	saveStorage(data: SaveStorageDto): Promise<RightsResult<unknown>>
	{
		return this.#request('saveRightsOnStorage', data);
	}

	saveObject(data: SaveObjectDto): Promise<RightsResult<unknown>>
	{
		return this.#request('saveRightsOnObject', data);
	}

	async #request<Data>(action: string, data: Record<string, unknown>): Promise<RightsResult<Data>>
	{
		try
		{
			const response: unknown = await ajax.promise({
				url: `${ajaxUrl}?action=${action}`,
				method: 'POST',
				dataType: 'json',
				data: {
					...data,
					sessid: Loc.getMessage('bitrix_sessid'),
					SITE_ID: Loc.getMessage('SITE_ID'),
				},
			});

			return toResult<Data>(response);
		}
		catch
		{
			return { status: 'error', errorMessage: '' };
		}
	}
}

export const rightsService = new RightsService();
