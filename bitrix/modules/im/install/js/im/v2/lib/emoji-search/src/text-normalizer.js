import { foldDiacritics } from './diacritic-folding';

export const MAX_QUERY_CODE_POINTS = 128;

const WORD_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;

export type NormalizedText = {
	phrase: string,
	tokens: string[],
	foldedPhrase: string,
	foldedTokens: string[],
	tooLong: boolean,
};

// Folding leaves most texts untouched — always in `en` — so the unchanged result is returned as the
// very same array and the index keeps one copy of it instead of two.
const foldTokens = (tokens: string[], locale: string): string[] => {
	const folded = tokens.map((token) => foldDiacritics(token, locale));

	return folded.every((token, index) => token === tokens[index]) ? tokens : folded;
};

export const normalizeText = (text: string, locale: string): NormalizedText => {
	const normalized = text.normalize('NFKC').toLocaleLowerCase(locale);
	const tokens = normalized.match(WORD_PATTERN) ?? [];
	const foldedTokens = foldTokens(tokens, locale);
	const phrase = tokens.join(' ');

	return {
		phrase,
		tokens,
		foldedPhrase: foldedTokens === tokens ? phrase : foldedTokens.join(' '),
		foldedTokens,
		tooLong: false,
	};
};

export const normalizeQuery = (query: string, locale: string): NormalizedText => {
	if ([...query].length > MAX_QUERY_CODE_POINTS)
	{
		return { phrase: '', tokens: [], foldedPhrase: '', foldedTokens: [], tooLong: true };
	}

	return normalizeText(query, locale);
};
