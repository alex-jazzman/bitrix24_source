import { markRaw, reactive } from 'ui.vue3';

import { TEMPLATES_SECTION } from '../dto/content-list';

const ROOT_KEY = 'root';
const DEFAULT_LIMIT = 50;
// How many sections one batch asks about by default. A page of sections is the most a list holds at
// once, so past it the request would be asking about sections nobody can have on screen; the server
// answers for no more than this either. A surface whose answer costs more per section named says so
// with `maxBatch`.
const MAX_BATCH_SECTIONS = 50;
// How long the queue of sections stays open before it goes out as a request. A microtask would close
// it within one run of the list's effect, and the reader does not reveal sections that way: scrolling
// brings them into view one or two per frame, so a queue closed that early is a request per section.
// The window is a fraction of a scroll gesture, so what it buys is the batch actually being a batch.
const BATCH_WINDOW_MS = 120;

// Shared placeholder for a level nobody has touched yet: reads are frequent (every card asks
// whether it is expanded), and creating an entry on read would mutate state during render.
const EMPTY_LEVEL = Object.freeze({
	expanded: false,
	loaded: false,
	loading: false,
	// Asked for, and nothing came back. Kept apart from "not loaded yet" because the two lead to
	// opposite behaviour: one has to be asked for, the other must not be asked again on its own.
	unanswered: false,
	cursor: null,
	items: [],
});

function levelKey(collectionId: ?number, parentId: ?number): string
{
	return `${collectionId ?? 'none'}:${parentId ?? ROOT_KEY}`;
}

function nodeKey(collectionId: ?number, documentId: ?number): string
{
	return `${collectionId ?? 'none'}:${documentId ?? ROOT_KEY}`;
}

/**
 * one level of the tree at a time.
 *
 * A node is expanded on demand and its children are pulled page by page through the cursor of
 * the level API; there is no recursive prefetch. The top level of a section is a level too - the one
 * whose parent is null - so a section and a node share the same state and the same loading path.
 *
 * `load` is the surface-specific fetch ({collectionId, parentId, cursor, limit, signal}) so that the
 * recycle bin, the archive and the live tree can all reuse this loader.
 *
 * `loadMany` is the same for a screenful of sections at once ({collectionIds, limit, signal} -> a map of
 * top levels keyed by collection id). Sections come up open and only the first few travel with the
 * list, so without it a list of fifty bases costs a request per base as it is scrolled through.
 * Surfaces that have no sections at all (the tree of a live base) leave it out.
 *
 * `maxBatch` limits how many sections one request may name. Longer queues are split into batches.
 */
