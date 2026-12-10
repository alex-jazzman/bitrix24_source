import { nextTick } from 'ui.vue3';

import type { SidebarDocument } from '../type';

// The record of the open branches, owned by the application root (note.app). The panel never touches the
// browser storage itself.
export type TreeExpansionRecord = {
	read(): { sharedOpen: boolean, items: Array<{ k: string, c: number, id: number, p: number | null }> },
	remember(entries: Array<{ k: string, c: number, id: number, p: number | null }>): void,
	forget(entries: Array<{ k: string, id: number }>): void,
	setSharedOpen(open: boolean): void,
};

const KIND_COLLECTION = 'c';
const KIND_DOCUMENT = 'd';
const KIND_SHARED = 's';
// What the server takes in one call, for the open nodes and for the branches in hand alike.
const MAX_BRANCHES = 200;
// A response puts off what does not fit into its budget; every round takes at least one branch, and the
// whole record is 200 branches, so the guard is never what stops a healthy restore.
const MAX_ROUNDS = 20;

function branchKey(collectionId: number, parentId: number | null): string
{
	return `${collectionId}:${parentId === null ? 'root' : parentId}`;
}

// Opens the branches the reader left open, in one request right after the mount and in one request when a
// row is opened again, and keeps the record of them up to date on every press.
export class TreeExpansionService
{
	#api;
	#store;
	#uiState;
	#record: TreeExpansionRecord;
	#keepSelectedRowInPlace: (apply: () => Promise<void>) => Promise<void>;
	#isNarrow: () => boolean;
	#layoutWindow: () => void;
	// Nodes the reader closed while a batch was on its way: the batch must not open them again.
	#closedWhileReading: Set<string> = new Set();
	#reading: number = 0;
	#sharedRestored: boolean = false;
	#sharedRestore: Promise<void> | null = null;
	// Layouts that hold the selected row in place go one after another: each measures the row on its own.
	#layQueue: Promise<void> = Promise.resolve();

	constructor({
		api,
		store,
		uiState,
		record,
		keepSelectedRowInPlace = (apply) => apply(),
		isNarrow = () => false,
		layoutWindow = () => {},
	}: {
		api: Object,
		store: Object,
		uiState: Object,
		record: TreeExpansionRecord,
		keepSelectedRowInPlace?: (apply: () => Promise<void>) => Promise<void>,
		isNarrow?: () => boolean,
		// Rows or stubs for the open branches, decided in the same block the branches are laid in.
		layoutWindow?: () => void,
	})
	{
		this.#api = api;
		this.#store = store;
		this.#uiState = uiState;
		this.#record = record;
		this.#keepSelectedRowInPlace = keepSelectedRowInPlace;
		this.#isNarrow = isNarrow;
		this.#layoutWindow = layoutWindow;
	}

