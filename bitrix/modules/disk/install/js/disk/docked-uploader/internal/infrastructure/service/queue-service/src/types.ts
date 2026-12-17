// DTO types mirroring CONTRACT-DTO-01 (owner: backend P3.T2). Source of truth:
// disk/lib/Internal/Dto/DockedUpload/{QueueDto,ItemDto}.php.

import { type ItemView, type QueueChange } from 'disk.docked-uploader.internal.model';

export type ItemDto = {
	itemId: string;
	parentItemId: string | null;
	type: string;
	// Raw status (unusable for render - displayStatus/availableActions are authoritative).
	status: string;
	displayStatus: string;
	availableActions: string[];
	name: string;
	size: number | null;
	itemsCount: number | null;
	readyCount: number | null;
	readySize: number | null;
	skippedCount: number | null;
	targetFolderId: number | null;
	// The disk file this element commits a new version onto (a resolved replace / direct
	// version upload), null for a fresh file. Additive (DTO-01, SC-012): optional so a
	// restore/pull from an older server that omits it maps to null.
	targetFileId?: number | null;
	// The disk file the element has landed as, null until the commit. Additive (C4): optional
	// so an answer from an older server that omits it maps to null.
	diskObjectId?: number | null;
	// The storage this element lands in, stamped server-side at enqueue. It is the first
	// member of the (storage, scenario) pair the BizProc parameter set is keyed by, and it
	// is what makes a RESTORED element carry its own storage instead of the page's. Additive
	// (DTO-01, SC-012): optional so a restore/pull from an older server that omits it maps
	// to null, and the client falls back to its widget context. Denormalised and possibly
	// stale (a queue lives up to a day; moving an object between storages is a copy plus a
	// delete) - it feeds the parameter set only, never where the file lands: the server
	// re-resolves the storage from the live folder at commit.
	storageId?: number | null;
	errorCode: string | null;
	tempToken: string | null;
	ownerClientId: string | null;
	ownerHeartbeatAgeSeconds: number | null;
	// Echo of the create-request clientId; null on restore / pull.
	clientId: string | null;
	infoHelperCode: string | null;
	restoreTempUnchecked: boolean;
};

export type QueueDto = {
	queueId: string;
	// Stored lifecycle status (pending/active/stopped_by_quota/requires_action/completed/
	// dismissed) - the value the server gates retries and restore on.
	status: string;
	// The status as the queue is DISPLAYED, composed server-side: `requires_action` covers
	// both the stored stop for space and a stored pending/active queue with no transfer
	// running and elements awaiting a decision, so the two fields legitimately differ. The
	// client carries it through untouched and never composes it (DTO-01 invariant).
	displayStatus: string;
	availableActions: string[];
	// Whether restore would bring this queue back after a page reload (AC-077),
	// computed by the very predicate the restore filter uses.
	restorable: boolean;
	infoHelperCode: string | null;
	quotaScenario: string | null;
	totalSize: number;
	uploadedSize: number;
	// Where the queue uploads TO, in words (DTO-01, additive): the storage title and the
	// name of the target folder. storageName is null when the destination no longer
	// resolves; targetFolderName is null for the ROOT of the storage - the root folder is
	// the storage itself and carries no name of its own. Optional so an answer that
	// predates the pair (or a path built without the name resolver) maps to null.
	storageName?: string | null;
	targetFolderName?: string | null;
	// Picture and kind of that storage, for the avatar of the section (additive, published
	// with the names and null whenever they are). A null picture means the storage has none
	// of its own, not that it is unknown.
	storageImageSrc?: string | null;
	storageKind?: string | null;
	items: ItemDto[];
};

export type RestoreResponse = {
	queues: QueueDto[];
};

/**
 * Quota classification of a queue (same field names as QueueDto) as an item answer
 * reports it: present only for a queue the change stopped, both fields nullable.
 */
export type QueueQuotaDto = {
	quotaScenario?: string | null;
	infoHelperCode?: string | null;
};

/**
 * Queue status a change tail reports for a queue the request moved: the stored value and
 * the display projection the backend composed with it - the very pair the pull event of
 * the same request carries (EVENT-01). The two travel together because they legitimately
 * differ (`requires_action` is composed over a stored pending/active queue) and the client
 * may not compose the display itself (DTO-01); displayStatus is null from a delivery that
 * recomputed none.
 */
export type QueueStatusDto = {
	status?: string;
	displayStatus?: string | null;
};

/**
 * Additive tail of every item answer (updateItem / retry / resolveConflict): the
 * folder-items whose aggregate the change moved, the recomputed queue actions, the
 * quota classification of a stop and the queue statuses the change left behind, all but
 * the first keyed by queueId. All are empty when the request changed no state. Keyed
 * rather than flat because a change spans queues (retry) and the applying callers pass
 * the tail on its own, with no queueId of their own. The plural key holds a map for that
 * very reason - a flat `queueStatus` is what an answer naming ONE queue carries (API-04)
 * and what the pull event sends.
 */
