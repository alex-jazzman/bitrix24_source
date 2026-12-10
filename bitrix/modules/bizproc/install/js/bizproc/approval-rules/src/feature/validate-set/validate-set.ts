import { Loc } from 'main.core';

import {
	AI_SCOPE,
	CONDITION_KIND,
	FORM_FIELDS_BUDGET,
	LIMIT,
	LOGIC,
	OPERATORS,
	OUTCOMES,
	PRESENCE_OPERATORS,
} from '../../const/approval';
import {
	type Condition,
	type ConditionGroup,
	type DocumentField,
	type Logic,
	type Outcome,
	type Rule,
	type RuleSet,
	type ValidationError,
	type ValidationResult,
} from '../../const/types';
import { mapSetToDto } from '../../infrastructure/service/backend/mappers';
import { countFormFields } from '../../lib/form-budget/form-budget';
import { orderRules } from '../../lib/rule-order/rule-order';

/**
 * The check the editor runs before the save. It repeats the checks of
 * `Bitrix\Bizproc\Controller\ApprovalRules` and replaces none of them: the server checks the same set
 * again and stays the one who decides. What the editor gains is the address of a refusal - the rule,
 * the group and the condition it belongs to - which the answer of a refused save does not carry.
 */

function error(
	message: string,
	field: string,
	ruleIndex: number | null = null,
	groupIndex: number | null = null,
	conditionIndex: number | null = null,
): ValidationError
{
	return { ruleIndex, groupIndex, conditionIndex, field, message };
}

function phrase(code: string, replacements: Record<string, string> = {}): string
{
	return Loc.getMessage(code, replacements) ?? code;
}

function validateCondition(
	condition: Condition,
	fields: DocumentField[],
	ruleIndex: number,
	groupIndex: number,
	conditionIndex: number,
): ValidationError[]
{
	const errors: ValidationError[] = [];
	const at = (message: string, field: string): ValidationError => {
		return error(message, field, ruleIndex, groupIndex, conditionIndex);
	};

	if (condition.kind === CONDITION_KIND.AI)
	{
		if (condition.question.trim() === '')
		{
			errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_AI_QUESTION_EMPTY'), 'question'));
		}
		else if (condition.question.length > LIMIT.TEXT_LENGTH)
		{
			errors.push(at(
				phrase('BIZPROC_APPROVAL_RULES_ERROR_TEXT_TOO_LONG', { '#LIMIT#': String(LIMIT.TEXT_LENGTH) }),
				'question',
			));
		}

		if (condition.scope === AI_SCOPE.FIELDS && condition.fields.length === 0)
		{
			errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_AI_FIELDS_EMPTY'), 'fields'));
		}

		return errors;
	}

	if (condition.field.trim() === '')
	{
		errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_FIELD_EMPTY'), 'field'));
	}

	// the server hands the operators of every field with the fields themselves, and offers no others
	const known = fields.find((field: DocumentField) => field.id === condition.field);
	const allowed = known === undefined ? OPERATORS : known.operators;
	if (!allowed.includes(condition.operator))
	{
		errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_OPERATOR_UNKNOWN'), 'operator'));
	}

	if (!PRESENCE_OPERATORS.includes(condition.operator))
	{
		if (condition.value === '')
		{
			errors.push(at(phrase('BIZPROC_APPROVAL_RULES_ERROR_VALUE_EMPTY'), 'value'));
		}
		else if (condition.value.length > LIMIT.TEXT_LENGTH)
		{
			errors.push(at(
				phrase('BIZPROC_APPROVAL_RULES_ERROR_TEXT_TOO_LONG', { '#LIMIT#': String(LIMIT.TEXT_LENGTH) }),
				'value',
			));
		}
	}

	return errors;
}

