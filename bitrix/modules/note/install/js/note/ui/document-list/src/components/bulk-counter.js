import { Loc } from 'main.core';

const PLACEHOLDER = /(#COUNT#|#BASES#)/;

/**
 * The phrase of the bulk actions counter, cut into pieces: the numbers stand out the way the counter
 * of the design-system panel prints them. That counter knows only a bare number, and a number is the
 * wrong answer twice over. Under the "select all" latch the action takes the whole section, the pages
 * not loaded yet included, so the number of loaded cards is not the volume of the action and moves
 * while the same selection pages in - the counter says "all selected" instead. A base is one unit of
 * the operation however many cards lie under it, so the phrase says what part of the units is bases,
 * or the reader counts the ticks in the list and the counter argues with them.
 */
export function resolveBulkCounter(
	{ count, bases = 0, allSelected = false }: { count: number, bases?: number, allSelected?: boolean },
): Array<{ text: string, value: boolean }>
{
	if (allSelected)
	{
		return split(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED_ALL') || '', {});
	}

	const units = Number(count) || 0;
	const picked = Number(bases) || 0;
	if (picked > 0)
	{
		return picked === units
			? split(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED_BASES') || '', { '#COUNT#': picked })
			: split(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED_MIXED') || '', {
				'#COUNT#': units,
				'#BASES#': picked,
			});
	}

	return split(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECTED') || '', { '#COUNT#': units });
}

function split(template: string, values: { [placeholder: string]: number }): Array<{ text: string, value: boolean }>
{
	return template
		.split(PLACEHOLDER)
		.filter((piece) => piece !== '')
		.map((piece) => (
			Object.prototype.hasOwnProperty.call(values, piece)
				? { text: String(values[piece]), value: true }
				: { text: piece, value: false }
		));
}
