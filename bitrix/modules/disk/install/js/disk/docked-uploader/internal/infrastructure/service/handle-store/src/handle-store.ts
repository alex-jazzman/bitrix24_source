import { Runtime } from 'main.core';

const DB_NAME = 'bx-disk-docked-uploader';
const STORE = 'handles';

type HandleRecord = {
	itemId: string;
	handle: FileSystemFileHandle;
};

type HandlesTable = {
	put: (record: HandleRecord) => Promise<unknown>;
	get: (itemId: string) => Promise<HandleRecord | undefined>;
	delete: (itemId: string) => Promise<unknown>;
};

// Minimal shape of the Dexie instance parts this store touches: `version().stores()`
// for the schema and the dynamic `handles` table property (not modeled by ui.dexie's
// static typings). Dexie is a runtime value only, so it is narrowed through this shape.
type DexieDb = {
	version: (versionNumber: number) => { stores: (schema: Record<string, string>) => void };
};

// Constructor of the Dexie class. ui.dexie is loaded lazily via Runtime.loadExtension so
// it stays out of the folder-page bundle - it is pulled in only on the first File System
// Access use (rf-7), and the returned instance is narrowed through DexieDb.
type DexieConstructor = new (name: string) => unknown;

/**
 * IndexedDB store of File System Access handles, keyed by the SERVER itemId (P4.T3).
 *
 * The key is the server itemId, not the per-item clientId: only itemId is stable
 * across a reload and returned by restore (the clientId is not persisted server-side
 * - Errata, index section 2). Dexie (ui.dexie, v4) stores a FileSystemFileHandle verbatim
 * through structured clone, so after a reload the handle can be re-permissioned and
 * the transfer resumed without a fresh file pick (file-handle-resume).
 *
 * Every operation is best-effort: IndexedDB can be blocked (private mode, storage
 * pressure), and FSA is a progressive enhancement - a failure degrades to the
 * guaranteed reselect path (P3.T3), never throws into the caller.
 */
class HandleStoreService
{
	#db: DexieDb | null = null;
	#dexiePromise: Promise<DexieConstructor> | null = null;

	async put(itemId: string, handle: FileSystemFileHandle): Promise<void>
	{
		const table = await this.#table();
		if (table === null)
		{
			return;
		}

		try
		{
			await table.put({ itemId, handle });
		}
		catch
		{
			// Best-effort persistence; a failed write just means no FSA resume later.
		}
	}

	async get(itemId: string): Promise<FileSystemFileHandle | null>
	{
		const table = await this.#table();
		if (table === null)
		{
			return null;
		}

		try
		{
			const record = await table.get(itemId);

			return record?.handle ?? null;
		}
		catch
		{
			return null;
		}
	}

	async delete(itemId: string): Promise<void>
	{
		const table = await this.#table();
		if (table === null)
		{
			return;
		}

		try
		{
			await table.delete(itemId);
		}
		catch
		{
			// A stale handle left behind is harmless: it is only ever read for an
			// interrupted_needs_file item, and never used once the item is terminal.
		}
	}

	// Loads ui.dexie once and caches the constructor promise, so concurrent callers share a
	// single extension load.
	#loadDexie(): Promise<DexieConstructor>
	{
		if (this.#dexiePromise === null)
		{
			this.#dexiePromise = Runtime
				.loadExtension('ui.dexie')
				.then((exports) => (exports as unknown as { Dexie: DexieConstructor }).Dexie);
		}

		return this.#dexiePromise;
	}

	async #table(): Promise<HandlesTable | null>
	{
		if (this.#db !== null)
		{
			return this.#tableOf(this.#db);
		}

		try
		{
			const Dexie = await this.#loadDexie();
			const db = new Dexie(DB_NAME) as unknown as DexieDb;
			// Dexie primary-key schema: `handles` is keyed by itemId (the record's key path).
			db.version(1).stores({ [STORE]: 'itemId' });
			this.#db = db;

			return this.#tableOf(db);
		}
		catch
		{
			// IndexedDB unavailable (private mode / blocked): the whole FSA path is skipped.
			return null;
		}
	}

	// Dexie exposes its stores as dynamic instance properties (db.handles) that the static
	// typings do not model, so the table is read through a narrow cast.
	#tableOf(db: DexieDb): HandlesTable
	{
		return (db as unknown as Record<string, HandlesTable>)[STORE];
	}
}

export const HandleStore = new HandleStoreService();
