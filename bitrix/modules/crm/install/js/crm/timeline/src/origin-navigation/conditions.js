import { Type } from 'main.core';

function normalizeValue(value)
{
	if (value === null || value === undefined)
	{
		return null;
	}

	if (Array.isArray(value))
	{
		const values = value.map((entry) => normalizeValue(entry)).filter((entry) => entry !== null);
		const unique = [...new Set(values.map((entry) => JSON.stringify(entry)))].sort().map((entry) => JSON.parse(entry));

		return unique.length > 0 ? unique : null;
	}

	if (Type.isPlainObject(value))
	{
		const entries = Object.keys(value).sort()
			.filter((key) => !key.endsWith('_label'))
			.map((key) => [key, normalizeValue(value[key])])
			.filter(([, entry]) => entry !== null);

		return entries.length > 0 ? Object.fromEntries(entries) : null;
	}
	const text = String(value).trim();

	return text === '' ? null : text;
}

export function normalizeConditions(raw = {})
{
	const fields = { ...raw.native?.fields };
	Object.keys(fields).filter((key) => key.endsWith('_datesel')).forEach((key) => {
		const selection = String(fields[key] ?? '').trim();
		if (selection === '' || selection === 'NONE')
		{
			const prefix = key.slice(0, -'datesel'.length);
			Object.keys(fields).filter((field) => field.startsWith(prefix)).forEach((field) => delete fields[field]);
		}
	});
	const native = normalizeValue({ fields, find: raw.native?.find });
	const typeKeys = normalizeValue(raw.crm?.typeKeys);
	const crm = { typeKeys: typeKeys ?? [], typeMode: raw.crm?.typeMode === 'except' ? 'except' : 'only' };

	return Object.fromEntries([['native', native], ['crm', crm]].filter(([, value]) => value !== null));
}

export function toConditionsKey(raw)
{
	return JSON.stringify(normalizeConditions(raw));
}

export function isConditionsActive(raw)
{
	const conditions = normalizeConditions(raw);

	return Boolean(conditions.native || conditions.crm.typeKeys.length > 0);
}
