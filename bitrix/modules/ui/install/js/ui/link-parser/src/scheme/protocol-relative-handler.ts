import { HostReader } from '../host/host-reader';
import { TldRegistry } from '../host/tld-registry';
import { type HrefBuilder } from '../href/href-builder';
import { linkToken } from '../link-token';
import { type ScanCursor } from '../scanner/scan-cursor';
import { NONE, type MatchOutcome } from '../types';
import { type SchemeHandler } from './scheme-handler';
import { UrlTailReader } from './url-tail-reader';

/**
 * `//host[tail]`. Without a scheme the host must be a domain with a known TLD.
 */
export class ProtocolRelativeHandler implements SchemeHandler
{
	#hrefs: HrefBuilder;
	#tlds: TldRegistry;
	#hostReader: HostReader = new HostReader();
	#tailReader: UrlTailReader = new UrlTailReader();

	constructor(hrefs: HrefBuilder, tlds: TldRegistry = TldRegistry.default())
	{
		this.#hrefs = hrefs;
		this.#tlds = tlds;
	}

	read(cursor: ScanCursor, start: number): MatchOutcome
	{
		if (this.#hostReader.readDomain(cursor, this.#tlds) === null)
		{
			return NONE;
		}

		this.#tailReader.readAll(cursor);

		return {
			kind: 'link',
			token: linkToken(cursor, start, 'url', (value) => this.#hrefs.protocolRelative(value)),
		};
	}
}
