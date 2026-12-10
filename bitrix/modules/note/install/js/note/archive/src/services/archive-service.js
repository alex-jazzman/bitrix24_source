import { ajax, Type } from 'main.core';
import { getNoteClient } from 'note.client';
import { normalizeLevel, normalizeSection, normalizePreloadedLevels } from 'note.ui.document-list';

// Sections of the archive and the content of one level.
const ACTION_SECTIONS = 'note.infrastructure.DocumentController.archiveSections';
const ACTION_LEVEL = 'note.infrastructure.DocumentController.archiveLevel';
const ACTION_LEVELS = 'note.infrastructure.DocumentController.archiveLevels';
const ACTION_RESTORE = 'note.infrastructure.DocumentController.restore';
const ACTION_RESTORE_ALL = 'note.infrastructure.DocumentController.restoreAll';
const ACTION_DELETE_ALL = 'note.infrastructure.DocumentController.deleteAllArchived';
const ACTION_RESOLVE_BULK = 'note.infrastructure.DocumentController.resolveBulkSelection';
const ACTION_RESTORE_MANY = 'note.infrastructure.DocumentController.restoreMany';
const ACTION_DELETE_MANY = 'note.infrastructure.DocumentController.deleteMany';
const SECTION_ARCHIVE = 'archive';

// DTO-01: outcome of a bulk operation. On limitExceeded the counters are all zero and nothing was applied.
export type BulkOutcome = {
	processedCount: number,
	skippedCount: number,
	skippedByAccessCount: number,
	skippedOrphanCount: number,
	limitExceeded: boolean,
};

export type BulkResolution = {
	affectedCount: number,
	limitExceeded: boolean,
};

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

export class ArchiveService
{
	// The page builds the service itself, so the client comes from the module point of note.client.
	#client: ApiClient = getNoteClient();

	// The order of the sections in the archive is alphabetical: there is no freshness of an
	// operation here to sort by, and the page itself does not re-sort what it was given.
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
				// First page of the sections the reader lands on, shipped with the list itself.
				levels: normalizePreloadedLevels(response?.data?.levels),
			};
		}
		catch (error)
		{
			throw this.#wrapError(error);
		}
	}

	// One level: the top of a section (parentId null) or the children of a node.
	async level(
		{ collectionId = null, parentId = null, cursor = null, limit = 50 }: {
			collectionId?: ?number, parentId?: ?number, cursor?: ?Object, limit?: number,
		} = {},
	): Promise<Object>
	{
		try
		{
			const response = await ajax.runAction(ACTION_LEVEL, {
				data: {
					collectionId,
					parentId,
					cursor: cursor || null,
					limit,
				},
			});

			return normalizeLevel(response?.data);
		}
		catch (error)
		{
			throw this.#wrapError(error);
		}
	}

	/**
	 * Top levels of several sections at once - the ones the reader scrolled to, past those whose
	 * content travelled with the list. The map comes in the shape the section list carries it, so
	 * both are read by the same parser.
	 *
	 * A section the answer does not name is one there was nothing to answer for: an id naming no
	 * base, a base this reader may not see, one emptied between the two requests. That is not an
	 * error, and the caller reads the absence as such.
	 */
	async levels(
		{ collectionIds = [], limit = 50 }: { collectionIds?: Array<number>, limit?: number } = {},
	): Promise<Object>
	{
		try
		{
			const response = await ajax.runAction(ACTION_LEVELS, {
				data: { collectionIds, limit },
			});

			return normalizePreloadedLevels(response?.data?.levels);
		}
		catch (error)
		{
			throw this.#wrapError(error);
		}
	}

	async restore(id: number): Promise<void>
	{
		await this.#client.run(ACTION_RESTORE, { id });
	}

	async restoreAll(): Promise<{ restoredCount: number, restoredCollections: Array<Object> }>
	{
		const data = await this.#client.run(ACTION_RESTORE_ALL);

		return {
			restoredCount: Number(data?.restoredCount) || 0,
			restoredCollections: Array.isArray(data?.restoredCollections) ? data.restoredCollections : [],
		};
	}

	async deleteAll(): Promise<{ deletedCount: number }>
	{
		const data = await this.#client.run(ACTION_DELETE_ALL);

		return {
			deletedCount: Number(data?.deletedCount) || 0,
		};
	}

	// API-08 dry-run: true affected volume (roots + descendants) for an explicit archive selection.
	async resolveBulkSelection(ids: number[], withNested: boolean): Promise<BulkResolution>
	{
		const data = await this.#client.run(ACTION_RESOLVE_BULK, {
			documentIds: this.#normalizeIds(ids),
			section: SECTION_ARCHIVE,
			withNested: withNested ? 1 : 0,
		});

		return {
			affectedCount: Number(data?.affectedCount) || 0,
			limitExceeded: data?.limitExceeded === true,
		};
	}

	// API-03
	async restoreMany(ids: number[], withNested: boolean = false): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_RESTORE_MANY, {
			documentIds: this.#normalizeIds(ids),
			withNested: withNested ? 1 : 0,
		});
	}

	// API-02
	async deleteMany(ids: number[], withNested: boolean): Promise<BulkOutcome>
	{
		return this.#runBulk(ACTION_DELETE_MANY, {
			documentIds: this.#normalizeIds(ids),
			section: SECTION_ARCHIVE,
			withNested: withNested ? 1 : 0,
		});
	}

	async #runBulk(action: string, data: Object): Promise<BulkOutcome>
	{
		const response = await this.#client.run(action, data);

		return this.#parseOutcome(response?.outcome);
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

	#wrapError(error: mixed): Error
	{
		const code = String(error?.errors?.[0]?.code || error?.code || '');
		const wrapped = new Error(this.#extractErrorMessage(error));
		wrapped.code = code;

		return wrapped;
	}

	#extractErrorMessage(error: mixed): string
	{
		if (Type.isPlainObject(error))
		{
			const firstError = error?.errors?.[0]?.message;
			if (Type.isStringFilled(firstError))
			{
				return firstError;
			}
			if (Type.isStringFilled(error.message))
			{
				return error.message;
			}
		}

		return 'Archive request failed';
	}
}
