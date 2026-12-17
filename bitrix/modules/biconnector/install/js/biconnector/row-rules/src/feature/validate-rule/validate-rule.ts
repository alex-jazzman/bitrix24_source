import type {
	DraftErrors,
	Field,
	RuleValue,
} from '../../model/rule/types';

export type ValidatedDraft = {
	tableCode: string,
	fieldCode: string,
	values: RuleValue[],
};

const INT = /^(-?)(\d+)$/;
const INT64_MAX = '9223372036854775807';
const INT64_MIN_ABS = '9223372036854775808';
const DOUBLE = /^-?\d+(\.\d+)?$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;

/**
 * An integer within the 64-bit range of the server, leading zeros allowed as the server drops them.
 * Digits are compared as strings: Number loses precision on such values.
 */
function isInt64(value: string, isPositive: boolean): boolean
{
	const match = INT.exec(value);
	if (match === null || (isPositive && match[1] === '-'))
	{
		return false;
	}

	const digits = match[2].replace(/^0+(?=\d)/, '');
	if (isPositive && digits === '0')
	{
		return false;
	}

	const limit = match[1] === '-' ? INT64_MIN_ABS : INT64_MAX;

	return digits.length < limit.length || (digits.length === limit.length && digits <= limit);
}

// setUTCFullYear keeps the years 0-99 as they are: Date.UTC would read them as 1900-1999.
function isCalendarDate(year: string, month: string, day: string): boolean
{
	const date = new Date(0);
	date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));

	return date.getUTCFullYear() === Number(year)
		&& date.getUTCMonth() === Number(month) - 1
		&& date.getUTCDate() === Number(day);
}

function isDate(value: string): boolean
{
	const match = DATE.exec(value);

	return match !== null && isCalendarDate(match[1], match[2], match[3]);
}

function isDateTime(value: string): boolean
{
	const match = DATETIME.exec(value);

	return match !== null
		&& isCalendarDate(match[1], match[2], match[3])
		&& Number(match[4]) < 24
		&& Number(match[5]) < 60
		&& Number(match[6]) < 60;
}

const TRIMMED_TYPES: ReadonlySet<string> = new Set(['int', 'double', 'date', 'datetime']);

type KindOfField = Pick<Field, 'type' | 'kind'>;

/**
 * A constant of the column is an ID of an employee or a department.
 */
export function holdsPersonId(field: Pick<Field, 'kind'>): boolean
{
	return field.kind === 'employee' || field.kind === 'department';
}

/**
 * Spaces around a number, a date or an ID carry nothing and come with a paste, so they are dropped.
 * A free string is kept as typed: the server tells "abc" from "abc ".
 */
export function normalizeConstant(value: string, field: KindOfField): string
{
	const isTrimmed = holdsPersonId(field) || TRIMMED_TYPES.has(field.type);

	return isTrimmed ? value.trim() : value;
}

/**
 * The key two constants of a rule are the same by, as the server compares them: a free string ignores the case,
 * a dictionary code and the other types match exactly.
 */
export function constantCanon(value: string, field: Pick<Field, 'type' | 'kind'>): string
{
	return field.type === 'string' && field.kind === '' ? value.toLowerCase() : value;
}

export function normalizeValues(values: RuleValue[], field: KindOfField | null): RuleValue[]
{
	if (field === null)
	{
		return values;
	}

	return values.map((value) => {
		if (value.type !== 'constant')
		{
			return value;
		}

		const normalized = normalizeConstant(value.value, field);

		return normalized === value.value ? value : { ...value, value: normalized };
	});
}

/**
 * The kind of the field goes first: an employee or a department constant is a positive integer ID
 * whatever the field type is (a department field has the `string` type).
 */
export function isConstantValid(value: string, field: KindOfField): boolean
{
	if (holdsPersonId(field))
	{
		return isInt64(value, true);
	}

	switch (field.type)
	{
		case 'int':
			return isInt64(value, false);
		case 'double':
			return DOUBLE.test(value);
		case 'date':
			return isDate(value);
		case 'datetime':
			return isDateTime(value);
		default:
			return value.trim() !== '';
	}
}

/**
 * A department is told by its ID.
 */
export function isValueValid(value: RuleValue, field: KindOfField): boolean
{
	switch (value.type)
	{
		case 'constant':
			return isConstantValid(value.value, field);
		case 'department':
			return field.kind === 'employee' && isInt64(value.value, true);
		default:
			return true;
	}
}

export function validateDraft(draft: ValidatedDraft, field: Field | null): DraftErrors
{
	const errors: DraftErrors = {};
	if (draft.tableCode === '')
	{
		errors.tableCode = { code: 'required' };
	}

	if (draft.fieldCode === '')
	{
		errors.fieldCode = { code: 'required' };
	}

	if (draft.values.length === 0)
	{
		errors.values = { code: 'required' };

		return errors;
	}

	const invalidIndex = field === null ? -1 : draft.values.findIndex((value) => !isValueValid(value, field));
	if (invalidIndex >= 0)
	{
		errors.values = { code: 'invalid', index: invalidIndex };
	}
	else if (field?.isSingleValue === true && draft.values.length > 1)
	{
		// The values are kept: the user chooses which one stays.
		errors.values = { code: 'single_many' };
	}

	return errors;
}

export function isDraftComplete(draft: ValidatedDraft): boolean
{
	return draft.tableCode !== ''
		&& draft.fieldCode !== ''
		&& draft.values.length > 0;
}
