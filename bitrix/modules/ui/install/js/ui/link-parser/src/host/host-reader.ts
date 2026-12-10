import { CharClass } from '../scanner/char-class';
import { type ScanCursor } from '../scanner/scan-cursor';
import { HostFragment, MAX_DOMAIN_LENGTH } from './host-fragment';
import { type TldRegistry } from './tld-registry';

const DOT: number = 0x2E;
const SLASH: number = 0x2F;
const HASH: number = 0x23;
const ASTERISK: number = 0x2A;
const MIDDLE_DOT: number = 0xB7;
const KATAKANA_MIDDLE_DOT: number = 0x30FB;
// A keycap sequence takes at most three UTF-16 units: base, U+FE0F, U+20E3.
const KEYCAP_LOOKAHEAD: number = 3;

export type HostPolicy = {
	symbols: boolean;
	unicode: boolean;
	// UTF-16 units to read at most: a longer fragment is not a domain, so the rest is not worth reading.
	maxLength: number;
};

export const HOST_POLICY: HostPolicy = { symbols: false, unicode: true, maxLength: Infinity };
export const DOMAIN_POLICY: HostPolicy = { symbols: false, unicode: true, maxLength: MAX_DOMAIN_LENGTH + 1 };
export const LOCAL_PART_POLICY: HostPolicy = { symbols: true, unicode: true, maxLength: Infinity };

/**
 * Reads dot-separated labels from the cursor. A dot is taken only between two labels,
 * so a dot before a delimiter or another dot stays outside the fragment.
 */
export class HostReader
{
	read(cursor: ScanCursor, policy: HostPolicy): HostFragment
	{
		const start = cursor.getCurrentPosition();
		let labelLength = 0;
		let spaceless = false;

		while (cursor.hasNext() && cursor.getCurrentPosition() - start < policy.maxLength)
		{
			if (this.#atLabelChar(cursor, policy))
			{
				// A label does not change between a script without spaces and another one, as in `example.jpをご覧`.
				const chSpaceless = CharClass.isSpacelessScript(cursor.peek());
				if (labelLength > 0 && chSpaceless !== spaceless)
				{
					break;
				}

				spaceless = chSpaceless;
				cursor.moveNext();
				labelLength++;
			}
			else if (labelLength > 0 && cursor.peek() === DOT && this.#tryConsumeSeparator(cursor, policy))
			{
				labelLength = 0;
			}
			else if (labelLength > 0 && isLabelJoiner(cursor.peek()) && this.#tryConsumeSeparator(cursor, policy))
			{
				labelLength++;
			}
			else
			{
				break;
			}
		}

		return new HostFragment(cursor.slice(start), start);
	}

	/**
	 * Reads a domain without a scheme and leaves the cursor right after it; null when there is no domain.
	 */
	readDomain(cursor: ScanCursor, tlds: TldRegistry): HostFragment | null
	{
		const domain = this.read(cursor, DOMAIN_POLICY).domainPart(tlds);
		if (domain !== null)
		{
			cursor.restore(domain.end);
		}

		return domain;
	}

	/**
	 * Takes a dot between labels or a joiner inside a label, as the soft hyphen in `bundes­regierung.de`
	 * or `・` in `ジャパン・ネット.jp`, only when a label character follows it.
	 */
	#tryConsumeSeparator(cursor: ScanCursor, policy: HostPolicy): boolean
	{
		const mark = cursor.mark();
		cursor.moveNext();
		if (this.#atLabelChar(cursor, policy))
		{
			return true;
		}

		cursor.restore(mark);

		return false;
	}

	#atLabelChar(cursor: ScanCursor, policy: HostPolicy): boolean
	{
		const ch = cursor.peek();
		const allowed = CharClass.isHostLabel(ch)
			|| (policy.unicode && CharClass.isUnicodeLetter(ch))
			// A path separator is not a part of an email in practice: `/api/users/ivan@corp.ru` is a path.
			|| (policy.symbols && CharClass.isSymbol(ch) && ch !== SLASH);
		if (!allowed)
		{
			return false;
		}

		// Only a digit, `#` or `*` starts a keycap emoji.
		if (!CharClass.isDigit(ch) && ch !== HASH && ch !== ASTERISK)
		{
			return true;
		}

		const position = cursor.getCurrentPosition();

		return CharClass.keycapLength(cursor.slice(position, position + KEYCAP_LOOKAHEAD), 0) === 0;
	}
}

/**
 * ZWNJ, ZWJ and the soft hyphen, which a browser keeps or drops in a host name, and the middle dots of Catalan
 * `l·l` and Japanese `・`, which registries allow inside a label.
 */
function isLabelJoiner(ch?: number): boolean
{
	return CharClass.isWordJoiner(ch) || ch === MIDDLE_DOT || ch === KATAKANA_MIDDLE_DOT;
}