	// Once, right after the mount. The path to the open document is in the store by then and is not asked
	// for again; the branches arrive after it and push nothing under the selected row out of place.
	async restore(): Promise<void>
	{
		const { sharedOpen, items } = this.#record.read();
		let shared = null;
		if (sharedOpen && this.#uiState.sharedTreeEnabled && !this.#isNarrow())
		{
			if (!this.#store.state.sharedSectionExpanded.value)
			{
				void this.#store.actions.toggleSharedSection();
			}
			shared = this.restoreShared();
		}

		const collectionIds = items.filter((entry) => entry.k === KIND_COLLECTION).map((entry) => entry.id);
		const documents = items
			.filter((entry) => entry.k === KIND_DOCUMENT)
			.map((entry) => ({ id: entry.id, collectionId: entry.c }))
		;
		if (collectionIds.length > 0 || documents.length > 0)
		{
			await this.#read(
				{ collectionIds, documents, loaded: this.#loadedOpenKeys(collectionIds, documents) },
				true,
			);
		}
		await shared;
	}

	// The open branches of "Shared with me", once a session: when the block opens, after the mount or on the
	// first press, the recorded ones come in one request. Each lands in the store whether or not its row is
	// on screen yet - the section draws a branch from the rows it holds.
	restoreShared(): Promise<void>
	{
		if (this.#sharedRestore !== null)
		{
			return this.#sharedRestore;
		}
		if (this.#sharedRestored || !this.#uiState.sharedTreeEnabled)
		{
			return Promise.resolve();
		}
		this.#sharedRestored = true;

		this.#sharedRestore = this.#readShared()
			.catch(() => false)
			.then((read) => {
				this.#sharedRestore = null;
				if (!read)
				{
					// The next opening of the block tries again.
					this.#sharedRestored = false;
				}
			})
		;

		return this.#sharedRestore;
	}

	async #readShared(): Promise<boolean>
	{
		const documentIds = this.#record.read().items
			.filter((entry) => entry.k === KIND_SHARED)
			.map((entry) => entry.id)
			.slice(-MAX_BRANCHES)
		;
		if (documentIds.length === 0)
		{
			return true;
		}

		let readToken = null;

		return this.#rounds(
			documentIds,
			(request) => {
				readToken = this.#store.queries.sharedReadToken();

				return this.#api.listAccessibleBranches(request);
			},
			async (response) => {
				await this.#lay(() => {
					this.#store.actions.applySharedBranches(
						response.branches,
						(id) => this.#closedWhileReading.has(`${KIND_SHARED}:${id}`),
						readToken,
					);
				}, true);
				if (response.gone.length > 0)
				{
					this.#record.forget(response.gone.map((id) => ({ k: KIND_SHARED, id })));
				}
				const next = response.deferred.map((place) => place.parentId).slice(0, MAX_BRANCHES);

				return next.length > 0 ? next : null;
			},
		);
	}