export type QueueChangeDto = {
	folderItems?: ItemDto[];
	queueActions?: Record<string, string[]>;
	queueQuota?: Record<string, QueueQuotaDto>;
	queueStatuses?: Record<string, QueueStatusDto>;
};

/** Create-request element (API-01, CreateQueueCommand). Built on enqueue (P2). */
export type CreateItemDto = {
	type: string;
	name: string;
	size: number;
	targetFolderId?: number;
	targetFileId?: number;
	relativePath?: string;
	clientId?: string;
	parentClientId?: string;
};

/** Terminal transport failure the client reports back to the server (API-01). */
export type TransportError = {
	code: string;
};

/**
 * One row of the unload release wave {@see QueueService.releaseItemsOnUnload}. The owner and
 * the action are one value for the whole wave and travel beside it; what varies per row is the
 * temp token - carried only by an element whose bytes reached temp while its commit was still
 * unanswered, so the server writes the token before it reclassifies and the row lands in
 * uploaded_to_temp instead of asking for a file it already holds.
 */
export type ReleaseRow = {
	itemId: string;
	tempToken?: string;
};

/** updateItem request fields (API-01). itemId is the server key; the rest are additive. */
export type UpdateItemParams = {
	itemId: string;
	tempToken?: string;
	status?: string;
	ownerClientId?: string;
	knownStaleClientId?: string;
	ownerAction?: string;
	bizProcParameters?: Record<string, unknown>;
	transportError?: TransportError;
};

/**
 * One row of the updateItems wire answer (API-01, CONTRACT-API-06): item/error are
 * mutually exclusive. A lost CAS or a refused guarded transition is NOT an error - it
 * answers an item carrying the actual row state for the client to compare.
 */
export type UpdateItemsRowDto = {
	itemId?: string;
	item?: ItemDto;
	error?: { code?: string; message?: string };
};

/** updateItems wire answer: per-row results in request order + the one change tail. */
export type UpdateItemsResponseDto = {
	results?: UpdateItemsRowDto[];
} & QueueChangeDto;

/** The same per-row outcome with the DTO mapped; exactly one of item/error is set. */
export type UpdateItemsRowResult = {
	itemId: string;
	item: ItemView | null;
	error: QueueServiceError | null;
};

/** createFolderTree response (API-04): folder id per relative path + file-item bindings. */
export type CreatedFolder = {
	relativePath: string;
	folderId: number;
};

export type FileItemBinding = {
	itemId: string;
	targetFolderId: number;
};

/**
 * createFolderTree wire answer (API-04). Beside the tree it built, it reports the
 * server's verdict on the branches it could NOT build: the leaves left in
 * docked_folder_tree_failed, followed by the very change tail an item answer ends with
 * (hence the intersection - the shape is deliberately the one updateItem uses).
 *
 * The async (stepper) branch answers those four keys EMPTY: nothing is built by the time
 * it replies, and a single answer shape spares the caller a branch. Its verdict comes
 * later, by pull alone.
 */
export type FolderTreeDto = {
	createdFolders?: CreatedFolder[];
	fileItemBindings?: FileItemBinding[];
	// STORED queue lifecycle status after the build: API-04 ends a queue whose folders
	// carry no file to upload (nothing else would drain it), so the answer reports it.
	queueStatus?: string | null;
	// Its display projection, composed server-side alongside the verdict of this build
	// (a failed branch leaves the queue stored active and DISPLAYED as requiring a
	// decision). Additive and null when the build recomputed no verdict - then the stored
	// value is applied alone and must not overwrite a display the server composed (see the
	// store's applyQueueStatus).
	queueDisplayStatus?: string | null;
	// Present only above the sync/stepper threshold (200 nodes); the client chunks
	// below it (P2.T3), so this branch does not occur on the docked path.
	stepperToken?: string | null;
	failedItems?: ItemDto[];
} & QueueChangeDto;

/** The same answer as the service hands it on, with the DTOs already mapped. */
export type FolderTreeResult = {
	createdFolders: CreatedFolder[];
	fileItemBindings: FileItemBinding[];
	queueStatus: string | null;
	queueDisplayStatus: string | null;
	stepperToken: string | null;
	// Leaves whose folder branch could not be created (ERR-002). The failure is not
	// repeatable, so the server draws them cancel-only (AC-023); the client applies the
	// rows verbatim and derives neither the status nor the actions from them.
	failedItems: ItemView[];
	change: QueueChange;
};

export type QueueServiceError = {
	code: string;
	message: string;
};

export type ServiceResult<T> = [null, T] | [QueueServiceError, null];
