/**
 * Results kept by one check at most. The 3500 most frequent Chinese characters cover about 99.5% of modern text,
 * and common Japanese kanji with kana or common Hangul syllables are fewer, so an ordinary text fits.
 * A text with more distinct code points drops the results and fills them again.
 */
export const CODE_POINT_CACHE_LIMIT: number = 4096;

/**
 * A pure check of a code point that keeps its results. Unicode property patterns are slow,
 * while a text repeats few distinct characters.
 */
export class CodePointCheck
{
	readonly #check: (ch: number) => boolean;
	readonly #results: Map<number, boolean> = new Map();

	static pattern(pattern: RegExp): CodePointCheck
	{
		return new CodePointCheck((ch: number): boolean => pattern.test(String.fromCodePoint(ch)));
	}

	constructor(check: (ch: number) => boolean)
	{
		this.#check = check;
	}

	test(ch: number): boolean
	{
		let result = this.#results.get(ch);
		if (result === undefined)
		{
			result = this.#check(ch);
			if (this.#results.size >= CODE_POINT_CACHE_LIMIT)
			{
				this.#results.clear();
			}

			this.#results.set(ch, result);
		}

		return result;
	}
}
