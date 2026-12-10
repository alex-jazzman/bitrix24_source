import { Type, Uri } from 'main.core';

/** The proof of holding the unified link, under the name the server prints it into the address by. */
const UNIFIED_LINK_SIGNATURE_PARAMETER = '_uls';

/**
 * The proof of holding the unified link, taken out of the address of the download the server printed
 * into this page: an opening let in by the link carries the proof there, and an opening standing on
 * rights of its own carries no such parameter at all.
 *
 * Absence is `undefined` and never `null`, because the header tells an absent field of the mount
 * context from a field carrying something it cannot use, and refuses to mount on the second.
 *
 * The address is relative, so it is read by the parser of the module, which asks for no origin. An
 * address that describes nothing usable is an address without the proof rather than a reason to leave
 * the page headerless.
 */
export function readUnifiedLinkSignature(url: ?string): ?string
{
	if (!Type.isStringFilled(url))
	{
		return undefined;
	}

	const signature = new Uri(url).getQueryParam(UNIFIED_LINK_SIGNATURE_PARAMETER);

	return Type.isStringFilled(signature) ? signature : undefined;
}
