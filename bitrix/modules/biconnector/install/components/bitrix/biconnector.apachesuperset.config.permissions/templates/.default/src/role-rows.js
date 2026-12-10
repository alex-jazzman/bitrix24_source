/**
 * The walk over the roles and the values of their rows, shared by the mirrors of the screen and the collection of
 * the values of the tables, and the layers the mirrors keep by [role, row].
 */

export type Layer<T> = Map<string, T[]>;

/**
 * Takes the roles or the rows of a role as the template passes them (a list) or as the widget keeps them (a map).
 */
export function toList(collection: ?(Array | Map | Object)): Array
{
	if (collection instanceof Map)
	{
		return [...collection.values()];
	}

	if (Array.isArray(collection))
	{
		return collection;
	}

	return collection ? Object.values(collection) : [];
}

/**
 * The values of a row: the template gives `value` (one or a list), the widget gives `values` (a list or a set).
 */
export function getRowValues(accessRight: ?Object): string[]
{
	const raw = accessRight?.values ?? accessRight?.value;
	const values = Array.isArray(raw) || raw instanceof Set ? [...raw] : [raw];

	return values
		.filter((value) => value !== null && value !== undefined)
		.map(String)
	;
}

export function layerKey(userGroupId: string, rowKey: string): string
{
	return JSON.stringify([String(userGroupId), String(rowKey)]);
}

export function cloneLayer<T>(layer: Layer<T>): Layer<T>
{
	return new Map([...layer].map(([key, items]) => [key, [...items]]));
}

/**
 * Repeats the entries of one role for another in a layer keyed by [role, ...]: the entries the copy had are dropped.
 */
export function copyCurrent<T>(layer: Layer<T>, sourceUserGroupId: string, userGroupId: string): Layer<T>
{
	const source = String(sourceUserGroupId);
	const target = String(userGroupId);
	const copied: Layer<T> = new Map();
	for (const [key, items] of layer)
	{
		const [owner, ...rest] = JSON.parse(key);
		if (owner !== target)
		{
			copied.set(key, items);
		}

		if (owner === source)
		{
			copied.set(JSON.stringify([target, ...rest]), [...items]);
		}
	}

	return copied;
}
