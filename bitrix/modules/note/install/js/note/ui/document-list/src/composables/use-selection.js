import { reactive } from 'ui.vue3';

import { TEMPLATES_SECTION } from '../dto/content-list';

// The record id, and nothing composite. One surface never mixes two kinds of record - the row of
// the bin in the recycle bin, the document everywhere else - so the id alone identifies a card
// there, and the branch a card belongs to is kept in the entry rather than in the key.
//
// One key form is what lets a card ask the selection about itself by the same key the page put it
// under: the composite key told a card picked as {base, document} apart from the same card
// paginated in as a plain id, so the two stood in the map twice and only the derived set of ids
// hid it.
// A whole knowledge base is a unit of selection of its own, and it is not a record of the bin: the
// base is marked on the collection row, so its id belongs to a key space of its own. Documents keep
// the bare numeric key they always had - the surfaces that read `entries` by a record id find them
// exactly where they used to be.
export const KIND_DOCUMENT = 'document';
export const KIND_COLLECTION = 'collection';

function entryKey(entry: Object): number | string
{
	return entry.kind === KIND_COLLECTION ? `c${entry.id}` : entry.id;
}

// The section of the templates names no base and is known by its kind; any other branch by its base.
function toLevelId(collectionId: mixed): ?number | string
{
	if (collectionId === TEMPLATES_SECTION)
	{
		return TEMPLATES_SECTION;
	}

	return collectionId === null || collectionId === undefined ? null : Number(collectionId) || null;
}

function toEntry(value: mixed): ?Object
{
	if (value !== null && typeof value === 'object')
	{
		if (value.kind === KIND_COLLECTION)
		{
			const collectionId = Number(value.collectionId ?? value.id) || 0;

			return collectionId > 0
				? { kind: KIND_COLLECTION, id: collectionId, collectionId, documentId: null, hasChildren: false }
				: null
			;
		}

		const documentId = Number(value.documentId ?? value.id) || 0;
		const id = Number(value.id ?? value.documentId) || 0;
		if (documentId <= 0 || id <= 0)
		{
			return null;
		}

		return {
			kind: KIND_DOCUMENT,
			id,
			documentId,
			collectionId: toLevelId(value.collectionId),
			// Whether anything lies inside this node. Read by the page to decide whether the
			// operation has anything to ask about: a selection of leaves has no nested question.
			hasChildren: value.hasChildren === true,
		};
	}

	const id = Number(value) || 0;

	// One record shape whichever way the pick arrived: a bare id says nothing about a branch, and
	// the reader of the flag must not have to tell an absent field from a false one.
	return id > 0 ? { kind: KIND_DOCUMENT, id, documentId: null, collectionId: null, hasChildren: false } : null;
}

/**
 * Page-level multiple-selection state for the document list.
 *
 * Lives on the page (data()), NOT in the sidebar store. Returned as a single reactive object so
 * Options-API pages can hold it in data() without ref-unwrap surprises. "Select all" is not
 * enumerated here — pages route it to over-section endpoints.
 *
 * The unit of selection is a document - exactly the card that was ticked, at any depth. What
 * happens to the documents inside it is a separate question, asked once by the operation itself
 * ("together with the nested ones"), not decided by the selection behind the reader's back.
 */
export function createSelection(): Object
{
	return reactive({
		mode: false,
		entries: new Map(),

		get count(): number
		{
			return this.entries.size;
		},
		// Flat view of the selection, for the operations that address plain record ids. A new set on
		// every read, so it belongs in a handler and never in a template: read from a render it
		// handed the list a new identity on every tick, and every card in the list was redrawn
		// because of it. What the list is given is `entries` itself - keyed by the record id, so
		// `has` on it answers the same question, its identity holds while cards are picked one by
		// one, and Vue tracks that lookup per key.
		get ids(): Set
		{
			const ids = new Set();
			for (const entry of this.entries.values())
			{
				if (entry.kind !== KIND_COLLECTION)
				{
					ids.add(entry.id);
				}
			}

			return ids;
		},
		// The bases picked whole. They travel apart from the record ids because the operation
		// addresses them apart: a base goes back by its own command, with the tree it had.
		get collectionIds(): Array<number>
		{
			const ids = [];
			for (const entry of this.entries.values())
			{
				if (entry.kind === KIND_COLLECTION)
				{
					ids.push(entry.id);
				}
			}

			return ids;
		},
		get list(): Array<Object>
		{
			return [...this.entries.values()];
		},
		has(value): boolean
		{
			const entry = toEntry(value);

			return entry !== null && this.entries.has(entryKey(entry));
		},
		add(value): void
		{
			const entry = toEntry(value);
			if (entry === null)
			{
				return;
			}

			this.entries.set(entryKey(entry), entry);
		},
		remove(value): void
		{
			const entry = toEntry(value);
			if (entry !== null)
			{
				this.entries.delete(entryKey(entry));
			}
		},
		toggle(value): void
		{
			if (this.has(value))
			{
				this.remove(value);
			}
			else
			{
				this.add(value);
			}
		},
		set(values): void
		{
			this.entries = new Map();
			const source = Array.isArray(values) ? values : [...values];
			for (const value of source)
			{
				this.add(value);
			}
		},
		clear(): void
		{
			this.entries = new Map();
		},
		enter(): void
		{
			this.mode = true;
		},
		// Leaving selection mode always drops the current selection
		exit(): void
		{
			this.mode = false;
			this.entries = new Map();
		},
	});
}
