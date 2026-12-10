import { linkToken } from '../link-token';
import { CharClass } from '../scanner/char-class';
import { type ScanCursor } from '../scanner/scan-cursor';
import { NONE, type MatchOutcome } from '../types';
import { type SchemeHandler } from './scheme-handler';

const PLUS: number = 0x2B;
const OPENING_BRACKET: number = 0x28;
const CLOSING_BRACKET: number = 0x29;
const SEPARATORS: Set<number> = new Set([0x2D, 0x2E]); // - .
const MIN_DIGITS: number = 3;

/**
 * `tel:` with an optional `+`, digits and the separators `-.()`. The number ends with its last digit
 * or with a `)` closing a bracket of the number, so trailing separators and an unmatched `)` stay outside.
 */
export class PhoneHandler implements SchemeHandler
{
	read(cursor: ScanCursor, start: number): MatchOutcome
	{
		cursor.consume(PLUS);
		const ch = cursor.peek();
		if (!CharClass.isDigit(ch) && ch !== OPENING_BRACKET)
		{
			return NONE;
		}

		if (this.#readNumber(cursor) < MIN_DIGITS)
		{
			return NONE;
		}

		return { kind: 'link', token: linkToken(cursor, start, 'url') };
	}

	/**
	 * Leaves the cursor after the last digit or matched `)` and returns the number of digits.
	 */
	#readNumber(cursor: ScanCursor): number
	{
		let end = cursor.getCurrentPosition();
		let digits = 0;
		let openBrackets = 0;
		while (cursor.hasNext())
		{
			const ch = cursor.peek();
			if (ch === CLOSING_BRACKET)
			{
				if (openBrackets === 0)
				{
					break;
				}

				openBrackets--;
			}
			else if (ch === OPENING_BRACKET)
			{
				openBrackets++;
			}
			else if (!CharClass.isDigit(ch) && !SEPARATORS.has(ch as number))
			{
				break;
			}

			cursor.moveNext();
			if (CharClass.isDigit(ch))
			{
				digits++;
			}

			if (CharClass.isDigit(ch) || ch === CLOSING_BRACKET)
			{
				end = cursor.getCurrentPosition();
			}
		}

		cursor.restore(end);

		return digits;
	}
}
