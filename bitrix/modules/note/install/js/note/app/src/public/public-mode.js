import { Type } from 'main.core';

// The single source of the public-circuit flag for the whole application: it is read from the mount
// options once (`isPublicMode`) and handed down through provide/inject under PUBLIC_MODE_INJECT_KEY.
// Nothing else derives the flag - the combat circuit gets no such option at all, so every consumer
// sees the `false` default and behaves exactly as before.
//
// What the flag is allowed to hide is a closed list, fourteen places: the search input, "Archive"
// and "Recycle bin" (both the panel rows and their mobile duplicates in the footer), the fallback
// "Shared with me" row, the copying of a link into the portal (the document header, its mobile menu
// item, the knowledge base header), the declaration of the /search/, /shared/, /archive/ and
// /recyclebin/ routes, the favorites block of the panel, every favorite toggle (the knowledge base
// header, a tree row, a knowledge base row of the panel, the activity line of a document), the
// "My documents" tab, the bulk actions bar with the selection of cards, the presence of the editor
// (the collaboration status and the stack of participants), the content of the history chip except
// the date of the last change, the views eye and the subscription bell.
//
// Everything else a visitor must not see is driven by the permissions dictionary, which arrives
// all-false. The dictionary holds rights on collections, so a place of the portal, an address, an
// undeclared route, a personal list or setting of an account and plain data belong to the list
// above; anything the dictionary does cover stays out of it, or the two circuits would diverge
// over an answer that is already `false`.
//
// Two things the flag does outside the composition of the screen: it refuses the outgoing writes of
// the editor in the single point of DocumentService.#runWrite() and leaves AwarenessManager unbuilt.
export const PUBLIC_MODE_INJECT_KEY = 'isPublicMode';

// The base of the addresses the shell writes into `href` of its rows. Handed down the same way and
// for the same reason as the flag: a row of the public circuit must not carry an address inside the
// portal, and the base is the only part of such an address that differs between the circuits.
// Components read it with the combat base as the default, so a mount without the provide - and every
// component test - keeps the addresses it has always built.
export const ROUTER_BASE_INJECT_KEY = 'noteRouterBase';

// The base the combat circuit has always used. Stays the default so a mount without the option keeps
// working unchanged. The public base is never spelled out beside it: it comes from the server with
// the mount payload (ExternalAccessProvider::publicBasePath()).
export const DEFAULT_ROUTER_BASE = '/note/';

// The token of the link is not read here. The router base IS the address of the link - on a box
// portal `/{site dir}/pub/note/{token}/` - and note.client reads the token out of that base once,
// in setPublicScope(). A second reader of the same address is how the base and the token came to
// disagree about a portal living in a directory of its own.

export function isPublicMode(options: Object | null): boolean
{
	return options?.isPublicMode === true;
}

// The router base is a mount parameter now: `/note/` for the combat circuit, `/pub/note/{token}/` for
// the public one. Both leading and trailing slash are forced - createWebHistory treats the base as a
// plain prefix, and a missing trailing slash makes every route path glue onto the token.
export function resolveRouterBase(rawBase: mixed): string
{
	if (!Type.isString(rawBase) || rawBase.trim() === '')
	{
		return DEFAULT_ROUTER_BASE;
	}

	const trimmed = rawBase.trim();
	const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;

	return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
}
