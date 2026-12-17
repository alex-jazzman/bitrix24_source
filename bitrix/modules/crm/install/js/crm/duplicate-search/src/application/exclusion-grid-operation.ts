import type { ExclusionList } from '../model/exclusion-list/exclusion-list';

let activeModel: ExclusionList | null = null;

export function hasActiveExclusionBatch(): boolean
{
	return activeModel !== null;
}

export function isActiveExclusionBatch(model: ExclusionList): boolean
{
	return activeModel === model;
}

export function activateExclusionBatch(model: ExclusionList): boolean
{
	if (activeModel !== null)
	{
		return false;
	}

	activeModel = model;

	return true;
}

export function finishExclusionBatch(model: ExclusionList): boolean
{
	if (activeModel !== model)
	{
		return false;
	}

	activeModel = null;

	return true;
}
