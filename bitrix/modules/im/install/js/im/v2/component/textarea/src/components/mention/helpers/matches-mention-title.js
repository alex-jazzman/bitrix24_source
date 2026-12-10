import { Utils } from 'im.v2.lib.utils';

const collator = new Intl.Collator(undefined, { sensitivity: 'base' });
const COMBINING_MARKS = /\p{M}/gu;

/**
 * The letters of a text, as many as a reader would count. The marks a letter carries are dropped
 * instead of being counted: the rule ignores diacritics anyway, and a mark left in makes one letter
 * count as two. Composing first is not enough for that - 'Б' with a stress mark has no composed form
 * at all, and counting its mark would take 'Ба' out of 'Барлығы' for a query of a single letter. What
 * is left is composed back, so that a script decomposed into letters rather than marks - Hangul - is
 * counted by its syllables again.
 */
function lettersOf(text: string): string[]
{
	return [...text.normalize('NFD').replace(COMBINING_MARKS, '').normalize('NFC')];
}

/**
 * Whether what has been typed opens the title of a mention row: the query has to be the beginning of one
 * of the words of the title. An empty query opens no title.
 *
 * The rule follows the one the module already matches people by locally - `LocalSearch#doesItemMatchQuery`
 * (`im.v2.lib.search`, `src/local-search.js`), down to the collator - but it is a copy with a difference,
 * not the same rule: `LocalSearch` splits the query into words as well and wants every one of them
 * matched, while here the query is one word. Typing into an open popup does let a space into the query
 * (`MentionDetector` checks only its first symbol then), and a query with a space inside opens no title.
 *
 * The direction is part of the rule and not an implementation detail: the beginning is the query, so
 * 'vsevolod' does not open the title 'All'. The comparison ignores case and diacritics on its own, which
 * is why nothing is lowercased here.
 */
export function matchesMentionTitle(query: string, title: string): boolean
{
	// The opening of a word is cut by letters and not by UTF-16 code units: an emoji takes two units,
	// a letter with a mark takes two as well, and a cut by their number would take 'Al' out of 'Alle'
	// for a query of a single letter and match nothing. A query of marks alone opens no title either.
	const queryLetters = lettersOf(query);

	if (queryLetters.length === 0)
	{
		return false;
	}

	const strippedQuery = queryLetters.join('');

	return Utils.text.getWordsFromString(title).some((word) => {
		const opening = lettersOf(word).slice(0, queryLetters.length).join('');

		return collator.compare(strippedQuery, opening) === 0;
	});
}
