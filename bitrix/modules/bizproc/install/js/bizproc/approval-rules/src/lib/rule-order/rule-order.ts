import { Text } from 'main.core';

import { LOGIC, OUTCOME, SORT_STEP } from '../../const/approval';
import { type ConditionGroup, type Rule } from '../../const/types';

/**
 * The order of the rules of a set. The order is what the parsing follows - the first rule that matches
 * decides - so it is the order the employee sees, the order the set is sent in and the `sort` stored
 * with every rule. A rule is addressed by its `clientId`: a rule that was never saved has no id yet,
 * and an id is not what the list is drawn by.
 */

export function newClientId(): string
{
	return `rule-${Text.getRandom(12)}`;
}

/** A group is addressed the same way a rule is: by an id of the editor, not by a place in the list. */
export function newGroupId(): string
{
	return `group-${Text.getRandom(12)}`;
}

export function createGroup(): ConditionGroup
{
	return {
		clientId: newGroupId(),
		sort: SORT_STEP,
		logic: LOGIC[0],
		conditions: [],
	};
}

/**
 * A rule the employee has only just added: one empty group, so the editor opens on something, and the
 * document type the editor stands on, so its conditions are written from the fields of that type at
 * once. A rule added where no type is chosen is bound to none and compares a field by its identifier;
 * the binding is the employee's to drop in the editor either way.
 */
export function createRule(documentType: string | null = null): Rule
{
	return {
		clientId: newClientId(),
		id: null,
		sort: SORT_STEP,
		logic: LOGIC[0],
		outcome: OUTCOME.APPROVE,
		documentType,
		groups: [createGroup()],
	};
}

/** The rules in the order of the set. Equal sorts keep the order they arrived in. */
export function orderRules(rules: Rule[]): Rule[]
{
	return [...rules].sort((one: Rule, other: Rule) => one.sort - other.sort);
}

/**
 * The sorts of the list after a change: the order on the screen becomes the order on the wire. The
 * step leaves room between neighbours, so a rule squeezed in later needs no renumbering of the rest.
 */
export function renumberRules(rules: Rule[]): Rule[]
{
	return rules.map((rule: Rule, index: number) => ({ ...rule, sort: (index + 1) * SORT_STEP }));
}

export function addRule(rules: Rule[], rule: Rule = createRule()): Rule[]
{
	return renumberRules([...orderRules(rules), rule]);
}

export function removeRule(rules: Rule[], clientId: string): Rule[]
{
	return renumberRules(orderRules(rules).filter((rule: Rule) => rule.clientId !== clientId));
}

/** The rule as the editor left it, in the place it already holds. */
export function replaceRule(rules: Rule[], replacement: Rule): Rule[]
{
	return rules.map((rule: Rule) => (rule.clientId === replacement.clientId ? replacement : rule));
}

/** One step of the arrows. A step past the edge of the list changes nothing. */
export function moveRule(rules: Rule[], clientId: string, offset: number): Rule[]
{
	const ordered = orderRules(rules);
	const index = ordered.findIndex((rule: Rule) => rule.clientId === clientId);
	const target = index + offset;
	if (index < 0 || target < 0 || target >= ordered.length)
	{
		return rules;
	}

	const moved = [...ordered];
	moved.splice(target, 0, ...moved.splice(index, 1));

	return renumberRules(moved);
}

/**
 * The order a drag left the cards in. An order that does not name every rule exactly once is refused
 * whole: the list is redrawn from the rules, and a half-read order would lose one.
 */
export function reorderRules(rules: Rule[], orderedIds: string[]): Rule[]
{
	const byId = new Map(rules.map((rule: Rule) => [rule.clientId, rule]));
	if (orderedIds.length !== rules.length || new Set(orderedIds).size !== rules.length)
	{
		return rules;
	}

	const reordered: Rule[] = [];
	for (const clientId of orderedIds)
	{
		const rule = byId.get(clientId);
		if (rule === undefined)
		{
			return rules;
		}

		reordered.push(rule);
	}

	return renumberRules(reordered);
}
