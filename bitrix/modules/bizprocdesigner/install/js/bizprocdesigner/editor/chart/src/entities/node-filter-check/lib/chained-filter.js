import { Type } from 'main.core';

import { CONSTRUCTION_TYPES } from '../../node-settings/constants';
import { type Construction, type TRuleCard } from '../../node-settings/types';

const PHP_NUMERIC_PATTERN = /^[+-]?(\d+(\.\d*)?|\.\d+)([Ee][+-]?\d+)?$/;

function externalSourceKeyOf(construction: Construction): string
{
	const key = construction.expression?.activityData?.Properties?.DynamicEntityKey;
	const trimmed = Type.isString(key) ? key.trim() : '';

	return PHP_NUMERIC_PATTERN.test(trimmed) ? '' : trimmed;
}

function isBackedFilter(construction: Construction): boolean
{
	return construction.type === CONSTRUCTION_TYPES.FILTER
		&& Boolean(construction.expression?.activityData?.Type);
}

export function filterIdOf(construction: Construction): string
{
	const name = construction.expression?.activityData?.Name;

	return Type.isStringFilled(name) ? name : construction.id;
}

export function findPreviousFilterId(ruleCard: TRuleCard, construction: Construction): ?string
{
	let previousFilterId = null;
	for (const preceding of ruleCard.constructions ?? [])
	{
		if (preceding.id === construction.id)
		{
			break;
		}

		if (isBackedFilter(preceding) && externalSourceKeyOf(preceding) === '')
		{
			previousFilterId = filterIdOf(preceding);
		}
	}

	return previousFilterId;
}

export function isChainedFilter(ruleCard: TRuleCard, construction: Construction): boolean
{
	return findPreviousFilterId(ruleCard, construction) !== null && externalSourceKeyOf(construction) === '';
}
