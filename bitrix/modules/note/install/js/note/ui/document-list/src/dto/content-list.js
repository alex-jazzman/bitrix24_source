import { Type } from 'main.core';

/**
 * One shape of an answer for the recycle bin, the archive and live document lists.
 */

export function normalizeCursor(raw: mixed): ?Object
{
	return Type.isPlainObject(raw) ? raw : null;
}

// The section of the templates of the recycle bin. Like the technical section it names no base, so the
// levels of its content are keyed by this instead of a collection id.
export const TEMPLATES_SECTION = 'templates';

const SECTION_KINDS = new Set(['collection', 'withoutCollection', TEMPLATES_SECTION]);

// a section of the list - one knowledge base.
export function normalizeSection(raw: mixed): Object
{
	const source = Type.isPlainObject(raw) ? raw : {};
	const collectionId = Number(source.collectionId) || 0;
	const fallbackKind = collectionId > 0 ? 'collection' : 'withoutCollection';

	return {
		// null is the technical section: the knowledge base of these documents is gone - or the section
		// of the templates, told apart by its kind.
		collectionId: collectionId > 0 ? collectionId : null,
		kind: SECTION_KINDS.has(source.kind) ? source.kind : fallbackKind,
		title: String(source.title || ''),
		state: String(source.state || 'live'),
		count: Number(source.count) || 0,
		countOverflow: source.countOverflow === true,
		emoji: normalizeEmoji(source.emoji),
	};
}

// What the levels of a section are keyed by: its base, null for the technical section, the section of the
// templates by its kind.
export function sectionLevelId(section: ?Object): number | string | null
{
	return section?.kind === TEMPLATES_SECTION ? TEMPLATES_SECTION : (section?.collectionId ?? null);
}

// a card of a node.
export function normalizeNode(raw: mixed): Object
{
	const source = Type.isPlainObject(raw) ? raw : {};
	const documentId = Number(source.documentId) || 0;
	const collectionId = Number(source.collectionId) || 0;
	// The row of the bin the card stands for. Restoring and deleting for good address that row and
	// not the document, so on the surface of the recycle bin it is the identity of the card. Null
	// everywhere else.
	const recycleBinEntryId = Number(source.recycleBinEntryId) || 0;

	return {
		// `id` is what the lists key and select by: the row of the bin where there is one, the
		// document everywhere else.
		id: Number(source.id) || recycleBinEntryId || documentId,
		recycleBinEntryId: recycleBinEntryId > 0 ? recycleBinEntryId : null,
		documentId,
		collectionId: collectionId > 0 ? collectionId : null,
		collectionTitle: String(source.collectionTitle || ''),
		title: String(source.title || ''),
		author: normalizeActor(source.author),
		changedAt: source.changedAt ? String(source.changedAt) : null,
		state: String(source.state || 'live'),
		childCount: Number(source.childCount) || 0,
		hasChildren: source.hasChildren === true,
		path: Array.isArray(source.path) ? source.path.map((segment) => normalizePathSegment(segment)) : null,
		canRestore: source.canRestore === true,
		canHardDelete: source.canHardDelete === true,
		emoji: normalizeEmoji(source.emoji),
	};
}

/**
 * A segment of the path. The server tells what the segment points at by `kind` and carries one
 * `id` - the base or the document, depending on the kind. Here that pair becomes the two named
 * fields the pages navigate by, and `isBase` is the kind itself: a knowledge base is where a path
 * starts, and it is drawn and opened differently from a document.
 *
 * The named fields are read from the answer too when they are there: the block inside a node builds
 * its path out of the ancestors of the document, which have always spoken this way.
 */
export function normalizePathSegment(raw: mixed): Object
{
	const source = Type.isPlainObject(raw) ? raw : {};
	const kind = String(source.kind || '');
	const id = Number(source.id) || 0;
	const isBase = kind === 'collection' || source.isBase === true;

	return {
		documentId: isBase ? 0 : (Number(source.documentId) || id),
		collectionId: isBase ? (Number(source.collectionId) || id) : (Number(source.collectionId) || 0),
		title: String(source.title || ''),
		// live | trashed | archived - a segment carries the state of what it points at.
		state: String(source.state || 'live'),
		isBase,
	};
}

// page of a level: {items, nextCursor}.
export function normalizeLevel(raw: mixed): Object
{
	const source = Type.isPlainObject(raw) ? raw : {};

	return {
		items: (Array.isArray(source.items) ? source.items : []).map((item) => normalizeNode(item)),
		nextCursor: normalizeCursor(source.nextCursor),
	};
}

/**
 * First pages that arrived together with the section list, keyed by collection id as string
 * ("none" for the technical section). What the server preloads is its business - the page seeds
 * whatever came and asks for the rest as sections scroll into view.
 */
export function normalizePreloadedLevels(raw: mixed): Object
{
	if (!Type.isPlainObject(raw))
	{
		return {};
	}

	const out = {};
	for (const key of Object.keys(raw))
	{
		out[String(key)] = normalizeLevel(raw[key]);
	}

	return out;
}

function normalizeEmoji(raw: mixed): ?string
{
	return Type.isStringFilled(raw) ? raw : null;
}

function normalizeActor(raw: mixed): ?Object
{
	if (!Type.isPlainObject(raw))
	{
		return null;
	}

	return {
		id: Number(raw.id) || 0,
		name: String(raw.name || ''),
		photoUrl: raw.photoUrl ? String(raw.photoUrl) : null,
		color: raw.color ? String(raw.color) : null,
		isSystem: raw.isSystem === true,
	};
}
