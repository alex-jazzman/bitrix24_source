import { Type } from 'main.core';

export type CatalogItem = {
	id: number,
	title: string,
	description: string | null,
	isDescriptionDefault: boolean,
	iconUrl: string | null,
	editUrl: string | null,
	viewUrl: string | null,
	externalId: string | null,
	color: string | null,
	counter: number | null,
	isPinned: boolean,
	isHidden: boolean,
	isFavorite: boolean,
	isMine: boolean,
	isPublished: boolean,
	isNew: boolean,
	canShare: boolean,
	canDelete: boolean,
	ownerId: number,
	ownerName: string | null,
	kind: string,
	chatId: number | null,
	appChatId: number | null,
	appChatAccessible: boolean,
	appChatCreatable: boolean,
	appChatWritingAllowed: boolean | null,
	usageCount: number,
	reactionCount: number,
	isReacted: boolean,
	reactionPending?: boolean,
	favoritePending?: boolean,
};

export type CatalogItemChangeKind = 'reaction' | 'favorite' | 'pin' | 'rename';

export type CatalogItemListener = (itemIds: Array<number>) => void;

// a subset of the CatalogItem fields
export type CatalogItemFields = { [field: string]: mixed };

type CatalogItemChange = {
	values: CatalogItemFields,
	previous: CatalogItemFields,
	pending: boolean,
	// the last read issued when the change settled: reads up to it were started before the outcome was known
	settledAt: number | null,
};

const CHANGE_FIELDS: { [CatalogItemChangeKind]: Array<string> } = {
	reaction: ['isReacted', 'reactionCount'],
	favorite: ['isFavorite'],
	pin: ['isPinned'],
	rename: ['title', 'description', 'isDescriptionDefault', 'iconUrl'],
};

const PENDING_FIELDS: { [CatalogItemChangeKind]: 'reactionPending' | 'favoritePending' | null } = {
	reaction: 'reactionPending',
	favorite: 'favoritePending',
	pin: null,
	rename: null,
};

