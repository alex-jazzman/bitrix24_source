import { Type } from 'main.core';
export type VisibilityState = 'visible' | 'hidden' | 'unknown';
type JsonObject = Record<string, unknown>;
type Input = JsonObject & { Kind: 'enum' | 'id' | 'string' };

function isObject(value: unknown): value is JsonObject
{
	return value !== null && Type.isObject(value) && !Array.isArray(value);
}

function hasFields(value: JsonObject, required: string[], optional: string[] = []): boolean
{
	return required.every((key) => Object.hasOwn(value, key))
		&& Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}

function isKey(value: unknown): value is string
{
	return Type.isString(value) && value !== '' && !/[./]/.test(value)
		&& !['__proto__', 'constructor', 'prototype'].includes(value);
}

function isExpression(value: string): boolean
{
	return value.startsWith('{=') || value.startsWith('{{');
}

function normalize(value: unknown, input: Input): string | null
{
	if (Type.isString(value) && isExpression(value))
	{
		return null;
	}

	if (input.Kind === 'enum')
	{
		return Type.isString(value) && (input.Allowed as string[]).includes(value) ? value : null;
	}

	if (input.Kind === 'string')
	{
		return Type.isString(value) ? value : null;
	}

	return normalizeIdentifier(value);
}

function normalizeIdentifier(value: unknown): string | null
{
	if (value === null || value === '')
	{
		return '';
	}

	if (Type.isNumber(value))
	{
		if (!Number.isSafeInteger(value) || value < 0)
		{
			return null;
		}

		return String(value).replace(/^0+/, '');
	}

	return Type.isString(value) && /^\d+$/.test(value) ? value.replace(/^0+/, '') : null;
}

function validInput(value: unknown): value is Input
{
	if (!isObject(value) || !hasFields(value, ['Kind', 'FieldName'], ['Default', 'Allowed'])
		|| !['enum', 'id', 'string'].includes(value.Kind as string)
		|| !Type.isString(value.FieldName) || value.FieldName === '')
	{
		return false;
	}

	if (value.Kind === 'enum')
	{
		if (!Array.isArray(value.Allowed) || value.Allowed.length === 0
			|| value.Allowed.some((item) => !Type.isString(item) || isExpression(item))
			|| new Set(value.Allowed).size !== value.Allowed.length)
		{
			return false;
		}
	}
	else if (Object.hasOwn(value, 'Allowed'))
	{
		return false;
	}

	return !Object.hasOwn(value, 'Default') || normalize(value.Default, value as Input) !== null;
}

function condition(
	when: unknown,
	inputs: Record<string, Input>,
	values: Record<string, string>,
	depth: number,
	consumeNode: () => boolean,
): boolean | null
{
	if (!isObject(when) || depth > 8 || !consumeNode())
	{
		return null;
	}

	const group = ['all', 'any'].find((key) => Object.hasOwn(when, key));
	if (group)
	{
		const children = when[group];
		if (!hasFields(when, [group]) || !Array.isArray(children) || children.length === 0)
		{
			return null;
		}
		const results = children.map((child) => condition(child, inputs, values, depth + 1, consumeNode));
		if (results.includes(null))
		{
			return null;
		}

		return group === 'all' ? results.every(Boolean) : results.some(Boolean);
	}

	return leafCondition(when, inputs, values);
}

function leafCondition(when: JsonObject, inputs: Record<string, Input>, values: Record<string, string>): boolean | null
{
	if (!isKey(when.Property) || !Object.hasOwn(inputs, when.Property))
	{
		return null;
	}
	const input = inputs[when.Property];
	if (when.Op === 'selected')
	{
		return hasFields(when, ['Property', 'Op']) && input.Kind !== 'enum' ? values[when.Property] !== '' : null;
	}

	if (when.Op === 'eq' && hasFields(when, ['Property', 'Op', 'Value']))
	{
		const expected = normalize(when.Value, input);

		return expected === null ? null : values[when.Property] === expected;
	}

	if (when.Op !== 'in' || !hasFields(when, ['Property', 'Op', 'Values'])
		|| !Array.isArray(when.Values) || when.Values.length === 0)
	{
		return null;
	}
	const expected = new Set(when.Values.map((value) => normalize(value, input)));

	return expected.has(null) ? null : expected.has(values[when.Property]);
}

function validVisibility(visibility: unknown): visibility is JsonObject & { Inputs: JsonObject }
{
	if (!isObject(visibility) || !hasFields(visibility, ['Version', 'Inputs', 'When', 'History'], ['ValueKeys'])
		|| visibility.Version !== 1 || !Type.isBoolean(visibility.History) || !isObject(visibility.Inputs)
		|| Object.keys(visibility.Inputs).length === 0 || Object.keys(visibility.Inputs).length > 32)
	{
		return false;
	}

	if (Object.hasOwn(visibility, 'ValueKeys'))
	{
		const keys = visibility.ValueKeys;
		if (!Array.isArray(keys) || keys.length === 0 || keys.length > 32
			|| !keys.every((key) => isKey(key)) || new Set(keys).size !== keys.length)
		{
			return false;
		}
	}

	return true;
}

function normalizeInputs(declared: JsonObject, values: Record<string, unknown>): {
	inputs: Record<string, Input>, normalized: Record<string, string>,
} | null
{
	const inputs: Record<string, Input> = {};
	const normalized: Record<string, string> = {};
	for (const [key, input] of Object.entries(declared))
	{
		if (!isKey(key) || !validInput(input))
		{
			return null;
		}
		const value = Object.hasOwn(values, key) && values[key] !== null ? values[key] : input.Default;
		if (value === undefined || (value === null && !Object.hasOwn(input, 'Default')))
		{
			return null;
		}
		const result = normalize(value, input);
		if (result === null)
		{
			return null;
		}
		inputs[key] = input;
		normalized[key] = result;
	}

	return { inputs, normalized };
}

export function evaluateVisibility(visibility: unknown, values: Record<string, unknown>): VisibilityState
{
	if (!validVisibility(visibility))
	{
		return 'unknown';
	}
	const snapshot = normalizeInputs(visibility.Inputs, values);
	if (snapshot === null)
	{
		return 'unknown';
	}
	let nodes = 0;
	const result = condition(visibility.When, snapshot.inputs, snapshot.normalized, 1, () => ++nodes <= 64);

	return result === null ? 'unknown' : (result ? 'visible' : 'hidden');
}
