import { Loc, Type } from 'main.core';
import { watch } from 'ui.vue3';

import { DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { ItemType, useQueueStore, type ItemView, type QueueView } from 'disk.docked-uploader.internal.model';

/** A screen-reader announcement: `assertive` routes an error to aria-live="assertive". */
export type Announcement = { text: string; assertive: boolean };

export type AnnouncementListener = (announcement: Announcement) => void;

type StatusPresentation = { key: string; assertive: boolean };

// Item displayStatus -> announcement phrase + urgency. Errors and the interrupted /
// duplicate states that demand action are assertive; progress and terminal-ok are polite.
// Driven entirely by the backend displayStatus (DTO-01) - the same stream the store and
// pull consume, never a parallel a11y channel.
// The failures share one phrase, except the one whose row is worded differently: the row of
// a lost connection names the connection, and the speech says what the row says - the form of
// the closed A11Y-D4 (A11Y-F7).
const ITEM_ANNOUNCEMENTS: Record<string, StatusPresentation> = {
	[DisplayStatus.Uploading]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_UPLOADING', assertive: false },
	[DisplayStatus.Success]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_SUCCESS', assertive: false },
	[DisplayStatus.Cancelled]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_CANCELLED', assertive: false },
	[DisplayStatus.InterruptedNeedsFile]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_INTERRUPTED', assertive: true },
	[DisplayStatus.DuplicateConflict]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_DUPLICATE', assertive: true },
	[DisplayStatus.Error]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorConnection]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR_CONNECTION', assertive: true },
	[DisplayStatus.ErrorQuotaCloud]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorQuotaBox]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorPermission]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorSize]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorEmpty]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorFormat]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorBlocked]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorRestriction]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.ErrorBizprocParams]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
	[DisplayStatus.Blocked]: { key: 'DISK_DOCKED_UPLOADER_A11Y_ITEM_ERROR', assertive: true },
};

// The same transitions worded for a folder-item, which the user hears as one element:
// its files are never spoken separately, so the folder speaks for its whole sub-tree.
// A folder reaches these through its aggregate (a blocking child gives it the error,
// interrupted and duplicate states; a finished one, its terminal verdict).
const FOLDER_ANNOUNCEMENTS: Record<string, StatusPresentation> = {
	[DisplayStatus.Uploading]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_UPLOADING', assertive: false },
	[DisplayStatus.Success]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_SUCCESS', assertive: false },
	[DisplayStatus.Cancelled]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_CANCELLED', assertive: false },
	[DisplayStatus.InterruptedNeedsFile]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_INTERRUPTED', assertive: true },
	[DisplayStatus.DuplicateConflict]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_DUPLICATE', assertive: true },
	[DisplayStatus.Error]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorConnection]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR_CONNECTION', assertive: true },
	[DisplayStatus.ErrorQuotaCloud]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorQuotaBox]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorPermission]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorSize]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorEmpty]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorFormat]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorBlocked]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorRestriction]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.ErrorBizprocParams]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
	[DisplayStatus.Blocked]: { key: 'DISK_DOCKED_UPLOADER_A11Y_FOLDER_ERROR', assertive: true },
};

// What the row means to the user right now. A file this tab marked `uploading` while it
// still waits its turn in the local transport queue reads as "queued" on screen (P1
// queue-row), and is announced the same way - the transfer announcement belongs to the
// real start of the transfer, not to the server mark that precedes the first byte. There
// is no `queued` phrase, so entering the wait stays silent by construction.
function effectiveStatus(item: ItemView): string
{
	return item.displayStatus === DisplayStatus.Uploading && item.waitingForTransfer
		? DisplayStatus.Queued
		: item.displayStatus;
}

// A file inside a dropped folder. The queue shows the folder as one row without
// unfolding it (AC-010), and the live-region says the same: announcing every nested
// file would read the tree out loud - dozens of names for one user action.
function isNested(item: ItemView): boolean
{
	return item.parentItemId !== null;
}

