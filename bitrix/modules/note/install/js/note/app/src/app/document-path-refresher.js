import { Type } from 'main.core';

type PathAncestor = { id: number, title: string, emoji?: string | null };

// The fields of the path of the open article (C3), the same set the route context and the editor keep.
export type DocumentPathFields = {
	collectionId: number,
	sharedCollectionId: number,
	collectionTitle: string,
	collectionEmoji: string | null,
	collectionState: string,
	parentId: number | null,
	ancestors: PathAncestor[],
};

const PULL_DELAY_MIN_MS = 100;
const PULL_DELAY_JITTER_MS = 300;
// Moves learned while an article loads, kept for its opening; beyond this its path is read anew instead.
const DEFERRED_MOVES_LIMIT = 50;

type PendingPull = { documentId: number, document: Object, promise: Promise<boolean> | null };

// Spread so that the tabs which learned of one move from pull do not all ask for the path at once.
function waitPullDelay(): Promise<void>
{
	return new Promise((resolve) => {
		setTimeout(resolve, PULL_DELAY_MIN_MS + Math.floor(Math.random() * PULL_DELAY_JITTER_MS));
	});
}

function toId(value: mixed): number
{
	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : 0;
}

function toEmoji(value: mixed): string | null
{
	return Type.isStringFilled(value) ? value : null;
}

function toNullableId(value: mixed): number | null
{
	const id = toId(value);

	return id > 0 ? id : null;
}

// The path of the open article follows a move of the article itself or of one of its ancestors. A move
// made on this page carries the new place with it, so nothing is read; a move learned from pull is
// read with getPath once the burst has settled - for the article the move was learned on, and not for
// one opened in the meantime. An answer that comes after the route changed or after a newer move
// describes a path no longer on screen and is dropped; a failed read keeps the old path until the reader
// leaves the article. A move learned while the article loads waits for it: the article may have been
// read before the move was written.
export class DocumentPathRefresher
{
	#getContext: () => Object | null;
	#fetchPath: (documentId: number) => Promise<Object | null>;
	#emit: (payload: Object) => void;
	#delay: () => Promise<void>;
	// Bumped by every move that touches the path: an answer read under an older value is stale.
	#generation: number = 0;
	#pendingPull: PendingPull | null = null;
	#deferredMoves: Object[] = [];
	// More moves were learned while the article loaded than kept: its path is read anew once it is on screen.
	#readOnReady: boolean = false;
	#destroyed: boolean = false;

	constructor({ getContext, fetchPath, emit, delay = waitPullDelay }: {
		getContext: () => Object | null,
		fetchPath: (documentId: number) => Promise<Object | null>,
		emit: (payload: Object) => void,
		delay?: () => Promise<void>,
	})
	{
		this.#getContext = getContext;
		this.#fetchPath = fetchPath;
		this.#emit = emit;
		this.#delay = delay;
	}

