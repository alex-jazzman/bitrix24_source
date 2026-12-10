import { type LinkToken } from 'ui.link-parser';

import { type LinkMatch, toMatch } from './link-match';
import { type TextReadings } from './link-parser-reading';

/**
 * A run of text read as a whole, which answers what is left of it from any offset on without reading it again:
 * lexical matches a run and then its tails, and goes on with what is left after each link in a later transform.
 * The answer is the token of the whole run, as the BBCode parser reads the run, not of the tail read alone.
 */
export class RunReading
{
	readonly text: string;
	readonly #readings: TextReadings;
	#tokens: LinkToken[] | null = null;
	// where the last search ended up, for the offsets that only grow as lexical goes along the run
	#lastOffset: number = -1;
	#lastIndex: number = 0;

	constructor(text: string, readings: TextReadings)
	{
		this.text = text;
		this.#readings = readings;
	}

	/**
	 * The first link that begins at the offset or after it and before the end, read alone the same and, with
	 * isOutside, which it says is outside of whatever is to be skipped; its index is counted from the offset.
	 */
	linkFrom(offset: number, isOutside?: (start: number, end: number) => boolean, end: number = Infinity): LinkMatch
	{
		const tokens = this.#getTokens();
		let index = offset >= this.#lastOffset && this.#lastOffset !== -1
			? this.#advance(tokens, this.#lastIndex, offset)
			: firstStartingAt(tokens, offset)
		;
		this.#lastOffset = offset;
		this.#lastIndex = index;

		// the tokens are in order: none after the first one past the end begins before it
		for (; index < tokens.length && tokens[index].start < end; index++)
		{
			const token = tokens[index];
			if (this.#readings.isLink(token) && (isOutside === undefined || isOutside(token.start, token.end)))
			{
				return toMatch(token, offset);
			}
		}

		return null;
	}

	#advance(tokens: LinkToken[], from: number, offset: number): number
	{
		let index = from;
		while (index < tokens.length && tokens[index].start < offset)
		{
			index++;
		}

		return index;
	}

	#getTokens(): LinkToken[]
	{
		if (this.#tokens === null)
		{
			this.#tokens = this.#readings.tokensOf(this.text);
		}

		return this.#tokens;
	}
}

/** The index of the first token that begins at the offset or after it, found by bisection. */
function firstStartingAt(tokens: LinkToken[], offset: number): number
{
	let low = 0;
	let high = tokens.length;
	while (low < high)
	{
		const middle = Math.floor((low + high) / 2);
		if (tokens[middle].start < offset)
		{
			low = middle + 1;
		}
		else
		{
			high = middle;
		}
	}

	return low;
}
