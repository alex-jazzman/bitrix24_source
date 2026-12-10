import { BracketBalance } from '../scanner/bracket-balance';
import { CharClass } from '../scanner/char-class';
import { type ScanCursor } from '../scanner/scan-cursor';

const COLON: number = 0x3A;
const SLASH: number = 0x2F;
const QUESTION: number = 0x3F;
const HASH: number = 0x23;
// `|` of a table cell and the emphasis marks `*`, `_`, `~` that Markdown trims after an autolink.
const TRAILING_MARKUP: Set<number> = new Set([0x7C, 0x2A, 0x5F, 0x7E]);
const ASTERISK: number = 0x2A;
// A keycap sequence takes at most three UTF-16 units: base, U+FE0F, U+20E3.
const KEYCAP_LENGTH: number = 3;
const APOSTROPHE: number = 0x27;

type CharMatch = (ch?: number) => boolean;

/**
 * Reads port, path, query and anchor after the host. The cursor stops at the end of the link:
 * trailing punctuation, emoji and `|`, a quote opened before the link and an unmatched closing bracket stay outside.
 */
export class UrlTailReader
{
	// End of the link confirmed so far. Trailing punctuation, quotes and unmatched brackets
	// do not move it: they belong to the link only when more link characters follow.
	#end: number = 0;

	readAll(cursor: ScanCursor): void
	{
		this.#run(cursor, () => {
			this.#port(cursor);
			this.#path(cursor);
			this.#query(cursor);
			this.#anchor(cursor);
		});
	}

	readQuery(cursor: ScanCursor): void
	{
		this.#run(cursor, () => this.#query(cursor));
	}

	#run(cursor: ScanCursor, read: () => void): void
	{
		this.#end = cursor.getCurrentPosition();
		cursor.brackets.reset();
		read();
		cursor.restore(this.#end);
	}

	#port(cursor: ScanCursor): void
	{
		if (cursor.peek() !== COLON)
		{
			return;
		}

		const mark = cursor.mark();
		cursor.moveNext();
		const hasDigits = cursor.consumeWhile(CharClass.isDigit);
		const ch = cursor.peek();
		if (!hasDigits || CharClass.isHostLabel(ch) || CharClass.isUnicodeLetter(ch))
		{
			cursor.restore(mark);

			return;
		}

		this.#end = cursor.getCurrentPosition();
	}

	#path(cursor: ScanCursor): void
	{
		if (cursor.peek() !== SLASH)
		{
			return;
		}

		cursor.moveNext();
		this.#end = cursor.getCurrentPosition();
		this.#readChars(cursor, CharClass.isPathChar);
	}

	#query(cursor: ScanCursor): void
	{
		if (cursor.peek() !== QUESTION)
		{
			return;
		}

		cursor.moveNext();
		this.#readChars(cursor, isQueryChar);
	}

	#anchor(cursor: ScanCursor): void
	{
		if (cursor.peek() !== HASH)
		{
			return;
		}

		cursor.moveNext();
		this.#readChars(cursor, isAnchorChar);
	}

	#readChars(cursor: ScanCursor, match: CharMatch): void
	{
		while (cursor.hasNext())
		{
			const ch = cursor.peek() as number;
			// An ASCII letter neither closes a quote or a bracket nor ends the link.
			if ((ch >= 0x61 && ch <= 0x7A) || (ch >= 0x41 && ch <= 0x5A))
			{
				cursor.moveNext();
				this.#end = cursor.getCurrentPosition();

				continue;
			}

			if (
				CharClass.isBound(ch)
				|| this.#closesQuote(cursor, ch)
				|| !match(ch)
				|| this.#closesOuterBracket(cursor, ch)
			)
			{
				return;
			}

			const keycap = startsKeycap(cursor, ch);
			cursor.moveNext();
			if (!keycap && this.#confirmsEnd(cursor, ch))
			{
				this.#end = cursor.getCurrentPosition();
			}
		}
	}

	/**
	 * An apostrophe closes only the quote that opened right before the link, and not before a letter,
	 * so `Murphy's_law` and `Rock'n'roll` stay in the link while `x='ok.ru/a'` ends at the quote.
	 */
	#closesQuote(cursor: ScanCursor, ch: number): boolean
	{
		if (!cursor.hasOpenQuote(ch))
		{
			return false;
		}

		return ch !== APOSTROPHE || (cursor.isApostropheBeforeMatch() && !CharClass.isWordChar(cursor.peekNext()));
	}

	/**
	 * A non-ASCII closing bracket without a pair in the link, as `」` in `「https://example.jp/page」をご覧`,
	 * closes a bracket opened before the link, so the link ends there.
	 */
	#closesOuterBracket(cursor: ScanCursor, ch: number): boolean
	{
		return ch >= 0x80 && BracketBalance.isClosing(ch) && !cursor.brackets.canClose(ch);
	}

	#confirmsEnd(cursor: ScanCursor, ch: number): boolean
	{
		if (BracketBalance.isClosing(ch))
		{
			return cursor.brackets.tryClose(ch);
		}

		if (BracketBalance.isOpening(ch))
		{
			cursor.brackets.open(ch);

			return false;
		}

		// An emoji, `|` or closing Markdown emphasis right after a link, as in `ok.ru/a👍`, `| ok.ru/a|`
		// or `**ok.ru/a**`, is not a part of it.
		return !CharClass.isPunct(ch)
			&& !CharClass.isUnicodePunct(ch)
			&& !CharClass.isQuote(ch)
			&& !CharClass.isUnicodeSymbol(ch)
			&& !CharClass.isWordJoiner(ch)
			&& !TRAILING_MARKUP.has(ch);
	}
}

/**
 * A digit, `#` or `*` that is the base of a keycap emoji, as `1` in `1️⃣`: it belongs to the emoji.
 */
function startsKeycap(cursor: ScanCursor, ch: number): boolean
{
	if (!CharClass.isDigit(ch) && ch !== HASH && ch !== ASTERISK)
	{
		return false;
	}

	const position = cursor.getCurrentPosition();

	return CharClass.keycapLength(cursor.slice(position, position + KEYCAP_LENGTH), 0) > 0;
}

function isQueryChar(ch?: number): boolean
{
	return CharClass.isPathChar(ch) || ch === QUESTION;
}

function isAnchorChar(ch?: number): boolean
{
	return isQueryChar(ch) || ch === HASH;
}
