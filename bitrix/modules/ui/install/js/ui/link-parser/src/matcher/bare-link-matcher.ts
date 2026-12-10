import { type HostFragment } from '../host/host-fragment';
import { DOMAIN_POLICY, HostReader } from '../host/host-reader';
import { TldRegistry } from '../host/tld-registry';
import { type HrefBuilder } from '../href/href-builder';
import { linkToken } from '../link-token';
import { EmailReader } from '../scheme/email-reader';
import { UrlTailReader } from '../scheme/url-tail-reader';
import { CharClass } from '../scanner/char-class';
import { type ScanCursor, WORD_HAS_AT, WORD_HAS_DOT } from '../scanner/scan-cursor';
import { ABSORBED, NONE, type MatchOutcome } from '../types';
import { type LinkMatcher } from './link-matcher';

const SLASH: number = 0x2F;
const COLON: number = 0x3A;
const QUESTION: number = 0x3F;
const NON_ASCII_PATTERN: RegExp = /[\u0080-\uFFFF]/;
const LAST_SCHEME_START_PATTERN: RegExp = /(?<=[.-])[^.-]+$/;
const HOSTNAME_ONLY_EXCLUDED_TLDS: Set<string> = new Set(['zip', 'py', 'deal', 'java', 'mov', 'md', 'pid']);
// UTF-16 units of the longest local part (64 code points) followed by `@`.
const LOCAL_PART_WINDOW: number = 64 * 2 + 1;

/**
 * Address or email without a scheme. A fragment with symbols is an email local part when `@` and a domain
 * follow it; otherwise the same text is tried as an address, so `test.ru?` is an address before `?`,
 * while `test.ru?x@mail.ru` is an email.
 */
export class BareLinkMatcher implements LinkMatcher
{
	#hrefs: HrefBuilder;
	#tlds: TldRegistry;
	#hostReader: HostReader = new HostReader();
	#tailReader: UrlTailReader = new UrlTailReader();
	#emailReader: EmailReader;

	constructor(hrefs: HrefBuilder, tlds: TldRegistry = TldRegistry.default())
	{
		this.#hrefs = hrefs;
		this.#tlds = tlds;
		this.#emailReader = new EmailReader(hrefs, tlds);
	}

	match(cursor: ScanCursor): MatchOutcome
	{
		if (CharClass.isMarkup(cursor.peek()))
		{
			return NONE;
		}

		const start = cursor.getCurrentPosition();
		const word = cursor.wordFlags(start);
		if ((word & WORD_HAS_DOT) === 0)
		{
			// Neither an email nor an address has a domain without a dot before the word ends.
			return this.#absorb(cursor, this.#hostReader.read(cursor, DOMAIN_POLICY));
		}

		if ((word & WORD_HAS_AT) !== 0)
		{
			const email = this.#matchEmail(cursor, start);
			if (email !== null)
			{
				return email;
			}

			cursor.restore(start);
		}

		return this.#matchAddress(cursor, start);
	}

	#matchEmail(cursor: ScanCursor, start: number): MatchOutcome | null
	{
		if (!this.#mayStartEmail(cursor, start))
		{
			return null;
		}

		// `/` and `?` before a word, as in `?info@company.ru` or `//ivan@corp.ru`, stay outside the email.
		cursor.consumeWhile((ch?: number) => ch === SLASH || ch === QUESTION);
		const emailStart = cursor.getCurrentPosition();

		// `@` in the path of an address, as in `medium.com/@user`, does not make the address an email.
		const host = this.#hostReader.read(cursor, DOMAIN_POLICY);
		if (cursor.peek() === SLASH && this.#isDomain(host))
		{
			return null;
		}

		cursor.restore(emailStart);
		const token = this.#emailReader.read(cursor, emailStart);

		return token === null ? null : { kind: 'link', token };
	}

	#matchAddress(cursor: ScanCursor, start: number): MatchOutcome
	{
		const host = this.#hostReader.read(cursor, DOMAIN_POLICY);
		const domain = host.domainPart(this.#tlds);
		if (domain === null)
		{
			return this.#absorb(cursor, host);
		}

		cursor.restore(domain.end);
		this.#tailReader.readAll(cursor);
		if (cursor.getCurrentPosition() === domain.end && HOSTNAME_ONLY_EXCLUDED_TLDS.has(domain.lastLabel.toLowerCase()))
		{
			return this.#absorb(cursor, domain);
		}

		const linkStart = start + gluedWordsLength(domain);

		return { kind: 'link', token: linkToken(cursor, linkStart, 'url', (value) => this.#hrefs.bare(value)) };
	}

	/**
	 * The fragment cannot start a link anywhere inside, so it is not scanned again. Only a scheme after
	 * its last dot or hyphen, as in `см.https://…` or `-https://…`, is left for the next match.
	 */
	#absorb(cursor: ScanCursor, host: HostFragment): MatchOutcome
	{
		if (host.value === '')
		{
			return NONE;
		}

		const schemeStart = cursor.peek() === COLON ? host.value.search(LAST_SCHEME_START_PATTERN) : -1;
		if (schemeStart > 0)
		{
			cursor.restore(host.start + schemeStart);
		}

		return ABSORBED;
	}

	#mayStartEmail(cursor: ScanCursor, start: number): boolean
	{
		// Without `@` close ahead the fragment cannot be a local part; this keeps scanning linear.
		const ch = cursor.peek();
		const at = cursor.indexOfAt(start);
		const hasAt = at !== -1 && at - start < LOCAL_PART_WINDOW;

		return hasAt && !CharClass.isLinkDelimiter(ch) && !this.#emailReader.hasNoDomainAfter(cursor, at);
	}

	#isDomain(fragment: HostFragment): boolean
	{
		return fragment.isDomain(this.#tlds);
	}
}

/**
 * Length of non-ASCII words glued with dots before an ASCII domain, as `см.` in `см.bitrix24.ru`:
 * they end a sentence or an abbreviation and are not subdomains.
 */
function gluedWordsLength(domain: HostFragment): number
{
	const { labels } = domain;
	const firstAscii = labels.findIndex((label) => !NON_ASCII_PATTERN.test(label));
	const rest = labels.slice(firstAscii);
	if (firstAscii <= 0 || rest.length < 2 || rest.some((label) => NON_ASCII_PATTERN.test(label)))
	{
		return 0;
	}

	return labels.slice(0, firstAscii).reduce((length, label) => length + label.length + 1, 0);
}
