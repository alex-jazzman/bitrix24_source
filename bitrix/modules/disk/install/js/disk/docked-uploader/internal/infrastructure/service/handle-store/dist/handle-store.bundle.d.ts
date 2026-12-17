/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Infrastructure.Service {
		const HandleStore: HandleStoreService;
	}
}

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
declare class HandleStoreService {
	put(itemId: string, handle: FileSystemFileHandle): Promise<void>;
	get(itemId: string): Promise<FileSystemFileHandle | null>;
	delete(itemId: string): Promise<void>;
}

export {};
