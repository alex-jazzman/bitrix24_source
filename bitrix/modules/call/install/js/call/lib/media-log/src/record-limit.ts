import { Type } from 'main.core';

export const MAX_STRING_LENGTH = 2048;
const MAX_DEPTH = 4;

export function truncateString(value: string): string
{
	if (value.length <= MAX_STRING_LENGTH)
	{
		return value;
	}

	return `${value.slice(0, MAX_STRING_LENGTH)}...[truncated, ${value.length} chars]`;
}

// bounds the size of one record: labels, error messages and legacy texts come from the browser as is
export function limitStrings<T>(value: T, depth: number = 0): T
{
	if (Type.isString(value))
	{
		return truncateString(value) as T;
	}

	if (depth >= MAX_DEPTH)
	{
		return value;
	}

	if (Type.isArray(value))
	{
		return value.map((item) => limitStrings(item, depth + 1)) as T;
	}

	if (Type.isPlainObject(value))
	{
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [key, limitStrings(item, depth + 1)]),
		) as T;
	}

	return value;
}
