import { Text } from 'main.core';

import {
	AI_SCOPE,
	CONDITION_KIND,
	OPERATORS,
	PRESENCE_OPERATORS,
	REGEXP_OPERATOR,
	SORT_STEP,
} from '../../const/approval';
import {
	type AiCondition,
	type AiScope,
	type Condition,
	type ConditionGroup,
	type DocumentField,
	type FieldCondition,
	type Logic,
	type Rule,
} from '../../const/types';

/**
 * The groups of a rule and the conditions inside them. A group holds its own logic and the conditions
 * it joins; the rule joins the groups. Both are addressed by a `clientId` of the editor: an unsaved
 * group has no id of its own, and a place in the list is not an address - a drag changes it.
 *
 * Which operators a field allows is not decided here. The server hands them with the fields of the
 * document type (`bizproc.ApprovalRules.get`), and the editor offers exactly what it received; the
 * closed list is the fallback for a rule bound to no type, where the server checks no field either.
 */

export function newConditionId(): string
{
	return `condition-${Text.getRandom(12)}`;
}

export function createFieldCondition(): FieldCondition
{
	return {
		clientId: newConditionId(),
		kind: CONDITION_KIND.FIELD,
		field: '',
		operator: '',
		value: '',
	};
}

/** The scope of a new AI condition is the whole application (ADR Q1), the one the employee sees. */
export function createAiCondition(): AiCondition
{
	return {
		clientId: newConditionId(),
		kind: CONDITION_KIND.AI,
		question: '',
		scope: AI_SCOPE.WHOLE,
		fields: [],
	};
}

export function isFieldCondition(condition: Condition): boolean
{
	return condition.kind === CONDITION_KIND.FIELD;
}

function fieldOf(fields: DocumentField[], fieldId: string): DocumentField | null
{
	return fields.find((field: DocumentField) => field.id === fieldId) ?? null;
}

/**
 * @param fields the fields of the document type the rule is bound to; a rule bound to no type is
 *               offered the closed list, the very list the server accepts for it
 */
export function operatorsOfField(fields: DocumentField[], fieldId: string): string[]
{
	return fieldOf(fields, fieldId)?.operators ?? OPERATORS;
}

export function needsValue(operator: string): boolean
{
	return operator !== '' && !PRESENCE_OPERATORS.includes(operator);
}

/** A pattern the browser refuses is refused by the editor too, on the spot rather than on the save. */
export function isRegexpValid(pattern: string): boolean
{
	try
	{
		new RegExp(pattern);

		return true;
	}
	catch
	{
		return false;
	}
}

export function isRegexpOperator(operator: string): boolean
{
	return operator === REGEXP_OPERATOR;
}

/**
 * The condition after the field of it changed. An operator the new field allows stays, and with it
 * the value the employee wrote; an operator it does not allow leaves, and the value leaves with the
 * operator it belonged to.
 */
export function changeField(
	condition: FieldCondition,
	fieldId: string,
	fields: DocumentField[],
): FieldCondition
{
	const kept = operatorsOfField(fields, fieldId).includes(condition.operator);

	return {
		...condition,
		field: fieldId,
		operator: kept ? condition.operator : '',
		value: kept ? condition.value : '',
	};
}

export function changeOperator(condition: FieldCondition, operator: string): FieldCondition
{
	return {
		...condition,
		operator,
		value: needsValue(operator) ? condition.value : '',
	};
}

export function changeValue(condition: FieldCondition, value: string): FieldCondition
{
	return { ...condition, value };
}

export function changeQuestion(condition: AiCondition, question: string): AiCondition
{
	return { ...condition, question };
}

/**
 * The fields the narrow scope lists survive a switch to the whole application: the choice of the
 * employee is theirs to keep, and the whole scope sends the document rather than the list anyway.
 */
export function setAiScope(condition: AiCondition, scope: AiScope): AiCondition
{
	return { ...condition, scope };
}

export function toggleAiField(condition: AiCondition, fieldId: string): AiCondition
{
	const listed = condition.fields.includes(fieldId);

	return {
		...condition,
		fields: listed
			? condition.fields.filter((field: string) => field !== fieldId)
			: [...condition.fields, fieldId]
		,
	};
}

