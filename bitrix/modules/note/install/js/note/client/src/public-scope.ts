import { Type } from 'main.core';

import { forgetPublicTree } from './public-tree';

/**
 * The scope of a public request lives here and nowhere else.
 *
 * Every public action is refused without the token of the link: the server pre-filter
 * (`ExternalAccessLink`) reads the scope from the `token` field of the request and answers
 * `NOTE_EXTERNAL_ACCESS_DENIED` when it is missing. That refusal is indistinguishable from a dead
 * link, so a service that forgot the token looks exactly like a visitor whose access was revoked -
 * which is why the token is not a parameter of any call: the client adds it by the name of the
 * action, and a new service cannot forget what it never passes.
 *
 * Module-level, like the refusal handler of the same extension and for the same reason: the panel
 * builds a client of its own, the editor takes the one it is given, small consumers call
 * `getNoteClient()`. A per-instance token would leave whichever client was built without it
 * sending scope-less requests.
 */
export const PUBLIC_ACTION_PREFIX = 'note.external.';

// Every action of the module carries it. What lies under this prefix and not under the public one
// is a combat action, and the token below is what says whether a combat action may be sent at all.
const MODULE_ACTION_PREFIX = 'note.';

// The name of the field the pre-filter reads. One place, so the client and its tests cannot drift.
export const PUBLIC_SCOPE_FIELD = 'token';

let currentToken: string = '';
let currentRouterBase: string = '';

// The token as it stands in the address of the link. The pattern is not anchored at the root of the
// host: a box portal may live in a directory of its own (DIR=/portal/), and the page is routed under
// it - /portal/pub/note/{token}/ - so an anchored pattern would find no token there at all.
const PUBLIC_TOKEN_PATTERN = /\/pub\/note\/([^/]+)\/?$/;

/**
 * Called once by the application start when the mount says the circuit is public. The
 * combat circuit never calls it, and its actions are not public ones, so nothing is added to a
 * single combat request.
 *
 * The argument is the base the router of the application is mounted on, and it is the one form of
 * the address the client keeps: the token is read out of it instead of the base being assembled back
 * from the token. The base is built by the server alone (the note.public component asks
 * ExternalAccessProvider::publicBasePath() for it), so a directory of a site travels here by itself,
 * and there is no second place where /pub/note/ is glued to a token.
 */
export function setPublicScope(routerBase: mixed): void
{
	currentRouterBase = normalizeRouterBase(routerBase);
	currentToken = PUBLIC_TOKEN_PATTERN.exec(currentRouterBase)?.[1] ?? '';
	if (currentToken === '')
	{
		currentRouterBase = '';
	}
	// The tree of a link belongs to that link: kept across a change of scope it would be handed to
	// the next mount as if it had been read for it.
	forgetPublicTree();
}

function normalizeRouterBase(rawBase: mixed): string
{
	if (!Type.isStringFilled(rawBase))
	{
		return '';
	}

	const trimmed = rawBase.trim();
	if (trimmed === '')
	{
		return '';
	}

	const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

	return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}

export function getPublicScopeToken(): string
{
	return currentToken;
}

// The base every address of the public circuit hangs off - the router of the application is mounted
// on it. Handed out as it came in and never built a second time by whoever needs an `href`: a row
// that has to draw a real address must draw the same one the router would.
//
// Empty outside the public circuit, so a caller that has no address to build gets no address.
export function getPublicRouterBase(): string
{
	return currentRouterBase;
}

export function isPublicAction(action: mixed): boolean
{
	return Type.isStringFilled(action) && action.startsWith(PUBLIC_ACTION_PREFIX);
}

/**
 * Whether this browser is serving a visitor of a link. The token answers it and no second flag is
 * kept beside it: the application sets the scope once at start and clears it on the way out, so a
 * circuit that has a link is exactly a circuit that has a token.
 */
export function isPublicCircuit(): boolean
{
	return currentToken !== '';
}

/**
 * A combat action of the module - one a visitor may not call at all.
 *
 * Naming them this way rather than listing them is what makes the ban structural: a service added
 * tomorrow is refused by the prefix of its action without anybody remembering to add it anywhere.
 */
export function isCombatModuleAction(action: mixed): boolean
{
	return Type.isStringFilled(action)
		&& action.startsWith(MODULE_ACTION_PREFIX)
		&& !action.startsWith(PUBLIC_ACTION_PREFIX)
	;
}
