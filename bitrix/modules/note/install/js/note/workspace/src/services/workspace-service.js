import { Type } from 'main.core';
import { getNoteClient } from 'note.client';

const ACTION_LIST = 'note.infrastructure.DocumentController.listByCollection';
const ACTION_ARCHIVE_COLLECTION = 'note.infrastructure.CollectionController.archive';
// A base lying in the bin: brought back whole, or removed for good from its own page.
const ACTION_RESTORE_COLLECTION = 'note.infrastructure.RecycleBinController.restoreCollection';
const ACTION_HARD_DELETE_COLLECTION = 'note.infrastructure.RecycleBinController.hardDeleteCollection';
const ACTION_DELETE_COLLECTION = 'note.infrastructure.CollectionController.delete';
const ACTION_RESOLVE_BULK = 'note.infrastructure.DocumentController.resolveBulkSelection';
const ACTION_ARCHIVE_MANY = 'note.infrastructure.DocumentController.archiveMany';
const ACTION_DELETE_MANY = 'note.infrastructure.DocumentController.deleteMany';
const ACTION_MOVE_MANY = 'note.infrastructure.DocumentController.moveMany';
const ACTION_ARCHIVE_ALL = 'note.infrastructure.DocumentController.archiveAllInCollection';
const ACTION_DELETE_ALL = 'note.infrastructure.DocumentController.deleteAllInCollection';
const ACTION_ARCHIVE_ALL_OWNED = 'note.infrastructure.DocumentController.archiveAllOwnedInCollection';
const ACTION_DELETE_ALL_OWNED = 'note.infrastructure.DocumentController.deleteAllOwnedInCollection';
const ACTION_COUNT_OWNED = 'note.infrastructure.DocumentController.countOwnedInCollection';
const ACTION_MOVE_ALL = 'note.infrastructure.DocumentController.moveAllInCollection';
const ACTION_MOVE_ALL_OWNED = 'note.infrastructure.DocumentController.moveAllOwnedInCollection';
const ACTION_COUNT_ALL = 'note.infrastructure.DocumentController.countInCollection';
// The public read action. It takes no arguments at all: the visitor's link points at exactly one
// knowledge base and the pre-filter of the contour has already checked it.
const ACTION_PUBLIC_DESCRIPTION = 'note.external.DescriptionController.get';
// The "All articles" tab of a visitor. Takes no knowledge base: the link points at exactly one, and
// the pre-filter of the contour has already resolved it out of the token.
const ACTION_PUBLIC_LIST = 'note.external.DocumentController.list';

const SECTION_ACTIVE = 'active';

export type WorkspaceDocument = {
	id: number,
	parentId: number | null,
	title: string,
	emoji: ?string,
	position: number,
	updatedAt: ?string,
	excerpt: string,
	author: ?{ id: number, name: string, photoUrl: ?string, color: ?string, isSystem?: boolean },
	hasChildren: boolean,
	childCount: number,
};

export type WorkspaceCollectionMeta = {
	id: number,
	name: string,
	position: number,
	canEditCollection: boolean,
	canManagePermissions: boolean,
	policyLevel: string,
	hasDescription: boolean,
	mainDocumentId: number,
	subscribed: boolean,
	// `live` or `trashed`. A base in the bin keeps its page, read-only, with the notice on top;
	// the three fields below it are filled only in that state.
	state: string,
	trashedAt: ?string,
	trashExpiresAt: ?string,
	trashedBy: ?{ id: number, name: string, photoUrl: ?string },
};

export type WorkspaceListResult = {
	items: WorkspaceDocument[],
	nextCursor: ?Object,
	collection: ?WorkspaceCollectionMeta,
};

// Outcome of a bulk operation. On limitExceeded the counters are all zero and nothing was applied.
// deferredTail says the answer came before the work was over: the counters are of the synchronous
// part, and the rest of the set travels in the background.
export type BulkOutcome = {
	processedCount: number,
	skippedCount: number,
	skippedByAccessCount: number,
	skippedOrphanCount: number,
	limitExceeded: boolean,
	deferredTail: boolean,
};

