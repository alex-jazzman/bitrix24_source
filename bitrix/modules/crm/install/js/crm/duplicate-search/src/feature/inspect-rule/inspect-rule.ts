// Use-case: decide which warnings apply to a rule, independent of how they
// are rendered — `component/rule-hints` only turns this list into `Alert`s. Pure and synchronous:
// no field of the answer needs a network round trip.
import type { RuleField, SearchRule } from '../../types';

export type RuleHint =
	| { type: 'emptyField' }
	| { type: 'lowCardinality', fieldId: string }
;

/**
 * 1. The empty-field warning is permanent from the first condition on (ADR § 8 — it is not
 *    obvious to the user and applies to every field, so it never depends on which fields are picked).
 * 2. Low cardinality is a per-field flag the server computes (`isLowCardinality`) — there is
 *    nothing to derive on the client, only to look up.
 */
export function inspectRule(rule: SearchRule, fields: readonly RuleField[]): RuleHint[]
{
	const hints: RuleHint[] = [];

	if (rule.length > 0)
	{
		hints.push({ type: 'emptyField' });
	}

	const fieldById = new Map(fields.map((field: RuleField): [string, RuleField] => [field.id, field]));

	for (const condition of rule)
	{
		if (fieldById.get(condition.fieldId)?.isLowCardinality === true)
		{
			hints.push({ type: 'lowCardinality', fieldId: condition.fieldId });
		}
	}

	return hints;
}
