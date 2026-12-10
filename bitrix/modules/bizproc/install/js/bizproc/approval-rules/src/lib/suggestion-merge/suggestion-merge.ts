import { CONDITION_KIND, LIMIT, SORT_STEP } from '../../const/approval';
import {
	type AiCondition,
	type Condition,
	type ConditionGroup,
	type FieldCondition,
	type Rule,
	type RuleSuggestion,
} from '../../const/types';

/**
 * How suggested rules join the rules of the form. A suggestion the form already holds - saved or only
 * edited - is not added, and of equal suggestions the one with the larger basis stays. The rest take
 * the free places up to the limit of the set, the best backed first, after the last rule of the form.
 */

export type SuggestionMerge = {
	added: Rule[],
	basisByClientId: Map<string, number>,
	duplicates: number,
	skipped: number,
};

function conditionKey(condition: Condition): string
{
	if (condition.kind === CONDITION_KIND.AI)
	{
		const ai = condition as AiCondition;

		return `AI:${JSON.stringify(ai.question)}:${ai.scope}:${[...ai.fields].sort().join(',')}`;
	}

	const field = condition as FieldCondition;

	return `FIELD:${field.field}:${field.operator}:${field.value}`;
}

function groupKey(group: ConditionGroup): string
{
	const parts: Array<string | string[]> = [
		group.conditions.map((condition: Condition) => conditionKey(condition)).sort(),
	];

	if (group.conditions.length >= 2)
	{
		parts.push(group.logic);
	}

	return JSON.stringify(parts);
}

/**
 * What makes two rules the same: the document type, the outcome and every group with its own conditions,
 * regardless of the order of the groups and of the conditions within a group. A logic joins nothing in
 * a single item, so the logic of a group counts only where the group has two conditions or more, and
 * the logic of the rule only where the rule has two groups or more. Groups without conditions are left out.
 */
export function ruleKey(rule: Rule): string
{
	const groups = rule.groups.filter((group: ConditionGroup) => group.conditions.length > 0);
	const parts: Array<string | string[]> = [
		rule.documentType ?? '',
		rule.outcome,
		groups.map((group: ConditionGroup) => groupKey(group)).sort(),
	];

	if (groups.length >= 2)
	{
		parts.push(rule.logic);
	}

	return JSON.stringify(parts);
}

/**
 * @param formRules the rules of the form as they stand, unsaved edits included; they are not changed
 * @param limit how many rules the set holds at most
 */
export function mergeSuggestions(
	formRules: Rule[],
	suggestions: RuleSuggestion[],
	limit: number = LIMIT.RULES,
): SuggestionMerge
{
	const formKeys = new Set(formRules.map((rule: Rule) => ruleKey(rule)));
	const bestByKey = new Map<string, RuleSuggestion>();
	let duplicates = 0;

	for (const suggestion of suggestions)
	{
		const key = ruleKey(suggestion.rule);
		if (formKeys.has(key))
		{
			duplicates++;
			continue;
		}

		const kept = bestByKey.get(key);
		if (kept !== undefined)
		{
			duplicates++;
			if (kept.basis >= suggestion.basis)
			{
				continue;
			}
		}

		bestByKey.set(key, suggestion);
	}

	// Array.prototype.sort is stable: equal bases keep the order the server gave
	const ranked = [...bestByKey.values()].sort(
		(one: RuleSuggestion, other: RuleSuggestion) => other.basis - one.basis,
	);
	const free = Math.max(0, limit - formRules.length);
	const taken = ranked.slice(0, free);
	const lastSort = formRules.reduce((max: number, rule: Rule) => Math.max(max, rule.sort), 0);

	const added = taken.map((suggestion: RuleSuggestion, index: number) => ({
		...suggestion.rule,
		sort: lastSort + (index + 1) * SORT_STEP,
	}));
	const basisByClientId = new Map(
		taken.map((suggestion: RuleSuggestion) => [suggestion.rule.clientId, suggestion.basis]),
	);

	return {
		added,
		basisByClientId,
		duplicates,
		skipped: ranked.length - taken.length,
	};
}
