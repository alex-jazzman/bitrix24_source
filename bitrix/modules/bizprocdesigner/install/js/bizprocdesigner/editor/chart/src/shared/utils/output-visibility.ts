import { Type } from 'main.core';

const isNullableId = (value) => value === null || Type.isStringFilled(value);

function isOutputKey(key)
{
	return Type.isPlainObject(key)
		&& isNullableId(key.outputPortId)
		&& ['activity', 'filter', 'relation'].includes(key.kind)
		&& isNullableId(key.ownerId)
		&& isNullableId(key.publicationOwnerId)
		&& Type.isString(key.propertyCode)
		&& (key.propertyCode.length > 0 || key.kind === 'filter');
}

export function getOutputKeyId(key)
{
	return JSON.stringify([key.outputPortId, key.kind, key.ownerId, key.publicationOwnerId, key.propertyCode]);
}

function getExcluded(state)
{
	const excluded = new Map();
	if (!Type.isPlainObject(state) || state.version !== 1 || !Array.isArray(state.excluded))
	{
		return excluded;
	}

	state.excluded.filter((key) => isOutputKey(key)).forEach((key) => excluded.set(getOutputKeyId(key), { ...key }));

	return excluded;
}

export function createOutputSelectionPredicate(state)
{
	const excluded = getExcluded(state);

	return (key) => !excluded.has(getOutputKeyId(key));
}

export function isOutputSelected(state, key)
{
	return createOutputSelectionPredicate(state)(key);
}

export function setOutputsSelected(state, keys, selected)
{
	const excluded = getExcluded(state);
	keys.filter((key) => isOutputKey(key)).forEach((key) => {
		const id = getOutputKeyId(key);
		if (selected)
		{
			excluded.delete(id);
		}
		else
		{
			excluded.set(id, { ...key });
		}
	});

	return { version: 1, excluded: [...excluded.values()] };
}

export function getOutputGroupState(state, keys, isSelected = createOutputSelectionPredicate(state))
{
	const uniqueKeys = new Map(keys.filter((key) => isOutputKey(key)).map((key) => [getOutputKeyId(key), key]));
	if (uniqueKeys.size === 0)
	{
		return 'none';
	}

	const selectedCount = [...uniqueKeys.values()].filter((key) => isSelected(key)).length;
	if (selectedCount === 0)
	{
		return 'none';
	}

	return selectedCount === uniqueKeys.size ? 'all' : 'partial';
}

export function reconcileOutputVisibility(state, completeCatalog)
{
	const excluded = getExcluded(state);
	const entries = Array.isArray(completeCatalog)
		? completeCatalog
		: (completeCatalog?.complete === true ? completeCatalog.entries : null);
	if (entries === null)
	{
		return { version: 1, excluded: [...excluded.values()] };
	}

	const availableKeys = new Set(entries
		.map((entry) => entry.key)
		.filter((key) => isOutputKey(key))
		.map((key) => getOutputKeyId(key)));

	return { version: 1, excluded: [...excluded].filter(([id]) => availableKeys.has(id)).map(([, key]) => key) };
}

export function remapOutputVisibility(state, replaceMap)
{
	const remap = (id) => (id === null ? null : replaceMap.get(id) ?? id);
	const keys = [...getExcluded(state).values()].map((key) => ({
		...key,
		ownerId: remap(key.ownerId),
		publicationOwnerId: remap(key.publicationOwnerId),
	}));

	return setOutputsSelected(null, keys, false);
}
