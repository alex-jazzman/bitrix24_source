import { HostReader, LOCAL_PART_POLICY } from '../host/host-reader';
import { TldRegistry } from '../host/tld-registry';
import { type HrefBuilder } from '../href/href-builder';
import { linkToken } from '../link-token';
import { type ScanCursor } from '../scanner/scan-cursor';
import { type LinkToken } from '../types';
import { UrlTailReader } from './url-tail-reader';

const AT_CODE: number = 0x40;

/**
 * Reads `local@domain[?query]` from the cursor position. The token starts at `start`,
 * so a scheme already consumed before the address belongs to the token.
 */
export class EmailReader
{
	#hrefs: HrefBuilder;
	#tlds: TldRegistry;
	#hostReader: HostReader = new HostReader();
	#tailReader: UrlTailReader = new UrlTailReader();
	// The last domain read in each text, keyed weakly by its cursor: the text is not kept after parsing.
	#lastDomains: WeakMap<ScanCursor, { start: number; end: number }> = new WeakMap();

	constructor(hrefs: HrefBuilder, tlds: TldRegistry = TldRegistry.default())
	{
		this.#hrefs = hrefs;
		this.#tlds = tlds;
	}

	/**
	 * Returns `null` when there is no email; the cursor position does not matter then.
	 */
	read(cursor: ScanCursor, start: number): LinkToken | null
	{
		if (!this.readAddress(cursor))
		{
			return null;
		}

		this.#tailReader.readQuery(cursor);

		return linkToken(cursor, start, 'email', (value) => this.#hrefs.email(value));
	}

	/**
	 * Reads `local@domain` and leaves the cursor after the domain; false when there is no address.
	 */
	readAddress(cursor: ScanCursor): boolean
	{
		const localPart = this.#hostReader.read(cursor, LOCAL_PART_POLICY);
		if (!localPart.isEmailLocalPart() || !cursor.consume(AT_CODE))
		{
			return false;
		}

		return this.#readDomain(cursor) && cursor.peek() !== AT_CODE;
	}

	/**
	 * Whether the domain after the `@` at `at` was already read and is not a domain, so no email ends there.
	 */
	hasNoDomainAfter(cursor: ScanCursor, at: number): boolean
	{
		const lastDomain = this.#lastDomains.get(cursor);

		return lastDomain !== undefined && lastDomain.start === at + 1 && lastDomain.end === -1;
	}

	/**
	 * The same `@` is reached from every word boundary of its local part, so the domain after it is read once.
	 */
	#readDomain(cursor: ScanCursor): boolean
	{
		const start = cursor.getCurrentPosition();
		let lastDomain = this.#lastDomains.get(cursor);
		if (lastDomain === undefined || lastDomain.start !== start)
		{
			const domain = this.#hostReader.readDomain(cursor, this.#tlds);
			lastDomain = { start, end: domain === null ? -1 : domain.end };
			this.#lastDomains.set(cursor, lastDomain);
		}

		const { end } = lastDomain;
		if (end === -1)
		{
			return false;
		}

		cursor.restore(end);

		return true;
	}
}
