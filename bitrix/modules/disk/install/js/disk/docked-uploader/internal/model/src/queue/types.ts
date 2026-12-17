import type { DisplayStatusValue, QueueDisplayStatusValue } from 'disk.docked-uploader.internal.const.status';
import type { ItemActionValue, QueueActionValue } from 'disk.docked-uploader.internal.const.action';
import type { ByteProgress } from 'disk.docked-uploader.internal.lib.progress';

export const ItemType = Object.freeze({
	File: 'file',
	Folder: 'folder',
});

export type ItemTypeValue = typeof ItemType[keyof typeof ItemType];

/**
 * View-model of a single queue element, mirroring ItemDto (DTO-01) plus the
 * client-local transport fields the widget adds on top.
 *
 * `status` is the raw wire status kept for debugging only - the render and the
 * actions read `displayStatus` / `availableActions`, which the backend computed
 * from the derived aggregate (a completed folder-item still has status='pending').
 */
export type ItemView = {
	itemId: string;
	// itemId of the owning folder-item; null for a top-level element. On restore
	// this is the only way to rebuild the tree (no clientId echo there).
	parentItemId: string | null;
	type: ItemTypeValue | string;
	status: string;
	displayStatus: DisplayStatusValue | string;
	availableActions: Array<ItemActionValue | string>;
	name: string;
	size: number | null;
	// Folder-item aggregates over the whole sub-tree; null on a leaf.
	itemsCount: number | null;
	readyCount: number | null;
	readySize: number | null;
	// Folder-item: files that ended without landing (skipped by the conflict policy or
	// cancelled). The row shows the number as-is; it is never counted client-side.
	skippedCount: number | null;
	targetFolderId: number | null;
	// The disk file this element commits a new version onto (a resolved replace / direct
	// version upload), null/absent for a fresh file. Drives the commit scenario (Edit vs
	// Create) the byte-less retry re-collects and sends for (SC-012). Additive: optional
	// so a restore from an older server that omits it reads as a fresh file.
	targetFileId?: number | null;
	// The disk file the element has landed as (C4), null until the commit. Optional for the
	// same reason as targetFileId: an answer from an older server simply carries none.
	diskObjectId?: number | null;
	errorCode: string | null;
	tempToken: string | null;
	// Owning tab of the transport; both null on a folder-item (ownership is a leaf
	// transport concern). ownerHeartbeatAgeSeconds is an age by the server clock.
	ownerClientId: string | null;
	ownerHeartbeatAgeSeconds: number | null;
	infoHelperCode: string | null;
	restoreTempUnchecked: boolean;
	// Echo of the create-request clientId; only present in the create response.
	clientId: string | null;
	// The storage this element lands in. The BizProc parameter set is keyed by
	// (storage, scenario), and it must be read by the storage of the ELEMENT: the widget
	// context holds one storage for the whole tab and any folder.list instance overwrites
	// it. Three sources, in this order: the contract field when the server sent one (it also
	// survives a page reload, which is the whole point), else the value the enqueue stamped
	// locally, else - still null here - the widget context at the point of use.
	storageId: number | null;
	// Client-local fields (not from the contract).
	localFile: File | null;
	bytesSent: number;
	// Owner-local "waiting for network" sub-state of uploading (AC-074): visible only
	// to the owner tab, never persisted, absent from restore/pull.
	waitingForNetwork: boolean;
	// Owner-local "waiting for its turn" sub-state of uploading: the item sits in this
	// tab's transport queue and ui.uploader.core has not begun sending its bytes yet.
	// Like waitingForNetwork it is client-local and absent from restore/pull, so it stays
	// false on a non-owner tab - where an uploading row is rendered as it always was.
	waitingForTransfer: boolean;
};

/**
 * View-model of a whole queue, mirroring QueueDto (DTO-01). Items are normalized
 * away into the store item map; the queue keeps only their ids.
 */
export type QueueView = {
	queueId: string;
	// The STORED queue status, kept as the server's own gate: a stop for space
	// (stopped_by_quota / requires_action) is what blocks retries, and only the stored
	// value says whether the queue is in one.
	status: string;
	// What the queue LOOKS like, computed by the backend alone
	// (DisplayStatusResolver::resolveQueueDisplayStatus). It is not always the stored
	// status: `requires_action` is also composed over a stored pending/active queue that
	// has no transfer running and holds elements awaiting a decision. The render reads
	// this field; an unknown value renders neutrally rather than throwing.
	displayStatus: QueueDisplayStatusValue | string;
	availableActions: Array<QueueActionValue | string>;
	// Server verdict "restore would bring this queue back after a page reload" (AC-077),
	// computed by the same predicate the restore filter uses. Closing such a queue throws
	// its unfinished work away, so it is confirmed first (AC-080); the client reads the
	// flag as-is and never derives recoverability from statuses or actions.
	restorable: boolean;
	infoHelperCode: string | null;
	quotaScenario: string | null;
	totalSize: number;
	uploadedSize: number;
	// Destination of the queue as the section header names it: the storage title and the
	// target folder. targetFolderName is null for the ROOT of the storage (the root folder
	// IS the storage), and storageName is null when the destination is unknown - an answer
	// that carried no names at all, which is the case pull events are by construction.
	// The store keeps a known pair through such an update instead of blanking it
	// (see upsertQueue).
	storageName: string | null;
	targetFolderName: string | null;
	// Picture and kind of the storage the section draws as its avatar; they travel with the
	// names and are kept with them (see upsertQueue). Optional: a view built before the
	// server published them, or by hand, simply draws the placeholder of its kind.
	storageImageSrc?: string | null;
	storageKind?: string | null;
	itemIds: string[];
};

