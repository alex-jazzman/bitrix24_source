import { BracketBalance } from './bracket-balance';
import { CodePointCheck } from './code-point-check';

const SYMMETRIC_QUOTES: Set<number> = toCodePoints('"\'`');
const OPENING_QUOTES: Set<number> = toCodePoints('«„“');
// A closing quote and the quote it closes: `“` closes `„` and also opens a quote of its own.
const CLOSING_QUOTES: Map<number, number> = new Map([
	[0xBB, 0xAB], // » → «
	[0x201D, 0x201C], // ” → “
	[0x201C, 0x201E], // “ → „
]);
const QUOTES: Set<number> = new Set([...SYMMETRIC_QUOTES, ...OPENING_QUOTES, ...CLOSING_QUOTES.keys()]);
const ANGLE_BRACKETS: Set<number> = toCodePoints('<>');
const SEMI_COLON: number = 0x3B;
const SYMBOLS: Set<number> = toCodePoints('!#$%&\'*+/=?^`{|}~');
const PUNCTUATION: Set<number> = toCodePoints('.,;:!?');
const SUB_DELIMITERS: Set<number> = toCodePoints('!$&\'()*+,;=');
const PATH_EXTRA: Set<number> = toCodePoints(':@/[]{}|');
const MARKUP: Set<number> = toCodePoints('*|#~_-');

const PERCENT: number = 0x25;
const COLON: number = 0x3A;
const HYPHEN: number = 0x2D;
const UNDERSCORE: number = 0x5F;
const DOT: number = 0x2E;
const TILDE: number = 0x7E;
const ASTERISK: number = 0x2A;
const HASH: number = 0x23;
const TEXT_VARIATION_SELECTOR: number = 0xFE0E;
const VARIATION_SELECTOR: number = 0xFE0F;
const COMBINING_KEYCAP: number = 0x20E3;
const REGIONAL_INDICATOR_FIRST: number = 0x1F1E6;
const REGIONAL_INDICATOR_LAST: number = 0x1F1FF;
const TAG_FIRST: number = 0xE0020;
const TAG_LAST: number = 0xE007F;

const WHITESPACE: CodePointCheck = CodePointCheck.pattern(/\s/u);
// Decimal digits only: superscripts and other numbers such as `¹` are footnotes, not parts of a word.
// Emoji such as `ℹ` are letters by category, but they are not parts of a word.
const UNICODE_LETTER: CodePointCheck = CodePointCheck.pattern(/^(?!\p{Extended_Pictographic})[\p{L}\p{M}\p{Nd}]$/u);
const EMOJI_PATTERN: RegExp = /[\p{Extended_Pictographic}\p{Emoji_Modifier}]/u;
// Control, format, private use and lone surrogate code points. Unassigned code points are not listed:
// the set depends on the Unicode version of the browser, and new emoji come from there.
const INVISIBLE: CodePointCheck = CodePointCheck.pattern(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u);
// ZWNJ, ZWJ and the soft hyphen are format characters inside words; tags are inside emoji flags.
const ZWNJ: number = 0x200C;
const ZWJ: number = 0x200D;
const SOFT_HYPHEN: number = 0xAD;
const UNICODE_PUNCTUATION: CodePointCheck = CodePointCheck.pattern(/\p{P}/u);
// Non-ASCII opening and closing brackets and quotes, such as `‘`, `「` or `（`. The right single quote `’`
// is left out: it is also an apostrophe inside a word.
const UNICODE_DELIMITER_PATTERN: RegExp = /[\p{Ps}\p{Pe}\p{Pi}\p{Pf}]/u;
const RIGHT_SINGLE_QUOTE: number = 0x2019;
// Initial and final quotes and the low-9 quotes `‚` `„`, which are opening punctuation.
const QUOTATION_MARK: CodePointCheck = CodePointCheck.pattern(/[\p{Pi}\p{Pf}\u201A\u201E]/u);
// Invisible marks around words: ALM, ZWSP, LRM, RLM, bidi embeddings and isolates, WJ and BOM.
const INVISIBLE_MARKS: Set<number> = new Set([
	0x061C, 0x200B, 0x200E, 0x200F, 0x202A, 0x202B, 0x202C, 0x202D, 0x202E,
	0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0xFEFF,
]);
// Sentence punctuation of CJK and fullwidth forms, such as `。` or `，`, and the em dash end a link.
// Brackets of these blocks are balanced instead, and the wave dash `〜` belongs to a path, as in `4月〜6月`.
const SENTENCE_PUNCTUATION: CodePointCheck = CodePointCheck.pattern(
	/[\u2014\u3000-\u303F\uFE10-\uFE1F\uFE30-\uFE6F\uFF00-\uFFEF]/u,
);
const BRACKET: CodePointCheck = CodePointCheck.pattern(/[\p{Ps}\p{Pe}]/u);
const WAVE_DASH: number = 0x301C;
// Extended_Pictographic also covers emoji unassigned in older Unicode data of a browser.
// Scripts written without spaces between words, and Hangul, whose particles are glued to a word:
// a link glued to such text starts or ends where the script changes.
const THAI_FIRST: number = 0x0E00;
const SPACELESS_SCRIPT: CodePointCheck = CodePointCheck.pattern(
	/[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]/u,
);
const UNICODE_SYMBOL: CodePointCheck = CodePointCheck.pattern(/[\p{S}\p{Emoji_Component}\p{Extended_Pictographic}]/u);
// A non-ASCII delimiter takes several Unicode property checks.
const NON_ASCII_LINK_DELIMITER: CodePointCheck = new CodePointCheck(isLinkDelimiter);
const EMOJI_END: CodePointCheck = new CodePointCheck(isEmojiEnd);