export function normalizeCount(value: mixed): number
{
	return Type.isNumber(value) && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

/**
 * The catalog keeps one record per item for the whole session. Listings hold item ids and point
 * here, server answers write into the record, and a local action (reaction, bookmark, pin,
 * rename) is a change on top of it: it outweighs the server while its request is in flight and
 * for the reads started before it settled, after that the server data wins.
 */
export class CatalogItemStore
{
	#records: Map<number, CatalogItem> = new Map();
	// the read whose data the record carries: an earlier read answering later does not roll it back
	#readAt: Map<number, number> = new Map();
	#changes: Map<number, Map<CatalogItemChangeKind, CatalogItemChange>> = new Map();
	#sequence: number = 0;
	#anomalies: number = 0;
	#listeners: Set<CatalogItemListener> = new Set();

	subscribe(listener: CatalogItemListener): () => void
	{
		this.#listeners.add(listener);

		return () => {
			this.#listeners.delete(listener);
		};
	}

	get(key: number): CatalogItem | null
	{
		return this.#records.get(key) ?? null;
	}

	resolve(keys: Array<number>): Array<CatalogItem>
	{
		const items = [];
		for (const key of keys)
		{
			const record = this.#records.get(key);
			if (record)
			{
				items.push(record);
			}
		}

		return items;
	}

	beginRead(): number
	{
		this.#sequence += 1;

		return this.#sequence;
	}

	/**
	 * Writes a server page read under the given token and returns the keys of its items in the
	 * server order. A page repeating an item keeps its first copy; an item without an id is an
	 * anomaly of the response and gets a record of its own instead of standing for every other one.
	 */
	writeServerItems(rawItems: Array<mixed>, readToken: number): Array<number>
	{
		const keys = [];
		const seen = new Set();
		const changed = [];
		for (const raw of rawItems)
		{
			const fields = normalizeCatalogItem(raw);
			if (fields.id <= 0)
			{
				this.#anomalies += 1;
				const key = -this.#anomalies;
				this.#records.set(key, fields);
				keys.push(key);

				continue;
			}

			if (seen.has(fields.id))
			{
				continue;
			}

			seen.add(fields.id);
			keys.push(fields.id);
			if (this.#writeServerItem(fields, readToken))
			{
				changed.push(fields.id);
			}
		}

		this.#emit(changed);

		return keys;
	}

	/**
	 * A field the server confirms on its own: the archive mark, a chat binding.
	 */
	patch(itemId: number, fields: CatalogItemFields): void
	{
		const record = this.#records.get(itemId);
		if (record)
		{
			Object.assign(record, fields);
			this.#emit([itemId]);
		}
	}

	isPending(itemId: number, kind: CatalogItemChangeKind): boolean
	{
		return this.#changes.get(itemId)?.get(kind)?.pending === true;
	}

	/**
	 * Applies an optimistic change. False when the item is unknown or the same change is still
	 * waiting for the server.
	 */
	startChange(itemId: number, kind: CatalogItemChangeKind, values: CatalogItemFields): boolean
	{
		const record = this.#records.get(itemId);
		if (!record || this.isPending(itemId, kind))
		{
			return false;
		}

		const own = pick(values, CHANGE_FIELDS[kind]);
		this.#changesOf(itemId).set(kind, {
			values: own,
			previous: pick(record, CHANGE_FIELDS[kind]),
			pending: true,
			settledAt: null,
		});
		this.#apply(itemId, record, kind, own, true);

		return true;
	}

	/**
	 * The server confirmed the change, with the values it answered or with the requested ones.
	 */
	settleChange(itemId: number, kind: CatalogItemChangeKind, values: CatalogItemFields | null = null): void
	{
		const record = this.#records.get(itemId);
		if (!record)
		{
			return;
		}

		const change = this.#changes.get(itemId)?.get(kind);
		const own = pick(values ?? change?.values ?? record, CHANGE_FIELDS[kind]);
		this.#changesOf(itemId).set(kind, {
			values: own,
			previous: change?.previous ?? own,
			pending: false,
			settledAt: this.#sequence,
		});
		this.#apply(itemId, record, kind, own, false);
	}

	/**
	 * The server refused the change: the item returns to the state it had before it, and that
	 * state settles the way a confirmed one does.
	 */
	revertChange(itemId: number, kind: CatalogItemChangeKind): void
	{
		const change = this.#changes.get(itemId)?.get(kind);
		if (change)
		{
			this.settleChange(itemId, kind, change.previous);
		}
	}

	clear(): void
	{
		this.#records.clear();
		this.#readAt.clear();
		this.#changes.clear();
	}

	destroy(): void
	{
		this.clear();
		this.#listeners.clear();
	}

	#writeServerItem(fields: CatalogItem, readToken: number): boolean
	{
		const record = this.#records.get(fields.id);
		if (!record)
		{
			this.#records.set(fields.id, fields);
			this.#readAt.set(fields.id, readToken);

			return false;
		}

		if (readToken < (this.#readAt.get(fields.id) ?? 0))
		{
			return false;
		}

		this.#readAt.set(fields.id, readToken);
		const server: CatalogItemFields = { ...fields };
		const changes = this.#changes.get(fields.id);
		for (const [kind, change] of changes ?? [])
		{
			if (change.pending || (change.settledAt !== null && change.settledAt >= readToken))
			{
				for (const field of CHANGE_FIELDS[kind])
				{
					delete server[field];
				}
			}
			else
			{
				changes?.delete(kind);
			}
		}

		if (changes?.size === 0)
		{
			this.#changes.delete(fields.id);
		}

		return assignChanged(record, server);
	}

	#apply(
		itemId: number,
		record: CatalogItem,
		kind: CatalogItemChangeKind,
		values: CatalogItemFields,
		pending: boolean,
	): void
	{
		const pendingField = PENDING_FIELDS[kind];
		Object.assign(record, values, pendingField ? { [pendingField]: pending } : {});
		this.#emit([itemId]);
	}

	#changesOf(itemId: number): Map<CatalogItemChangeKind, CatalogItemChange>
	{
		let changes = this.#changes.get(itemId);
		if (!changes)
		{
			changes = new Map();
			this.#changes.set(itemId, changes);
		}

		return changes;
	}

	#emit(itemIds: Array<number>): void
	{
		if (itemIds.length === 0)
		{
			return;
		}

		for (const listener of this.#listeners)
		{
			listener(itemIds);
		}
	}
}

function pick(source: CatalogItemFields, fields: Array<string>): CatalogItemFields
{
	const present = fields.filter((field) => Object.hasOwn(source, field));

	return Object.fromEntries(present.map((field) => [field, source[field]]));
}

function assignChanged(record: CatalogItem, fields: CatalogItemFields): boolean
{
	const changed = Object.entries(fields).filter(([field, value]) => record[field] !== value);
	Object.assign(record, Object.fromEntries(changed));

	return changed.length > 0;
}

function normalizeId(value: mixed): number
{
	return Type.isNumber(value) ? value : Number.parseInt(value, 10) || 0;
}

function normalizeCatalogItem(raw: any): CatalogItem
{
	return {
		id: normalizeId(raw?.id),
		title: Type.isString(raw?.title) ? raw.title : '',
		description: Type.isString(raw?.description) ? raw.description : null,
		isDescriptionDefault: Boolean(raw?.isDescriptionDefault),
		iconUrl: Type.isString(raw?.iconUrl) ? raw.iconUrl : null,
		editUrl: normalizeUrl(raw?.editUrl ?? raw?.EDIT_URL),
		viewUrl: normalizeUrl(raw?.viewUrl ?? raw?.VIEW_URL),
		externalId: Type.isString(raw?.externalId) ? raw.externalId : null,
		color: normalizeColor(raw?.color ?? raw?.COLOR),
		counter: Type.isNumber(raw?.counter) ? raw.counter : null,
		isPinned: Boolean(raw?.isPinned),
		isHidden: Boolean(raw?.isHidden),
		isFavorite: Boolean(raw?.isFavorite),
		isMine: Boolean(raw?.isMine),
		isPublished: Boolean(raw?.isPublished),
		isNew: Boolean(raw?.isNew),
		canShare: Type.isBoolean(raw?.canShare) ? raw.canShare : false,
		canDelete: Type.isBoolean(raw?.canDelete) ? raw.canDelete : false,
		ownerId: normalizeId(raw?.ownerId),
		ownerName: Type.isStringFilled(raw?.ownerName) ? raw.ownerName : null,
		kind: Type.isString(raw?.kind) ? raw.kind : '',
		chatId: normalizeChatId(raw?.chatId),
		appChatId: normalizeChatId(raw?.appChatId),
		appChatAccessible: Boolean(raw?.appChatAccessible),
		appChatCreatable: Boolean(raw?.appChatCreatable),
		appChatWritingAllowed: Type.isBoolean(raw?.appChatWritingAllowed) ? raw.appChatWritingAllowed : null,
		usageCount: normalizeCount(raw?.usageCount),
		reactionCount: normalizeCount(raw?.reactionCount),
		isReacted: raw?.isReacted === true,
	};
}

function normalizeChatId(value: mixed): number | null
{
	if (Type.isNumber(value) && value > 0)
	{
		return value;
	}

	if (Type.isString(value))
	{
		const parsed = Number.parseInt(value, 10);

		return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
	}

	return null;
}

function normalizeColor(value: mixed): string | null
{
	if (!Type.isString(value))
	{
		return null;
	}

	return /^#[\dA-Fa-f]{6}$/.test(value) ? value : null;
}

function normalizeUrl(value: mixed): string | null
{
	if (!Type.isString(value))
	{
		return null;
	}

	const normalized = value.trim();
	if (normalized === '')
	{
		return null;
	}

	if (normalized.startsWith('//'))
	{
		return null;
	}

	if (!/^[A-Za-z][\d+.A-Za-z-]*:/.test(normalized))
	{
		return normalized.startsWith('/') ? normalized : null;
	}

	try
	{
		const url = new URL(normalized);

		return ['http:', 'https:'].includes(url.protocol) ? normalized : null;
	}
	catch
	{
		return null;
	}
}
