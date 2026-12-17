import { ajax } from 'main.core';

import { type LocationDraft } from './types';
import { type FieldErrors } from './validation';

type ActionError = { message?: string, code?: string, customData?: { field?: string } };
type SaveResponse = { data?: { id: number, editUrl: string }, errors?: ActionError[] };
const simpleFields = new Set(['code', 'sort', 'parentId', 'typeId', 'latitude', 'longitude', 'names']);

export function buildSavePayload(draft: LocationDraft): Object
{
	return {
		...(draft.id ? { id: draft.id } : {}),
		fields: { ...draft.fields, sort: String(draft.fields.sort).trim() || '100' },
		names: draft.names,
		external: draft.external.filter((row) => row.id || !row.removed).map((row) => ({ ...row })),
	};
}

export class LocationSaveError extends Error
{
	readonly fieldErrors: FieldErrors;
	readonly generalErrors: string[];

	constructor(errors: ActionError[])
	{
		super('Location save failed');
		this.fieldErrors = {};
		this.generalErrors = [];
		for (const error of errors)
		{
			const field = error.customData?.field;
			if (field && (
				simpleFields.has(field)
				|| /^names\.[\w-]+\.name$/.test(field)
				|| /^external\.[\w-]+\.(?:serviceId|xmlId)$/.test(field)
			))
			{
				this.fieldErrors[field] = error.message ?? '';
			}
			else
			{
				this.generalErrors.push(error.message ?? '');
			}
		}
	}
}

export async function saveLocation(draft: LocationDraft): Promise<{ id: number, editUrl: string }>
{
	const payload = buildSavePayload(draft);

	try
	{
		const response = await ajax.runComponentAction(
			'bitrix:crm.settings.location.details',
			'save',
			{ mode: 'class', json: payload },
		) as SaveResponse;
		if (response.errors?.length)
		{
			throw new LocationSaveError(response.errors);
		}

		if (!response.data?.id || !response.data.editUrl)
		{
			throw new LocationSaveError([]);
		}

		return response.data;
	}
	catch (error)
	{
		if (error instanceof LocationSaveError)
		{
			throw error;
		}
		const actionErrors = (error as { errors?: ActionError[] })?.errors;
		throw new LocationSaveError(Array.isArray(actionErrors) ? actionErrors : []);
	}
}
