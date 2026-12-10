import { Type } from 'main.core';

// Which branches of the sidebar tree the reader left open. The browser's memory only: a remembered branch is
// a convenience, and losing it - another browser, cleared storage, private mode - costs one click.
//
// Every operation reads the record, changes it and writes it back whole, inside try/catch: another tab may
// have written in between, and a browser with storage switched off must give an empty tree, not break it.

export const TreeExpansionKind = Object.freeze({
	COLLECTION: 'c',
	DOCUMENT: 'd',
	SHARED: 's',
});

export type TreeExpansionEntry = {
	k: 'c' | 'd' | 's',
	c: number,
	id: number,
	p: number | null,
};

export type TreeExpansionState = {
	sharedOpen: boolean,
	items: TreeExpansionEntry[],
};

const VERSION = 1;
// The server answers for at most this many branches in one call, so more would never be restored anyway.
export const TREE_EXPANSION_MAX_ENTRIES = 200;

const KINDS = new Set(Object.values(TreeExpansionKind));

function toPositiveInt(value: any): number | null
{
	const number = Number(value);

	return Number.isInteger(number) && number > 0 ? number : null;
}

function normalizeEntry(raw: any): TreeExpansionEntry | null
{
	if (!Type.isPlainObject(raw) || !KINDS.has(raw.k))
	{
		return null;
	}

	const collectionId = toPositiveInt(raw.c);
	const id = toPositiveInt(raw.id);
	if (collectionId === null || id === null)
	{
		return null;
	}

	if (raw.k === TreeExpansionKind.COLLECTION)
	{
		return collectionId === id ? { k: raw.k, c: collectionId, id, p: null } : null;
	}

	return { k: raw.k, c: collectionId, id, p: toPositiveInt(raw.p) };
}

function entryKey(entry: TreeExpansionEntry): string
{
	return `${entry.k}:${entry.id}`;
}

function emptyState(): TreeExpansionState
{
	return { sharedOpen: false, items: [] };
}

export class TreeExpansionStorage
{
	#key: string;
	#getStorage: () => Storage;

	constructor(key: string, getStorage: () => Storage = () => window.localStorage)
	{
		this.#key = key;
		this.#getStorage = getStorage;
	}

	read(): TreeExpansionState
	{
		try
		{
			const raw = this.#getStorage().getItem(this.#key);
			if (!Type.isStringFilled(raw))
			{
				return emptyState();
			}

			const parsed = JSON.parse(raw);
			if (!Type.isPlainObject(parsed) || parsed.v !== VERSION || !Type.isArray(parsed.items))
			{
				return emptyState();
			}

			const byKey = new Map();
			for (const item of parsed.items)
			{
				const entry = normalizeEntry(item);
				if (entry !== null)
				{
					byKey.delete(entryKey(entry));
					byKey.set(entryKey(entry), entry);
				}
			}

			return {
				sharedOpen: parsed.sharedOpen === true,
				items: [...byKey.values()].slice(-TREE_EXPANSION_MAX_ENTRIES),
			};
		}
		catch
		{
			return emptyState();
		}
	}

	// Moves the entries to the end, the most recent place, in one write: a press with Alt remembers up to
	// the whole limit at once. Over the limit the oldest go.
	remember(entries: TreeExpansionEntry[]): void
	{
		const added = entries.map((entry) => normalizeEntry(entry)).filter(Boolean);
		if (added.length === 0)
		{
			return;
		}

		this.#update((state) => {
			const byKey = new Map(state.items.map((entry) => [entryKey(entry), entry]));
			for (const entry of added)
			{
				byKey.delete(entryKey(entry));
				byKey.set(entryKey(entry), entry);
			}

			return { ...state, items: [...byKey.values()].slice(-TREE_EXPANSION_MAX_ENTRIES) };
		});
	}

	// Only the kind and the id identify an entry, so a caller that no longer knows the parent can still forget.
	forget(entries: Array<{ k: string, id: number }>): void
	{
		const keys = new Set(
			entries
				.filter((entry) => Type.isPlainObject(entry) && KINDS.has(entry.k) && toPositiveInt(entry.id) !== null)
				.map((entry) => `${entry.k}:${toPositiveInt(entry.id)}`),
		);
		if (keys.size === 0)
		{
			return;
		}

		this.#update((state) => ({
			...state,
			items: state.items.filter((entry) => !keys.has(entryKey(entry))),
		}));
	}

	setSharedOpen(open: boolean): void
	{
		this.#update((state) => ({ ...state, sharedOpen: open === true }));
	}

	#update(change: (state: TreeExpansionState) => TreeExpansionState): void
	{
		try
		{
			const next = change(this.read());
			this.#getStorage().setItem(this.#key, JSON.stringify({
				v: VERSION,
				sharedOpen: next.sharedOpen,
				items: next.items,
			}));
		}
		catch
		{
			// Quota spent or storage switched off: the tree keeps working, it just forgets on reload.
		}
	}
}

// The key belongs to the reader: an employee by account, a visitor of a public link by the base the link
// opens. Without either there is nobody to remember for.
export function createTreeExpansionStorage(
	{ publicMode, userId, publicCollectionId }: {
		publicMode: boolean,
		userId: number,
		publicCollectionId: number,
	},
	getStorage?: () => Storage,
): TreeExpansionStorage | null
{
	const owner = toPositiveInt(publicMode ? publicCollectionId : userId);
	if (owner === null)
	{
		return null;
	}

	return new TreeExpansionStorage(publicMode ? `note.public.tree.${owner}` : `note.tree.${owner}`, getStorage);
}
