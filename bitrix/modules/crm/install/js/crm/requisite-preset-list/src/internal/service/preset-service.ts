import { ajax, Loc, Type } from 'main.core';
import { type EditorData, type SaveValues } from '../../types';

const ACTION = 'crm.v2.RequisitePreset.Editor';

export class PresetService
{
	async get(id?: number): Promise<EditorData>
	{
		return this.#request('get', id === undefined ? {} : { id });
	}

	async create(values: SaveValues): Promise<void>
	{
		const data = {
			fields: this.#fields(values),
			source: values.source,
			...(values.source === 'sample' ? { sampleId: values.sampleId } : {}),
		};
		await this.#request('create', data);
	}

	async update(id: number, values: SaveValues): Promise<void>
	{
		await this.#request('update', { id, fields: this.#fields(values) });
	}

	async setDefault(id: number, ownerType: 'company' | 'contact'): Promise<void>
	{
		await this.#request('setDefault', { id, ownerType });
	}

	async changeCurrentCountry(change: 0 | 1): Promise<void>
	{
		await this.#request('changeCurrentCountry', { change });
	}

	#fields(values: SaveValues): { NAME: string, ACTIVE: 'Y' | 'N', SORT: string }
	{
		return {
			NAME: values.name,
			ACTIVE: values.active ? 'Y' : 'N',
			SORT: values.sort,
		};
	}

	async #request(action: string, data: Record<string, unknown>): Promise<any>
	{
		try
		{
			const response = await ajax.runAction(`${ACTION}.${action}`, { data });

			return response.data;
		}
		catch (error)
		{
			const requestError = error as { errors?: Array<{ message?: string }>, message?: string };
			const message = requestError?.errors?.[0]?.message ?? requestError?.message;
			throw new Error(
				Type.isString(message)
					? message
					: (Loc.getMessage('CRM_REQUISITE_PRESET_LIST_ACTION_ERROR') ?? ''),
			);
		}
	}
}
