import { ajax, Type } from 'main.core';
import { getNoteClient } from 'note.client';
import { NoteAnalytics } from 'note.analytics';
import {
	normalizeLevel,
	normalizePreloadedLevels,
	normalizeSection,
	TEMPLATES_SECTION,
} from 'note.ui.document-list';

// Sections of the recycle bin and the content of one level.
const ACTION_SECTIONS = 'note.infrastructure.RecycleBinController.sections';
const ACTION_LEVEL = 'note.infrastructure.RecycleBinController.level';
const ACTION_LEVELS = 'note.infrastructure.RecycleBinController.levels';
const ACTION_STATS = 'note.infrastructure.RecycleBinController.getStats';
const ACTION_RESTORE = 'note.infrastructure.RecycleBinController.restoreDocument';
const ACTION_RESTORE_ALL = 'note.infrastructure.RecycleBinController.restoreAll';
const ACTION_HARD_DELETE = 'note.infrastructure.RecycleBinController.hardDeleteDocument';
const ACTION_EMPTY = 'note.infrastructure.RecycleBinController.empty';
const ACTION_HARD_DELETE_MANY = 'note.infrastructure.RecycleBinController.hardDeleteMany';
// A knowledge base as a whole: it went to the bin as one, and it comes back or goes away as one.
const ACTION_HARD_DELETE_COLLECTION = 'note.infrastructure.RecycleBinController.hardDeleteCollection';
// restore with a target - a live base of one's choosing, or, when none is given, the
// document's own base (only possible while that base is still live).
const ACTION_RESTORE_WITH_TARGET = 'note.infrastructure.RecycleBinController.restore';
// A brand-new base created on the fly as a restore target: an orphan has none of its own left
// to restore into, so the picker lets the user create one instead of choosing an existing one.
const ACTION_CREATE_COLLECTION = 'note.infrastructure.CollectionController.create';
const RESTORE_PICKER_CREATE_STATS = {
	admin: 1,
	reductorsCount: 0,
	viewersCount: 0,
	customCount: 0,
};

export const ORPHAN_TARGET_REQUIRED_CODE = 'NOTE_RECYCLE_BIN_ORPHAN_TARGET_REQUIRED';

// Target of a restore: an existing base, or the document's own one brought back with it.
export type RestoreTarget = { kind: 'collection', collectionId: number } | null;

// DTO-01: outcome of a bulk operation. On limitExceeded the counters are all zero and nothing was applied.
export type BulkOutcome = {
	processedCount: number,
	skippedCount: number,
	skippedByAccessCount: number,
	skippedOrphanCount: number,
	limitExceeded: boolean,
	// Whole bases among the processed ones: the rest of processedCount are articles.
	baseCount?: number,
};

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

export class RecycleBinServiceError extends Error
{
	code: string;
	// Present on the orphan double-signal: the rejection carries the partial outcome alongside the code.
	outcome: ?BulkOutcome;
	constructor(message: string, code: string = '')
	{
		super(message);
		this.code = code;
		this.outcome = null;
	}
}

export class RecycleBinService
{
	// The page builds the service itself, so the client comes from the module point of note.client.
	#client: ApiClient = getNoteClient();

	async createCollection(name: string): Promise<{ id: number, title: string } | null>
	{
		try
		{
			const response = await this.#client.run(ACTION_CREATE_COLLECTION, { name, position: 0 });
			const collection = Type.isPlainObject(response) ? response : {};
			const id = Number(collection.id);
			if (!Number.isInteger(id) || id <= 0)
			{
				NoteAnalytics.collectionCreated(RESTORE_PICKER_CREATE_STATS, false);

				return null;
			}

			NoteAnalytics.collectionCreated(RESTORE_PICKER_CREATE_STATS, true);

			return {
				id,
				title: String(collection.name || name),
			};
		}
		catch (error)
		{
			NoteAnalytics.collectionCreated(RESTORE_PICKER_CREATE_STATS, false);

			throw error;
		}
	}

