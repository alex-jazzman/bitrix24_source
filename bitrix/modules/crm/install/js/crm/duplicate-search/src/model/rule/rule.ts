// Rule model — an ordered list of conditions (DTO-01 shape verbatim). Every operation is pure:
// it takes a rule and returns a new one, never mutates in place, so a Vue component can hold the
// array directly as reactive `data()` state.
import { DefaultStrictness } from '../../const/strictness';
import type { StrictnessValue } from '../../const/strictness';
import type { RuleCondition, SearchRule } from './types';

export const MAX_RULE_CONDITIONS = 10;

export function canAddCondition(rule: SearchRule): boolean
{
	return rule.length < MAX_RULE_CONDITIONS;
}

export function exceedsConditionLimit(rule: SearchRule): boolean
{
	return rule.length > MAX_RULE_CONDITIONS;
}

export function createEmptyRule(): SearchRule
{
	return [];
}

/**
 * `normalized` for a freshly added field: it gives the least noise while still ignoring
 * formatting, and the user tightens or loosens strictness deliberately from there.
 * `allowedStrictness` is not guaranteed to contain it for every field (`FM.PHONE`, `FM.EMAIL` and
 * low-cardinality fields allow only `normalized` themselves, but nothing on the client enforces
 * that a future field always will), so the first allowed level is the fallback.
 */
export function pickDefaultStrictness(allowedStrictness: readonly StrictnessValue[]): StrictnessValue
{
	if (allowedStrictness.includes(DefaultStrictness))
	{
		return DefaultStrictness;
	}

	return allowedStrictness[0] ?? DefaultStrictness;
}

/** A checkbox toggle for a field already in the rule is a no-op here, not a duplicate condition. */
export function addCondition(rule: SearchRule, fieldId: string, strictness: StrictnessValue): SearchRule
{
	if (!canAddCondition(rule) || rule.some((condition: RuleCondition): boolean => condition.fieldId === fieldId))
	{
		return rule;
	}

	return withFirstConditionUnjoined([...rule, { fieldId, strictness, isOrJoined: false }]);
}

/**
 * Dropping a condition must not move its neighbours between sets. The flag that starts a set lives
 * on the condition that heads it, so removing a head would silently hand its followers to the
 * previous set — `[A и B] или [C и D]` minus `C` would read `[A и B и D]`. The follower is promoted
 * to head instead, and the set survives its first member.
 */
export function removeCondition(rule: SearchRule, fieldId: string): SearchRule
{
	const index = rule.findIndex((condition: RuleCondition): boolean => condition.fieldId === fieldId);
	return removeConditionAtIndex(rule, index);
}

export function removeConditionAtIndex(rule: SearchRule, index: number): SearchRule
{
	if (index < 0 || index >= rule.length)
	{
		return rule;
	}

	const successor = rule[index + 1];
	const promoted = rule[index].isOrJoined && successor !== undefined && !successor.isOrJoined
		? rule.map((condition: RuleCondition, position: number): RuleCondition => (
			position === index + 1 ? { ...condition, isOrJoined: true } : condition
		))
		: rule
	;

	return withFirstConditionUnjoined(
		promoted.filter((condition: RuleCondition, position: number): boolean => position !== index),
	);
}

export function setStrictness(rule: SearchRule, fieldId: string, strictness: StrictnessValue): SearchRule
{
	return rule.map((condition: RuleCondition): RuleCondition => (
		condition.fieldId === fieldId ? { ...condition, strictness } : condition
	));
}

/**
 * The joiner belongs to the condition it precedes, so `index` addresses the condition
 * being joined, not a pair. The first condition (`index === 0`) has no joiner to change — the
 * invariant is enforced here, not left to callers to respect.
 */
export function setJoiner(rule: SearchRule, index: number, isOrJoined: boolean): SearchRule
{
	if (index <= 0 || index >= rule.length)
	{
		return rule;
	}

	return rule.map((condition: RuleCondition, position: number): RuleCondition => (
		position === index ? { ...condition, isOrJoined } : condition
	));
}

// DTO-01 is the model shape verbatim — these exist so every call site reads the same as the other
// model operations, not because there is anything to translate (mirrors infrastructure/service's
// identity `ruleToDto`/`dtoToRule`, kept separate per the layering matrix: infra may only import
// model *types*, never call into model code).
export function toDto(rule: SearchRule): SearchRule
{
	return rule.map((condition: RuleCondition): RuleCondition => ({ ...condition }));
}

export function fromDto(dto: SearchRule): SearchRule
{
	return withFirstConditionUnjoined(dto.map((condition: RuleCondition): RuleCondition => ({ ...condition })));
}

/** Invariant: the first condition's `isOrJoined` is always false — it has no predecessor to join to. */
function withFirstConditionUnjoined(rule: SearchRule): SearchRule
{
	if (rule.length === 0 || !rule[0].isOrJoined)
	{
		return rule;
	}

	return [{ ...rule[0], isOrJoined: false }, ...rule.slice(1)];
}
