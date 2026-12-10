import { ROUTE_NAME_DOCUMENT, ROUTE_NAME_TREE } from '../router/route-names';

type ReadingBack =
	| { kind: 'back' }
	| { kind: 'push', to: { name: string, query: { doc?: string } } }
	| { kind: 'none' }
;

/**
 * Where the "back" of the browser header row leads from an article: a step back when the router
 * has an entry before this one, otherwise - an article opened by a direct link - its place in the tree.
 */
export function resolveReadingBack({ route, historyState }: { route: ?Object, historyState: ?Object }): ReadingBack
{
	if (historyState?.back)
	{
		return { kind: 'back' };
	}

	const documentId = Number(route?.params?.id);
	if (route?.name === ROUTE_NAME_DOCUMENT && documentId > 0)
	{
		return { kind: 'push', to: { name: ROUTE_NAME_TREE, query: { doc: String(documentId) } } };
	}

	return { kind: 'none' };
}

/**
 * Where the "back" of the page header leads on the phone from a screen other than the tree and an article -
 * a knowledge base, the archive, the trash: a step back when the router has an entry before this one,
 * otherwise - a screen opened by a direct link - the tree.
 */
export function resolvePageBack({ historyState }: { historyState: ?Object }): ReadingBack
{
	if (historyState?.back)
	{
		return { kind: 'back' };
	}

	return { kind: 'push', to: { name: ROUTE_NAME_TREE, query: {} } };
}

// Articles seen live in this page: a step back that finds one of them archived or in the trash does not stop
// on it.
const seenLive: Set<number> = new Set();

// Positions of the history entry left and of the one come to: a step back is a move to a lower position.
// The presence of a forward entry alone does not tell it - a step forward keeps it too.
let currentPosition: ?number = null;
let previousPosition: ?number = null;

export function notePosition(position: ?number): void
{
	previousPosition = currentPosition;
	currentPosition = Number.isFinite(position) ? position : null;
}

type GoneArticle = { id: number, isArchived?: boolean, isTrashed?: boolean };

/**
 * Where a step back leads when the article it came to was archived or put to the trash after the reader
 * left it: on to the tree, to the row of the article the step was taken from. Null - the step stays on the
 * article: it is live, it was never seen live (opened from the archive or the trash), or the reader came to
 * it some other way than back.
 */
export function resolveGoneOnBack(
	{ document, historyState, resolveLocation }: {
		document: ?GoneArticle,
		historyState: ?Object,
		resolveLocation: (path: string) => ?Object,
	},
): ?{ name: string, query: Object }
{
	const id = Number(document?.id) || 0;
	if (id <= 0)
	{
		return null;
	}

	if (!document.isArchived && !document.isTrashed)
	{
		seenLive.add(id);

		return null;
	}

	const forward = historyState?.forward;
	const position = historyState?.position;
	const steppedBack = Number.isFinite(position) && previousPosition !== null && position < previousPosition;
	if (!seenLive.has(id) || !steppedBack || typeof forward !== 'string' || forward === '')
	{
		return null;
	}

	const from = resolveLocation(forward);
	const fromId = from?.name === ROUTE_NAME_DOCUMENT ? Number(from.params?.id) || 0 : 0;

	return { name: ROUTE_NAME_TREE, query: fromId > 0 ? { doc: String(fromId) } : {} };
}

export function forgetSeenArticles(): void
{
	seenLive.clear();
	currentPosition = null;
	previousPosition = null;
}