	// Sections in the order the surface sets: the recycle bin goes by the freshness of the
	// last operation, and the page does no sorting of its own.
	// The bases arrive a page at a time, like the content inside a section: the answer names the base
	// it stopped at, and that key comes back with the request for the page after it.
	async sections(cursor: ?Object = null): Promise<{
		sections: Array<Object>,
		hasMoreSections: boolean,
		nextSectionCursor: ?Object,
		levels: Object,
	}>
	{
		try
		{
			const data = cursor === null ? {} : { cursor };
			const response = await ajax.runAction(ACTION_SECTIONS, { data });
			const raw = response?.data?.sections;

			return {
				sections: (Array.isArray(raw) ? raw : []).map((section) => normalizeSection(section)),
				hasMoreSections: response?.data?.hasMoreSections === true,
				nextSectionCursor: response?.data?.nextSectionCursor ?? null,
				// The first page of the sections the reader lands on travels with the list, so opening
				// the bin is one request instead of one per knowledge base.
				levels: normalizePreloadedLevels(response?.data?.levels),
			};
		}
		catch (error)
		{
			throw this.#toServiceError(error);
		}
	}

	// One level: the top of a section (parentId null) or the children of a node. The section of the
	// templates names no base: it is asked for by its kind, and it is flat.
	async level(
		{ collectionId = null, parentId = null, cursor = null, limit = 50 }: {
			collectionId?: ?number | string, parentId?: ?number, cursor?: ?Object, limit?: number,
		} = {},
	): Promise<Object>
	{
		const isTemplates = collectionId === TEMPLATES_SECTION;
		try
		{
			const response = await ajax.runAction(ACTION_LEVEL, {
				data: {
					collectionId: isTemplates ? null : collectionId,
					parentId: isTemplates ? null : parentId,
					cursor: cursor || null,
					limit,
					...(isTemplates ? { section: TEMPLATES_SECTION } : {}),
				},
			});

			return normalizeLevel(response?.data);
		}
		catch (error)
		{
			throw this.#toServiceError(error);
		}
	}

	/**
	 * Top levels of several sections at once - the ones the reader scrolled to, past those whose
	 * content travelled with the list. The answer carries the map in the shape the section list
	 * carries it, so both are read by the same parser.
	 *
	 * A section the answer does not name is one there was nothing to answer for: an id naming no
	 * base, a base this reader may not see, one purged between the two requests. That is not an
	 * error, and the caller reads the absence as such.
	 */
	async levels(
		{ collectionIds = [], limit = 50 }: { collectionIds?: Array<number | string>, limit?: number } = {},
	): Promise<Object>
	{
		// The batch names bases; the section of the templates is read on its own and joins the answer.
		const bases = collectionIds.filter((id) => id !== TEMPLATES_SECTION);
		const templates = bases.length === collectionIds.length
			? null
			: this.level({ collectionId: TEMPLATES_SECTION, limit });
		try
		{
			const response = bases.length > 0
				? await ajax.runAction(ACTION_LEVELS, { data: { collectionIds: bases, limit } })
				: null;
			const levels = normalizePreloadedLevels(response?.data?.levels);

			return templates === null ? levels : { ...levels, [TEMPLATES_SECTION]: await templates };
		}
		catch (error)
		{
			void templates?.catch(() => {});

			throw error instanceof RecycleBinServiceError ? error : this.#toServiceError(error);
		}
	}

	async restoreDocument(recycleBinId: number, targetCollectionId: ?number = null): Promise<{ documentId: number }>
	{
		const data = {
			recycleBinId,
		};
		if (targetCollectionId !== null && targetCollectionId !== undefined)
		{
			data.targetCollectionId = Number(targetCollectionId);
		}

		const payload = await this.#client.run(ACTION_RESTORE, data);

		return { documentId: Number(payload?.documentId) || 0 };
	}

