import { Loc, Type } from 'main.core';

import { type DocumentField, type RuleSet, type ValidationError } from '../../const/types';
import { Backend, BackendError } from '../../infrastructure/service/backend/backend';
import { type ServerError } from '../../infrastructure/service/backend/types';
import { notifyError } from '../../lib/notify/notify';
import { validate } from '../validate-set/validate-set';

export type SaveOutcome = {
	setId: number | null,
	errors: ValidationError[],
};

/**
 * One index of the address of a refusal. The server spells it as a number, and the binder of the
 * kernel is free to hand a number over as a string of digits: an address lost to that difference
 * would turn a refusal that names its rule into a refusal of the whole set, and the employee would
 * be left looking for it. Anything that is not a place in a list - a fraction, a negative, a word -
 * names no rule and no group, and is left to the notification.
 */
function readIndex(value: unknown): number | null
{
	const index = Type.isNumber(value) || (Type.isStringFilled(value) && /^\d+$/.test(value as string))
		? Number(value)
		: Number.NaN
	;

	return Number.isInteger(index) && index >= 0 ? index : null;
}

/**
 * Where a refusal of the server belongs: the rule, the group inside it and the condition inside that,
 * as deep as the refusal reaches. A level the refusal is not about is null - a refusal about the rule
 * itself names no group - and a refusal about the set as a whole names nothing at all and goes to the
 * employee as a notification.
 *
 * The addresses of both sources of a refusal mean the same thing, so one screen shows them one way.
 * The set travels in the order it is parsed and drawn in - `mapSetToDto` sends the rules through
 * `orderRules` and the groups and the conditions in the order they lie in - and the server addresses
 * the arrays it was sent, so the place it names is the place the check of the editor names too.
 */
function placeServerError(error: ServerError): ValidationError | null
{
	const placement = error.customData as {
		ruleIndex?: unknown,
		groupIndex?: unknown,
		conditionIndex?: unknown,
	} | null;

	const ruleIndex = readIndex(placement?.ruleIndex);
	if (ruleIndex === null)
	{
		return null;
	}

	return {
		ruleIndex,
		groupIndex: readIndex(placement?.groupIndex),
		conditionIndex: readIndex(placement?.conditionIndex),
		field: error.code,
		message: error.message,
	};
}

/**
 * What a refusal sounds like. An error about the set as a whole speaks for itself; an error addressed
 * to a rule is marked on the card of that rule, and the notification says where to look - a save that
 * did not happen is never left to the employee to guess at.
 */
function refusalText(errors: ValidationError[]): string
{
	const common = errors.find((error: ValidationError) => error.ruleIndex === null);

	return common?.message ?? (Loc.getMessage('BIZPROC_APPROVAL_RULES_ERROR_RULES_INVALID') ?? '');
}

/**
 * Writes the set whole. The check of the editor runs first and only to spare the employee a round
 * trip: a set that passes it is checked again by the server, which is the one that decides.
 */
export async function saveSet(
	set: RuleSet,
	fieldsByType: Map<string, DocumentField[]> = new Map(),
): Promise<SaveOutcome>
{
	const checked = validate(set, fieldsByType);
	if (!checked.valid)
	{
		notifyError(refusalText(checked.errors));

		return { setId: null, errors: checked.errors };
	}

	try
	{
		return { setId: await Backend.save(set), errors: [] };
	}
	catch (error)
	{
		const errors = error instanceof BackendError ? error.errors : [];
		const placed = errors
			.map((serverError: ServerError) => placeServerError(serverError))
			.filter((placedError): placedError is ValidationError => placedError !== null)
		;

		notifyError(placed.length === 0 ? (errors[0]?.message ?? '') : refusalText(placed));

		return { setId: null, errors: placed };
	}
}