export class CharClass
{
	static isBound(ch?: number): boolean
	{
		if (ch === undefined || Number.isNaN(ch))
		{
			return true;
		}

		if (ch < 0x80)
		{
			return ch === 0x20 || (ch >= 0x09 && ch <= 0x0D);
		}

		return WHITESPACE.test(ch);
	}

	static isLinkDelimiter(ch?: number): boolean
	{
		if ((ch as number) < 0x80)
		{
			return ASCII_LINK_DELIMITERS[ch as number] === 1;
		}

		// `undefined` and `NaN` fail both comparisons and are text bounds.
		return (ch as number) >= 0x80 ? NON_ASCII_LINK_DELIMITER.test(ch as number) : isLinkDelimiter(ch);
	}

	static isQuote(ch?: number): boolean
	{
		return QUOTES.has(ch as number);
	}

	/**
	 * `"`, `'` and the backtick: the same character opens and closes a quote.
	 */
	static isSymmetricQuote(ch?: number): boolean
	{
		return SYMMETRIC_QUOTES.has(ch as number);
	}

	/**
	 * ASCII quotes and typographic quotation marks such as `‘`, `‚` or `‹`: glued to a word, they are
	 * apostrophes or letters, as in `Kohl's` or `O‘zbekiston`, and do not start a link.
	 */
	static isQuotationMark(ch?: number): boolean
	{
		if (CharClass.isSymmetricQuote(ch))
		{
			return true;
		}

		return (ch as number) >= 0x80 && QUOTATION_MARK.test(ch as number);
	}

	static isOpeningQuote(ch?: number): boolean
	{
		return OPENING_QUOTES.has(ch as number);
	}

	/**
	 * The opening quote that `ch` closes, if `ch` is a closing quote of a pair.
	 */
	static openingQuoteOf(ch?: number): number | undefined
	{
		return CLOSING_QUOTES.get(ch as number);
	}

	static isHostLabel(ch?: number): boolean
	{
		return CharClass.isAsciiAlphaNumeric(ch) || ch === HYPHEN || ch === UNDERSCORE;
	}

	static isDigit(ch?: number): boolean
	{
		return ch !== undefined && ch >= 0x30 && ch <= 0x39;
	}

	static isAsciiAlphaNumeric(ch?: number): boolean
	{
		return ch !== undefined && (
			(ch >= 0x30 && ch <= 0x39)
			|| (ch >= 0x41 && ch <= 0x5A)
			|| (ch >= 0x61 && ch <= 0x7A)
		);
	}

	static isWordChar(ch?: number): boolean
	{
		return CharClass.isAsciiAlphaNumeric(ch) || CharClass.isUnicodeLetter(ch);
	}

	static isUnicodeLetter(ch?: number): boolean
	{
		// `undefined` and `NaN` fail the comparison, as everywhere below.
		return (ch as number) >= 0x80 && !isEmojiMark(ch as number) && UNICODE_LETTER.test(ch as number);
	}

	static isSymbol(ch?: number): boolean
	{
		return SYMBOLS.has(ch as number);
	}

	/**
	 * Markdown and table markup such as `**bold**`, `_italic_`, `|cell|`, `#tag` or a `-` list marker:
	 * at the start of a word it is not a part of a link, and a link may start right after it.
	 */
	static isMarkup(ch?: number): boolean
	{
		return MARKUP.has(ch as number);
	}

	static isUnreserved(ch?: number): boolean
	{
		return CharClass.isAsciiAlphaNumeric(ch) || ch === HYPHEN || ch === DOT || ch === UNDERSCORE || ch === TILDE;
	}

	static isPunct(ch?: number): boolean
	{
		return PUNCTUATION.has(ch as number);
	}

	/**
	 * Non-ASCII punctuation such as `…` or `–`: kept inside a link, but left outside at its end.
	 */
	static isUnicodePunct(ch?: number): boolean
	{
		return (ch as number) >= 0x80 && UNICODE_PUNCTUATION.test(ch as number);
	}

	/**
	 * Non-ASCII symbols and emoji with their modifiers, ZWJ, variation selectors and tags.
	 */
	static isUnicodeSymbol(ch?: number): boolean
	{
		return (ch as number) >= 0x80 && UNICODE_SYMBOL.test(ch as number);
	}