	// The payload of NoteEvent.DOCUMENT_MOVED. Resolves to true once the new path is in place.
	handleMoved(payload: Object): Promise<boolean>
	{
		const context = this.#openContext();
		const movedId = toId(payload?.documentId);
		if (movedId > 0 && !context && this.#isLoading())
		{
			this.#defer(payload);
		}

		if (!context || movedId === 0)
		{
			return Promise.resolve(false);
		}

		const isSelf = movedId === toId(context.docId);
		const ancestorIndex = isSelf ? -1 : this.#ancestorsOf(context).findIndex((item) => toId(item?.id) === movedId);
		if (!isSelf && ancestorIndex === -1)
		{
			return Promise.resolve(false);
		}

		this.#generation += 1;

		// An ancestor moved alone left the open article behind, raised in its place: the new path is
		// not the moved one's, so it is read.
		const leftBehind = !isSelf && payload.withNested === false;
		if (payload.source === 'local' && Type.isPlainObject(payload.path) && !leftBehind)
		{
			const fields = isSelf
				? this.#ownMoveFields(context, payload)
				: this.#ancestorMoveFields(context, payload, ancestorIndex)
			;

			return Promise.resolve(this.#apply(context, fields));
		}

		return this.#schedulePull(context);
	}

	// Moves of the open article were learned and not kept: its path is read anew, once it is on screen.
	// Resolves to true once the new path is in place.
	handleLostMoves(): Promise<boolean>
	{
		const context = this.#openContext();
		if (context)
		{
			this.#generation += 1;

			return this.#schedulePull(context);
		}

		if (this.#isLoading())
		{
			this.#deferredMoves = [];
			this.#readOnReady = true;
		}

		return Promise.resolve(false);
	}

	// The article of the route is on screen: the moves learned while it loaded are taken now. Resolves to
	// true once one of them has put a new path in place.
	async handleRouteReady(): Promise<boolean>
	{
		const moves = this.#deferredMoves;
		const readAnew = this.#readOnReady;
		this.#deferredMoves = [];
		this.#readOnReady = false;
		if (readAnew)
		{
			return this.handleLostMoves();
		}

		const results = await Promise.all(moves.map((payload) => this.handleMoved(payload)));

		return results.includes(true);
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#generation += 1;
		this.#pendingPull = null;
		this.#deferredMoves = [];
		this.#readOnReady = false;
	}

	#defer(payload: Object): void
	{
		if (this.#readOnReady)
		{
			return;
		}

		if (this.#deferredMoves.length >= DEFERRED_MOVES_LIMIT)
		{
			this.#deferredMoves = [];
			this.#readOnReady = true;

			return;
		}

		this.#deferredMoves = [...this.#deferredMoves, payload];
	}

	// One read per burst - of the article the burst was learned on.
	#schedulePull(context: Object): Promise<boolean>
	{
		const documentId = toId(context.docId);
		const pending = this.#pendingPull;
		if (pending && pending.documentId === documentId && pending.document === context.document)
		{
			return pending.promise;
		}

		const next: PendingPull = { documentId, document: context.document, promise: null };
		this.#pendingPull = next;
		next.promise = this.#pull(next);

		return next.promise;
	}

	async #pull(pending: PendingPull): Promise<boolean>
	{
		await this.#delay();
		if (this.#pendingPull === pending)
		{
			this.#pendingPull = null;
		}

		const context = this.#openContext();
		if (!context || toId(context.docId) !== pending.documentId || context.document !== pending.document)
		{
			return false;
		}

		const generation = this.#generation;
		const { documentId, document } = pending;
		let path = null;
		try
		{
			path = await this.#fetchPath(documentId);
		}
		catch
		{
			return false;
		}

		const current = this.#openContext();
		if (
			generation !== this.#generation
			|| !current
			|| toId(current.docId) !== documentId
			|| current.document !== document
			|| !Type.isPlainObject(path)
		)
		{
			return false;
		}

		const collectionId = toId(path.collectionId);

		return this.#apply(current, {
			collectionId,
			sharedCollectionId: toId(path.sharedCollectionId),
			collectionTitle: String(path.collectionTitle ?? ''),
			collectionEmoji: this.#collectionEmojiOf(path, current.document, collectionId),
			collectionState: String(path.collectionState ?? ''),
			parentId: toNullableId(path.parentId),
			ancestors: Array.isArray(path.ancestors) ? path.ancestors : [],
		});
	}

	#ownMoveFields(context: Object, payload: Object): DocumentPathFields
	{
		return {
			...this.#placeFields(context, payload),
			parentId: toNullableId(payload.parentId),
			ancestors: Array.isArray(payload.path.ancestors) ? payload.path.ancestors : [],
		};
	}

	// The ancestor is put under its new parent; what lies between it and the article came with it.
	#ancestorMoveFields(context: Object, payload: Object, index: number): DocumentPathFields
	{
		const ancestors = this.#ancestorsOf(context);
		const newChain = Array.isArray(payload.path.ancestors) ? payload.path.ancestors : [];

		return {
			...this.#placeFields(context, payload),
			parentId: toNullableId(context.document.parentId),
			ancestors: [...newChain, ...ancestors.slice(index)],
		};
	}

	// A document seen through a personal grant names its base apart from collectionId.
	#placeFields(context: Object, payload: Object): Object
	{
		const document = context.document;
		const collectionId = toId(payload.collectionId);
		const shared = document.sharedAccess === true;
		const ownCollectionId = shared ? toId(document.collectionId) : collectionId;

		return {
			collectionId: ownCollectionId,
			sharedCollectionId: shared ? collectionId : toId(document.sharedCollectionId),
			collectionTitle: String(payload.path.collectionTitle || document.collectionTitle || ''),
			collectionEmoji: this.#collectionEmojiOf(payload.path, document, ownCollectionId),
			collectionState: String(payload.path.collectionState || document.collectionState || ''),
		};
	}

	// A path that does not name the emoji keeps the one of the base the article stayed in; another base
	// is not given the emoji of the one it left.
	#collectionEmojiOf(path: Object, document: Object, collectionId: number): string | null
	{
		if ('collectionEmoji' in path)
		{
			return toEmoji(path.collectionEmoji);
		}

		return collectionId === toId(document.collectionId) ? toEmoji(document.collectionEmoji) : null;
	}

	// Only the fields of the path change: the document object stays the same, so the editor is not
	// remounted, and it takes the new path from the event.
	#apply(context: Object, fields: DocumentPathFields): boolean
	{
		if (this.#destroyed)
		{
			return false;
		}

		const routeContext = context;
		const document = routeContext.document;
		document.collectionId = fields.collectionId;
		document.sharedCollectionId = fields.sharedCollectionId;
		document.collectionTitle = fields.collectionTitle;
		document.collectionEmoji = fields.collectionEmoji;
		document.collectionState = fields.collectionState;
		document.parentId = fields.parentId;
		document.ancestors = fields.ancestors;
		routeContext.ancestors = fields.ancestors;

		this.#emit({ documentId: toId(routeContext.docId), ...fields });

		return true;
	}

	#openContext(): Object | null
	{
		if (this.#destroyed)
		{
			return null;
		}

		const context = this.#getContext();
		if (
			!context
			|| String(context.status) !== 'ready'
			|| toId(context.docId) === 0
			|| !Type.isPlainObject(context.document)
		)
		{
			return null;
		}

		return context;
	}

	#isLoading(): boolean
	{
		return !this.#destroyed && String(this.#getContext()?.status) === 'loading';
	}

	#ancestorsOf(context: Object): PathAncestor[]
	{
		return Array.isArray(context.ancestors) ? context.ancestors : [];
	}
}

// What "Move..." of the more menu hands to the dialog: the article as the sidebar holds it, or as the
// route read it when its branch was never loaded, and the chain of the route for the open article.
export function buildMoveRequest(
	documentId: number,
	{ context, findLoadedDocument }: { context: Object | null, findLoadedDocument: (id: number) => Object | null },
): { doc: Object, route: Object | null } | null
{
	const id = toId(documentId);
	if (id === 0)
	{
		return null;
	}

	const routeDocument = Type.isPlainObject(context?.document) && toId(context.document.id) === id
		? context.document
		: null
	;
	const doc = findLoadedDocument(id) ?? routeDocument;
	if (!doc)
	{
		return null;
	}

	const route = routeDocument
		? {
			documentId: id,
			ancestors: Array.isArray(context.ancestors) ? context.ancestors : [],
			collectionTitle: String(routeDocument.collectionTitle ?? ''),
		}
		: null
	;

	return { doc, route };
}
