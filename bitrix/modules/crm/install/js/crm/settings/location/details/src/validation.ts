import { Loc } from 'main.core';

import { type LocationDraft } from './types';

export type FieldErrors = Record<string, string>;

export function createDraft(bootstrap: LocationDraft): LocationDraft
{
	return {
		id: bootstrap.id,
		fields: { ...bootstrap.fields, sort: String(bootstrap.fields.sort ?? '100') },
		names: Object.fromEntries(
			Object.entries(bootstrap.names).map(([language, name]) => [language, { ...name }]),
		),
		external: bootstrap.external.map((row) => ({ ...row })),
	};
}

export function validateDraft(draft: LocationDraft): FieldErrors
{
	const errors: FieldErrors = {};
	const message = (key: string): string => Loc.getMessage(`CRM_LOCATION_DETAILS_${key}`) ?? '';
	if (draft.fields.code.trim() === '')
	{
		errors.code = message('ERROR_REQUIRED');
	}

	if (String(draft.fields.typeId).trim() === '' || Number(draft.fields.typeId) <= 0)
	{
		errors.typeId = message('ERROR_REQUIRED');
	}

	const sort = String(draft.fields.sort ?? '').trim();
	if (sort !== '' && !/^(0|[1-9]\d*)$/.test(sort))
	{
		errors.sort = message('ERROR_SORT');
	}

	for (const [field, limit] of [['latitude', 90], ['longitude', 180]] as const)
	{
		const value = String(draft.fields[field] ?? '').trim();
		if (value !== '' && (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || Math.abs(Number(value)) > limit))
		{
			errors[field] = message(`ERROR_${field.toUpperCase()}`);
		}
	}

	if (!Object.values(draft.names).some((name) => name.name.trim() !== ''))
	{
		errors.names = message('ERROR_NAMES');
	}

	for (const row of draft.external)
	{
		if (row.removed)
		{
			continue;
		}

		if (String(row.serviceId).trim() === '')
		{
			errors[`external.${row.key}.serviceId`] = message('ERROR_REQUIRED');
		}

		if (row.xmlId.trim() === '')
		{
			errors[`external.${row.key}.xmlId`] = message('ERROR_REQUIRED');
		}
	}

	return errors;
}

export function errorTab(field: string): 'parameters' | 'external'
{
	return field.startsWith('external.') ? 'external' : 'parameters';
}
