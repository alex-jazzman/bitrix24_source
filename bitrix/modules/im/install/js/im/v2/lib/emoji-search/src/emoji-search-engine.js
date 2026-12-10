import { Type } from 'main.core';

import { normalizeEmojiKey } from './emoji-normalizer';
import { normalizeQuery, normalizeText } from './text-normalizer';

import type { NormalizedText } from './text-normalizer';

export type EmojiSearchResult = {
	key: string,
	symbol: string,
	accessibleName: string,
	catalogOrder: number,
	rank: number,
	exactMatch: boolean,
};

type SearchableLocale = {
	locale: string,
	normalizedName: string,
	foldedName: string,
	normalizedKeywords: string[],
	foldedKeywords: string[],
	words: string[],
	foldedWords: string[],
};

type IndexEntry = {
	key: string,
	symbol: string,
	accessibleName: string,
	catalogOrder: number,
	locales: SearchableLocale[],
};

type LocaleMatch = {
	rank: number,
	exact: boolean,
};

const shareIdentical = (exact: string[], folded: string[]): string[] => {
	return folded.every((value, index) => value === exact[index]) ? exact : folded;
};

const buildSearchableLocale = (tuple: string[], locale: string): SearchableLocale => {
	const [, shortName, ...keywords] = tuple;
	const normalizedName = normalizeText(shortName, locale);
	const normalizedKeywords = keywords.map((keyword) => normalizeText(keyword, locale));
	const keywordPhrases = normalizedKeywords.map((keyword) => keyword.phrase);
	const foldedKeywordPhrases = normalizedKeywords.map((keyword) => keyword.foldedPhrase);
	const words = [normalizedName.tokens, ...normalizedKeywords.map((keyword) => keyword.tokens)].flat();
	const foldedWords = [
		normalizedName.foldedTokens,
		...normalizedKeywords.map((keyword) => keyword.foldedTokens),
	].flat();

	return {
		locale,
		normalizedName: normalizedName.phrase,
		foldedName: normalizedName.foldedPhrase,
		normalizedKeywords: keywordPhrases,
		foldedKeywords: shareIdentical(keywordPhrases, foldedKeywordPhrases),
		words,
		foldedWords: shareIdentical(words, foldedWords),
	};
};

const matchesEveryToken = (tokens: string[], words: string[]): boolean => {
	return tokens.every((token) => words.some((word) => word.startsWith(token)));
};

// Folding kept both sides as they were — always so in `en` — and then the folded pass can only
// repeat what the exact one already answered. Unchanged forms are the very same arrays and strings,
// so one reference check per locale drops that second pass.
const isFoldingIdle = (normalizedQuery: NormalizedText, searchable: SearchableLocale): boolean => {
	return normalizedQuery.foldedTokens === normalizedQuery.tokens && searchable.foldedWords === searchable.words;
};

// Exact and folded forms are tried in that order inside every rank, so a query typed with the CLDR
// letters wins over a simplified one while rank still means the same three kinds of match.
const findMatch = (normalizedQuery: NormalizedText, searchable: SearchableLocale): ?LocaleMatch => {
	if (normalizedQuery.tooLong || normalizedQuery.tokens.length === 0)
	{
		return null;
	}

	const foldingMatters = !isFoldingIdle(normalizedQuery, searchable);

	if (normalizedQuery.phrase === searchable.normalizedName)
	{
		return { rank: 1, exact: true };
	}

	if (foldingMatters && normalizedQuery.foldedPhrase === searchable.foldedName)
	{
		return { rank: 1, exact: false };
	}

	if (searchable.normalizedKeywords.includes(normalizedQuery.phrase))
	{
		return { rank: 2, exact: true };
	}

	if (foldingMatters && searchable.foldedKeywords.includes(normalizedQuery.foldedPhrase))
	{
		return { rank: 2, exact: false };
	}

	if (matchesEveryToken(normalizedQuery.tokens, searchable.words))
	{
		return { rank: 3, exact: true };
	}

	if (foldingMatters && matchesEveryToken(normalizedQuery.foldedTokens, searchable.foldedWords))
	{
		return { rank: 3, exact: false };
	}

	return null;
};

const compareMatches = (left: LocaleMatch, right: LocaleMatch): number => {
	return left.rank - right.rank || Number(right.exact) - Number(left.exact);
};

export class EmojiSearchEngine
{
	#entries: IndexEntry[];
	#queryLocales: string[];

	constructor(
		visibleCatalog: Array<string | { symbol: string }>,
		datasets: {[locale: string]: string[][]},
		localLocale: ?string,
	)
	{
		const catalogByKey = new Map();
		visibleCatalog.forEach((catalogItem, catalogOrder) => {
			const symbol = Type.isString(catalogItem) ? catalogItem : catalogItem.symbol;
			const key = normalizeEmojiKey(symbol);
			if (!catalogByKey.has(key))
			{
				catalogByKey.set(key, { symbol, catalogOrder });
			}
		});

		const tuplesByLocale = new Map();
		Object.entries(datasets).forEach(([locale, tuples]) => {
			tuplesByLocale.set(locale, new Map(tuples.map((tuple) => [normalizeEmojiKey(tuple[0]), tuple])));
		});

		this.#queryLocales = ['en'];
		if (localLocale && localLocale !== 'en' && datasets[localLocale])
		{
			this.#queryLocales.push(localLocale);
		}

		this.#entries = [];
		catalogByKey.forEach(({ symbol, catalogOrder }, key) => {
			const englishTuple = tuplesByLocale.get('en')?.get(key);
			if (!englishTuple)
			{
				return;
			}

			const localTuple = localLocale && localLocale !== 'en'
				? tuplesByLocale.get(localLocale)?.get(key)
				: null
			;
			const searchableLocales = [buildSearchableLocale(englishTuple, 'en')];
			if (localTuple)
			{
				searchableLocales.push(buildSearchableLocale(localTuple, localLocale));
			}

			this.#entries.push({
				key,
				symbol,
				catalogOrder,
				accessibleName: localTuple?.[1] ?? englishTuple[1],
				locales: searchableLocales,
			});
		});
	}

	search(query: string): { effective: boolean, results: EmojiSearchResult[] }
	{
		const normalizedQueries = new Map(
			this.#queryLocales.map((locale) => [locale, normalizeQuery(query, locale)]),
		);
		const tooLong = [...normalizedQueries.values()].some((normalized) => normalized.tooLong);
		const effective = tooLong
			|| [...normalizedQueries.values()].some((normalized) => normalized.tokens.length > 0)
		;
		if (!effective || tooLong)
		{
			return { effective, results: [] };
		}

		const results = [];
		this.#entries.forEach((entry) => {
			const matches = entry.locales
				.map((searchable) => {
					const normalizedQuery = normalizedQueries.get(searchable.locale);

					return normalizedQuery ? findMatch(normalizedQuery, searchable) : null;
				})
				.filter((match) => match !== null)
				.sort(compareMatches)
			;
			if (matches.length === 0)
			{
				return;
			}

			results.push({
				key: entry.key,
				symbol: entry.symbol,
				accessibleName: entry.accessibleName,
				catalogOrder: entry.catalogOrder,
				rank: matches[0].rank,
				exactMatch: matches[0].exact,
			});
		});

		results.sort((left, right) => {
			return left.rank - right.rank
				|| Number(right.exactMatch) - Number(left.exactMatch)
				|| left.catalogOrder - right.catalogOrder
			;
		});

		return { effective: true, results };
	}
}
