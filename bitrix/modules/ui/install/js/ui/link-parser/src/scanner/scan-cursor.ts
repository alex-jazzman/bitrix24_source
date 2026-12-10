import { TextParser, type TokenTree } from 'ui.text-parser';
import { BracketBalance } from './bracket-balance';
import { CharClass } from './char-class';

// A scheme glued after these characters is a part of a path, a parameter or another scheme, as in `git+https:`.
const SCHEME_GLUE: Set<number> = new Set([...'/@+_~%=&'].map((char) => char.codePointAt(0) as number));
const COLON: number = 0x3A;
const APOSTROPHE: number = 0x27;
const LINE_FEED: number = 0x0A;
const CARRIAGE_RETURN: number = 0x0D;
const SCHEME_NAME_PATTERN: RegExp = /^[a-z][\d+.a-z-]*$/;
// Enough UTF-16 units to hold the last code point before the cursor.
const EMOJI_LOOKBEHIND: number = 2;
const SURROGATE_FIRST: number = 0xD800;
const SURROGATE_LAST: number = 0xDFFF;
const DOT: number = 0x2E;
const AT: number = 0x40;
// ASCII characters that are in no host label, email local part or domain: controls, space and these symbols.
const WORD_STOP_SYMBOLS: Set<number> = new Set([...'"(),:;<>[\\]'].map((char) => char.codePointAt(0) as number));
const WORD_STOPS: Uint8Array = new Uint8Array(0x80).map((_, ch) => {
	return ch <= 0x20 || ch === 0x7F || WORD_STOP_SYMBOLS.has(ch) ? 1 : 0;
});

/**
 * Flags of `ScanCursor.wordFlags()`: the word has a dot or `@` at or after the position asked.
 */
export const WORD_HAS_DOT: number = 1;
export const WORD_HAS_AT: number = 2;

/**
 * Scanning state over a TextParser: word boundary for links, quotes opened in plain text,
 * bracket balance of the current link and rollback to a mark.
 */
export class ScanCursor
{
	readonly brackets: BracketBalance = new BracketBalance();

	#text: string;
	#parser: TextParser;
	#openQuotes: Set<number> = new Set();
	// The last plain text character is markup that follows a word boundary, as `**` in `**info@test.ru**`.
	#afterBoundaryMarkup: boolean = false;
	// Where the last recognized link ends: no plain text follows it yet while the cursor stays there.
	#linkEnd: number = 0;
	// Where the current match starts and where the last apostrophe that opened a quote ends.
	#matchStart: number = -1;
	#apostropheEnd: number = -1;
	// The last search for `@`: where it started and what it found.
	#atSearch: { from: number; found: number } = { from: Infinity, found: -1 };
	// The last word scanned by `wordFlags()`: where it starts and stops, and its last dot and `@`.
	#wordFrom: number = Infinity;
	#wordStop: number = -1;
	#wordLastDot: number = -1;
	#wordLastAt: number = -1;

	constructor(text: string)
	{
		this.#text = text;
		this.#parser = new TextParser(text);
	}

	getCurrentPosition(): number
	{
		return this.#parser.getCurrentPosition();
	}

	hasNext(): boolean
	{
		return this.#parser.hasNext();
	}

	peek(): number | undefined
	{
		return this.#parser.peek();
	}

	/**
	 * The code point before the cursor, a whole one even when it takes two UTF-16 units, as `𝐈` or `𠮷`.
	 */
	peekPrevious(): number | undefined
	{
		const unit = this.#parser.peekPrevious();
		const position = this.getCurrentPosition();
		if (unit !== undefined && unit >= 0xDC00 && unit <= 0xDFFF && position >= 2)
		{
			const pair = this.#text.codePointAt(position - 2) as number;

			return pair > 0xFFFF ? pair : unit;
		}

		return unit;
	}

	/**
	 * The code point after the one at the cursor.
	 */
	peekNext(): number | undefined
	{
		const ch = this.peek();

		return ch === undefined ? undefined : this.#text.codePointAt(this.getCurrentPosition() + (ch > 0xFFFF ? 2 : 1));
	}

	moveNext(): number
	{
		return this.#parser.moveNext();
	}

	consume(match: number | ((ch?: number) => boolean)): boolean
	{
		return this.#parser.consume(match);
	}

