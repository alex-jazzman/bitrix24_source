import { Type } from 'main.core';
import { markRaw } from 'ui.vue3';
import { defineStore, getActivePinia, setActivePinia, type Pinia, type StoreGeneric } from 'ui.vue3.pinia';

import { ClientStatus, DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { type ByteProgress } from 'disk.docked-uploader.internal.lib.progress';

import { getWidgetPinia } from '../pinia';
import {
	ItemType,
	type ItemView,
	type MappedQueue,
	type QueueChange,
	type QueueQuota,
	type QueueState,
	type QueueView,
	type StatusChanges,
	type WidgetContext,
	type WidgetSurface,
} from './types';

// Queue display statuses that end a queue for the session (AC-093). A queue that left the
// store entirely - auto-hidden, dismissed, or dropped by the 24 h cleanup - is over too,
// which is why membership is judged by absence first.
const FINISHED_QUEUE_STATUSES = new Set<string>([QueueDisplayStatus.Completed, QueueDisplayStatus.Dismissed]);

// The stored queue statuses the backend may DISPLAY as something else - the domain of
// its `requires_action` composition. The client composes nothing: it reads the pair the
// other way round, as the statuses whose display it may not infer from the status itself
// (see applyQueueStatus).
const COMPOSABLE_QUEUE_STATUSES: Set<string> = new Set([QueueDisplayStatus.Pending, QueueDisplayStatus.Active]);

// How long the transition journal may grow before it is dropped. A user holds at most
// MAX_USER_ITEMS (5000) active elements, so past that many unread entries re-reading the
// store whole is the cheaper of the two - which is exactly what the overflow flag asks the
// reader to do.
const STATUS_JOURNAL_LIMIT = 5000;

// The collapsed / expanded choice of the user, kept for the tab (AC-005): session and not local
// storage, so a new tab starts as v1 did. Every access may throw - storage disabled, a sandboxed
// frame, a full quota - and a failure leaves the model where v1 had it.
const COLLAPSED_STORAGE_KEY = 'bx-disk-docked-uploader-collapsed';

function readSavedCollapsed(): boolean
{
	try
	{
		return globalThis.sessionStorage?.getItem(COLLAPSED_STORAGE_KEY) === '1';
	}
	catch
	{
		return false;
	}
}

function saveCollapsed(collapsed: boolean): void
{
	try
	{
		globalThis.sessionStorage?.setItem(COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
	}
	catch
	{
		// Not remembered: the next page of the tab starts as v1 did.
	}
}

// Whether a stored row moved in the transition stream: its status, the transfer wait that
// qualifies it, or the parent that decides whether it is a row of its own at all. A row
// that was not there before has moved by definition.
function movedInStatusStream(previous: ItemView | undefined, next: ItemView): boolean
{
	return previous === undefined
		|| previous.displayStatus !== next.displayStatus
		|| previous.waitingForTransfer !== next.waitingForTransfer
		|| previous.parentItemId !== next.parentItemId;
}

// Effective transferred bytes of a single leaf (owner-local + committed): a committed
// leaf counts its full size, an uploading one its live bytesSent, anything else zero.
function leafProgress(item: ItemView): ByteProgress
{
	const total = item.size ?? 0;
	if (item.displayStatus === DisplayStatus.Success)
	{
		return { uploaded: total, total };
	}

	if (item.displayStatus === DisplayStatus.Uploading)
	{
		return { uploaded: total > 0 ? Math.min(item.bytesSent, total) : item.bytesSent, total };
	}

	// A cancelled leaf leaves the denominator too: its bytes will never be sent, so keeping
	// its size in `total` would hold a queue with cancellations short of 100% forever.
	if (item.displayStatus === DisplayStatus.Cancelled)
	{
		return { uploaded: 0, total: 0 };
	}

	return { uploaded: 0, total };
}

// Placeholder row of a folder being traversed (AC-013): it holds a name and nothing
// else - the traversal has not counted the files yet and the element does not exist
// server-side, so no contract field of it is known. It lives outside items[] and is
// never sent anywhere; `analyzing` is a client status by construction (ClientStatus),
// not a displayStatus the client made up for a DTO.
function analyzingRow(name: string, index: number): ItemView
{
	return {
		itemId: `analyzing-${index}`,
		parentItemId: null,
		type: ItemType.Folder,
		status: '',
		displayStatus: ClientStatus.Analyzing,
		availableActions: [],
		name,
		size: null,
		itemsCount: null,
		readyCount: null,
		readySize: null,
		skippedCount: null,
		targetFolderId: null,
		errorCode: null,
		tempToken: null,
		ownerClientId: null,
		ownerHeartbeatAgeSeconds: null,
		infoHelperCode: null,
		restoreTempUnchecked: false,
		clientId: null,
		storageId: null,
		localFile: null,
		bytesSent: 0,
		waitingForNetwork: false,
		waitingForTransfer: false,
	};
}

/**
 * Destination names to write on a queue, keeping the ones it already has when the answer
 * carries none. The two travel as a PAIR keyed on the storage title: the server resolves
 * both at once, so a filled storageName means the answer states the destination (a null
 * folder beside it is the ROOT, not an omission), and an empty one means it states nothing
 * - an older server, or a path that built the DTO without the name resolver. Blanking a
 * known destination there would drop the caption of a live queue on the first such update.
 */
function resolveQueueNames(
	incoming: Omit<QueueView, 'itemIds'>,
	previous: QueueView | undefined,
): Pick<QueueView, 'storageName' | 'targetFolderName' | 'storageImageSrc' | 'storageKind'>
{
	if (Type.isStringFilled(incoming.storageName))
	{
		return {
			storageName: incoming.storageName,
			targetFolderName: incoming.targetFolderName ?? null,
			storageImageSrc: incoming.storageImageSrc ?? null,
			storageKind: incoming.storageKind ?? null,
		};
	}

	return {
		storageName: previous?.storageName ?? null,
		targetFolderName: previous?.targetFolderName ?? null,
		storageImageSrc: previous?.storageImageSrc ?? null,
		storageKind: previous?.storageKind ?? null,
	};
}

// All file leaves under a folder-item, walking the parentItemId tree through the
// childrenByParent index (folders hold no bytes of their own - their volume is
// represented by their file leaves). Reading only the sub-tree keeps the folder
// progress getter off items outside it.
export function collectFileDescendants(
	childrenByParent: Record<string, string[]>,
	items: Record<string, ItemView>,
	rootId: string,
): ItemView[]
{
	const result: ItemView[] = [];
	const stack: string[] = [rootId];
	while (stack.length > 0)
	{
		const parentId = stack.pop() as string;
		const childIds = childrenByParent[parentId] ?? [];
		childIds.forEach((childId) => {
			const item = items[childId];
			if (!item)
			{
				return;
			}

			if (item.type === ItemType.File)
			{
				result.push(item);
			}
			else
			{
				stack.push(item.itemId);
			}
		});
	}

	return result;
}

// A single item's share of the byte aggregates: a file leaf counts its transferred
// bytes, a folder-item nothing (its volume lives in its leaves, counted separately).
function itemContribution(item: ItemView): ByteProgress
{
	return item.type === ItemType.File ? leafProgress(item) : { uploaded: 0, total: 0 };
}

/**
 * Single source of truth for the docked upload queue on the client.
 *
 * It only stores and normalizes: it never fetches, never calls another store and
 * never recomputes displayStatus / availableActions (those come from the backend
 * and are held verbatim). Items are kept in a flat map keyed by itemId; the tree
 * is walked through the childrenByParent index. Byte aggregates (progress) are
 * kept in sync by the mutations (overall and per-queue running totals + folder
 * sub-tree index), so a progress tick updates them without re-scanning items[]
 * (P2.T4).
 */
const queueStoreDefinition = defineStore('diskDockedUploadQueue', {
	state: (): QueueState => ({
		queues: {},
		items: {},
		childrenByParent: {},
		overall: { uploaded: 0, total: 0 },
		queueTotals: {},
		queueIdByItem: {},
		analyzingFolders: [],
		// The saved choice of the user when there is one; v1 otherwise.
		collapsed: readSavedCollapsed(),
		context: { storageId: null, folderId: null, componentId: null },
		surface: null,
		session: { queueIds: [], open: false, seq: 0 },
		bizProcWaitingQueueIds: [],
		bizProcActiveQueueIds: [],
		statusRevision: 0,
		changedItemIds: [],
		changedQueueIds: [],
		statusJournalOverflow: false,
	}),
	getters: {
		queueList: (state): QueueView[] => Object.values(state.queues),
		itemList: (state): ItemView[] => Object.values(state.items),
		hasQueues: (state): boolean => Object.keys(state.queues).length > 0,
		isAnalyzing: (state): boolean => state.analyzingFolders.length > 0,
		// Rows of the folders being traversed right now, rendered like any other row
		// but built here - they have no element behind them yet.
		analyzingRows: (state): ItemView[] => {
			return state.analyzingFolders.map((name, index) => analyzingRow(name, index));
		},
		getQueue: (state) => (queueId: string): QueueView | undefined => state.queues[queueId],
		getItem: (state) => (itemId: string): ItemView | undefined => state.items[itemId],
		// Top-level rows of a queue: the ones the panel renders (folder-items roll
		// their sub-tree up into a single row, so nested elements are not listed).
		getTopLevelItems: (state) => (queueId: string): ItemView[] => {
			const queue = state.queues[queueId];
			if (!queue)
			{
				return [];
			}

			return queue.itemIds
				.map((itemId) => state.items[itemId])
				.filter((item): item is ItemView => Boolean(item) && item.parentItemId === null);
		},
		// Live overall byte progress across all leaves (committed + in-flight). Total is
		// leaves-only, so a folder-item is never double counted (its bytes are its files).
		// Kept in sync by the mutations, so a byte tick reads it in O(1).
		overallProgress: (state): ByteProgress => state.overall,
		// Byte progress of a folder-item, covering every role: the owner tab aggregates
		// its file descendants (committed + in-flight bytes), while another tab and a
		// fresh restore hold no transport bytes and rely on the contract aggregate
		// readySize. Neither source is a superset of the other, hence the max. The total
		// is the contract folder size, falling back to the descendants when it is absent.
		//
		// This is the one aggregate still walked on every byte tick (overall and the queue
		// totals are running sums the mutations keep), so the walk adds the leaf bytes up as
		// it goes: collecting the leaves to map + sum them allocated an array and two
		// ByteProgress objects per leaf on that path. The leaf rules below are leafProgress
		// spelled out - the two must stay in step, and the folderProgress tests pin them.
		folderProgress: (state) => (folderItemId: string): ByteProgress => {
			const items = state.items;
			const childrenByParent = state.childrenByParent;
			const local: ByteProgress = { uploaded: 0, total: 0 };
			const stack: string[] = [folderItemId];
			while (stack.length > 0)
			{
				const childIds = childrenByParent[stack.pop() as string] ?? [];
				childIds.forEach((childId) => {
					const item = items[childId];
					if (!item)
					{
						return;
					}

					if (item.type !== ItemType.File)
					{
						stack.push(item.itemId);

						return;
					}

					const size = item.size ?? 0;
					// Read once: every field of a leaf is a reactive proxy trap, and those
					// traps, not the arithmetic, are what this walk spends its time on.
					const status = item.displayStatus;
					if (status === DisplayStatus.Success)
					{
						local.uploaded += size;
						local.total += size;
					}
					else if (status === DisplayStatus.Uploading)
					{
						local.uploaded += size > 0 ? Math.min(item.bytesSent, size) : item.bytesSent;
						local.total += size;
					}
					else if (status !== DisplayStatus.Cancelled)
					{
						// A cancelled leaf leaves the denominator as well, hence no total here.
						local.total += size;
					}
				});
			}

			const folder = items[folderItemId];
			const contractTotal = folder?.size ?? 0;

			return {
				uploaded: Math.max(local.uploaded, folder?.readySize ?? 0),
				total: contractTotal > 0 ? contractTotal : local.total,
			};
		},
		// Byte progress of a whole queue, by the same rule the folder rows follow: the owner
		// tab aggregates the live bytes of the queue's leaves (committed + in-flight), while
		// another tab and a fresh restore hold no transport bytes and rely on the contract
		// numerator uploadedSize - neither source is a superset of the other, hence the max.
		//
		// The local half is what makes the bar move at all. uploadedSize is only ever written
		// by a WHOLE QueueDto (create / restore / cancel / resume): the pull event and the item
		// answer carry the changed elements and the queue-level verdicts, never the queue
		// aggregates, so a section reading uploadedSize alone stood at the percentage of the
		// last full answer for the entire upload.
		//
		// That half is the running aggregate the mutations keep (queueTotals), not a scan of the
		// queue's itemIds: the getter is read inside the section header's computed, so a scan put
		// every itemId into its dependencies and re-summed the whole queue on every byte tick of
		// every element.
		//
		// The denominator is the contract totalSize, falling back to the leaves when the queue
		// carries none - the same fallback folderProgress makes.
		queueProgress: (state) => (queueId: string): ByteProgress => {
			const queue = state.queues[queueId];
			if (!queue)
			{
				return { uploaded: 0, total: 0 };
			}

			const local = state.queueTotals[queueId] ?? { uploaded: 0, total: 0 };

			return {
				uploaded: Math.max(local.uploaded, queue.uploadedSize),
				total: queue.totalSize > 0 ? queue.totalSize : local.total,
			};
		},
		// The queueIds whose queue still holds a file that failed for missing autostart
		// parameters (error_bizproc_params) - the set the bizproc banner is shown for. Cached
		// by Pinia (a computed): it re-runs only when a queue's item set or an item's
		// displayStatus changes, never on a byte-progress tick, so the panel tests membership
		// in O(1) per render instead of re-scanning every itemId of every group on each
		// reactive tick (a folder upload can hold thousands of rows).
		queuesNeedingBizProcParams: (state): Set<string> => {
			const result = new Set<string>();
			Object.values(state.queues).forEach((queue: QueueView) => {
				const failed = queue.itemIds.some(
					(itemId) => state.items[itemId]?.displayStatus === DisplayStatus.ErrorBizprocParams,
				);
				if (failed)
				{
					result.add(queue.queueId);
				}
			});

			return result;
		},
		// Queues added to the current session (AC-093), in the order they were put in.
		sessionQueueIds: (state): string[] => state.session.queueIds,
		// Whether the session is running: it opens with the first queue of an empty uploader
		// and closes at the first moment every queue of it is over.
		sessionOpen: (state): boolean => state.session.open,
		// Sessions opened in this tab so far - the generation a consumer records to notice
		// that the session its state belongs to has ended.
		sessionSeq: (state): number => state.session.seq,
		// Queues whose transfer is held back until a BizProc parameter set is ready
		// (AC-051/063/096) and queues whose pairs already have an active set (AC-078).
		// Published by the bizproc gate; the store only holds them for a reactive read.
		queuesWaitingForBizProcParams: (state): Set<string> => new Set(state.bizProcWaitingQueueIds),
		queuesWithActiveBizProcParams: (state): Set<string> => new Set(state.bizProcActiveQueueIds),
	},
	actions: {
		// Normalizes a denormalized mapped queue: the queue keeps only item ids, the
		// flat items[] (top-level, nested leaves and nested folder-items alike) go
		// into the item map, each linked to its parent through parentItemId.
		upsertQueue(mapped: MappedQueue): void
		{
			const { items, ...queueFields } = mapped;
			const queueId = queueFields.queueId;
			const previous = this.queues[queueId];
			const itemIds = items.map((item) => item.itemId);
			this.queues[queueId] = {
				...queueFields,
				...resolveQueueNames(queueFields, previous),
				itemIds,
			};

			if (previous === undefined || previous.displayStatus !== queueFields.displayStatus)
			{
				this.noteQueueStatusChange(queueId);
			}

			this.reindexQueueItems(queueId, previous ? previous.itemIds : [], itemIds);
			items.forEach((item) => this.upsertItem(item));
			this.noteSessionQueue(queueId);
		},
		// Re-links the items of a queue whose set was just replaced and rebuilds its byte
		// aggregate from the items the store already holds. The elements the refresh brings
		// are added right after by upsertItem, which shifts the aggregate by their own delta -
		// hence counting here only what items[] already has.
		reindexQueueItems(queueId: string, previousItemIds: string[], itemIds: string[]): void
		{
			previousItemIds.forEach((itemId) => {
				if (this.queueIdByItem[itemId] === queueId)
				{
					delete this.queueIdByItem[itemId];
				}
			});

			const total: ByteProgress = { uploaded: 0, total: 0 };
			itemIds.forEach((itemId) => {
				this.queueIdByItem[itemId] = queueId;
				const item = this.items[itemId];
				if (item)
				{
					const contribution = itemContribution(item);
					total.uploaded += contribution.uploaded;
					total.total += contribution.total;
				}
			});

			this.queueTotals[queueId] = total;
		},
		/**
		 * Puts a queue into the uploader session (AC-093), opening a new one when the previous
		 * has closed: the first queue of an empty uploader starts a session whose parameters
		 * are determined afresh. A queue already in the session is not added twice - a full
		 * refresh of it is the same queue, not a new one.
		 */
		noteSessionQueue(queueId: string): void
		{
			if (!this.session.open)
			{
				this.session = { queueIds: [], open: true, seq: this.session.seq + 1 };
			}

			if (!this.session.queueIds.includes(queueId))
			{
				this.session.queueIds.push(queueId);
			}

			this.refreshSession();
		},
		/**
		 * Closes the session at the first moment every queue added to it is over (AC-093).
		 * "Over" covers a queue that left the store as well as a completed one: auto-hide,
		 * the confirmed close and the 24 h background cleanup all end a queue for the session
		 * exactly like a finished transfer does.
		 */
		refreshSession(): void
		{
			if (!this.session.open)
			{
				return;
			}

			const running = this.session.queueIds.some((queueId) => {
				const queue = this.queues[queueId];

				return queue !== undefined && !FINISHED_QUEUE_STATUSES.has(queue.displayStatus);
			});
			if (!running)
			{
				this.session.open = false;
			}
		},
		// Queues held back for BizProc parameters and queues whose pairs have an active set,
		// as the gate resolved them (AC-078/096). Both lists are replaced whole.
		setBizProcQueueState(waitingQueueIds: string[], activeQueueIds: string[]): void
		{
			this.bizProcWaitingQueueIds = [...waitingQueueIds];
			this.bizProcActiveQueueIds = [...activeQueueIds];
		},
		// Merges an item on a full-queue refresh, preserving the client-local fields
		// (bytesSent / localFile / waitingForNetwork / waitingForTransfer are not part of
		// the contract, so every server answer carries them empty).
		//
		// storageId is the one field with three sources, resolved in this order: the answer
		// when it carries one (the server knows the element's own storage, restore included),
		// else the value the enqueue stamped locally - an answer omitting the field must
		// never blank it, which is exactly what the enqueue stamp guards against.
		upsertItem(item: ItemView): void
		{
			const previous = this.items[item.itemId];
			const merged: ItemView = {
				...item,
				storageId: item.storageId ?? (previous ? previous.storageId : null),
				bytesSent: previous ? previous.bytesSent : item.bytesSent,
				localFile: previous ? previous.localFile : item.localFile,
				waitingForNetwork: previous ? previous.waitingForNetwork : item.waitingForNetwork,
				waitingForTransfer: previous ? previous.waitingForTransfer : item.waitingForTransfer,
			};
			this.items[item.itemId] = merged;
			this.syncAggregates(previous, merged);
		},
		// Applies a single server-truth item (updateItem response): resolves the storage by the
		// same three-source order as upsertItem and keeps the transport bytes/file, but takes
		// waitingForNetwork from the answer - a terminal or owned verdict ends any "waiting for
		// network" sub-state. waitingForTransfer is kept
		// instead: the answer that turns the row `uploading` is the very one the transport
		// sends before the first byte, so taking it from there would clear the wait exactly
		// when it starts (and the a11y announcer, subscribed synchronously, would call the
		// transfer started). Only FILE_UPLOAD_START ends it.
		applyItem(item: ItemView): void
		{
			const previous = this.items[item.itemId];
			const merged: ItemView = {
				...item,
				storageId: item.storageId ?? (previous ? previous.storageId : null),
				bytesSent: previous ? previous.bytesSent : item.bytesSent,
				localFile: previous ? previous.localFile : item.localFile,
				waitingForTransfer: previous ? previous.waitingForTransfer : item.waitingForTransfer,
			};
			this.items[item.itemId] = merged;
			this.syncAggregates(previous, merged);
		},
		// Keeps the byte aggregates, the parentItemId index and the transition journal in step
		// with an item that was just stored (add or replace): shifts overall and the owning
		// queue by the change in the item's share, re-links it only if its parent changed - a
		// fresh item is linked, an unchanged parent needs nothing - and records the row in the
		// journal when it moved. The journal entry comes last, so the synchronous reader it
		// wakes finds the store already whole. Called by both upsertItem and applyItem after
		// they write the map.
		syncAggregates(previous: ItemView | undefined, next: ItemView): void
		{
			const before = previous ? itemContribution(previous) : { uploaded: 0, total: 0 };
			const after = itemContribution(next);
			this.shiftAggregates(next.itemId, after.uploaded - before.uploaded, after.total - before.total);
			this.relinkParent(previous, next);

			if (movedInStatusStream(previous, next))
			{
				this.noteItemStatusChange(next.itemId);
			}
		},
		// Moves an item between the children lists of its old and new parent. A fresh item has
		// only a new one; an unchanged parent needs nothing.
		relinkParent(previous: ItemView | undefined, next: ItemView): void
		{
			if (previous && previous.parentItemId === next.parentItemId)
			{
				return;
			}

			if (previous && previous.parentItemId !== null)
			{
				const oldSiblings = this.childrenByParent[previous.parentItemId];
				if (oldSiblings)
				{
					this.childrenByParent[previous.parentItemId] = oldSiblings.filter((id) => id !== next.itemId);
				}
			}

			if (next.parentItemId !== null)
			{
				const siblings = this.childrenByParent[next.parentItemId];
				if (siblings)
				{
					siblings.push(next.itemId);
				}
				else
				{
					this.childrenByParent[next.parentItemId] = [next.itemId];
				}
			}
		},
		// Moves both running byte aggregates by the change in one item's share: the overall one
		// and the one of the queue that lists the item. An item no queue lists moves the queue
		// aggregates of none, exactly as it counted towards no queue when the getter scanned
		// itemIds.
		shiftAggregates(itemId: string, uploadedDelta: number, totalDelta: number): void
		{
			this.overall.uploaded += uploadedDelta;
			this.overall.total += totalDelta;

			const queueId = this.queueIdByItem[itemId];
			const queueTotal = queueId === undefined ? undefined : this.queueTotals[queueId];
			if (queueTotal)
			{
				queueTotal.uploaded += uploadedDelta;
				queueTotal.total += totalDelta;
			}
		},
		// Records a row of the transition stream and moves the revision the consumers watch.
		// A removed row is recorded by its id like any other - what it means is answered by
		// reading it back, which is also how a row that left the store answers "gone".
		noteItemStatusChange(itemId: string): void
		{
			this.changedItemIds.push(itemId);
			this.bumpStatusRevision();
		},
		noteQueueStatusChange(queueId: string): void
		{
			this.changedQueueIds.push(queueId);
			this.bumpStatusRevision();
		},
		// The counter is the whole wake-up signal: a consumer watches this one number instead
		// of a projection of the store, so a batch of K mutations costs K wake-ups of O(1)
		// rather than K walks of the whole map.
		//
		// A journal nobody reads must not grow with the session - the announcer starts only
		// after the restore has resolved, and never starts at all when it fails - so past the
		// cap the journal is dropped and its reader is told to re-read the store whole once.
		bumpStatusRevision(): void
		{
			if (this.changedItemIds.length + this.changedQueueIds.length > STATUS_JOURNAL_LIMIT)
			{
				this.changedItemIds = [];
				this.changedQueueIds = [];
				this.statusJournalOverflow = true;
			}

			this.statusRevision += 1;
		},
		// Hands the journal over and empties it: reading is a mutation by construction, so the
		// stream has a single consumer. Emptying moves no revision, which is what keeps a
		// synchronous reader from waking itself.
		takeStatusChanges(): StatusChanges
		{
			const changes: StatusChanges = {
				itemIds: [...this.changedItemIds],
				queueIds: [...this.changedQueueIds],
				overflow: this.statusJournalOverflow,
			};
			this.changedItemIds = [];
			this.changedQueueIds = [];
			this.statusJournalOverflow = false;

			return changes;
		},
		// Applies a server-truth queue status transition delivered by pull (P4.T1) or by the
		// answer of the mutation that caused it (the change tail, createFolderTree). No-op
		// for a queue this tab does not hold - pull is a delivery improvement, and an unknown
		// queue converges on the next restore.
		//
		// `displayStatus` is the backend's display projection of that transition, and only a
		// delivery that carries one passes it (the pull event does - EVENT-01 sends
		// queueDisplayStatus beside the stored status). A delivery that carries the stored
		// status alone omits it, and then the display moves only where the two cannot
		// differ: the backend composes `requires_action` over a stored pending/active queue
		// (DisplayStatusResolver::resolveQueueDisplayStatus), so writing the stored value
		// over such a queue would erase a composition this client is forbidden to recompute.
		// Outside that pair the composition is the identity - the very fallback the server
		// itself applies when it emits without a composed value.
		//
		// It is the only entry point that moves a queue without a fresh availableActions[],
		// so the snapshot of the last full DTO would otherwise outlive the transition and
		// keep offering cancelAll on a queue whose files are all done. `completed` is the
		// single status where the backend rule is unconditional - it is reached only once
		// every file leaf is terminal, so resolveQueueActions always answers an EMPTY list
		// (closing the widget is not a queue action, AC-075) - hence the one place the
		// client restates it; every other status keeps the server's list untouched.
		applyQueueStatus(queueId: string, status: string, displayStatus?: string | null): void
		{
			const queue = this.queues[queueId];
			if (queue)
			{
				const displayedBefore = queue.displayStatus;
				queue.status = status;
				if (Type.isStringFilled(displayStatus))
				{
					queue.displayStatus = displayStatus;
				}
				else if (!COMPOSABLE_QUEUE_STATUSES.has(status))
				{
					queue.displayStatus = status;
				}

				if (status === QueueDisplayStatus.Completed)
				{
					queue.availableActions = [];
				}

				if (queue.displayStatus !== displayedBefore)
				{
					this.noteQueueStatusChange(queueId);
				}

				this.refreshSession();
			}
		},
		// Server-truth queue action list. The backend gates the queue-level buttons
		// (DTO-01), so a mutation that answered with a single element used to leave them
		// frozen at whatever `create` returned - no retryFailed for a failure that came
		// later. No-op for a queue this tab does not hold.
		applyQueueActions(queueId: string, actions: Array<string>): void
		{
			const queue = this.queues[queueId];
			if (queue)
			{
				queue.availableActions = [...actions];
			}
		},
		// Quota classification of a queue - the cloud/box scenario and the code of the popup
		// that sells the way out - delivered by a PARTIAL update: an item answer or a pull
		// event. A quota stop brings no whole queue (the queue was created long before the
		// space ran out), so without this the split never reaches the client in the session
		// the stop happens in: the queue keeps the `quotaScenario: null` it was created with,
		// and the banner offers the box way out ("ask your administrator") on a cloud portal,
		// where the way out is a bigger plan (AC-030/AC-031/AC-064, ERR-009).
		//
		// The scenario decides, and the two fields are INDIVISIBLE: quotaScenario picks the
		// banner CTA and infoHelperCode is the popup that CTA opens, so a box classification
		// left with a cloud code would give the user a button with nothing behind it. Hence
		// both are written together, infoHelperCode included when it is null.
		//
		// "Says nothing about the quota" is carried by the ABSENCE of the update, not by a
		// null inside it (EVENT-01): a pull event of a command that recomputed nothing omits
		// the whole queueQuota key, and an answer leaves the queue out of its queueQuota map.
		// What does arrive is always a whole-queue verdict (QueueChangeProjector reads every
		// failed code of the queue), so a scenario of null means "no quota stop here any
		// more" and is written as such. Keeping the old value over it is what leaves a
		// neighbouring tab on a stop that is over, with its call to action, for the rest of
		// the session. Only an update with no scenario FIELD at all states nothing.
		applyQueueQuota(queueId: string, quota: QueueQuota): void
		{
			const queue = this.queues[queueId];
			if (!queue || quota.quotaScenario === undefined)
			{
				return;
			}

			const scenario = Type.isStringFilled(quota.quotaScenario) ? quota.quotaScenario : null;
			queue.quotaScenario = scenario;
			queue.infoHelperCode = scenario === null ? null : (quota.infoHelperCode ?? null);
		},
		// Applies what an item answer carries besides the element itself: the folder rows
		// whose aggregate moved, the queue actions recomputed with them, the quota
		// classification of a queue the change stopped and the status the change left each
		// touched queue in.
		//
		// The order is the pull handler's (apply-from-pull), and it is not a convention: the
		// quota classification lands before the status so the banner reads the stop and its
		// CTA in one render, and the server's action list lands after it so it wins over the
		// empty-list fallback applyQueueStatus makes for a completed queue.
		applyQueueChange(change: QueueChange): void
		{
			change.folderItems.forEach((item) => this.applyItem(item));
			Object.entries(change.queueQuota).forEach(([queueId, quota]) => {
				this.applyQueueQuota(queueId, quota);
			});
			Object.entries(change.queueStatuses ?? {}).forEach(([queueId, queueStatus]) => {
				this.applyQueueStatus(queueId, queueStatus.status, queueStatus.displayStatus);
			});
			Object.entries(change.queueActions).forEach(([queueId, actions]) => {
				this.applyQueueActions(queueId, actions);
			});
		},
		removeQueue(queueId: string): void
		{
			const queue = this.queues[queueId];
			if (queue)
			{
				queue.itemIds.forEach((itemId) => {
					const item = this.items[itemId];
					if (item)
					{
						const contribution = itemContribution(item);
						this.shiftAggregates(itemId, -contribution.uploaded, -contribution.total);
					}

					delete this.items[itemId];
					// A folder's own children entry goes with it; its nested children live
					// under it and are removed in the same loop.
					delete this.childrenByParent[itemId];
					delete this.queueIdByItem[itemId];
					this.noteItemStatusChange(itemId);
				});
			}

			delete this.queues[queueId];
			delete this.queueTotals[queueId];
			this.noteQueueStatusChange(queueId);
			// A queue that left the store is over for the session, whoever took it away.
			this.refreshSession();
		},
		setItemProgress(itemId: string, bytesSent: number): void
		{
			const item = this.items[itemId];
			if (item)
			{
				const before = itemContribution(item);
				item.bytesSent = bytesSent;
				const after = itemContribution(item);
				this.shiftAggregates(itemId, after.uploaded - before.uploaded, after.total - before.total);
			}
		},
		// Attaches the browser File to an item after enqueue reconciles it by clientId
		// echo (the File cannot cross tabs, so it lives only on the owner's store).
		setItemFile(itemId: string, file: File | null): void
		{
			const item = this.items[itemId];
			if (item)
			{
				// markRaw keeps it a real File: a reactive proxy of a File breaks the
				// identity/internal-slot checks the uploader relies on.
				item.localFile = file === null ? null : markRaw(file);
			}
		},
		// Records the storage of an element the caller resolved itself - the enqueue, which
		// stands in with its own context for whatever the create answer left empty. Its commit
		// reads the BizProc set by this storage, not by the widget context another folder.list
		// instance may have moved.
		setItemStorage(itemId: string, storageId: number | null): void
		{
			const item = this.items[itemId];
			if (item)
			{
				item.storageId = storageId;
			}
		},
		// Applies a createFolderTree binding (API-04): a nested file-item's real target
		// folder, resolved server-side. Kept in sync so grid-refresh targets the right
		// folder; a nested file must not be committed before its binding is applied.
		setItemTargetFolder(itemId: string, targetFolderId: number): void
		{
			const item = this.items[itemId];
			if (item)
			{
				item.targetFolderId = targetFolderId;
			}
		},
		// Owner-local sub-state of uploading (AC-074): true while an offline transfer
		// waits for the network, cleared on resume or on a terminal verdict.
		setItemWaitingForNetwork(itemId: string, waiting: boolean): void
		{
			const item = this.items[itemId];
			if (item)
			{
				item.waitingForNetwork = waiting;
			}
		},
		// Owner-local sub-state of uploading: true from the moment this tab hands the item
		// to ui.uploader.core until the core actually starts sending it (the core caps the
		// parallel transfers, so rows past the open slots are marked uploading before their turn).
		setItemWaitingForTransfer(itemId: string, waiting: boolean): void
		{
			const item = this.items[itemId];
			if (item && item.waitingForTransfer !== waiting)
			{
				item.waitingForTransfer = waiting;
				this.noteItemStatusChange(itemId);
			}
		},
		// Names of the folders being traversed (AC-013), or [] once the traversal is over
		// and the enqueue takes it from here. Purely client-local and transient: nothing
		// of it reaches items[], a request or a reload.
		setAnalyzingFolders(names: string[]): void
		{
			this.analyzingFolders = [...names];
		},
		// The action of the user - the header button and the collapsed bar - and so remembered for
		// the tab. A toggle the widget ever makes on its own must set the state directly instead:
		// it is not a choice to carry over to the next page.
		setCollapsed(collapsed: boolean): void
		{
			this.collapsed = collapsed;
			saveCollapsed(collapsed);
		},
		// A new pick of files opens the widget, as a fresh page of v1 did (AC-034). It is the widget's
		// own move and not a choice of the user, so the saved one is left alone: a later page of the
		// tab without a new pick still comes up the way the user left it (AC-005).
		expandForPick(): void
		{
			this.collapsed = false;
		},
		setContext(context: WidgetContext): void
		{
			this.context = { ...context };
		},
		setSurface(surface: WidgetSurface): void
		{
			if (this.surface === 'disk')
			{
				return;
			}

			this.surface = surface;
		},
	},
});

/**
 * Store accessor of the docked upload queue, bound to the widget's own Pinia instance.
 *
 * Non-component code calls it without an argument, and Pinia would resolve that to the
 * page-global ACTIVE instance - which any foreign Vue 3 app re-points when it installs
 * its own Pinia (see model/src/pinia.ts). Passing the widget's instance keeps every such
 * call on our store. Naming an instance also makes Pinia adopt it as the active one
 * (`setActivePinia` inside `useStore`), which would turn the widget into the very thing it
 * defends against - so the active instance is put back the way the caller found it.
 *
 * An explicit argument keeps the plain `useStore(pinia)` semantics, side effect included:
 * the pinia map helpers (they call `useStore(this.$pinia)`) and the unit tests behave
 * exactly as before, and so does the whole accessor while nothing is bound yet.
 */
export const useQueueStore: typeof queueStoreDefinition = Object.assign(
	(pinia?: Pinia | null, hot?: StoreGeneric) => {
		const bound = pinia ? null : getWidgetPinia();
		if (!bound)
		{
			return queueStoreDefinition(pinia, hot);
		}

		const active = getActivePinia();
		try
		{
			return queueStoreDefinition(bound, hot);
		}
		finally
		{
			setActivePinia(active);
		}
	},
	{ $id: queueStoreDefinition.$id },
);
