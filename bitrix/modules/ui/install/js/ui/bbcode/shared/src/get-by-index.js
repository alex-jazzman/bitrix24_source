import { Type } from 'main.core';

/**
 * @template T
 * @param {Array<T>} array
 * @param {number} index
 * @returns {T | undefined}
 */
export function getByIndex(array, index)
{
	if (!Type.isArray(array))
	{
		throw new TypeError('array is not a array');
	}

	if (!Type.isInteger(index))
	{
		throw new TypeError('index is not a integer');
	}

	const preparedIndex = index < 0 ? array.length + index : index;

	return array[preparedIndex];
}
