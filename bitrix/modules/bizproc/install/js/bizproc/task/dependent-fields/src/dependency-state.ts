import { Loc, Type } from 'main.core';

/**
 * RULE-01: the link of a child list to its parent as both surfaces spell it. The identifiers are the ones
 * of the surface: control names in the form of the executor, field identifiers in the preview of the node.
 */
export type DependencyRule = {
	fieldId: string,
	parentFieldId: string,
	map: Record<string, string[]>,
};

export type DependencyStatus = 'blocked' | 'empty' | 'ready';

export type DependencyState = {
	status: DependencyStatus,
	optionIds: string[],
	values: string[],
	message: string,
};

function filledValues(values: string[]): string[]
{
	return values.filter((value) => Type.isStringFilled(value));
}

function phrase(messageId: string, replacements: Record<string, string> | null = null): string
{
	return Loc.getMessage(messageId, replacements) ?? '';
}

/**
 * Several values of the parent give the union of their sets: a set empty for one of the chosen values
 * takes nothing away from the others.
 */
export function allowedOptionIds(rule: DependencyRule, parentValues: string[]): string[]
{
	const allowed: string[] = [];

	filledValues(parentValues).forEach((parentValue) => {
		const optionIds = Object.hasOwn(rule.map, parentValue) ? rule.map[parentValue] : [];
		optionIds.forEach((optionId) => {
			if (!allowed.includes(optionId))
			{
				allowed.push(optionId);
			}
		});
	});

	return allowed;
}

export function resolveDependencyState(
	rule: DependencyRule,
	parentValues: string[],
	currentValues: string[],
	parentTitle: string,
): DependencyState
{
	if (filledValues(parentValues).length === 0)
	{
		return {
			status: 'blocked',
			optionIds: [],
			values: [],
			message: phrase('BIZPROC_TASK_DEPENDENT_FIELDS_WAIT_PARENT', { '#FIELD#': parentTitle }),
		};
	}

	const optionIds = allowedOptionIds(rule, parentValues);
	if (optionIds.length === 0)
	{
		return {
			status: 'empty',
			optionIds,
			values: [],
			message: phrase('BIZPROC_TASK_DEPENDENT_FIELDS_EMPTY'),
		};
	}

	return {
		status: 'ready',
		optionIds,
		values: filledValues(currentValues).filter((value) => optionIds.includes(value)),
		message: '',
	};
}