	consumeWhile(match: number | ((ch?: number) => boolean)): boolean
	{
		return this.#parser.consumeWhile(match);
	}

	consumeTree(tree: TokenTree): boolean
	{
		return this.#parser.consumeTree(tree);
	}

	slice(from: number, to: number = this.getCurrentPosition()): string
	{
		return this.#text.slice(from, to);
	}

	/**
	 * Position of the first `@` at or after `from`, or -1. The text is searched again only when `from`
	 * moves past the last found `@`, so asking at every position of the text stays linear.
	 */
	indexOfAt(from: number): number
	{
		const { from: searchedFrom, found } = this.#atSearch;
		if (searchedFrom <= from && (found === -1 || found >= from))
		{
			return found;
		}

		const next = this.#text.indexOf('@', from);
		this.#atSearch = { from, found: next };

		return next;
	}

	/**
	 * Whether a dot (`WORD_HAS_DOT`) and `@` (`WORD_HAS_AT`) follow `from` before the word ends at a space,
	 * a control character or one of `"(),:;<>[\]`. The word is scanned again only when `from` leaves it,
	 * so asking at every position of the text stays linear.
	 */
	wordFlags(from: number): number
	{
		if (from < this.#wordFrom || from > this.#wordStop)
		{
			const text = this.#text;
			let lastDot = -1;
			let lastAt = -1;
			let stop = from;
			for (; stop < text.length; stop++)
			{
				// The second unit of a surrogate pair is not ASCII either, so the code point is enough.
				const ch = text.codePointAt(stop) as number;
				if (ch < 0x80 && WORD_STOPS[ch] === 1)
				{
					break;
				}

				if (ch === DOT)
				{
					lastDot = stop;
				}
				else if (ch === AT)
				{
					lastAt = stop;
				}
			}

			this.#wordFrom = from;
			this.#wordStop = stop;
			this.#wordLastDot = lastDot;
			this.#wordLastAt = lastAt;
		}

		return (this.#wordLastDot >= from ? WORD_HAS_DOT : 0) | (this.#wordLastAt >= from ? WORD_HAS_AT : 0);
	}

	/**
	 * Marks the position where the matchers start reading a link.
	 */
	startMatch(): number
	{
		this.#matchStart = this.getCurrentPosition();

		return this.#matchStart;
	}

	/**
	 * Whether an apostrophe that opened a quote stands right before the current match, as in `x='ok.ru/a'`.
	 * An apostrophe earlier in the text, as in `'90s`, is more likely a part of a word.
	 */
	isApostropheBeforeMatch(): boolean
	{
		return this.#apostropheEnd === this.#matchStart;
	}

	mark(): number
	{
		return this.getCurrentPosition();
	}

	restore(mark: number): void
	{
		this.#parser.setPosition(mark);
	}

	/**
	 * A link may start here: at the text start, after a link delimiter, an emoji or markup that follows them.
	 * Right after a recognized link there is no pending text, so there is no boundary.
	 */
	atWordBoundary(): boolean
	{
		const position = this.getCurrentPosition();
		if (position === 0)
		{
			return true;
		}

		if (position === this.#linkEnd)
		{
			return false;
		}

		return this.#isAfterDelimiter(position);
	}

	/**
	 * A link with a scheme may also start after punctuation glued to a word, as in `Ссылка:https://…`,
	 * but not inside a word, after path characters or after another scheme name, as in `blob:https://…`.
	 */
	atSchemeBoundary(): boolean
	{
		if (this.getCurrentPosition() === this.#linkEnd)
		{
			return false;
		}

		const previous = this.peekPrevious();
		if (
			CharClass.isAsciiAlphaNumeric(previous)
			|| CharClass.isUnicodeLetter(previous)
			|| SCHEME_GLUE.has(previous as number)
		)
		{
			return false;
		}

		if (previous !== COLON)
		{
			return true;
		}

		// `//` right after a colon belongs to the scheme before it, as in `Sftp://…`, and is not protocol-relative.
		const position = this.getCurrentPosition();

		return this.slice(position, position + 2) !== '//' && !this.#followsSchemeName(position - 1);
	}

	/**
	 * Consumes one code point as plain text and keeps track of the quotes it opens or closes.
	 */
	consumeText(): void
	{
		const position = this.getCurrentPosition();
		const ch = this.peek();
		if (CharClass.isQuote(ch))
		{
			this.#trackQuote(ch as number);
		}
		else if (ch === LINE_FEED || ch === CARRIAGE_RETURN)
		{
			// A quotation rarely spans lines, while an unpaired apostrophe would stay open to the end of the text.
			this.#openQuotes.clear();
		}

		this.#afterBoundaryMarkup = CharClass.isMarkup(ch) && (position === 0 || this.#isAfterDelimiter(position));
		this.#parser.moveNext();
	}

	/**
	 * Whether `ch` closes a quote opened in the plain text before the cursor.
	 */
	hasOpenQuote(ch?: number): boolean
	{
		if (ch === undefined)
		{
			return false;
		}

		if (CharClass.isSymmetricQuote(ch))
		{
			return this.#openQuotes.has(ch);
		}

		const opener = CharClass.openingQuoteOf(ch);

		return opener !== undefined && this.#openQuotes.has(opener);
	}

	/**
	 * The fragment the cursor moved past stays plain text.
	 */
	absorb(): void
	{
		this.#afterBoundaryMarkup = false;
	}

	/**
	 * The cursor is at the end of a recognized link.
	 */
	endLink(): void
	{
		this.#afterBoundaryMarkup = false;
		this.#linkEnd = this.getCurrentPosition();
	}

	#isAfterDelimiter(position: number): boolean
	{
		const previous = this.peekPrevious();
		// A letter or digit is not a delimiter, and the boundary markup flag is already reset after it.
		if (CharClass.isAsciiAlphaNumeric(previous))
		{
			return false;
		}

		if (CharClass.isQuotationMark(previous))
		{
			// A quote glued to a word, as in `Kohl's.com`, `O‘zbekiston.uz` or `just"not"right@…`,
			// does not open a quotation.
			return !CharClass.isWordChar(CharClass.lastCodePoint(this.slice(Math.max(0, position - 3), position - 1)));
		}

		if (CharClass.isLinkDelimiter(previous) || this.#afterBoundaryMarkup)
		{
			return true;
		}

		// Text without spaces between words, as in `详情请访问https://…`, ends where the script changes.
		if (CharClass.isSpacelessScript(previous) && !CharClass.isSpacelessScript(this.peek()))
		{
			return true;
		}

		// A whole code point is checked once, while a lone surrogate keeps the check of the text before it.
		if ((previous as number) >= SURROGATE_FIRST && (previous as number) <= SURROGATE_LAST)
		{
			return CharClass.endsWithEmoji(this.slice(Math.max(0, position - EMOJI_LOOKBEHIND), position));
		}

		return CharClass.isEmojiEnd(previous);
	}

	/**
	 * Whether a lowercase scheme name such as `blob` or `view-source` ends at `end`.
	 */
	#followsSchemeName(end: number): boolean
	{
		let start = end;
		while (start > 0 && isSchemeNameChar(this.#text.codePointAt(start - 1)))
		{
			start--;
		}

		// A scheme name starts with a letter, so `-` or digits glued before it, as in `-blob:`, are not a part of it.
		return SCHEME_NAME_PATTERN.test(this.slice(start, end).replace(/^[\d+.-]+/, ''));
	}

	#trackQuote(ch: number): void
	{
		if (CharClass.isSymmetricQuote(ch))
		{
			if (this.#openQuotes.has(ch))
			{
				this.#openQuotes.delete(ch);
			}
			else if (!CharClass.isWordChar(this.peekPrevious()))
			{
				// An apostrophe inside a word does not open a quote, while `src='…'` or `x='…'` does.
				this.#openQuotes.add(ch);
				this.#apostropheEnd = ch === APOSTROPHE ? this.getCurrentPosition() + 1 : this.#apostropheEnd;
			}

			return;
		}

		const opener = CharClass.openingQuoteOf(ch);
		if (opener !== undefined && this.#openQuotes.has(opener))
		{
			this.#openQuotes.delete(opener);
		}
		else if (CharClass.isOpeningQuote(ch))
		{
			this.#openQuotes.add(ch);
		}
	}
}

function isSchemeNameChar(ch?: number): boolean
{
	return CharClass.isAsciiAlphaNumeric(ch) || ch === 0x2B || ch === 0x2D || ch === 0x2E; // + - .
}
