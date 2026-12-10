import { type HrefBuilder } from '../href/href-builder';
import { type SchemeName } from '../types';
import { HierarchicalHandler } from './hierarchical-handler';
import { MagnetHandler } from './magnet-handler';
import { MailtoHandler } from './mailto-handler';
import { MessengerHandler } from './messenger-handler';
import { PhoneHandler } from './phone-handler';
import { ProtocolRelativeHandler } from './protocol-relative-handler';
import { type SchemeHandler } from './scheme-handler';
import { SCHEME_NAMES } from './scheme-set';

export function createDefaultHandlers(hrefs: HrefBuilder): Map<SchemeName, SchemeHandler>
{
	const hierarchical = new HierarchicalHandler();
	const messenger = new MessengerHandler();

	// A record keyed by the scheme type, so a scheme without a handler does not compile.
	const handlers: Record<SchemeName, SchemeHandler> = {
		'http://': hierarchical,
		'https://': hierarchical,
		'ftp://': hierarchical,
		'bitrix24://': hierarchical,
		'//': new ProtocolRelativeHandler(hrefs),
		'mailto:': new MailtoHandler(hrefs),
		'magnet:': new MagnetHandler(),
		'skype:': messenger,
		'callto:': messenger,
		'tel:': new PhoneHandler(),
	};

	return new Map(SCHEME_NAMES.map((scheme) => [scheme, handlers[scheme]]));
}
