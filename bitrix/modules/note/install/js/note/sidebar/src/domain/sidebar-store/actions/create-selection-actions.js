// Sections a row can be selected in; anything else falls back to the list of bases.
const PLACES = new Set(['collections', 'shared', 'favorites']);

function placeOf(origin: mixed): string
{
	return PLACES.has(origin) ? String(origin) : 'collections';
}

export class SidebarSelectionActions
{
	#state;
	#ensureChildrenLoaded: (collectionId: number, parentId: number | null) => Promise<void>;

	constructor({ state, ensureChildrenLoaded }: {
		state: Object,
		ensureChildrenLoaded: (collectionId: number, parentId: number | null) => Promise<void>,
	})
	{
		this.#state = state;
		this.#ensureChildrenLoaded = ensureChildrenLoaded;
	}

	async selectCollection(
		collectionId: number,
		options: { preserveDocumentSelection?: boolean, origin?: string } = {},
	): Promise<void>
	{
		const preserveDocumentSelection = Boolean(options?.preserveDocumentSelection);
		const sameCollection = this.#state.selectedCollectionId.value === Number(collectionId);
		this.#state.selectedCollectionId.value = Number(collectionId);
		// A base selected along with a document does not change the highlighted section.
		if (!preserveDocumentSelection)
		{
			this.#rememberPlace(options?.origin, !sameCollection);
		}
		this.#state.selectedSharedView.value = false;
		this.#state.selectedArchiveView.value = false;
		this.#state.selectedRecycleBinView.value = false;
		if (!preserveDocumentSelection)
		{
			this.#state.selectedDocId.value = null;
		}
		await this.#ensureChildrenLoaded(this.#state.selectedCollectionId.value, null);
	}

	selectDocument(docId: mixed, options: { origin?: string, fallbackOrigin?: string } = {}): void
	{
		if (docId === null || docId === undefined || docId === '')
		{
			this.#state.selectedDocId.value = null;

			return;
		}

		const sameDoc = this.#state.selectedDocId.value === Number(docId);
		this.#state.selectedDocId.value = Number(docId);
		this.#rememberPlace(options?.origin, !sameDoc, options?.fallbackOrigin);
		this.#state.selectedSharedView.value = false;
		this.#state.selectedArchiveView.value = false;
		this.#state.selectedRecycleBinView.value = false;
	}

	// Without an origin the section is kept, and reset to `fallback` (default: bases) only when the
	// selection changed. Route sync passes no origin so it does not override the pressed row.
	#rememberPlace(origin: mixed, changed: boolean, fallback: mixed = undefined): void
	{
		if (origin !== undefined)
		{
			this.#state.selectedOrigin.value = placeOf(origin);
		}
		else if (changed)
		{
			this.#state.selectedOrigin.value = placeOf(fallback);
		}
	}

	clearSelection(): void
	{
		this.#state.selectedCollectionId.value = null;
		this.#state.selectedDocId.value = null;
	}

	clearDocumentSelection(): void
	{
		this.#state.selectedDocId.value = null;
	}

	setSharedView(active: boolean): void
	{
		const next = Boolean(active);
		this.#state.selectedSharedView.value = next;
		if (next)
		{
			this.#state.selectedCollectionId.value = null;
			this.#state.selectedDocId.value = null;
			this.#state.selectedArchiveView.value = false;
			this.#state.selectedRecycleBinView.value = false;
		}
	}

	setArchiveView(active: boolean): void
	{
		const next = Boolean(active);
		this.#state.selectedArchiveView.value = next;
		if (next)
		{
			this.#state.selectedCollectionId.value = null;
			this.#state.selectedDocId.value = null;
			this.#state.selectedSharedView.value = false;
			this.#state.selectedRecycleBinView.value = false;
		}
	}

	setRecycleBinView(active: boolean): void
	{
		const next = Boolean(active);
		this.#state.selectedRecycleBinView.value = next;
		if (next)
		{
			this.#state.selectedCollectionId.value = null;
			this.#state.selectedDocId.value = null;
			this.#state.selectedSharedView.value = false;
			this.#state.selectedArchiveView.value = false;
		}
	}
}