/**
 * Quota classification of a queue (the DTO-01 pair) as it travels on its own, apart from
 * a whole QueueDto: a quota stop is delivered by an item answer or a pull event, and both
 * carry only what changed. Either field may be missing - the update states what it knows.
 */
export type QueueQuota = {
	quotaScenario?: string | null;
	infoHelperCode?: string | null;
};

/**
 * Queue status transition an item answer reports for a queue it moved: the stored value
 * and the display projection the backend composed with it. The pair is indivisible - the
 * two legitimately differ and the client may not compose the display itself (DTO-01) -
 * and displayStatus is null from a delivery that recomputed none.
 */
export type QueueStatusChange = {
	status: string;
	displayStatus: string | null;
};

/**
 * What an item answer carries besides the element it names (API-01 additive): the
 * folder-items whose aggregate the change moved, the fresh queue action lists, the
 * quota classification of a queue the change stopped and the statuses the change left
 * the queues in - all but the first keyed by queueId (retry spans queues). A queue absent
 * from a map is untouched. The statuses are optional: a tail from a server that predates
 * them carries none, and then the queue keeps the status it holds.
 */
export type QueueChange = {
	folderItems: ItemView[];
	queueActions: Record<string, Array<QueueActionValue | string>>;
	queueQuota: Record<string, QueueQuota>;
	queueStatuses?: Record<string, QueueStatusChange>;
};

/** Denormalized queue as produced by the DTO mapper, before the store flattens it. */
export type MappedQueue = Omit<QueueView, 'itemIds'> & {
	items: ItemView[];
};

/** Page the widget is mounted on; `disk` outranks `portal` and is never downgraded. */
export type WidgetSurface = 'disk' | 'portal';

/** Default target for newly enqueued elements, routed from a folder.list instance. */
export type WidgetContext = {
	storageId: number | null;
	folderId: number | null;
	componentId: string | null;
};

/**
 * Uploader session (AC-093), a client-only notion: it opens when the first queue is put
 * into an empty uploader and closes at the first moment every queue added to it is over.
 * It is wider than one queue, is no field of a queue row and never reaches the server.
 *
 * `seq` counts the sessions opened in this tab, so a consumer that missed a whole
 * open/close pair still sees that the session it holds state for is gone.
 */
export type UploaderSession = {
	queueIds: string[];
	open: boolean;
	seq: number;
};

export type QueueState = {
	queues: Record<string, QueueView>;
	items: Record<string, ItemView>;
	// parentItemId -> child itemIds, maintained on every item add/remove/reparent. The
	// tree is walked through it instead of scanning items[] per node, so a folder progress
	// tick reads only its own sub-tree (not the whole map) and stays off unrelated rows.
	childrenByParent: Record<string, string[]>;
	// Running overall byte aggregate over all file leaves (committed + in-flight), kept in
	// sync by the same mutations. overallProgress reads it in O(1) instead of summing items[].
	overall: ByteProgress;
	// queueId -> the same running aggregate narrowed to the items of that queue: the local
	// half of queueProgress. Kept by the same mutations, so a section bar follows the bytes
	// without re-summing the queue's itemIds on every tick (a folder holds thousands).
	queueTotals: Record<string, ByteProgress>;
	// itemId -> the queue that lists it, so an item mutation knows which queue aggregate to
	// move. Written by upsertQueue, the one place that decides the membership (itemIds).
	queueIdByItem: Record<string, string>;
	// Names of the folders whose local traversal is running (AC-013). Client-local and
	// transient - they are not elements, they only stand in for the rows to come.
	analyzingFolders: string[];
	collapsed: boolean;
	context: WidgetContext;
	// Null until the first mount names the page.
	surface: WidgetSurface | null;
	// Boundaries of the uploader session (AC-093). Client-only, like the two lists below.
	session: UploaderSession;
	// Queues held back for a BizProc parameter set that is not ready, and queues whose
	// pairs already have an active set (AC-078/096). Both are published by the bizproc
	// gate - the store keeps them so the banner reads them reactively; the pair bookkeeping
	// itself stays in the feature layer.
	bizProcWaitingQueueIds: string[];
	bizProcActiveQueueIds: string[];
	// Transition stream of the store, for a consumer that must react to a status change on
	// the mutation's own tick: the counter is what such a consumer watches (O(1) to wake on),
	// and the two lists name the rows it has to re-read. The journal says WHICH rows moved
	// and nothing about what the move is worth - the meaning stays with the consumer.
	statusRevision: number;
	changedItemIds: string[];
	changedQueueIds: string[];
	// Set when the journal was dropped for growing past its cap (nobody was reading it), and
	// the reader must fall back to re-reading the store whole {@see StatusChanges}.
	statusJournalOverflow: boolean;
};

/**
 * One read of the transition journal: the rows whose status moved since the previous read,
 * emptied by the read itself. `overflow` means the journal was dropped meanwhile, so the
 * lists are incomplete and the reader has to re-read the store whole.
 */
export type StatusChanges = {
	itemIds: string[];
	queueIds: string[];
	overflow: boolean;
};