	// A node opened again: the open branches under it that the store no longer holds - a re-read of the
	// base drops what was folded away - come in one request, together with the remembered ones under it.
	// What the store holds is opened in place. Without the record the tree read them branch by branch.
	async ensureOpenBranches(collectionId: number, parentId: number | null = null): Promise<void>
	{
		const remembered = new Set(
			this.#record.read().items
				.filter((entry) => entry.k === KIND_DOCUMENT && entry.c === collectionId)
				.map((entry) => entry.id),
		);
		const walk = this.#walkOpen(collectionId, parentId, remembered);
		for (const id of walk.openInPlace)
		{
			this.#store.state.expandedDocs[id] = true;
		}
		this.#layoutWindow();

		if (!walk.missing)
		{
			return;
		}

		const documents = new Map();
		const add = (id) => {
			if (!documents.has(id))
			{
				documents.set(id, { id, collectionId });
			}
		};
		const loaded = new Set(walk.hydratedKeys);
		if (parentId === null)
		{
			[...walk.open, ...remembered].forEach(add);
		}
		else
		{
			[parentId, ...walk.open, ...remembered].forEach(add);
			const row = this.#store.queries.findLoadedDocument(collectionId, parentId);
			loaded.add(branchKey(collectionId, row?.parentId ?? null));
		}

		const collectionIds = parentId === null ? [collectionId] : [];
		const ownBranchInHand = this.#store.queries.isChildrenHydrated(collectionId, parentId);
		if (!ownBranchInHand)
		{
			this.#store.actions.setBranchLoading(collectionId, parentId, true);
		}

		let read = false;
		try
		{
			read = await this.#read({
				collectionIds,
				documents: [...documents.values()].slice(0, MAX_BRANCHES - collectionIds.length),
				loaded: [...loaded].slice(0, MAX_BRANCHES),
			}, false);
		}
		finally
		{
			if (!ownBranchInHand)
			{
				this.#store.actions.setBranchLoading(collectionId, parentId, false);
			}
		}

		// A batch that could not reach the branch (its row is not in hand to anchor it) reads it the old way.
		if (!read || !this.#store.queries.isChildrenHydrated(collectionId, parentId))
		{
			await this.#store.actions.ensureChildrenLoaded(collectionId, parentId);
		}
	}

	// Shift with the arrow: the row opened with everything inside it, as far as the cap of the server reaches, in
	// one request. Only the pressed row moves; what opens under it comes in one block, and deeper branches that
	// did not fit stay closed with their arrows. The press itself is recorded by the caller.
	async expandDeep(collectionId: number, parentId: number | null = null): Promise<void>
	{
		const pressed = parentId === null ? `${KIND_COLLECTION}:${collectionId}` : `${KIND_DOCUMENT}:${parentId}`;
		if (parentId === null)
		{
			this.#uiState.expandedCollections[collectionId] = true;
		}
		else
		{
			this.#store.state.expandedDocs[parentId] = true;
		}
		this.#layoutWindow();

		const ownBranchInHand = this.#store.queries.isChildrenHydrated(collectionId, parentId);
		if (!ownBranchInHand)
		{
			this.#store.actions.setBranchLoading(collectionId, parentId, true);
		}

		let read = false;
		try
		{
			read = await this.#rounds(
				{ collectionId, parentId },
				() => this.#api.listSubtree(collectionId, parentId),
				async (response) => {
					// Closed again before the answer came: its rows are taken, nothing under it opens.
					const keptClosed = this.#closedWhileReading.has(pressed);
					// The pressed row has moved already; the rows inside it come with no motion of their own.
					await this.#lay(() => {
						this.#store.actions.applyBranches(
							response.branches,
							(id) => keptClosed || this.#closedWhileReading.has(`${KIND_DOCUMENT}:${id}`),
						);
					}, true);
					if (!keptClosed)
					{
						this.#rememberOpened(
							collectionId,
							response.expanded.filter((id) => !this.#closedWhileReading.has(`${KIND_DOCUMENT}:${id}`)),
						);
					}

					return null;
				},
			);
		}
		finally
		{
			if (!ownBranchInHand)
			{
				this.#store.actions.setBranchLoading(collectionId, parentId, false);
			}
		}

		const stillOpen = parentId === null
			? this.#uiState.expandedCollections[collectionId] === true
			: this.#store.state.expandedDocs[parentId] === true
		;
		if (stillOpen && (!read || !this.#store.queries.isChildrenHydrated(collectionId, parentId)))
		{
			await this.#store.actions.ensureChildrenLoaded(collectionId, parentId);
		}
	}

	// Shift with the arrow on an open row: the row and everything open inside it close, with no request. What the
	// store holds is found by its rows, what it does not by the parent each record keeps; for a base, every
	// record of it goes. The press itself is recorded by the caller.
	collapseDeep(collectionId: number, parentId: number | null = null): void
	{
		const closed = new Set();
		const visit = (parent) => {
			for (const child of this.#store.queries.getChildren(collectionId, parent))
			{
				const id = Number(child.id);
				if (closed.has(id))
				{
					continue;
				}

				closed.add(id);
				visit(id);
			}
		};
		visit(parentId);

		const records = this.#record.read().items
			.filter((entry) => entry.k === KIND_DOCUMENT && entry.c === collectionId)
		;
		if (parentId === null)
		{
			records.forEach((entry) => closed.add(entry.id));
		}
		else
		{
			const under = new Set([parentId, ...closed]);
			let grew = true;
			while (grew)
			{
				grew = false;
				for (const entry of records)
				{
					if (!under.has(entry.id) && entry.p !== null && under.has(entry.p))
					{
						under.add(entry.id);
						closed.add(entry.id);
						grew = true;
					}
				}
			}
		}

		if (parentId === null)
		{
			this.#uiState.expandedCollections[collectionId] = false;
		}
		else
		{
			this.#store.state.expandedDocs[parentId] = false;
		}

		const forgotten = [];
		for (const id of closed)
		{
			if (this.#store.state.expandedDocs[id] === true)
			{
				this.#store.state.expandedDocs[id] = false;
			}
			this.#noteClosed(`${KIND_DOCUMENT}:${id}`, false);
			forgotten.push({ k: KIND_DOCUMENT, id });
		}
		if (forgotten.length > 0)
		{
			this.#record.forget(forgotten);
		}
		this.#layoutWindow();
	}

	recordDocument(doc: SidebarDocument, expanded: boolean): void
	{
		this.#recordNode(KIND_DOCUMENT, doc, expanded);
	}

	recordSharedDocument(doc: SidebarDocument, expanded: boolean): void
	{
		this.#recordNode(KIND_SHARED, doc, expanded);
	}

	recordCollection(collectionId: number, expanded: boolean): void
	{
		const id = Number(collectionId);
		this.#noteClosed(`${KIND_COLLECTION}:${id}`, expanded);
		if (expanded)
		{
			this.#record.remember([{ k: KIND_COLLECTION, c: id, id, p: null }]);
		}
		else
		{
			this.#record.forget([{ k: KIND_COLLECTION, id }]);
		}
	}

	recordSharedOpen(open: boolean): void
	{
		this.#record.setSharedOpen(open);
		if (open)
		{
			void this.restoreShared();
		}
	}

	// The path to an opened document is opened for the reader and is remembered like any other press.
	rememberPath(collectionId: number, documentIds: number[]): void
	{
		const id = Number(collectionId);
		if (!Number.isInteger(id) || id <= 0)
		{
			return;
		}

		const entries = [{ k: KIND_COLLECTION, c: id, id, p: null }];
		for (const rawId of documentIds)
		{
			const documentId = Number(rawId);
			if (!Number.isInteger(documentId) || documentId <= 0)
			{
				continue;
			}

			const row = this.#store.queries.findLoadedDocument(id, documentId);
			entries.push({ k: KIND_DOCUMENT, c: id, id: documentId, p: row?.parentId ?? null });
		}
		this.#record.remember(entries);
	}

	// One write for every branch a press opened: Shift opens up to 200 documents at once.
	#rememberOpened(collectionId: number, documentIds: number[]): void
	{
		const entries = documentIds.map((id) => ({
			k: KIND_DOCUMENT,
			c: collectionId,
			id,
			p: this.#store.queries.findLoadedDocument(collectionId, id)?.parentId ?? null,
		}));
		if (entries.length > 0)
		{
			this.#record.remember(entries);
		}
	}

	#recordNode(kind: string, doc: SidebarDocument, expanded: boolean): void
	{
		const id = Number(doc?.id);
		if (!Number.isInteger(id) || id <= 0)
		{
			return;
		}

		this.#noteClosed(`${kind}:${id}`, expanded);
		if (expanded)
		{
			this.#record.remember([{ k: kind, c: Number(doc.collectionId), id, p: doc.parentId ?? null }]);
		}
		else
		{
			this.#record.forget([{ k: kind, id }]);
		}
	}

	#noteClosed(key: string, expanded: boolean): void
	{
		if (this.#reading === 0)
		{
			return;
		}

		if (expanded)
		{
			this.#closedWhileReading.delete(key);
		}
		else
		{
			this.#closedWhileReading.add(key);
		}
	}

	#read(request: Object, holdLayout: boolean): Promise<boolean>
	{
		return this.#rounds(
			request,
			(next) => this.#api.listBranches(next),
			async (response) => {
				await this.#apply(response, holdLayout);
				this.#forgetGone(response);

				return this.#deferredRequest(response.deferred);
			},
		);
	}

	// One request and the rounds its answer puts off. False when the first request failed: the tree stays as
	// it is and the record is not touched.
	async #rounds(
		request: mixed,
		ask: (request: mixed) => Promise<Object>,
		take: (response: Object) => Promise<mixed>,
	): Promise<boolean>
	{
		this.#reading++;
		try
		{
			let next = request;
			for (let round = 0; round < MAX_ROUNDS && next !== null; round++)
			{
				let response = null;
				try
				{
					// eslint-disable-next-line no-await-in-loop
					response = await ask(next);
				}
				catch
				{
					return round > 0;
				}

				// eslint-disable-next-line no-await-in-loop
				next = await take(response);
			}

			return true;
		}
		finally
		{
			this.#reading--;
			if (this.#reading === 0)
			{
				this.#closedWhileReading.clear();
			}
		}
	}

	async #apply(response: Object, holdLayout: boolean): Promise<void>
	{
		await this.#lay(() => {
			const { collectionIds } = this.#store.actions.applyBranches(
				response.branches,
				(id) => this.#closedWhileReading.has(`${KIND_DOCUMENT}:${id}`),
			);
			for (const id of collectionIds)
			{
				if (!this.#closedWhileReading.has(`${KIND_COLLECTION}:${id}`))
				{
					this.#uiState.expandedCollections[id] = true;
				}
			}
		}, holdLayout);
	}

	async #lay(lay: () => void, holdLayout: boolean): Promise<void>
	{
		const apply = () => {
			lay();
			this.#layoutWindow();
		};

		if (!holdLayout)
		{
			apply();

			return;
		}

		// Dozens of branches at once: no motion per branch, and the selected row stays where it stands.
		const run = this.#layQueue.then(() => this.#keepSelectedRowInPlace(async () => {
			this.#uiState.motionSuspended = true;
			try
			{
				apply();
				await nextTick();
			}
			finally
			{
				this.#uiState.motionSuspended = false;
			}
		}));
		this.#layQueue = run.catch(() => {});
		await run;
	}

	#forgetGone(response: Object): void
	{
		const entries = [
			...response.gone.map((id) => ({ k: KIND_DOCUMENT, id })),
			...response.goneCollections.map((id) => ({ k: KIND_COLLECTION, id })),
		];
		if (entries.length > 0)
		{
			this.#record.forget(entries);
		}
	}

	// The branches put off are asked for again, with the branches they hang in passed as already in hand:
	// that is how the server knows their parents are open.
	#deferredRequest(deferred: Array<{ collectionId: number, parentId: number | null }>): Object | null
	{
		if (!Array.isArray(deferred) || deferred.length === 0)
		{
			return null;
		}

		const collectionIds = [];
		const documents = [];
		const loaded = new Set();
		for (const { collectionId, parentId } of deferred)
		{
			if (parentId === null)
			{
				collectionIds.push(collectionId);

				continue;
			}

			documents.push({ id: parentId, collectionId });
			const row = this.#store.queries.findLoadedDocument(collectionId, parentId);
			if (row)
			{
				loaded.add(branchKey(collectionId, row.parentId ?? null));
			}
		}

		return {
			collectionIds: collectionIds.slice(0, MAX_BRANCHES),
			documents: documents.slice(0, MAX_BRANCHES - Math.min(collectionIds.length, MAX_BRANCHES)),
			loaded: [...loaded].slice(0, MAX_BRANCHES),
		};
	}

	// Branches in hand that hang under an open node: passed so they are not read again.
	#loadedOpenKeys(collectionIds: number[], documents: Array<{ id: number }>): string[]
	{
		const openBases = new Set(collectionIds);
		Object.keys(this.#uiState.expandedCollections)
			.filter((id) => this.#uiState.expandedCollections[id])
			.forEach((id) => openBases.add(Number(id)))
		;
		const openDocuments = new Set(documents.map((document) => document.id));

		return this.#store.queries.hydratedBranchKeys()
			.filter((key) => {
				const [collectionId, parent] = key.split(':');
				if (parent === 'root')
				{
					return openBases.has(Number(collectionId));
				}

				return openDocuments.has(Number(parent)) || this.#store.state.expandedDocs[Number(parent)] === true;
			})
			.slice(0, MAX_BRANCHES)
		;
	}

	// What under the node is open - by its flag or by the record - and whether the store holds all of it.
	#walkOpen(collectionId: number, parentId: number | null, remembered: Set<number>): {
		missing: boolean,
		open: number[],
		openInPlace: number[],
		hydratedKeys: string[],
	}
	{
		const result = { missing: false, open: [], openInPlace: [], hydratedKeys: [] };
		const visited = new Set();
		const visit = (parent) => {
			if (!this.#store.queries.isChildrenHydrated(collectionId, parent))
			{
				result.missing = true;

				return;
			}

			result.hydratedKeys.push(branchKey(collectionId, parent));
			for (const child of this.#store.queries.getChildren(collectionId, parent))
			{
				const id = Number(child.id);
				const flagged = this.#store.state.expandedDocs[id] === true;
				if (visited.has(id) || !child.hasChildren || (!flagged && !remembered.has(id)))
				{
					continue;
				}

				visited.add(id);
				result.open.push(id);
				if (!flagged && this.#store.queries.isChildrenHydrated(collectionId, id))
				{
					result.openInPlace.push(id);
				}
				visit(id);
			}
		};
		visit(parentId);

		return result;
	}
}
