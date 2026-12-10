/** The marks that split the whole part of a number from its fraction and group its digits. */
export type NumberSeparators = {
	decimal: string,
	group: string,
};

const MARKS = /[.,]/g;
// A space of any width and an apostrophe only ever group the digits.
const GROUP_ONLY = /[\s'\u2019]/g;

/** The separators of the culture of the page, the one the grid formats sums in. */
export function getCultureSeparators(locale?: string): NumberSeparators
{
	const separators = { decimal: '.', group: ',' };
	try
	{
		const parts = new Intl.NumberFormat(locale ?? (document.documentElement.lang || undefined)).formatToParts(12345.6);
		parts.forEach((part: Intl.NumberFormatPart): void => {
			if (part.type === 'decimal' || part.type === 'group')
			{
				separators[part.type] = part.value;
			}
		});
	}
	catch
	{
		// An unknown locale keeps the separators of the code.
	}

	return separators;
}

/**
 * The separators a shown sum uses, told by the amount it stands for: a currency writes its sums its own way,
 * whatever the culture of the page is. The page culture fills in what the sum does not show.
 */
export function readSeparators(text: string, amount: number, culture: NumberSeparators): NumberSeparators
{
	// The digits and the marks between them: the sign of the currency stays out, even with a point in it.
	const number = /\d(?:.*\d)?/s.exec(text)?.[0] ?? '';
	const marks = [...new Set(number.replaceAll(/\d/g, ''))];
	let decimal: string | null = null;
	let group: string | null = null;
	marks.forEach((mark: string): void => {
		const pieces = number.split(mark);
		const fraction = pieces.length === 2 ? pieces[1].replaceAll(/\D/g, '') : '';
		const whole = pieces[0].replaceAll(/\D/g, '');
		// The sum may be rounded to the digits it shows.
		const isDecimal = fraction !== '' && Math.abs(Number(`${whole}.${fraction}`) - Math.abs(amount)) < 10 ** -fraction.length;
		if (isDecimal)
		{
			decimal = mark;
		}
		else
		{
			group = mark;
		}
	});

	const result = { decimal: decimal ?? culture.decimal, group: group ?? culture.group };
	if (result.decimal === result.group)
	{
		// The shown sum took the mark the culture has for the other role.
		if (decimal === null)
		{
			result.decimal = result.group === ',' ? '.' : ',';
		}
		else
		{
			result.group = '';
		}
	}

	return result;
}

/** A number as the editor offers it for typing: the decimal mark of the culture, no groups. */
export function writeNumber(value: number, separators: NumberSeparators): string
{
	return String(value).replace('.', separators.decimal);
}

type Roles = {
	decimal: string | null,
	group: string | null,
};

/**
 * What the marks of a typed number stand for. Two kinds of marks are groups and the fraction after them;
 * one mark met more than once groups the digits. A single mark goes by the separators, and when they do
 * not know it, it is a decimal mark unless three digits follow it, which a group has too.
 */
function getRoles(body: string, separators: NumberSeparators): Roles | null
{
	const marks = body.match(MARKS) ?? [];
	const kinds = [...new Set(marks)];
	if (kinds.length === 0)
	{
		return { decimal: null, group: null };
	}

	if (kinds.length === 2)
	{
		const decimal = marks[marks.length - 1];

		return { decimal, group: kinds.find((mark: string): boolean => mark !== decimal) ?? null };
	}

	const mark = kinds[0];
	if (marks.length > 1 || (mark === separators.group && mark !== separators.decimal))
	{
		return { decimal: null, group: mark };
	}

	if (mark === separators.decimal || body.length - body.indexOf(mark) - 1 !== 3)
	{
		return { decimal: mark, group: null };
	}

	return null;
}

/** The digits of a whole part, its groups checked: three digits each, a shorter one first. */
function ungroup(whole: string, group: string | null): string | null
{
	if (group === null)
	{
		return /^\d*$/.test(whole) ? whole : null;
	}

	const chunks = whole.split(group);
	const isGrouped = chunks.every((chunk: string, index: number): boolean => {
		return (index === 0 ? /^\d{1,3}$/ : /^\d{3}$/).test(chunk);
	});

	return isGrouped ? chunks.join('') : null;
}

/**
 * A typed number read by the separators: null for an empty text, NaN for one that is no number or reads
 * two ways, as «3.000» where the point is neither the decimal mark nor the group one.
 */
export function parseNumber(text: string, separators: NumberSeparators): number | null
{
	const compact = text.replaceAll(GROUP_ONLY, '').replace('\u2212', '-');
	if (compact === '')
	{
		return null;
	}

	const match = /^([+-]?)([\d.,]+)$/.exec(compact);
	if (!match)
	{
		return Number.NaN;
	}

	const [, sign, body] = match;
	const roles = getRoles(body, separators);
	const pieces = roles?.decimal ? body.split(roles.decimal) : [body];
	if (!roles || pieces.length > 2)
	{
		return Number.NaN;
	}

	const [whole, fraction = ''] = pieces;
	const digits = ungroup(whole, roles.group);
	if (digits === null || !/^\d*$/.test(fraction) || (digits === '' && fraction === ''))
	{
		return Number.NaN;
	}

	return Number(`${sign}${digits || '0'}.${fraction || '0'}`);
}
