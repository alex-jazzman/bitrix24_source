import { Type } from 'main.core';

export function stringOf(value: unknown): string
{
	return Type.isNil(value) ? '' : String(value);
}

export function objectOf(value: unknown): Record<string, unknown>
{
	return Type.isPlainObject(value) ? value as Record<string, unknown> : {};
}

export function listOf(value: unknown): unknown[]
{
	return Type.isArray(value) ? value : [];
}

// The addresses of a value {requisiteId, addresses: [{type, value}]} in the shape of the address control: {type: value}
export function addressListOf(value: unknown): Record<string, string>
{
	const list: Record<string, string> = {};
	listOf(objectOf(value).addresses).forEach((item) => {
		const address = objectOf(item);
		list[stringOf(address.type)] = stringOf(address.value);
	});

	return list;
}
