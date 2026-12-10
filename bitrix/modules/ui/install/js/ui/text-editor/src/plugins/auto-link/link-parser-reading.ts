import { isAllowedUrl, sanitizeUrl } from 'ui.bbcode.parser';
import { LinkParser, type LinkParserToken, type LinkToken } from 'ui.link-parser';

import { type LinkMatch, toMatch } from './link-match';
import { RunReading } from './run-reading';

// Where lexical lets a link begin and end: the edges of a match, and the neighbours that keep an auto-link or take
// it off. Where an address itself begins and ends is up to the parser; this only keeps a link off a word it is
// glued to. Wider than the lexical default (/[.,;\s]/) by brackets, the punctuation and the quotes ui.link-parser
// leaves out of a link, so that `Правда https://example.com?` or `«пример.рф»` are linked (decision 2026-10-14).
export const SEPARATOR = /[\s(),.;[\]!?:"'«»“”„<>*_~|…]/;

// The same parser the BBCode links are made with, with its defaults.
const parser = new LinkParser();

/** The url policy of ui.bbcode.parser takes the href as the value of a tag, unchanged. */
export function isAcceptedHref(href: string): boolean
{
	return isAllowedUrl(href) && sanitizeUrl(href) === href;
}

function isLinkToken(token: LinkParserToken): token is LinkToken
{
	return token.type === 'url' || token.type === 'email';
}

/**
 * How ui.link-parser reads the texts of one update of the editor. Every distinct text is parsed once: the run of
 * text auto-linking matches, the text of a link being edited, a short run between two links. A link is a token of
 * the parser whose href the url policy takes and that reads the same when its text is read alone: lexical reads
 * the text of an auto-link alone on every edit of it and takes the link off when that gives another token.
 */
export class TextReadings
{
	// the url and e-mail tokens of each text read
	#tokens: Map<string, LinkToken[]> = new Map();
	// whether a token is a link: its href taken by the url policy, and the token read alone the same
	#isLink: WeakMap<LinkToken, boolean> = new WeakMap();

	/** The first link of the text read alone, or null. */
	alone(text: string): LinkMatch
	{
		const token = this.tokensOf(text).find((candidate: LinkToken): boolean => this.isLink(candidate));

		return token === undefined ? null : toMatch(token, 0);
	}

	/** Every url and e-mail token of the text read alone, links or not, in order. */
	tokens(text: string): Array<NonNullable<LinkMatch>>
	{
		return this.tokensOf(text).map((token: LinkToken): NonNullable<LinkMatch> => toMatch(token, 0));
	}

	/** The reading of a run of text, parsed when it is first asked. */
	run(text: string): RunReading
	{
		return new RunReading(text, this);
	}

	clear(): void
	{
		this.#tokens.clear();
	}

	/**
	 * Whether the token makes a link: the url policy takes its href, and its text read alone gives the token
	 * itself, all of the text and the same href.
	 */
	isLink(token: LinkToken): boolean
	{
		let isLink = this.#isLink.get(token);
		if (isLink === undefined)
		{
			const own = isAcceptedHref(token.href)
				? this.tokensOf(token.value).find((candidate: LinkToken): boolean => isAcceptedHref(candidate.href))
				: undefined
			;
			isLink = own !== undefined
				&& own.start === 0
				&& own.end === token.value.length
				&& own.href === token.href
			;
			this.#isLink.set(token, isLink);
		}

		return isLink;
	}

	/** The url and e-mail tokens of the text, parsed once per text. */
	tokensOf(text: string): LinkToken[]
	{
		let tokens = this.#tokens.get(text);
		if (tokens === undefined)
		{
			tokens = parser.parse(text).filter((token: LinkParserToken): boolean => isLinkToken(token)) as LinkToken[];
			this.#tokens.set(text, tokens);
		}

		return tokens;
	}
}