export function createLevelLoader(
	{
		load,
		loadMany = null,
		limit = DEFAULT_LIMIT,
		maxBatch = MAX_BATCH_SECTIONS,
		batchWindowMs = BATCH_WINDOW_MS,
		onError = null,
	}: {
		load: (params: Object) => Promise<Object>,
		loadMany?: ?(params: Object) => Promise<Object>,
		limit?: number,
		maxBatch?: number,
		batchWindowMs?: number,
		onError?: ?(error: mixed) => void,
	},
): Object
{
	const state = reactive({
		levels: {},
		// documentId -> parent documentId, remembered as levels arrive. The branch a card belongs to
		// is only knowable for what has been loaded, which is exactly what the selection needs.
		parents: {},
	});
	let requestSeq = 0;
	// A full reset starts a new generation: whatever the old one still has on the wire is aborted,
	// and an answer or an error that comes back anyway is not written anywhere.
	let generation = 0;
	let abortController = new AbortController();

	const entryOf = (collectionId: ?number, parentId: ?number): Object => {
		const key = levelKey(collectionId, parentId);
		if (!state.levels[key])
		{
			state.levels[key] = {
				expanded: parentId === null,
				loaded: false,
				loading: false,
				unanswered: false,
				cursor: null,
				items: [],
				requestId: 0,
			};
		}

		return state.levels[key];
	};

	// The answer of a level does not repeat the base on every card - the recycle bin does not send it
	// at all. The level knows which base it belongs to, so it writes it onto the cards it holds: from
	// here down a node is the pair (base, document) everywhere, in the level keys and in the tick of
	// a checkbox alike.
	const stampCollection = (collectionId: ?number, items: Array<Object>): Array<Object> => {
		if (collectionId === null || collectionId === undefined)
		{
			return items;
		}

		return items.map((item) => (
			(item?.collectionId ?? null) === null ? { ...item, collectionId } : item
		));
	};

	const rememberParents = (collectionId: ?number, parentId: ?number, items: Array<Object>): void => {
		for (const item of items)
		{
			const documentId = Number(item?.documentId ?? item?.id) || 0;
			if (documentId > 0)
			{
				state.parents[nodeKey(collectionId, documentId)] = parentId ?? null;
			}
		}
	};

	// The one place a page that arrived is written down, whether it was asked for, came with the
	// list, or came in a batch with other sections.
	const writePage = (collectionId: ?number, parentId: ?number, page: ?Object, append: boolean): void => {
		const entry = entryOf(collectionId, parentId);
		const items = stampCollection(collectionId, Array.isArray(page?.items) ? page.items : []);
		entry.items = append ? [...entry.items, ...items] : items;
		entry.cursor = page?.nextCursor || null;
		entry.loaded = true;
		entry.unanswered = false;
		rememberParents(collectionId, parentId, items);
	};

	// Sections asked for within one tick go out as one request: the list marks a screenful of them
	// in a single run of its effect, and a request per section is what the batch exists to remove.
	// The queue carries the generation of each entry, so an answer for a section the reader has
	// meanwhile collapsed or re-read is dropped exactly the way a single page is.
	let queuedSections = null;
	let queuedTimer = null;

	const fetchSections = async (batch: Array<Array>): Promise<void> => {
		// Sections the answer did not name, collected rather than read on the spot: read on the spot
		// they go out together, and a batch that named few of its sections becomes the very storm of
		// requests the batch exists to remove.
		const unnamed = [];
		const batchGeneration = generation;
		const settle = (page: ?Object, collectionId: number, requestId: number, answered: boolean): void => {
			// Read and not created: a section the list has meanwhile dropped altogether - a new
			// query, a re-read - is not brought back to life by an answer about it.
			const entry = state.levels[levelKey(collectionId, null)];
			if (!entry || entry.requestId !== requestId)
			{
				return;
			}

			entry.loading = false;
			if (!entry.expanded)
			{
				return;
			}

			if (page)
			{
				writePage(collectionId, null, page, false);

				return;
			}

			// A section missing from the batch response is requested on its own so it does not stay empty.
			if (answered)
			{
				unnamed.push(collectionId);

				return;
			}

			// The batch itself failed. Asking every section of it one by one would turn one failed
			// request into a request per section, so the level waits for something deliberate -
			// the reader opening it again, an operation re-reading it, or the list being read anew.
			entry.unanswered = true;
		};

		try
		{
			const levels = await loadMany({
				collectionIds: batch.map(([collectionId]) => collectionId),
				limit,
				signal: abortController.signal,
			});
			if (batchGeneration !== generation)
			{
				return;
			}

			for (const [collectionId, requestId] of batch)
			{
				settle(levels?.[String(collectionId)], collectionId, requestId, true);
			}
		}
		catch (error)
		{
			if (batchGeneration !== generation)
			{
				return;
			}

			for (const [collectionId, requestId] of batch)
			{
				settle(null, collectionId, requestId, false);
			}

			onError?.(error);
		}

		// One at a time: each of these is a read of its own, and the point of holding them back is
		// that the server never sees them arrive together.
		for (const collectionId of unnamed)
		{
			if (batchGeneration !== generation)
			{
				return;
			}

			// eslint-disable-next-line no-await-in-loop
			await fetchPage(collectionId, null, false);
		}
	};

	const queueSection = (collectionId: number): void => {
		const entry = entryOf(collectionId, null);
		const requestId = ++requestSeq;
		entry.requestId = requestId;
		entry.loading = true;

		if (queuedSections === null)
		{
			queuedSections = new Map();
			const flush = () => {
				const batch = [...(queuedSections ?? [])];
				queuedSections = null;
				queuedTimer = null;
				const size = Math.max(1, Math.min(maxBatch, MAX_BATCH_SECTIONS));
				for (let from = 0; from < batch.length; from += size)
				{
					void fetchSections(batch.slice(from, from + size));
				}
			};

			if (batchWindowMs > 0)
			{
				queuedTimer = setTimeout(flush, batchWindowMs);
			}
			else
			{
				void Promise.resolve().then(flush);
			}
		}

		queuedSections.set(collectionId, requestId);
	};

	const fetchPage = async (collectionId: ?number, parentId: ?number, append: boolean): Promise<void> => {
		const entry = entryOf(collectionId, parentId);
		if (entry.loading)
		{
			return;
		}

		const requestId = ++requestSeq;
		entry.requestId = requestId;
		entry.loading = true;
		const pageGeneration = generation;
		const key = levelKey(collectionId, parentId);
		// The level may have been thrown away meanwhile - by a full reset or a reset of its section -
		// and then nothing that comes back belongs to what is on screen now.
		const isCurrent = (): boolean => (
			pageGeneration === generation
			&& state.levels[key] === entry
			&& entry.requestId === requestId
		);

		try
		{
			const page = await load({
				collectionId,
				parentId,
				cursor: append ? entry.cursor : null,
				limit,
				signal: abortController.signal,
			});

			// A page that arrives after the node was collapsed is dropped: the user closed the node,
			// and merging children in would silently reopen a level nobody asked for. `loaded` stays
			// false, so expanding again asks the server anew.
			if (!isCurrent() || !entry.expanded)
			{
				return;
			}

			writePage(collectionId, parentId, page, append);
		}
		catch (error)
		{
			if (isCurrent())
			{
				// Marked as asked and unanswered, and that is what stops the asking. The page keeps
				// its own effect on "which sections are on screen", and that effect reads `loaded`
				// and `loading`: letting a failure put both back to false re-runs the effect, which
				// asks again, which fails again - a level that cannot be read turned into a stream
				// of requests as fast as the browser would send them.
				entry.unanswered = true;
				onError?.(error);
			}
		}
		finally
		{
			if (isCurrent())
			{
				entry.loading = false;
			}
		}
	};

	return markRaw({
		level(collectionId: ?number, parentId: ?number): Object
		{
			return state.levels[levelKey(collectionId, parentId)] || EMPTY_LEVEL;
		},
		children(node: Object): Array<Object>
		{
			return this.level(node?.collectionId ?? null, node?.documentId ?? null).items;
		},
		isExpanded(node: Object): boolean
		{
			return this.level(node?.collectionId ?? null, node?.documentId ?? null).expanded;
		},
		// The second expansion of a loaded node makes no request.
		toggle(node: Object): void
		{
			const collectionId = node?.collectionId ?? null;
			const parentId = node?.documentId ?? null;
			const entry = entryOf(collectionId, parentId);
			entry.expanded = !entry.expanded;

			// Opening a node is a deliberate act, so it asks again for what went unanswered.
			if (entry.expanded)
			{
				entry.unanswered = false;
			}

			if (entry.expanded && !entry.loaded && !entry.loading)
			{
				void fetchPage(collectionId, parentId, false);
			}
		},
		/**
		 * Takes a page the server already sent. Sections arrive open, and the first of them comes
		 * with its content, so seeding is what keeps opening the list at one request: without it the
		 * section would ask for what it was just handed.
		 */
		seed(collectionId: ?number, parentId: ?number, page: ?Object): void
		{
			if (!page)
			{
				return;
			}

			if (entryOf(collectionId, parentId).loading)
			{
				return;
			}

			writePage(collectionId, parentId, page, false);
		},
		// Top levels shipped with the section list, keyed by collection id ('none' for the section
		// of documents outside any base, 'templates' for the one of the templates).
		seedSections(levels: ?Object): void
		{
			if (!levels)
			{
				return;
			}

			for (const key of Object.keys(levels))
			{
				const collectionId = key === TEMPLATES_SECTION ? key : Number(key);
				this.seed(key === 'none' ? null : collectionId, null, levels[key]);
			}
		},
		// A section whose content did not travel with the list asks for it - once, when it is looked
		// at. Once and not once per look: this is called from an effect that re-runs on the state of
		// the level itself, so a level that answered nothing is left alone until something
		// deliberate happens to it - the reader opens it again, an operation re-reads it, or the
		// list is read anew.
		ensure(collectionId: ?number, parentId: ?number = null): void
		{
			const entry = entryOf(collectionId, parentId);
			if (!entry.expanded || entry.loaded || entry.loading || entry.unanswered)
			{
				return;
			}

			// The children of a node are one level and one request. The technical section has no id
			// to name in a batch - the request asks by ids of bases - and there is only ever one of
			// it, so it goes on its own too.
			if (loadMany === null || parentId !== null || collectionId === null || collectionId === TEMPLATES_SECTION)
			{
				void fetchPage(collectionId, parentId, false);

				return;
			}

			queueSection(Number(collectionId));
		},
		loadMore(collectionId: ?number, parentId: ?number = null): void
		{
			const entry = entryOf(collectionId, parentId);
			if (entry.cursor && !entry.loading && !entry.unanswered)
			{
				void fetchPage(collectionId, parentId, true);
			}
		},
		// Of the picked cards, the ones nobody picked a branch above: with the nested ones going along,
		// a card picked inside another picked branch is already done by that branch, and naming it
		// again makes the server do the same work twice and report the second pass back as skipped.
		//
		// Every card walks up its own chain once and looks for a picked ancestor there, instead of
		// being compared against every other card in the pick: a hundred cards asked that question of
		// each other is ten thousand walks up the tree, and the whole point of "select all" is that
		// the pick is large.
		pickOutermost(entries: Array<Object>): Array<Object>
		{
			const picked = new Set();
			for (const entry of entries)
			{
				const documentId = entry?.documentId ?? null;
				if (documentId !== null)
				{
					picked.add(nodeKey(entry?.collectionId ?? null, documentId));
				}
			}

			return entries.filter((entry) => {
				const collectionId = entry?.collectionId ?? null;
				let current = state.parents[nodeKey(collectionId, entry?.documentId)] ?? null;
				while (current !== null && current !== undefined)
				{
					if (picked.has(nodeKey(collectionId, current)))
					{
						return false;
					}
					current = state.parents[nodeKey(collectionId, current)] ?? null;
				}

				return true;
			});
		},
		// Where a loaded card sits: its parent, or null at the top of a section. A card nobody has
		// loaded has no place in the tree yet, and answers null too.
		parentOf(collectionId: ?number, documentId: ?number): ?number
		{
			const parent = state.parents[nodeKey(collectionId, documentId)];

			return parent === null || parent === undefined ? null : Number(parent);
		},
		// The card is gone from the list and everything that was open inside it went with it. Its own
		// level goes as well, so the same id opened again asks the server instead of showing what it
		// had before.
		dropBranch(collectionId: ?number, documentId: ?number): void
		{
			const rootId = Number(documentId) || 0;
			if (rootId <= 0)
			{
				return;
			}

			// Levels are keyed by the parent, so the whole subtree has to be named before anything is
			// deleted - `parents` is the only way from a card down to what lies under it.
			const prefix = `${collectionId ?? 'none'}:`;
			const doomed = new Set([rootId]);
			let grew = true;
			while (grew)
			{
				grew = false;
				for (const [key, parent] of Object.entries(state.parents))
				{
					if (!key.startsWith(prefix) || parent === null || parent === undefined)
					{
						continue;
					}

					const id = Number(key.slice(prefix.length)) || 0;
					if (id > 0 && !doomed.has(id) && doomed.has(Number(parent)))
					{
						doomed.add(id);
						grew = true;
					}
				}
			}

			for (const id of doomed)
			{
				delete state.levels[levelKey(collectionId, id)];
				delete state.parents[nodeKey(collectionId, id)];
			}
		},
		// The card left the list and the page knows it for certain - it goes out of the level it sat
		// in, and everything open inside it goes with it. Nothing is asked for: this is the answer
		// itself, not a reason to re-read.
		remove(collectionId: ?number, documentId: ?number): void
		{
			const id = Number(documentId) || 0;
			if (id <= 0)
			{
				return;
			}

			// Read the parent before the branch is forgotten - that map is where it is written down.
			const entry = state.levels[levelKey(collectionId, this.parentOf(collectionId, id))];
			if (entry)
			{
				entry.items = entry.items.filter((item) => (Number(item?.documentId ?? item?.id) || 0) !== id);
			}

			this.dropBranch(collectionId, id);
		},
		// Re-read one level an operation has touched. Everything else on the page stays as it is:
		// dropping the whole tree would close the branches the reader opened and cost one request
		// per section to draw the same thing again.
		refresh(collectionId: ?number, parentId: ?number = null): Promise<void>
		{
			const entry = entryOf(collectionId, parentId);
			entry.unanswered = false;
			if (!entry.expanded)
			{
				// Nobody is looking at it: forget it and let the next expansion ask.
				entry.loaded = false;
				entry.items = [];
				entry.cursor = null;

				return Promise.resolve();
			}

			return fetchPage(collectionId, parentId, false);
		},
		// A server event only says "this section moved" - the level is thrown away and re-read.
		reset(collectionId: ?number = undefined): void
		{
			if (collectionId === undefined)
			{
				// The queue goes with the levels it was collected for: a new query is a new list, and
				// sections gathered for the old one would go out asking about it.
				if (queuedTimer !== null)
				{
					clearTimeout(queuedTimer);
					queuedTimer = null;
				}
				queuedSections = null;
				generation++;
				abortController.abort();
				abortController = new AbortController();
				state.levels = {};
				state.parents = {};

				return;
			}

			const prefix = `${collectionId ?? 'none'}:`;
			for (const key of Object.keys(state.levels))
			{
				if (key.startsWith(prefix))
				{
					delete state.levels[key];
				}
			}
			for (const key of Object.keys(state.parents))
			{
				if (key.startsWith(prefix))
				{
					delete state.parents[key];
				}
			}
		},
	});
}
