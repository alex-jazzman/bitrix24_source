import { Type } from 'main.core';

/**
 * How a structured property of the node travels through the form: a JSON string with the PascalCase keys
 * of DTO-01 there and back. Broken JSON degrades to "not set", the way the activity reads it, so the
 * dialog opens with an empty setting instead of failing to open.
 *
 * The readers live apart from the properties themselves: every structured property of the node - the
 * buttons, the response fields, the deadline, the overdue action, the rules of the chain - is decoded the
 * one way, and a property whose editor keeps its own module reaches them without reaching the others.
 */
export function decodeStructure(value: unknown): unknown
{
	if (!Type.isString(value))
	{
		return value;
	}

	if (value === '')
	{
		return null;
	}

	try
	{
		return JSON.parse(value);
	}
	catch
	{
		return null;
	}
}

/** The items of a list property; anything that is not an object of its own is left out. */
export function toItemList(value: unknown): Record<string, unknown>[]
{
	const items = decodeStructure(value);

	if (!Type.isArray(items))
	{
		return [];
	}

	return items.filter((item): item is Record<string, unknown> => Type.isPlainObject(item));
}

/** A property that is one structure; a value of any other shape is read as "not set". */
export function toStructure(value: unknown): Record<string, unknown> | null
{
	const structure = decodeStructure(value);

	return Type.isPlainObject(structure) ? structure : null;
}

export function toStringValue(value: unknown): string
{
	return Type.isStringFilled(value) || Type.isNumber(value) ? String(value) : '';
}

export function toNumberValue(value: unknown, fallback: number): number
{
	const parsed = Number.parseInt(String(value), 10);

	return Number.isNaN(parsed) ? fallback : parsed;
}