	async getStats(): Promise<{ total: number, orphanCount: number }>
	{
		const data = await this.#client.run(ACTION_STATS);

		return {
			total: Number(data?.total) || 0,
			orphanCount: Number(data?.orphanCount) || 0,
		};
	}

	async restoreAll(
		{ orphanTargetCollectionId = null }: { orphanTargetCollectionId?: ?number } = {},
	): Promise<{ restoredCount: number, skippedOrphan: number }>
	{
		const data = {};
		if (orphanTargetCollectionId !== null && orphanTargetCollectionId !== undefined)
		{
			data.orphanTargetCollectionId = Number(orphanTargetCollectionId);
		}

		const payload = await this.#client.run(ACTION_RESTORE_ALL, data);

		return {
			// Bases count as units of the restore exactly as they do in the selection: the
			// emptying takes a base away as one, and the restore brings it back as one.
			restoredCount: (Number(payload?.restored) || 0) + (Number(payload?.restoredCollections) || 0),
			skippedOrphan: Number(payload?.skippedOrphan) || 0,
			restoredCollections: Number(payload?.restoredCollections) || 0,
			failedCollections: Array.isArray(payload?.failedCollections) ? payload.failedCollections : [],
		};
	}

	async hardDeleteDocument(recycleBinId: number): Promise<{ documentId: number }>
	{
		const data = await this.#client.run(ACTION_HARD_DELETE, { recycleBinId });

		return { documentId: Number(data?.documentId) || 0 };
	}

	async hardDeleteCollection(collectionId: number): Promise<{ deletedCount: number }>
	{
		const data = await this.#client.run(ACTION_HARD_DELETE_COLLECTION, { collectionId: Number(collectionId) });

		return { deletedCount: Number(data?.deleted) || 0 };
	}

	// The bin is emptied one request-sized slice at a time: `completed` is false when the server
	// stopped on its budget and part of the bin is still there.
	async empty(): Promise<{ deletedCount: number, completed: boolean }>
	{
		const data = await this.#client.run(ACTION_EMPTY);

		return {
			deletedCount: Number(data?.deleted) || 0,
			completed: data?.completed !== false,
		};
	}

	// One question per operation, so one call per operation: every record of the batch is
	// restored into the same target.
	/**
	 * Restore of a selection. Whole knowledge bases travel with it: the reader made one choice, so
	 * it is one call, and a base is one unit of it however many documents lie inside.
	 */
	async restore(
		recycleBinIds: number[],
		target: RestoreTarget = null,
		collectionIds: number[] = [],
	): Promise<BulkOutcome>
	{
		const entryIds = this.#normalizeIds(recycleBinIds);
		const baseIds = this.#normalizeIds(collectionIds);
		try
		{
			const response = await ajax.runAction(ACTION_RESTORE_WITH_TARGET, {
				data: {
					entryIds,
					target,
					collectionIds: baseIds,
				},
			});
			const payload = response?.data ?? {};
			const restoredIds = Array.isArray(payload.restoredIds) ? payload.restoredIds : [];
			const restoredCollectionIds = Array.isArray(payload.restoredCollectionIds)
				? payload.restoredCollectionIds
				: []
			;
			// A base that stayed where it was, named with the reason. It is not a failure of the call -
			// what did come back came back - so it travels in the answer instead of an exception.
			const failedCollections = Array.isArray(payload.failedCollections) ? payload.failedCollections : [];

			// The answer names what came back, and the difference from what was asked for is the
			// tail that did not: a record already swept away by the cleanup agent, for one. The
			// caller reports that tail instead of quietly returning less than was selected.
			const outcome = this.#parseOutcome({
				processedCount: restoredIds.length + restoredCollectionIds.length,
				skippedCount: Math.max(entryIds.length - restoredIds.length, 0)
					+ Math.max(baseIds.length - restoredCollectionIds.length, 0),
			});

