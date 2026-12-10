import { AI_SCOPE, CONDITION_KIND, LOGIC, OUTCOME, OUTCOMES } from '../../../const/approval';
import {
	type AiScope,
	type ApprovalRulesState,
	type Assignment,
	type Condition,
	type ConditionGroup,
	type DocumentField,
	type Logic,
	type Outcome,
	type Rule,
	type RuleSet,
} from '../../../const/types';
import { newConditionId } from '../../../lib/condition/condition';
import { newClientId, newGroupId, orderRules, renumberRules } from '../../../lib/rule-order/rule-order';
import {
	type ApprovalRulesStateDto,
	type AssignmentDto,
	type ConditionDto,
	type ConditionGroupDto,
	type DocumentFieldDto,
	type RuleDto,
	type RuleSetDto,
} from './types';

function readLogic(logic: string | undefined): Logic
{
	const read = String(logic ?? '').toUpperCase();

	return LOGIC.includes(read as Logic) ? (read as Logic) : LOGIC[0];
}

function readOutcome(outcome: string | undefined): Outcome
{
	const read = String(outcome ?? '').toUpperCase();

	return OUTCOMES.includes(read as Outcome) ? (read as Outcome) : OUTCOME.APPROVE;
}

function readScope(scope: string | undefined): AiScope
{
	return String(scope ?? '').toUpperCase() === AI_SCOPE.FIELDS ? AI_SCOPE.FIELDS : AI_SCOPE.WHOLE;
}

function mapConditionFromDto(dto: ConditionDto): Condition
{
	if (String(dto.kind ?? CONDITION_KIND.FIELD).toUpperCase() === CONDITION_KIND.AI)
	{
		return {
			clientId: newConditionId(),
			kind: CONDITION_KIND.AI,
			question: String(dto.question ?? ''),
			scope: readScope(dto.scope),
			fields: [...(dto.fields ?? [])].map((field: string) => String(field)),
		};
	}

	return {
		clientId: newConditionId(),
		kind: CONDITION_KIND.FIELD,
		field: String(dto.field ?? ''),
		operator: String(dto.operator ?? ''),
		value: String(dto.value ?? ''),
	};
}

function mapConditionToDto(condition: Condition): ConditionDto
{
	if (condition.kind === CONDITION_KIND.AI)
	{
		return {
			kind: CONDITION_KIND.AI,
			question: condition.question,
			scope: condition.scope,
			fields: condition.scope === AI_SCOPE.FIELDS ? [...condition.fields] : [],
		};
	}

	return {
		kind: CONDITION_KIND.FIELD,
		field: condition.field,
		operator: condition.operator,
		value: condition.value,
	};
}

function mapGroupFromDto(dto: ConditionGroupDto, index: number): ConditionGroup
{
	return {
		clientId: newGroupId(),
		sort: Number(dto.sort ?? (index + 1)),
		logic: readLogic(dto.logic),
		conditions: (dto.conditions ?? []).map((condition: ConditionDto) => mapConditionFromDto(condition)),
	};
}

function mapGroupToDto(group: ConditionGroup, index: number): ConditionGroupDto
{
	return {
		sort: Number.isFinite(group.sort) ? group.sort : index + 1,
		logic: group.logic,
		conditions: group.conditions.map((condition: Condition) => mapConditionToDto(condition)),
	};
}

export function mapRuleFromDto(dto: RuleDto, index: number): Rule
{
	return {
		clientId: newClientId(),
		id: dto.id ?? null,
		sort: Number(dto.sort ?? (index + 1)),
		logic: readLogic(dto.logic),
		outcome: readOutcome(dto.outcome),
		documentType: dto.documentType ?? null,
		groups: (dto.groups ?? []).map(
			(group: ConditionGroupDto, groupIndex: number) => mapGroupFromDto(group, groupIndex),
		),
	};
}

export function mapRuleToDto(rule: Rule): RuleDto
{
	return {
		id: rule.id,
		sort: rule.sort,
		logic: rule.logic,
		outcome: rule.outcome,
		documentType: rule.documentType,
		groups: rule.groups.map((group: ConditionGroup, groupIndex: number) => mapGroupToDto(group, groupIndex)),
	};
}

function mapAssignmentFromDto(dto: AssignmentDto): Assignment
{
	return {
		userId: Number(dto.userId ?? 0),
		isSubordinate: dto.isSubordinate !== false,
	};
}

export function mapSetFromDto(dto: RuleSetDto): RuleSet
{
	return {
		id: dto.id ?? null,
		ownerId: dto.ownerId ?? null,
		name: String(dto.name ?? ''),
		isActive: dto.isActive !== false,
		assignedBy: dto.assignedBy ?? null,
		rules: orderRules((dto.rules ?? []).map((rule: RuleDto, index: number) => mapRuleFromDto(rule, index))),
		assignedTo: (dto.assignedTo ?? []).map((assignment: AssignmentDto) => mapAssignmentFromDto(assignment)),
	};
}

/**
 * The set on the way to the server. The rules leave in the order the employee left them in, and their
 * sorts are renumbered by that order: the order of the list is the order the parsing follows.
 *
 * The number of the rules travels beside them, and last of all: a form longer than the portal carries
 * is cut short by php without a word, so a request that lost its tail lost either a rule or this very
 * field, and the server refuses both. A half written set of rules approves what it was narrowed to
 * refuse, and no refusal of a save is as costly as that.
 */
export function mapSetToDto(set: RuleSet): RuleSetDto
{
	const rules = renumberRules(orderRules(set.rules)).map((rule: Rule) => mapRuleToDto(rule));

	return {
		name: set.name,
		isActive: set.isActive,
		rules,
		ruleCount: rules.length,
	};
}

/**
 * Ids of employees as the server names them. A list of ids may well arrive with strings in it, and
 * anything that is not an id of an employee is dropped rather than carried on as a zero.
 */
export function mapUserIdsFromDto(ids: Array<number | string> | undefined): number[]
{
	return (ids ?? [])
		.map((id: number | string) => Number(id))
		.filter((id: number) => Number.isInteger(id) && id > 0)
	;
}

function mapFieldFromDto(dto: DocumentFieldDto): DocumentField
{
	return {
		id: String(dto.id ?? ''),
		name: String(dto.name ?? dto.id ?? ''),
		type: String(dto.type ?? ''),
		multiple: dto.multiple === true,
		operators: [...(dto.operators ?? [])],
	};
}

/**
 * The answer of `get`. The notification switch of an employee who never touched it is on: the module
 * notifies about the decisions of the automation until it is asked not to.
 */
export function mapStateFromDto(dto: ApprovalRulesStateDto | null): ApprovalRulesState
{
	return {
		set: dto?.set ? mapSetFromDto(dto.set) : null,
		isAiEnabled: dto?.isAiEnabled === true,
		userSwitch: dto?.userSwitch === true,
		notifySwitch: dto?.notifySwitch !== false,
		assignedSets: (dto?.assignedSets ?? []).map((set: RuleSetDto) => mapSetFromDto(set)),
		fields: (dto?.fields ?? []).map((field: DocumentFieldDto) => mapFieldFromDto(field)),
	};
}