export type BulkResolution = {
	affectedCount: number,
	limitExceeded: boolean,
	hasNested: boolean,
};

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

export class WorkspaceService
{
	// The pages build the service themselves, so the client comes from the module point of
	// note.client instead of the constructor: the public contour substitutes it once at start.
	#client: ApiClient = getNoteClient();

	// A visitor gets 401 on the combat listing, so the circuit is decided here rather than in the
	// page: one reading, one place where its action is chosen.
	#publicMode: boolean = false;

	constructor({ publicMode = false }: { publicMode?: boolean } = {})
	{
		this.#publicMode = publicMode === true;
	}

	async list({
		collectionId,
		ownedByMe = false,
		limit = 50,
		afterCursor = null,
		rootsOnly = false,
	}: {
		collectionId: number,
		ownedByMe?: boolean,
		limit?: number,
		afterCursor?: ?Object,
		rootsOnly?: boolean,
	}): Promise<WorkspaceListResult>
	{
		if (this.#publicMode)
		{
			return this.#listPublic({ limit, afterCursor });
		}

		const data = await this.#client.run(ACTION_LIST, {
			collectionId,
			ownedByMe: ownedByMe ? 1 : 0,
			limit,
			afterCursor: afterCursor || null,
			rootsOnly: rootsOnly ? 1 : 0,
		});
		const items = Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];

		return {
			items: items.map((doc) => ({
				id: Number(doc.id) || 0,
				parentId: doc.parentId == null ? null : Number(doc.parentId),
				title: String(doc.title || ''),
				emoji: Type.isStringFilled(doc.emoji) ? doc.emoji : null,
				position: Number(doc.position) || 0,
				updatedAt: doc.updatedAt ? String(doc.updatedAt) : null,
				excerpt: String(doc.excerpt || ''),
				hasChildren: doc.hasChildren === true,
				childCount: Number(doc.childCount) || 0,
				author: Type.isPlainObject(doc.author)
					? {
						id: Number(doc.author.id) || 0,
						name: String(doc.author.name || ''),
						photoUrl: doc.author.photoUrl ? String(doc.author.photoUrl) : null,
						color: doc.author.color ? String(doc.author.color) : null,
						isSystem: doc.author.isSystem === true,
					}
					: null,
			})),
			nextCursor: Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null,
			collection: this.#normalizeCollection(data?.collection),
		};
	}

	// The list of articles of a visitor is the ordinary list, asked of the public action of the same
	// name: same order, same paging, same preview under the title. It used to be flattened here out
	// of the tree of the link, and the cards came out without a preview - the tree carries none, and
	// rightly so, it is read for the panel where a preview on every node of the base is dead weight.
	//
	// What the row loses to the circuit is the author, and with it the parent and the "has nested"
	// flag: employees are not shown outside the portal, and the other two only serve actions a
	// visitor does not have.
	async #listPublic({ limit, afterCursor }: { limit: number, afterCursor: ?Object }): Promise<WorkspaceListResult>
	{
		const data = await this.#client.run(ACTION_PUBLIC_LIST, {
			limit,
			afterCursor: afterCursor || null,
		});
		const items = Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];

		return {
			items: items.map((doc) => ({
				id: Number(doc.id) || 0,
				parentId: null,
				title: String(doc.title || ''),
				emoji: Type.isStringFilled(doc.emoji) ? doc.emoji : null,
				position: Number(doc.position) || 0,
				updatedAt: doc.updatedAt ? String(doc.updatedAt) : null,
				excerpt: String(doc.excerpt || ''),
				hasChildren: false,
				childCount: 0,
				author: null,
			})),
			nextCursor: Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null,
			collection: null,
		};
	}

	// The description of the knowledge base for a visitor. The answer carries exactly one content key
	// - `yjsState` for a description under collaborative editing, `markdown` for one that is not - so
	// the payload is handed over as it came and read by the key present (see extractDocumentText).
	// The hidden main document carrying the description is never named outwards.
	async getPublicDescription(): Promise<Object>
	{
		const data = await this.#client.run(ACTION_PUBLIC_DESCRIPTION, {});

		return Type.isPlainObject(data) ? data : {};
	}

	async archiveCollection(id: number): Promise<void>
	{
		await this.#client.run(ACTION_ARCHIVE_COLLECTION, { id: Number(id) });
	}

	async restoreCollection(id: number): Promise<void>
	{
		await this.#client.run(ACTION_RESTORE_COLLECTION, { collectionId: Number(id) });
	}

	// A base goes away one request-sized slice at a time: `completed` is false when the server
	// stopped on its budget and the base is still in the bin with the rest of its articles.
	async hardDeleteCollection(id: number): Promise<{ deleted: number, completed: boolean }>
	{
		const data = await this.#client.run(ACTION_HARD_DELETE_COLLECTION, { collectionId: Number(id) });

		return {
			deleted: Number(data?.deleted) || 0,
			completed: data?.completed !== false,
		};
	}

	async deleteCollection(id: number): Promise<void>
	{
		await this.#client.run(ACTION_DELETE_COLLECTION, { id: Number(id) });
	}

	// API-08 dry-run: returns the true affected volume (roots + descendants) for an explicit selection.
	async resolveBulkSelection(ids: number[], withNested: boolean): Promise<BulkResolution>
	{
		const data = await this.#client.run(ACTION_RESOLVE_BULK, {
			documentIds: this.#normalizeIds(ids),
			section: SECTION_ACTIVE,
			withNested: withNested ? 1 : 0,
		});

		return {
			affectedCount: Number(data?.affectedCount) || 0,
			limitExceeded: data?.limitExceeded === true,
			hasNested: data?.hasNested === true,
		};
	}

	// API-01
	async archiveDocuments(ids: number[], withNested: boolean): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_ARCHIVE_MANY, {
			documentIds: this.#normalizeIds(ids),
			withNested: withNested ? 1 : 0,
		});
	}

	// API-02
	async deleteDocuments(ids: number[], withNested: boolean): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_DELETE_MANY, {
			documentIds: this.#normalizeIds(ids),
			section: SECTION_ACTIVE,
			withNested: withNested ? 1 : 0,
		});
	}

	// API-05, API-MOVE-SELECTED: selectedOnly leaves the unselected nested documents in the source
	// collection instead of taking the whole subtree along. `operationId` names the move in its push,
	// for the tab that made it to know it as its own.
	async moveDocuments(
		ids: number[],
		targetCollectionId: number,
		targetParentId: number | null,
		selectedOnly: boolean = false,
		operationId: string | null = null,
	): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_MOVE_MANY, this.#withOperation({
			documentIds: this.#normalizeIds(ids),
			targetCollectionId: Number(targetCollectionId),
			targetParentId: targetParentId == null ? null : Number(targetParentId),
			selectedOnly: selectedOnly ? 1 : 0,
		}, operationId));
	}

	// API-06
	async archiveAllInCollection(collectionId: number): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_ARCHIVE_ALL, { collectionId: Number(collectionId) });
	}

	// API-07
	async deleteAllInCollection(collectionId: number): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_DELETE_ALL, { collectionId: Number(collectionId) });
	}

	// API-OWNED-ARCHIVE
	async archiveAllOwnedInCollection(collectionId: number): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_ARCHIVE_ALL_OWNED, { collectionId: Number(collectionId) });
	}

	// API-OWNED-DELETE
	async deleteAllOwnedInCollection(collectionId: number): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_DELETE_ALL_OWNED, { collectionId: Number(collectionId) });
	}

	// API-OWNED-COUNT: how many documents of mine "select all" would touch in this base. The volume
	// is printed in the confirmation, so the refusal of note.client goes up untouched: it already
	// carries every code it came with, and an empty message where the server named none - which is
	// what lets the page say it in the language of the portal instead of in ours.
	async countOwnedInCollection(collectionId: number): Promise<number>
	{
		const data = await this.#client.run(ACTION_COUNT_OWNED, { collectionId: Number(collectionId) });

		return Number(data?.affectedCount) || 0;
	}

	// API-MOVE-ALL: every live article of the base with what lies under it; the archive and the recycle
	// bin stay where they are.
	async moveAllInCollection(
		collectionId: number,
		targetCollectionId: number,
		targetParentId: number | null,
		operationId: string | null = null,
	): Promise<BulkOutcome>
	{
		return this.#runBulk(
			ACTION_MOVE_ALL,
			this.#withOperation(this.#moveAllPayload(collectionId, targetCollectionId, targetParentId), operationId),
		);
	}

	// API-MOVE-ALL-OWNED: every document of mine in the base - alone with selectedOnly, else each top one
	// of them with what lies under it.
	async moveAllOwnedInCollection(
		collectionId: number,
		targetCollectionId: number,
		targetParentId: number | null,
		selectedOnly: boolean = true,
		operationId: string | null = null,
	): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_MOVE_ALL_OWNED, this.#withOperation({
			...this.#moveAllPayload(collectionId, targetCollectionId, targetParentId),
			selectedOnly: selectedOnly ? 1 : 0,
		}, operationId));
	}

	// API-COUNT-ALL: the live volume of the base, printed in the confirmation of "move everything".
	async countInCollection(collectionId: number): Promise<number>
	{
		const data = await this.#client.run(ACTION_COUNT_ALL, { collectionId: Number(collectionId) });

		return Number(data?.affectedCount) || 0;
	}

	#moveAllPayload(collectionId: number, targetCollectionId: number, targetParentId: number | null): Object
	{
		return {
			collectionId: Number(collectionId),
			targetCollectionId: Number(targetCollectionId),
			targetParentId: Type.isNil(targetParentId) ? null : Number(targetParentId),
		};
	}

	#withOperation(data: Object, operationId: string | null): Object
	{
		return Type.isStringFilled(operationId) ? { ...data, operationId } : data;
	}

	async #runBulk(action: string, data: Object): Promise<BulkOutcome>
	{
		const response = await this.#client.run(action, data);
		const outcome = response?.outcome ?? {};

		return {
			processedCount: Number(outcome.processedCount) || 0,
			skippedCount: Number(outcome.skippedCount) || 0,
			skippedByAccessCount: Number(outcome.skippedByAccessCount) || 0,
			skippedOrphanCount: Number(outcome.skippedOrphanCount) || 0,
			limitExceeded: outcome.limitExceeded === true,
			// The tail lies beside the outcome, not inside it, and only the author-scoped move of a
			// whole set ever raises it. Everywhere else it reads false.
			deferredTail: response?.deferredTail === true,
		};
	}

	#normalizeIds(ids: mixed): number[]
	{
		const source = ids instanceof Set ? [...ids] : (Array.isArray(ids) ? ids : []);

		return source.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0);
	}

	#normalizeCollection(raw: mixed): ?WorkspaceCollectionMeta
	{
		if (!Type.isPlainObject(raw))
		{
			return null;
		}

		const id = Number(raw.id);
		if (!Number.isInteger(id) || id <= 0)
		{
			return null;
		}

		return {
			...raw,
			id,
			name: String(raw.name ?? ''),
			position: Number.isFinite(Number(raw.position)) ? Number(raw.position) : 0,
			canEditCollection: Boolean(raw.canEditCollection),
			canManagePermissions: Boolean(raw.canManagePermissions),
			policyLevel: String(raw.policyLevel ?? 'none'),
			hasDescription: Boolean(raw.hasDescription),
			mainDocumentId: Number(raw.mainDocumentId) || 0,
			subscribed: Boolean(raw.subscribed),
			state: String(raw.state ?? 'live'),
			trashedAt: raw.trashedAt ? String(raw.trashedAt) : null,
			trashExpiresAt: raw.trashExpiresAt ? String(raw.trashExpiresAt) : null,
			trashedBy: Type.isPlainObject(raw.trashedBy)
				? {
					id: Number(raw.trashedBy.id) || 0,
					name: String(raw.trashedBy.name || ''),
					photoUrl: raw.trashedBy.photoUrl ? String(raw.trashedBy.photoUrl) : null,
				}
				: null,
		};
	}
}
