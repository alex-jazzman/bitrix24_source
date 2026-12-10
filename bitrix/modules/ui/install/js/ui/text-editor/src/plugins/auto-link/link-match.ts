import { type LinkMatcher } from 'ui.lexical.link';
import { type LinkToken } from 'ui.link-parser';

export type LinkMatch = ReturnType<LinkMatcher>;

/** The answer to lexical for a token of the parser, its index counted from the offset. */
export function toMatch(token: LinkToken, offset: number): NonNullable<LinkMatch>
{
	return {
		index: token.start - offset,
		length: token.value.length,
		text: token.value,
		url: token.href,
		attributes: { target: '_blank' },
	};
}
