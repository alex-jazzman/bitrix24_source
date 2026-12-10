import { linkToken } from '../link-token';
import { CharClass } from '../scanner/char-class';
import { type ScanCursor } from '../scanner/scan-cursor';
import { NONE, type MatchOutcome } from '../types';
import { type SchemeHandler } from './scheme-handler';
import { UrlTailReader } from './url-tail-reader';

const MIN_PHONE_DIGITS: number = 3;
const IDENTIFIER_EXTRA: Set<number> = new Set([...'._,:+@-'].map((char) => char.codePointAt(0) as number));

/**
 * `skype:` and `callto:`: an identifier and an optional `?query`. Trailing punctuation stays outside,
 * and `//` after the scheme is not allowed.
 */
export class MessengerHandler implements SchemeHandler
{
	#tailReader: UrlTailReader = new UrlTailReader();

	read(cursor: ScanCursor, start: number): MatchOutcome
	{
		if (!this.#readIdentifier(cursor))
		{
			return NONE;
		}

		this.#tailReader.readQuery(cursor);

		return { kind: 'link', token: linkToken(cursor, start, 'url') };
	}

	/**
	 * Leaves the cursor after the last identifier character that is not punctuation. An identifier without
	 * letters is a phone number, and it needs as many digits as `tel:`, so `callto:+7 (495)…` is text.
	 */
	#readIdentifier(cursor: ScanCursor): boolean
	{
		let end = cursor.getCurrentPosition();
		let hasLetter = false;
		let digits = 0;
		while (isIdentifierChar(cursor.peek()))
		{
			const ch = cursor.moveNext();
			if (!CharClass.isPunct(ch))
			{
				end = cursor.getCurrentPosition();
			}

			hasLetter = hasLetter || (CharClass.isAsciiAlphaNumeric(ch) && !CharClass.isDigit(ch));
			digits += CharClass.isDigit(ch) ? 1 : 0;
		}

		cursor.restore(end);

		return hasLetter || digits >= MIN_PHONE_DIGITS;
	}
}

function isIdentifierChar(ch?: number): boolean
{
	return CharClass.isAsciiAlphaNumeric(ch) || IDENTIFIER_EXTRA.has(ch as number);
}
