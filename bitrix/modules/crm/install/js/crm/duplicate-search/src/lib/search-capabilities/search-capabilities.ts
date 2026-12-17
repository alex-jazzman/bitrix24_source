import { Strictness, type StrictnessValue } from '../../const/strictness';
import { type RuleField } from '../../types';

const supportedStrictness: readonly StrictnessValue[] = [
	Strictness.Exact,
	Strictness.Normalized,
	Strictness.Partial,
];

export function projectSearchFields(fields: readonly RuleField[]): RuleField[]
{
	return fields.flatMap((field: RuleField): RuleField[] => {
		const allowedStrictness = supportedStrictness.filter((strictness: StrictnessValue): boolean => {
			return field.allowedStrictness.includes(strictness);
		});

		return allowedStrictness.length > 0 ? [{ ...field, allowedStrictness }] : [];
	});
}
