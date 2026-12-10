import { TldRegistry } from '../host/tld-registry';
import { type HrefBuilder } from '../href/href-builder';
import { linkToken } from '../link-token';
import { ScanCursor } from '../scanner/scan-cursor';
import { ABSORBED, NONE, type MatchOutcome } from '../types';
import { EmailReader } from './email-reader';
import { type SchemeHandler } from './scheme-handler';
import { UrlTailReader } from './url-tail-reader';

const COMMA: number = 0x2C;
const QUESTION: number = 0x3F;
const TO_FIELD_PATTERN: RegExp = /[&?]to=([^#&]*)/i;

/**
 * `mailto:` with comma-separated addresses and an optional `?query`, or with the query only, as in
 * `mailto:?to=a@b.ru&subject=x`. Each address follows the rules of an email without a scheme.
 */
export class MailtoHandler implements SchemeHandler
{
	#emailReader: EmailReader;
	#tailReader: UrlTailReader = new UrlTailReader();

	constructor(hrefs: HrefBuilder, tlds: TldRegistry = TldRegistry.default())
	{
		this.#emailReader = new EmailReader(hrefs, tlds);
	}

	read(cursor: ScanCursor, start: number): MatchOutcome
	{
		if (cursor.peek() === QUESTION)
		{
			const queryStart = cursor.getCurrentPosition();
			this.#tailReader.readQuery(cursor);

			// A query without a valid recipient stays text, and it is not scanned again for another `mailto:`.
			return this.#hasRecipient(cursor.slice(queryStart))
				? { kind: 'link', token: linkToken(cursor, start, 'email') }
				: ABSORBED;
		}

		if (!this.#emailReader.readAddress(cursor))
		{
			return NONE;
		}

		this.#readMoreAddresses(cursor);
		this.#tailReader.readQuery(cursor);

		return { kind: 'link', token: linkToken(cursor, start, 'email') };
	}

	/**
	 * Whether the `to` field of the query starts with a valid address, as in `?to=a@b.ru&subject=x`.
	 */
	#hasRecipient(query: string): boolean
	{
		const to = TO_FIELD_PATTERN.exec(query)?.[1];
		if (to === undefined)
		{
			return false;
		}

		let recipient: string = to;
		try
		{
			recipient = decodeURIComponent(recipient);
		}
		catch
		{
			return false;
		}

		const cursor = new ScanCursor(recipient);

		return this.#emailReader.readAddress(cursor) && (!cursor.hasNext() || cursor.peek() === COMMA);
	}

	#readMoreAddresses(cursor: ScanCursor): void
	{
		while (cursor.peek() === COMMA)
		{
			const mark = cursor.mark();
			cursor.moveNext();
			if (!this.#emailReader.readAddress(cursor))
			{
				cursor.restore(mark);

				return;
			}
		}
	}
}