			return { ...outcome, baseCount: restoredCollectionIds.length, restoredCollectionIds, failedCollections };
		}
		catch (error)
		{
			throw this.#withPartialOutcome(error);
		}
	}

	// API-04
	// `withNested` is the answer to the checkbox of the confirmation: off, only the records named
	// here go; on, the server unfolds what lies inside each of them.
	/**
	 * Whole knowledge bases travel with the selection here too, and a base goes away with everything
	 * inside it. What the request did not reach stays in the bin: `completed` says so.
	 */
	async hardDeleteMany(
		recycleBinIds: number[],
		withNested: boolean = false,
		collectionIds: number[] = [],
	): Promise<BulkOutcome>
	{
		const entryIds = this.#normalizeIds(recycleBinIds);
		const baseIds = this.#normalizeIds(collectionIds);
		try
		{
			const response = await ajax.runAction(ACTION_HARD_DELETE_MANY, {
				data: {
					recycleBinIds: entryIds,
					withNested: withNested ? 1 : 0,
					collectionIds: baseIds,
				},
			});

			const payload = response?.data ?? {};
			const deletedCollectionIds = Array.isArray(payload.deletedCollectionIds)
				? payload.deletedCollectionIds
				: []
			;
			// A base held by an operation somebody else started stays where it is; the rest of the
			// selection went away, so this travels in the answer instead of an exception.
			const failedCollections = Array.isArray(payload.failedCollections) ? payload.failedCollections : [];
			const outcome = this.#parseOutcome(payload.outcome);

			return {
				...outcome,
				processedCount: outcome.processedCount + deletedCollectionIds.length,
				baseCount: deletedCollectionIds.length,
				deletedCollectionIds,
				failedCollections,
				// Absent for a selection of records alone: nothing there outgrows one request.
				completed: payload.completed !== false,
			};
		}
		catch (error)
		{
			throw this.#withPartialOutcome(error);
		}
	}

	#parseOutcome(raw: mixed): BulkOutcome
	{
		const outcome = Type.isPlainObject(raw) ? raw : {};

		return {
			processedCount: Number(outcome.processedCount) || 0,
			skippedCount: Number(outcome.skippedCount) || 0,
			skippedByAccessCount: Number(outcome.skippedByAccessCount) || 0,
			skippedOrphanCount: Number(outcome.skippedOrphanCount) || 0,
			limitExceeded: outcome.limitExceeded === true,
		};
	}

	#normalizeIds(ids: mixed): number[]
	{
		const source = ids instanceof Set ? [...ids] : (Array.isArray(ids) ? ids : []);

		return source.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0);
	}

	// Orphan double-signal: the server both refuses (code ORPHAN_TARGET_REQUIRED) and reports what it
	// did manage to do. The refusal keeps the whole answer, so the partial outcome is taken from there
	// and put on the error - the orphan retry must not discard progress.
	#withPartialOutcome(error: mixed): mixed
	{
		const rawOutcome = Type.isPlainObject(error?.response?.data)
			? error.response.data.outcome
			: null;
		if (Type.isPlainObject(rawOutcome))
		{
			error.outcome = this.#parseOutcome(rawOutcome);
		}

		return error;
	}

	#toServiceError(error: mixed): RecycleBinServiceError
	{
		if (Type.isPlainObject(error))
		{
			const errors = Array.isArray(error?.errors) ? error.errors : [];
			for (const item of errors)
			{
				if (!Type.isPlainObject(item))
				{
					continue;
				}

				const message = Type.isStringFilled(item.message) ? item.message : '';
				const code = Type.isStringFilled(item.code) ? item.code : '';
				if (message || code)
				{
					return new RecycleBinServiceError(message, code);
				}
			}

			if (Type.isStringFilled(error.message))
			{
				return new RecycleBinServiceError(error.message);
			}
		}

		return new RecycleBinServiceError('Recycle bin request failed');
	}
}
