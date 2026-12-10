import { Type } from 'main.core';

/**
 * A copy of plain objects and arrays, the rest by reference: a consumer can mutate its reactive options in place,
 * so the values a render used have to be kept apart from the object it was given.
 * Options may refer back to themselves, so every object is copied once.
 */
export const snapshot = <T>(value: T, copies: WeakMap<object, unknown> = new WeakMap()): T => {
	if (!Array.isArray(value) && !Type.isPlainObject(value))
	{
		return value;
	}

	if (copies.has(value))
	{
		return copies.get(value) as T;
	}

	if (Array.isArray(value))
	{
		const copy: unknown[] = [];
		copies.set(value, copy);
		value.forEach((item: unknown) => copy.push(snapshot(item, copies)));

		return copy as T;
	}

	const copy: Record<string, unknown> = {};
	copies.set(value, copy);
	Object.entries(value).forEach(([key, item]) => {
		copy[key] = snapshot(item, copies);
	});

	return copy as T;
};

type ComparedPairs = WeakMap<object, WeakSet<object>>;

/** A pair met again down the same objects is taken as equal: the rest of the walk decides. */
const isComparing = (value: object, other: object, compared: ComparedPairs): boolean => {
	const others = compared.get(value) ?? new WeakSet();
	if (others.has(other))
	{
		return true;
	}

	others.add(other);
	compared.set(value, others);

	return false;
};

export const isEqualSnapshot = (value: unknown, other: unknown, compared: ComparedPairs = new WeakMap()): boolean => {
	if (Object.is(value, other))
	{
		return true;
	}

	if (Array.isArray(value) && Array.isArray(other))
	{
		return isComparing(value, other, compared) || (
			value.length === other.length
			&& value.every((item: unknown, index: number) => isEqualSnapshot(item, other[index], compared))
		);
	}

	if (Type.isPlainObject(value) && Type.isPlainObject(other))
	{
		const keys = Object.keys(value);
		const isEqualEntry = (key: string): boolean => {
			return Object.prototype.hasOwnProperty.call(other, key)
				&& isEqualSnapshot(value[key], other[key], compared);
		};

		return isComparing(value, other, compared) || (
			keys.length === Object.keys(other).length && keys.every((key: string) => isEqualEntry(key))
		);
	}

	return false;
};
