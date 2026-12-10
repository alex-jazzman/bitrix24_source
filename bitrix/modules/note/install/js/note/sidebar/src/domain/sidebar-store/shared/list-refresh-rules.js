// Which personal lists a push costs a read. The table is pure: what the client holds comes in the context,
// and the caller marks the keys the answer names. The mode of the block is not asked: it decides which
// marked list is read, never which one is marked.

export type ListName = 'favorites' | 'subscriptions';

export type ListContext = {
	hasFavoriteRow?: (entityType: string, entityId: number) => boolean,
	hasSubscriptionRow?: (documentId: number) => boolean,
	// Whether a row of the list stands over one of these documents: its chevron follows them.
	isParentTouched?: (documentIds: number[], list: ListName) => boolean,
	// Whether the client cannot place one of these documents relative to the rows of the list.
	isSubtreeUnknown?: (documentIds: number[], list: ListName) => boolean,
	// Whether the list holds a row of this base or of a document of it.
	holdsCollection?: (list: ListName, collectionId: number) => boolean,
	favoritesHasNextPage?: boolean,
	subscriptionsHasNextPage?: boolean,
	isCollectionVisible: (collectionId: number) => boolean,
	mode?: 'favorites' | 'subscriptions',
};

export type ListRefresh = {
	favorites: boolean,
	subscriptions: boolean,
	counts: boolean,
};

// A row leaves, changes a flag or its chevron: a list is marked only if it can hold what changed.
const PRESENT = 'present';
// A row comes back, and a row hidden by a lost access is not on the client to be checked: the list is
// marked whatever it holds, unless the owners of rows were told on their personal channels.
const RETURNED = 'returned';
// Gone for good: the rows went with the bin already.
const IGNORE = 'ignore';

const RULES: { [string]: { favorites: string, subscriptions: string } } = Object.freeze({
	// An archived document keeps its star (only the chevron may follow) and leaves the notifications.
	documentArchive: { favorites: PRESENT, subscriptions: PRESENT },
	documentDelete: { favorites: PRESENT, subscriptions: PRESENT },
	collectionArchive: { favorites: PRESENT, subscriptions: PRESENT },
	collectionDelete: { favorites: PRESENT, subscriptions: PRESENT },
	// Unarchiving a base lifts the flag of the base alone: its documents stay in the archive.
	collectionRestore: { favorites: PRESENT, subscriptions: IGNORE },
	collectionCapabilities: { favorites: PRESENT, subscriptions: PRESENT },
	documentRestore: { favorites: RETURNED, subscriptions: RETURNED },
	collectionRestoreFromBin: { favorites: RETURNED, subscriptions: RETURNED },
	collectionListInvalidated: { favorites: RETURNED, subscriptions: RETURNED },
	documentHardDelete: { favorites: IGNORE, subscriptions: IGNORE },
	collectionHardDelete: { favorites: IGNORE, subscriptions: IGNORE },
});

// Pushes about a whole base: a row of the base itself or of any document of it is what they touch.
const COLLECTION_WIDE = new Set([
	'collectionArchive',
	'collectionDelete',
	'collectionRestore',
	'collectionCapabilities',
]);

const NOTHING: ListRefresh = Object.freeze({ favorites: false, subscriptions: false, counts: false });
const BOTH: ListRefresh = Object.freeze({ favorites: true, subscriptions: true, counts: true });

// The copy a document grantee receives (sharedScope) is judged like any other: their rows follow the
// document as well.
export function resolveListRefresh(command: string, payload: Object, ctx: ListContext): ListRefresh
{
	if (command === 'personalListsChanged')
	{
		return BOTH;
	}

	if (command === 'documentAccessCascade')
	{
		return resolveAccessCascade(payload, ctx);
	}

	const rule = RULES[command];
	if (!rule)
	{
		return NOTHING;
	}

	const favorites = applies(rule.favorites, 'favorites', command, payload, ctx);
	const subscriptions = applies(rule.subscriptions, 'subscriptions', command, payload, ctx);

	return { favorites, subscriptions, counts: favorites || subscriptions };
}

// A cascade inside a base the reader views changes nothing of the lists; past that the push does not say
// whether access was given or taken.
function resolveAccessCascade(payload: Object, ctx: ListContext): ListRefresh
{
	const collectionId = Number(payload?.collectionId);
	if (!Number.isFinite(collectionId) || collectionId <= 0 || ctx.isCollectionVisible(collectionId))
	{
		return NOTHING;
	}

	return isOwnersNotified(payload) ? NOTHING : BOTH;
}

function applies(rule: string, list: ListName, command: string, payload: Object, ctx: ListContext): boolean
{
	if (rule === RETURNED)
	{
		return !isOwnersNotified(payload);
	}

	if (rule === PRESENT)
	{
		return isPresent(list, command, payload, ctx);
	}

	return false;
}

function isOwnersNotified(payload: Object): boolean
{
	return payload?.ownersNotified === true;
}

function isPresent(list: ListName, command: string, payload: Object, ctx: ListContext): boolean
{
	// Data the client does not have: the ids were not sent, or the rows are not read to the end.
	if (payload?.requestRefetch === true || hasNextPage(list, ctx))
	{
		return true;
	}

	const collectionId = Number(payload?.collectionId);
	if (COLLECTION_WIDE.has(command) && Number.isInteger(collectionId) && collectionId > 0)
	{
		if (list === 'favorites' && ctx.hasFavoriteRow?.('collection', collectionId) === true)
		{
			return true;
		}

		if (ctx.holdsCollection?.(list, collectionId) === true)
		{
			return true;
		}
	}

	const documentIds = documentIdsOf(payload);
	if (documentIds.length === 0)
	{
		return false;
	}

	const hasRow = list === 'favorites'
		? (id: number) => ctx.hasFavoriteRow?.('document', id) === true
		: (id: number) => ctx.hasSubscriptionRow?.(id) === true
	;

	return documentIds.some(hasRow)
		|| ctx.isParentTouched?.(documentIds, list) === true
		|| ctx.isSubtreeUnknown?.(documentIds, list) === true
	;
}

function hasNextPage(list: ListName, ctx: ListContext): boolean
{
	return list === 'favorites' ? ctx.favoritesHasNextPage === true : ctx.subscriptionsHasNextPage === true;
}

function documentIdsOf(payload: Object): number[]
{
	const raw = Array.isArray(payload?.documentIds) ? payload.documentIds : [payload?.documentId];

	return raw
		.map((id) => Number(id))
		.filter((id) => Number.isInteger(id) && id > 0)
	;
}
