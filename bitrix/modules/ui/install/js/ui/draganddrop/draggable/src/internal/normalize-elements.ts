import { Type } from 'main.core';

export function isElementsSource(value: unknown): boolean
{
	return Type.isDomNode(value) || Type.isArray(value) || (Type.isObjectLike(value) && Type.isArrayLike(value));
}

/**
 * Converts an element, an array (one level of nesting is allowed) or a NodeList to a flat array of elements.
 * NodeList is detected by its shape, so lists from another window (iframe context) are supported too.
 */
export function normalizeElements(value: unknown): Array<HTMLElement>
{
	if (Type.isDomNode(value))
	{
		return [value as HTMLElement];
	}

	if (!isElementsSource(value))
	{
		return [];
	}

	return [...(value as Iterable<unknown>)]
		.flat()
		.filter((element: unknown): boolean => Type.isDomNode(element)) as Array<HTMLElement>;
}
