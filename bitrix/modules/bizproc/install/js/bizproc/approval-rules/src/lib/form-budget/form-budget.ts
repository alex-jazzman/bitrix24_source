import { Type } from 'main.core';

/**
 * What a write costs the transport. A payload leaves the editor as ordinary form fields - the actions
 * of the controller declare their parameters, and the binder of the kernel fills a declared parameter
 * out of POST alone - so a nested payload turns into a flat list of fields in the bracket notation of
 * php, one field per scalar.
 *
 * Php stops reading a form at `max_input_vars` and says nothing: the tail of the request simply does
 * not arrive. That is why the count is taken before the request leaves - a set that cannot be carried
 * whole is refused to the employee rather than written cut short.
 *
 * The count follows `BX.ajax.prepareData` (`main/install/js/main/core/core_ajax.js`) field for field:
 * a list and an object leave as many fields as they hold scalars, and an empty one leaves none at all.
 */
export function countFormFields(payload: unknown): number
{
	if (Type.isObjectLike(payload))
	{
		return Object.values(payload).reduce(
			(total: number, value: unknown) => total + countFormFields(value),
			0,
		);
	}

	// an empty value is walked into as an object and leaves no field behind
	return Type.isNull(payload) ? 0 : 1;
}