export function addCondition(conditions: Condition[], condition: Condition): Condition[]
{
	return [...conditions, condition];
}

export function removeCondition(conditions: Condition[], clientId: string): Condition[]
{
	return conditions.filter((condition: Condition) => condition.clientId !== clientId);
}

export function replaceCondition(conditions: Condition[], replacement: Condition): Condition[]
{
	return conditions.map(
		(condition: Condition) => (condition.clientId === replacement.clientId ? replacement : condition),
	);
}

/** One step of the arrows. A step past the edge of the group changes nothing. */
export function moveCondition(conditions: Condition[], clientId: string, offset: number): Condition[]
{
	const index = conditions.findIndex((condition: Condition) => condition.clientId === clientId);
	const target = index + offset;
	if (index < 0 || target < 0 || target >= conditions.length)
	{
		return conditions;
	}

	const moved = [...conditions];
	moved.splice(target, 0, ...moved.splice(index, 1));

	return moved;
}

export function setGroupLogic(group: ConditionGroup, logic: Logic): ConditionGroup
{
	return { ...group, logic };
}

/** The groups in the order of the rule. Equal sorts keep the order they arrived in. */
export function orderGroups(groups: ConditionGroup[]): ConditionGroup[]
{
	return [...groups].sort((one: ConditionGroup, other: ConditionGroup) => one.sort - other.sort);
}

/**
 * The sorts of the groups after a change: the order on the screen becomes the order on the wire. The
 * step leaves room between neighbours, so a group squeezed in later needs no renumbering of the rest.
 */
function renumberGroups(groups: ConditionGroup[]): ConditionGroup[]
{
	return groups.map((group: ConditionGroup, index: number) => ({ ...group, sort: (index + 1) * SORT_STEP }));
}

export function addGroup(groups: ConditionGroup[], group: ConditionGroup): ConditionGroup[]
{
	return renumberGroups([...orderGroups(groups), group]);
}

export function removeGroup(groups: ConditionGroup[], clientId: string): ConditionGroup[]
{
	return renumberGroups(orderGroups(groups).filter((group: ConditionGroup) => group.clientId !== clientId));
}

export function replaceGroup(groups: ConditionGroup[], replacement: ConditionGroup): ConditionGroup[]
{
	return groups.map((group: ConditionGroup) => (group.clientId === replacement.clientId ? replacement : group));
}

export function moveGroup(groups: ConditionGroup[], clientId: string, offset: number): ConditionGroup[]
{
	const ordered = orderGroups(groups);
	const index = ordered.findIndex((group: ConditionGroup) => group.clientId === clientId);
	const target = index + offset;
	if (index < 0 || target < 0 || target >= ordered.length)
	{
		return groups;
	}

	const moved = [...ordered];
	moved.splice(target, 0, ...moved.splice(index, 1));

	return renumberGroups(moved);
}

/**
 * The order a drag left the groups in. An order that does not name every group exactly once is
 * refused whole: the editor is redrawn from the rule, and a half-read order would lose a group.
 */
export function reorderGroups(groups: ConditionGroup[], orderedIds: string[]): ConditionGroup[]
{
	const byId = new Map(groups.map((group: ConditionGroup) => [group.clientId, group]));
	if (orderedIds.length !== groups.length || new Set(orderedIds).size !== groups.length)
	{
		return groups;
	}

	const reordered: ConditionGroup[] = [];
	for (const clientId of orderedIds)
	{
		const group = byId.get(clientId);
		if (group === undefined)
		{
			return groups;
		}

		reordered.push(group);
	}

	return renumberGroups(reordered);
}

/**
 * Whether the rule asks the model at all. A rule that does may end a stage without a verdict, and
 * then it gives no outcome of its own - the editor says so where the rule is written.
 */
export function hasAiCondition(rule: Rule): boolean
{
	return rule.groups.some(
		(group: ConditionGroup) => group.conditions.some((condition: Condition) => !isFieldCondition(condition)),
	);
}