	/**
	 * Non-ASCII letters, symbols, unassigned code points, emoji with their modifiers, ZWJ and tags, ZWNJ
	 * and the soft hyphen. Not whitespace, quotes, control, private use or other invisible format characters.
	 */
	static isVisibleNonAscii(ch?: number): boolean
	{
		if (ch === undefined || ch < 0x80 || Number.isNaN(ch) || CharClass.isBound(ch) || CharClass.isQuote(ch))
		{
			return false;
		}

		return CharClass.isWordJoiner(ch) || (ch >= TAG_FIRST && ch <= TAG_LAST)
			|| !INVISIBLE.test(ch);
	}

	/**
	 * ZWNJ, ZWJ and the soft hyphen: invisible, but they belong to the word or the emoji around them.
	 */
	static isSpacelessScript(ch?: number): boolean
	{
		// The first of these scripts, Thai, starts at U+0E00, so Latin, Cyrillic and others skip the patterns.
		return (ch as number) >= THAI_FIRST && SPACELESS_SCRIPT.test(ch as number);
	}

	static isWordJoiner(ch?: number): boolean
	{
		return ch === ZWNJ || ch === ZWJ || ch === SOFT_HYPHEN;
	}

	static isUserInfo(ch?: number): boolean
	{
		return CharClass.isUnreserved(ch) || ch === PERCENT || ch === COLON || SUB_DELIMITERS.has(ch as number);
	}

	static isPathChar(ch?: number): boolean
	{
		return CharClass.isUserInfo(ch)
			|| PATH_EXTRA.has(ch as number)
			|| (CharClass.isVisibleNonAscii(ch) && !CharClass.isSentencePunct(ch));
	}

	/**
	 * CJK and fullwidth punctuation and the em dash: they separate a link from the next sentence.
	 */
	static isSentencePunct(ch?: number): boolean
	{
		if (!CharClass.isUnicodePunct(ch))
		{
			return false;
		}

		return ch !== WAVE_DASH && SENTENCE_PUNCTUATION.test(ch as number) && !BRACKET.test(ch as number);
	}

	static lastCodePoint(text: string): number | undefined
	{
		if (text.length === 0)
		{
			return undefined;
		}

		const last = text.codePointAt(text.length - 1) as number;
		if (last >= 0xDC00 && last <= 0xDFFF && text.length > 1)
		{
			return text.codePointAt(text.length - 2);
		}

		return last;
	}

	static endsWithEmoji(text: string): boolean
	{
		const last = CharClass.lastCodePoint(text);

		return last !== undefined && isEmojiEnd(last);
	}

	/**
	 * Whether a non-ASCII code point ends an emoji, the same as `endsWithEmoji` of a text that ends with it.
	 */
	static isEmojiEnd(ch?: number): boolean
	{
		return (ch as number) >= 0x80 && EMOJI_END.test(ch as number);
	}

	/**
	 * Length in UTF-16 units of a keycap sequence (digit, `#` or `*`, optional U+FE0F, U+20E3) at `pos`, or 0.
	 */
	static keycapLength(text: string, pos: number): number
	{
		const base = text.codePointAt(pos);
		if (!isKeycapBase(base))
		{
			return 0;
		}

		let next = pos + 1;
		if (text.codePointAt(next) === VARIATION_SELECTOR)
		{
			next += 1;
		}

		return text.codePointAt(next) === COMBINING_KEYCAP ? next + 1 - pos : 0;
	}
}

// ASCII delimiters are looked up: the scanner asks about the character before every position.
const ASCII_LINK_DELIMITERS: Uint8Array = new Uint8Array(0x80).map((_, ch) => (isLinkDelimiter(ch) ? 1 : 0));

function isLinkDelimiter(ch?: number): boolean
{
	if (
		CharClass.isBound(ch)
		|| CharClass.isQuote(ch)
		|| ch === SEMI_COLON
		|| ANGLE_BRACKETS.has(ch as number)
		|| BracketBalance.isOpening(ch)
		|| BracketBalance.isClosing(ch)
	)
	{
		return true;
	}

	if ((ch as number) < 0x80 || ch === RIGHT_SINGLE_QUOTE)
	{
		return false;
	}

	return INVISIBLE_MARKS.has(ch as number)
		|| UNICODE_DELIMITER_PATTERN.test(String.fromCodePoint(ch as number))
		|| CharClass.isSentencePunct(ch);
}

function isEmojiEnd(last: number): boolean
{
	if (last >= REGIONAL_INDICATOR_FIRST && last <= REGIONAL_INDICATOR_LAST)
	{
		return true;
	}

	// Tags end subdivision flags such as England or Scotland.
	if (isEmojiMark(last) || (last >= TAG_FIRST && last <= TAG_LAST))
	{
		return true;
	}

	return last >= 0x80 && EMOJI_PATTERN.test(String.fromCodePoint(last));
}

function toCodePoints(chars: string): Set<number>
{
	return new Set([...chars].map((char) => char.codePointAt(0) as number));
}

/**
 * Variation selectors and the keycap mark are combining marks, but they belong to an emoji, not to a word.
 */
function isEmojiMark(ch: number): boolean
{
	return ch === VARIATION_SELECTOR || ch === TEXT_VARIATION_SELECTOR || ch === COMBINING_KEYCAP;
}

function isKeycapBase(ch?: number): boolean
{
	return ch === HASH || ch === ASTERISK || CharClass.isDigit(ch);
}