function validateGroup(
	group: ConditionGroup,
	fields: DocumentField[],
	ruleIndex: number,
	groupIndex: number,
): ValidationError[]
{
	const errors: ValidationError[] = [];

	if (!LOGIC.includes(group.logic as Logic))
	{
		errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_LOGIC_UNKNOWN'), 'logic', ruleIndex, groupIndex));
	}

	if (group.conditions.length === 0)
	{
		errors.push(error(
			phrase('BIZPROC_APPROVAL_RULES_ERROR_GROUP_EMPTY'),
			'conditions',
			ruleIndex,
			groupIndex,
		));
	}

	if (group.conditions.length > LIMIT.CONDITIONS)
	{
		errors.push(error(
			phrase('BIZPROC_APPROVAL_RULES_ERROR_CONDITIONS_LIMIT', { '#LIMIT#': String(LIMIT.CONDITIONS) }),
			'conditions',
			ruleIndex,
			groupIndex,
		));
	}

	group.conditions.forEach((condition: Condition, conditionIndex: number) => {
		errors.push(...validateCondition(condition, fields, ruleIndex, groupIndex, conditionIndex));
	});

	return errors;
}

/**
 * The fields a rule is checked against: the ones of the type it is bound to, the very list the server
 * takes for it. A rule bound to no type is compared by the identifier of a field alone, and the server
 * allows it the whole closed list of operators; a type the editor has not read is no better known here,
 * so both are left to that list rather than to the fields of whatever type the editor stands on.
 */
function fieldsOfRule(rule: Rule, fieldsByType: Map<string, DocumentField[]>): DocumentField[]
{
	return rule.documentType === null ? [] : (fieldsByType.get(rule.documentType) ?? []);
}

function validateRule(rule: Rule, fields: DocumentField[], ruleIndex: number): ValidationError[]
{
	const errors: ValidationError[] = [];

	if (!OUTCOMES.includes(rule.outcome as Outcome))
	{
		errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_OUTCOME_UNKNOWN'), 'outcome', ruleIndex));
	}

	if (!LOGIC.includes(rule.logic as Logic))
	{
		errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_LOGIC_UNKNOWN'), 'logic', ruleIndex));
	}

	if (rule.groups.length === 0)
	{
		errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_RULE_EMPTY'), 'groups', ruleIndex));
	}

	if (rule.groups.length > LIMIT.GROUPS)
	{
		errors.push(error(
			phrase('BIZPROC_APPROVAL_RULES_ERROR_GROUPS_LIMIT', { '#LIMIT#': String(LIMIT.GROUPS) }),
			'groups',
			ruleIndex,
		));
	}

	rule.groups.forEach((group: ConditionGroup, groupIndex: number) => {
		errors.push(...validateGroup(group, fields, ruleIndex, groupIndex));
	});

	return errors;
}

/**
 * @param fieldsByType the fields of every document type the editor has read, by the type they belong
 *                     to; a rule whose type is not among them is checked against the closed list of
 *                     operators alone, the way the server checks it
 */
export function validate(
	set: RuleSet,
	fieldsByType: Map<string, DocumentField[]> = new Map(),
): ValidationResult
{
	const errors: ValidationError[] = [];

	const name = set.name.trim();
	if (name === '')
	{
		errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_NAME_EMPTY'), 'name'));
	}
	else if (name.length > LIMIT.NAME_LENGTH)
	{
		errors.push(error(
			phrase('BIZPROC_APPROVAL_RULES_ERROR_NAME_TOO_LONG', { '#LIMIT#': String(LIMIT.NAME_LENGTH) }),
			'name',
		));
	}

	if (set.rules.length > LIMIT.RULES)
	{
		errors.push(error(
			phrase('BIZPROC_APPROVAL_RULES_ERROR_RULES_LIMIT', { '#LIMIT#': String(LIMIT.RULES) }),
			'rules',
		));
	}

	// the limits of a set allow more conditions than a form carries, and php cuts the excess in
	// silence: a set the transport cannot carry whole is refused here rather than written in part
	if (countFormFields(mapSetToDto(set)) > FORM_FIELDS_BUDGET)
	{
		errors.push(error(phrase('BIZPROC_APPROVAL_RULES_ERROR_SET_TOO_LARGE'), 'rules'));
	}

	// the rules are addressed in the order they are parsed in, the very order they are sent in
	orderRules(set.rules).forEach((rule: Rule, ruleIndex: number) => {
		errors.push(...validateRule(rule, fieldsOfRule(rule, fieldsByType), ruleIndex));
	});

	return { valid: errors.length === 0, errors };
}
