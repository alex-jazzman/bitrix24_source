import { Type } from 'main.core';
import { type Block, type Item } from '../../types';

// States the leading constant is checked against: filled with anything, filled with an exact value, or
// filled with a value that provides the named capability - the field type answers what its value provides.
export const VISIBILITY_STATES: { [string]: string } = Object.freeze({
	FILLED: 'filled',
	EQUALS: 'equals',
	PROVIDES: 'provides',
});

/**
 * A list of values is empty when every row of it is: getPreparedDataForRequest drops empty rows, so a
 * list of blank rows reaches the server as no value at all.
 */
export function isValueEmpty(value: any): boolean
{
	if (Type.isArray(value))
	{
		return value.every((item) => isValueEmpty(item));
	}

	const stringValue = (value ?? '').toString();

	return stringValue.trim().length === 0;
}

function matchesValue(leadingValue: any, expected: any): boolean
{
	if (Type.isArray(leadingValue))
	{
		return leadingValue.some((item) => matchesValue(item, expected));
	}

	return (leadingValue ?? '').toString() === (expected ?? '').toString();
}

/**
 * What the value of the leading constant provides, as its field type answered: a list of capability
 * codes, null while the answer is still on its way, and no entry at all when nothing was asked or the
 * answer never came. The last case shows the item - a field lost to an unanswered request would take
 * the setting away from the user, while an extra field only asks something the report ignores.
 */
function providesCapability(provisions: { [key: string]: ?Array<string> }, constantId: string, code: any): boolean
{
	if (!Object.hasOwn(provisions, constantId))
	{
		return true;
	}

	const provided = provisions[constantId];

	return Type.isArray(provided) ? provided.includes((code ?? '').toString()) : false;
}

/**
 * Whether a form item is shown. An item declaring no condition is always shown; a declared one reads
 * the value of the leading constant, so the answer follows what the user has entered by now and
 * changes as they type. The condition is authored in the template and travels in the settings of the
 * constant, which the template carries to the form verbatim.
 */
export function isItemVisible(
	item: Item,
	formData: { [key: string]: any },
	provisions: { [key: string]: ?Array<string> } = {},
): boolean
{
	const condition = item.settings?.visibleWhen;
	if (!Type.isPlainObject(condition) || !Type.isStringFilled(condition.constantId))
	{
		return true;
	}

	const leadingValue = formData[condition.constantId];
	if (isValueEmpty(leadingValue))
	{
		return false;
	}

	if (condition.state === VISIBILITY_STATES.EQUALS)
	{
		return matchesValue(leadingValue, condition.value);
	}

	if (condition.state === VISIBILITY_STATES.PROVIDES)
	{
		return providesCapability(provisions, condition.constantId, condition.value);
	}

	return true;
}

export function getVisibleItems(
	block: Block,
	formData: { [key: string]: any },
	provisions: { [key: string]: ?Array<string> } = {},
): Array<Item>
{
	return block.items.filter((item) => isItemVisible(item, formData, provisions));
}