// Queue displayStatus -> announcement phrase + urgency. A pure lookup over the backend
// value, like the item maps above: `active` and `dismissed` have no phrase (one is heard
// through the rows themselves, the other is not shown at all), and a status the client
// does not know stays silent instead of throwing.
const QUEUE_ANNOUNCEMENTS: Record<string, StatusPresentation> = {
	[QueueDisplayStatus.Pending]: { key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_PENDING', assertive: false },
	[QueueDisplayStatus.StoppedByQuota]: { key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_QUOTA', assertive: true },
	[QueueDisplayStatus.RequiresAction]: { key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_REQUIRES_ACTION', assertive: true },
	[QueueDisplayStatus.Completed]: { key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_COMPLETED', assertive: false },
};

// The stop for space on the non-commercial path, which shares `requires_action` with the
// queue that merely holds elements awaiting a decision.
const QUEUE_STORAGE_STOP: StatusPresentation = {
	key: 'DISK_DOCKED_UPLOADER_A11Y_QUEUE_QUOTA_STORAGE',
	assertive: true,
};

// What the queue is heard as. The lookup above answers for every status but one: the pair
// "status + quota classification" is the only thing the contract allows to tell a stop for
// space from a queue awaiting a decision, and it is the very fork the banner renders as
// `quota_storage` - the client recomposes nothing (DTO-01). Without it a user whose disk is
// full hears "waiting for a decision" while the banner in front of them says the space ran
// out, and the same stop on the tariff path is spoken plainly by its own status.
function queuePresentation(queue: QueueView): StatusPresentation | undefined
{
	if (queue.displayStatus === QueueDisplayStatus.RequiresAction && Type.isStringFilled(queue.quotaScenario))
	{
		return QUEUE_STORAGE_STOP;
	}

	return QUEUE_ANNOUNCEMENTS[queue.displayStatus];
}

/**
 * Accessibility announcer (P4.T4). Subscribes to the same queue transition stream that
 * feeds the store and pull - the store's own journal of moved rows, not a channel of its
 * own - and turns each status change into localized text for the live-region (a11y is a
 * contract, not decoration - ADR). It announces item and queue transitions alike, including
 * a non-owner's read-only state; the initial restore is read into the maps first, so a page
 * load does not replay every element.
 */
export class A11yAnnouncerManager
{
	#started: boolean = false;
	#itemStatuses: Map<string, string> = new Map();
	#queueStatuses: Map<string, string> = new Map();
	#listeners: Set<AnnouncementListener> = new Set();

	start(): void
	{
		if (this.#started)
		{
			return;
		}

		this.#started = true;
		const store = useQueueStore();
		// The first read fills the maps out of empty ones, so it announces nothing: what the
		// restore put in the store is the starting point, not a transition. Its journal entries
		// are in that starting point too, hence dropped rather than replayed.
		this.#reconcile(store.itemList, store.queueList);
		store.takeStatusChanges();
		// Watch the store's transition counter, not a projection of the store. Waking on a
		// projection meant re-reading every row of the store on every mutation, so one batch
		// of K rows walked the map K times (a folder drop of 500 files onto 2000 standing
		// rows spent seconds of the main thread on it). The counter is O(1) to wake on and
		// the journal behind it names only the rows that moved, so the work is proportional
		// to the change instead of the queue. It moves on status transitions alone - a
		// byte-progress tick does not touch it. sync keeps the announcement on the mutation's
		// own tick, so ordered transitions are neither deferred to nextTick nor collapsed
		// together; emptying the journal moves no counter, so the read cannot wake itself.
		watch(() => store.statusRevision, () => this.#onChange(), { flush: 'sync' });
	}

	subscribe(listener: AnnouncementListener): void
	{
		this.#listeners.add(listener);
	}

	unsubscribe(listener: AnnouncementListener): void
	{
		this.#listeners.delete(listener);
	}

	// Directly announce a piece of text (focus/keyboard flows that are not a store
	// transition can still speak through the single live-region).
	announce(text: string, assertive: boolean = false): void
	{
		if (text !== '')
		{
			this.#emit({ text, assertive });
		}
	}

	#onChange(): void
	{
		const store = useQueueStore();
		const changes = store.takeStatusChanges();
		if (changes.overflow)
		{
			this.#reconcile(store.itemList, store.queueList);

			return;
		}

		changes.itemIds.forEach((itemId: string) => this.#trackItem(itemId));
		changes.queueIds.forEach((queueId: string) => this.#trackQueue(queueId));
	}

	// One row of the journal: announce what it moved to, then remember it. A row the store no
	// longer holds - or one that moved under a folder and is spoken for by it now - leaves the
	// map instead, so a later row of the same id does not sound like a transition out of a
	// status nobody was in.
	#trackItem(itemId: string): void
	{
		const item = useQueueStore().getItem(itemId);
		if (item === undefined || isNested(item))
		{
			this.#itemStatuses.delete(itemId);

			return;
		}

		const status = effectiveStatus(item);
		const previous = this.#itemStatuses.get(itemId);
		if (previous !== undefined && previous !== status)
		{
			this.#announceItem(item, status);
		}

		this.#itemStatuses.set(itemId, status);
	}

	#trackQueue(queueId: string): void
	{
		const queue = useQueueStore().getQueue(queueId);
		if (queue === undefined)
		{
			this.#queueStatuses.delete(queueId);

			return;
		}

		const previous = this.#queueStatuses.get(queueId);
		if (previous !== undefined && previous !== queue.displayStatus)
		{
			this.#announceQueue(queue);
		}

		this.#queueStatuses.set(queueId, queue.displayStatus);
	}

	// Reads the store whole and announces every row that differs from what the maps hold -
	// the way the announcer read it on every single mutation before the journal existed. Two
	// callers: the start, whose empty maps make it a plain snapshot, and a dropped journal,
	// whose transitions are unknown and can only be recovered by looking at everything.
	#reconcile(items: ItemView[], queues: QueueView[]): void
	{
		const nextItems = new Map<string, string>();
		items.forEach((item: ItemView) => {
			if (isNested(item))
			{
				return;
			}

			const status = effectiveStatus(item);
			const previous = this.#itemStatuses.get(item.itemId);
			if (previous !== undefined && previous !== status)
			{
				this.#announceItem(item, status);
			}

			nextItems.set(item.itemId, status);
		});
		this.#itemStatuses = nextItems;

		const nextQueues = new Map<string, string>();
		queues.forEach((queue: QueueView) => {
			const previous = this.#queueStatuses.get(queue.queueId);
			if (previous !== undefined && previous !== queue.displayStatus)
			{
				this.#announceQueue(queue);
			}

			nextQueues.set(queue.queueId, queue.displayStatus);
		});
		this.#queueStatuses = nextQueues;
	}

	#announceItem(item: ItemView, status: string): void
	{
		const presentation = item.type === ItemType.Folder
			? FOLDER_ANNOUNCEMENTS[status]
			: ITEM_ANNOUNCEMENTS[status];
		if (presentation === undefined)
		{
			return;
		}

		const text = Loc.getMessage(presentation.key, { '#NAME#': item.name }) ?? '';
		this.#emit({ text, assertive: presentation.assertive });
	}

	#announceQueue(queue: QueueView): void
	{
		const presentation = queuePresentation(queue);
		if (presentation === undefined)
		{
			return;
		}

		const text = Loc.getMessage(presentation.key) ?? '';
		this.#emit({ text, assertive: presentation.assertive });
	}

	#emit(announcement: Announcement): void
	{
		if (announcement.text === '')
		{
			return;
		}

		this.#listeners.forEach((listener) => listener(announcement));
	}
}

export const A11yAnnouncer = new A11yAnnouncerManager();
