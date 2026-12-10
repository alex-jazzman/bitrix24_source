import { Type } from 'main.core';

/** What the page tells about the short public address the opening stays on. */
export type ShortLink = {
	url: string,
	code: string,
	// the operation the server chose for the visitor: the transition of an employee or the continuation of a guest
	editOperation?: 'modeTransition' | 'continue',
	sessid: string,
};

/**
 * The fields the switch to editing of a short opening is posted with to its own address: the code once more,
 * the operation the server chose for the visitor and the mode. An employee moves by the transition with the CSRF
 * token the server asks him for; a guest goes on by the continuation, which the server answers by the mode of
 * the link. The mode never goes into the address itself.
 *
 * Absence is `undefined`, as for every optional field of the mount context of the header: any other opening
 * is navigated to the address of the switch, as before.
 */
export function readShortLinkEditForm(shortLink: ?ShortLink): ?{ [string]: string }
{
	if (!Type.isPlainObject(shortLink) || !Type.isStringFilled(shortLink.code))
	{
		return undefined;
	}

	if (shortLink.editOperation === 'continue')
	{
		return {
			shortLinkCode: shortLink.code,
			operation: 'continue',
			requestedMode: 'edit',
		};
	}

	if (!Type.isStringFilled(shortLink.sessid))
	{
		return undefined;
	}

	return {
		shortLinkCode: shortLink.code,
		operation: 'modeTransition',
		requestedMode: 'edit',
		sessid: shortLink.sessid,
	};
}
