import { Type } from 'main.core';

import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { OwnershipThresholds } from 'disk.docked-uploader.internal.const.ownership';
import { getTabId } from 'disk.docked-uploader.internal.lib.tab-id';
import { chunkList } from 'disk.docked-uploader.internal.lib.chunk';
import { type Broadcast, getSharedBroadcast } from 'disk.docked-uploader.internal.lib.broadcast';
import { useQueueStore, type ItemView } from 'disk.docked-uploader.internal.model';
import {
	QueueService,
	type UpdateItemParams,
	type UpdateItemsRowResult,
} from 'disk.docked-uploader.internal.infrastructure.service.queue-service';

/**
 * The display a row must land in for the status its acquire asked for to count as applied.
 * A row that ends anywhere else moved out from under this tab (cancelled elsewhere, already
 * terminal, held by a stopped queue) and must not be transferred.
 */
const APPLIED_DISPLAY: Record<string, string> = {
	uploading: DisplayStatus.Uploading,
	pending: DisplayStatus.Queued,
};

/**
 * Cross-tab ownership coordination messages (P4.T2). They share the channel with the
 * BizProc parameter sets of the session (P8.T3), so every consumer of it ignores what is
 * not its own - here, anything that is neither a heartbeat nor a release.
 */
export type OwnershipMessage =
	| { type: 'heartbeat'; tabId: string; at: number }
	| { type: 'release'; tabId: string; items: string[] };

/**
 * Admission rows prepared for someone else's envelope {@see OwnershipManager.prepareTransferMarks}:
 * the caller puts `rows` at the head of its own batched request and hands the matching slice
 * of the answer back to `apply`, which judges the outcomes exactly as an acquire of its own
 * would have. The bookkeeping stays with the ownership feature; only the envelope is borrowed.
 */
export type TransferMarks = {
	rows: UpdateItemParams[];
	apply: (results: Array<UpdateItemsRowResult | undefined>) => Array<ItemView | null>;
};

/**
 * Cross-tab byte ownership (P4.T2, ALG-F3). The transport of an item runs in exactly
 * one tab; the server is the CAS arbiter (updateItem), and BroadcastChannel coordinates
 * intent between the tabs of one browser. This feature owns the whole ownership
 * discipline the transport used to inline: CAS acquire before a transfer (carrying the
 * in-flight mark of the transfer route), a periodic server keepalive + liveness
 * broadcast, a graceful server+broadcast release on pagehide, and the takeover of a dead
 * neighbour's orphaned row.
 *
 * The death verdict is the client's and the server never re-checks it (A7), so it is
 * drawn narrowly (ALG-F3): only a neighbour KNOWN TO THE CHANNEL (a tab of this browser
 * that has broadcast a heartbeat) whose heartbeat then falls silent past
 * ownerDeadThreshold is nominated as stale. An owner the channel never heard from - a
 * different device, or a tab that died before the channel existed - is never nominated
 * (A8): its row stays read-only with the contract's single `cancel`. Liveness is judged
 * on a monotonic clock (performance.now), never by subtracting a server timestamp from
 * Date.now(), so a client clock change cannot bury a live owner.
 */
export class OwnershipManager
{
	#started: boolean = false;
	#broadcast: Broadcast<OwnershipMessage> | null = null;
	// Items this tab owns and is transferring - the keepalive set.
	#ownedItemIds: Set<string> = new Set();
	// Monotonic time of the last SERVER keepalive (updateItem) sent per owned item. The
	// broadcast heartbeat rides every tick, but the server only needs OWNER_HEARTBEAT_AT
	// under its stale threshold, so the network keepalive is paced to serverKeepaliveInterval
	// off this clock (seeded at acquire, which already wrote the row's heartbeat).
	#lastServerBeatAt: Map<string, number> = new Map();
	// Monotonic time of the last broadcast heartbeat heard from each neighbour tab. A tab
	// present here is, by construction, a tab of THIS browser (only same-origin same-browser
	// tabs share the channel) - the precondition for ever nominating it stale.
	#peerLastSeen: Map<string, number> = new Map();
	// Temp tokens this tab holds for rows the SERVER has not answered a commit for yet
	// {@see noteTempToken}. Filled by the transport, spent by the release waves, and dropped
	// by the same untrack() that ends a row's keepalive - the token of a row this tab no
	// longer carries is nothing this tab may tell the server about.
	#tempTokenByItemId: Map<string, string> = new Map();
	#heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	#unloadDone: boolean = false;

	start(broadcast?: Broadcast<OwnershipMessage>): void
	{
		if (this.#started)
		{
			return;
		}

		this.#started = true;
		this.#broadcast = broadcast ?? getSharedBroadcast<OwnershipMessage>();
		this.#broadcast.subscribe(this.#onBroadcastMessage);

		this.#heartbeatTimer = setInterval(() => {
			void this.#tick();
		}, OwnershipThresholds.heartbeatInterval);

		// pagehide alone, never beforeunload: the latter is dispatched BEFORE the browser asks
		// the user whether to leave (P20 guard), so answering "stay" would leave this live tab
		// with its rows already released and reclassified server-side.
		window.addEventListener('pagehide', this.#onUnload);
		// pagehide fires for a page frozen into bfcache too, and the release it makes there is
		// kept on purpose: the browser may discard a frozen page without ever dispatching
		// another event. Putting the tab back in order is pageshow's job {@see #onRestore}.
		window.addEventListener('pageshow', this.#onRestore);
	}

	/**
	 * CAS-acquires ownership of an item for this tab (ALG-F3 acquireOwnership). With a
	 * staleTabId it is a takeover naming a dead owner - the server does NOT verify that
	 * owner's liveness, so a stale id must only ever be a neighbour proven silent. On a
	 * win the item is tracked for keepalive; on a loss the row stays read-only.
	 *
	 * Bare ownership, without the in-flight mark {@see acquireForTransfer} adds: the
	 * takeover route reaches rows that are already `uploaded_to_temp`, and
	 * uploaded_to_temp -> uploading is refused by the server transport matrix - the
	 * refusal would cost the takeover the row it came to free.
	 *
	 * The row is built HERE, not by {@see #acquireRow}, so the staleTabId given is nominated as
	 * it stands and the caller answers for it alone. No caller passes one today, and the module
	 * leaves nothing for one to do: its only nomination is the one the broadcast channel proves
	 * {@see #takeoverRow} - a neighbour of this browser heard, and then heard to stop (A8) -
	 * never an owner judged over the network.
	 */
	async acquire(item: ItemView, staleTabId: string | null = null): Promise<ItemView | null>
	{
		const params: UpdateItemParams = { itemId: item.itemId, ownerClientId: getTabId() };
		if (Type.isStringFilled(staleTabId))
		{
			params.knownStaleClientId = staleTabId;
		}

		return this.#capture(params);
	}

	/**
	 * Ownership AND the in-flight mark of one item in a single request - the entry point of
	 * the transport, taken before the first byte moves.
	 *
	 * The two used to be two round-trips per file (a folder of 500 files spent 1000
	 * requests before the core reached the third one). API-01 accepts both fields at once
	 * and applies them in exactly this order: the heartbeat-or-acquire CAS first, then the
	 * guarded status transition, so a lost CAS still leaves the row's status untouched.
	 * pending -> uploading is a legal transport transition and never commits (a commit is
	 * `uploaded_to_temp` with a non-empty tempToken).
	 *
	 * The mark is what makes the transfer visible as active: the server reads it to tell a
	 * queue that is working from one waiting on the user, and every other tab sees the row
	 * as owned. Closing the widget is not gated by it - a live transfer only makes the
	 * confirmation due (AC-080).
	 *
	 * Answers the item only when BOTH landed. A lost CAS means another tab owns the row; a
	 * refused transition means the row moved out from under this tab (cancelled elsewhere,
	 * already terminal) - the server captured the ownership on the way there, so the
	 * keepalive is handed back and the row is left to the server heartbeat TTL. Either way
	 * the caller must not transfer.
	 */
	async acquireForTransfer(item: ItemView): Promise<ItemView | null>
	{
		const [owned] = await this.acquireForTransferBatch([item]);

		return owned ?? null;
	}

	/**
	 * The volley form of {@see acquireForTransfer} (CONTRACT-API-06): ownership for a whole
	 * batch of items, one request per chunk, with the in-flight mark on the first
	 * `markedCount` of them.
	 *
	 * The split is the transport's admission window: the whole volley must be TAKEN before
	 * the first byte (a row left ownerless is another tab's to claim, and the File lives
	 * here), but only the rows this tab is about to transfer may say so. The rest ride back
	 * `pending` with an owner - a shape the server knows and keeps alive on the heartbeat,
	 * exactly like a row whose transfer was interrupted.
	 *
	 * Answers the per-item outcome in input order. Every row is judged the way the single form
	 * judges it: the item when both the CAS and the status it asked for landed, null otherwise
	 * (with the keepalive handed back). An unmarked row that asked for no status at all - the
	 * ordinary queue tail, already `pending` - is judged on the CAS alone.
	 */
	async acquireForTransferBatch(items: ItemView[], markedCount: number = items.length): Promise<Array<ItemView | null>>
	{
		const rows = items.map((item, index) => this.#transferRow(item, index < markedCount));
		const outcomes: Array<ItemView | null> = [];
		for (const chunk of chunkList(rows, OwnershipThresholds.serverBatchSize))
		{
			// eslint-disable-next-line no-await-in-loop
			const captured = await this.#captureBatch(chunk);
			captured.forEach((owned) => outcomes.push(owned));
		}

		return outcomes;
	}

	/**
	 * The deferred-mark channel of the transport: the admission of a backlog row is the same
	 * acquire the volley makes, but it must not buy a request of its own - it rides the very
	 * updateItems the deferred commits ride, ahead of them, so a request that ends the last
	 * transfers of a series always admits the next ones first (AC-075/076).
	 *
	 * The caller owns the envelope and nothing else: it puts `rows` at the head of its chunk
	 * and hands the matching slice of the answer to `apply`. Ownership keeps the discipline -
	 * the row shape, the CAS verdict, the keepalive bookkeeping - and the change tail of the
	 * envelope stays the caller's to apply once, as it already does for its own rows.
	 */
	prepareTransferMarks(items: ItemView[]): TransferMarks
	{
		const rows = items.map((item) => this.#transferRow(item, true));

		return {
			rows,
			apply: (results: Array<UpdateItemsRowResult | undefined>): Array<ItemView | null> => {
				return rows.map((params, index) => this.#judgeRow(params, results[index]));
			},
		};
	}

	/**
	 * One row of a transfer acquire: ownership always, plus the status the row must end the
	 * request in - the in-flight mark for a row the caller is admitting right now, and the
	 * QUEUE for one that waits its turn in the caller's backlog.
	 *
	 * The queue status is there because the caller holds this element's File and is about to
	 * transfer it, which is exactly what a row RESELECTED after a reload does not look like on
	 * the server: `pending` for an unadmitted `interrupted_needs_file` row. Its bytes are back,
	 * so it is queued again and nothing about it blocks any more - its folder stops reading
	 * "file is missing" (the folder status is the server's roll-up over the blocking child) and
	 * the transport's backlog, which admits queued rows, can carry it. Left interrupted it would
	 * be dropped from that backlog and never transferred at all.
	 *
	 * The ownership half asks for no more than ownership {@see #acquireRow}: holding the File
	 * says nothing about the tab named as the owner, so no row of a volley nominates one.
	 */
	#transferRow(item: ItemView, marked: boolean): UpdateItemParams
	{
		const row = this.#acquireRow(item);
		if (marked)
		{
			row.status = 'uploading';
		}
		else if (item.displayStatus === DisplayStatus.InterruptedNeedsFile)
		{
			row.status = 'pending';
		}

		return row;
	}

	/**
	 * The ownership half of every acquire row built here: this tab as the owner, and nothing
	 * else. No row built on this route names anyone stale.
	 *
	 * It used to nominate the row's current owner whenever this tab held the row's File. That
	 * File proves this tab can transfer the row - never that the tab named as its owner is gone.
	 * An owner on ANOTHER DEVICE holds no File of ours either, so the filter let through exactly
	 * the owner A8 forbids naming, and the server takes the verdict on faith (A7): a neighbour
	 * that was really transferring lost the row mid-flight.
	 *
	 * Bare ownership loses nothing this route is owed. A row this tab already owns is captured
	 * by the server's heartbeat branch - the tab id survives a reload (P21), so the rows a dying
	 * page life left owned are still this tab's own - and a released one by the
	 * `OWNER_CLIENT_ID IS NULL` branch. A row anyone ELSE holds loses the CAS and is left alone,
	 * which is the outcome it deserves: a live owner carries it itself, a dead neighbour of this
	 * browser is freed by the takeover the channel proves {@see #takeoverRow}, and an owner
	 * beyond the channel by the server's own 120 s heartbeat verdict on restore
	 * (OwnershipService::releaseOrphaned). Nothing here decides the liveness of an owner over the
	 * network: that verdict belongs to the server alone, on its own clock and its own column
	 * (A8/A12).
	 */
	#acquireRow(item: ItemView): UpdateItemParams
	{
		return { itemId: item.itemId, ownerClientId: getTabId() };
	}

	// The CAS request of the single-row acquire (the volleys and the reclaim waves batch it
	// instead). The answer is applied whole - the item AND the change tail the transition
	// moved (marking the first row of a queue in flight recomputes its queue-level actions) -
	// and only a row this tab actually won enters the keepalive set.
	async #capture(params: UpdateItemParams): Promise<ItemView | null>
	{
		const [error, result] = await QueueService.updateItem(params);
		if (error !== null || result === null)
		{
			return null;
		}

		const store = useQueueStore();
		store.applyItem(result.item);
		store.applyQueueChange(result.change);
		if (result.item.ownerClientId !== getTabId())
		{
			return null; // lost the CAS: owned by another tab -> read-only, do not transfer
		}

		this.#ownedItemIds.add(params.itemId);
		// The acquire CAS wrote OWNER_HEARTBEAT_AT; the next server keepalive is a full
		// interval away, not on the next 3 s tick.
		this.#lastServerBeatAt.set(params.itemId, performance.now());

		return result.item;
	}

	// The batched CAS request of the transfer volley: one updateItems per chunk, the
	// answer applied whole - every row AND the single change tail of the envelope.
	async #captureBatch(paramsRows: UpdateItemParams[]): Promise<Array<ItemView | null>>
	{
		const [error, result] = await QueueService.updateItems(paramsRows);
		if (error !== null || result === null)
		{
			return paramsRows.map(() => null);
		}

		const outcomes = paramsRows.map((params, index) => this.#judgeRow(params, result.results[index]));
		useQueueStore().applyQueueChange(result.change);

		return outcomes;
	}

	// The verdict on one row of a batched acquire, applied to the store. A row-level error
	// means the row is gone (not found, terminal) and is answered as a plain loss. The CAS
	// decides ownership; a row that ALSO asked for a status must have landed in it, or it
	// moved out from under this tab and the keepalive is handed back at once.
	#judgeRow(params: UpdateItemParams, row: UpdateItemsRowResult | undefined): ItemView | null
	{
		if (row === undefined || row.error !== null || row.item === null)
		{
			return null;
		}

		useQueueStore().applyItem(row.item);
		if (row.item.ownerClientId !== getTabId())
		{
			return null; // lost the CAS: owned by another tab -> read-only, do not transfer
		}

		this.#ownedItemIds.add(params.itemId);
		this.#lastServerBeatAt.set(params.itemId, performance.now());
		const applied = params.status === undefined ? null : (APPLIED_DISPLAY[params.status] ?? null);
		if (applied !== null && row.item.displayStatus !== applied)
		{
			this.untrack(params.itemId);

			return null;
		}

		return row.item;
	}

	/**
	 * One row of a release: the element, this tab as the expected owner, and - when this tab
	 * holds a temp token the server has not answered for - that token {@see noteTempToken}.
	 *
	 * The token rides only the rows that really have one, which is a handful at any moment (the
	 * commits of one join window). The unload wave is measured against the pending-beacon quota
	 * of the whole document, so a field on every row of a wave of thousands would spend that
	 * quota on nothing.
	 */
	#releaseRow(itemId: string, myTabId: string): UpdateItemParams
	{
		const row: UpdateItemParams = { itemId, ownerClientId: myTabId, ownerAction: 'release' };
		const tempToken = this.#tempTokenByItemId.get(itemId);
		if (Type.isStringFilled(tempToken))
		{
			row.tempToken = tempToken;
		}

		return row;
	}

	/**
	 * Releases an owned item on the server (ALG-F3 releaseOwnership): the server clears
	 * the owner and reclassifies the row (uploaded_to_temp if the bytes are in temp, else
	 * interrupted_needs_file). ownerClientId travels with the named action so the server
	 * only touches a row this tab is the expected owner of.
	 */
	async release(item: ItemView): Promise<void>
	{
		const params = this.#releaseRow(item.itemId, getTabId());
		this.untrack(item.itemId);
		const [error, result] = await QueueService.updateItem(params);
		if (error === null && result !== null)
		{
			const store = useQueueStore();
			store.applyItem(result.item);
			// A release reclassifies the row, so the folder that owns it moves too.
			store.applyQueueChange(result.change);
		}
	}

	/**
	 * Hands rows back to the queue: the acquire-then-release pair {@see evaluatePeers} performs
	 * for a dead neighbour, driven here by the reselect rather than by a liveness verdict.
	 *
	 * It exists for the row a reload strands mid-transfer - one whose release never left the
	 * dying page, so the server still calls it a transfer and no route leaves that state in time.
	 * The page life that held it is gone, but the TAB running this is the same one and its id
	 * survived the reload (P21): the CAS reads such a row as this tab's own, and the release
	 * behind it puts it back in the queue for the File the user has just handed over.
	 *
	 * Nobody is named stale here {@see #acquireRow} - holding the File says nothing about a tab
	 * that is not this one. A row another tab still holds simply loses the CAS and is left alone:
	 * a live owner carries it itself, and one that is really gone is freed by the routes that can
	 * prove it - the takeover the channel proves (A8), or the server's own 120 s heartbeat
	 * verdict on restore.
	 *
	 * The server reclassifies each released row exactly as it does on a graceful hand-back:
	 * interrupted_needs_file, or uploaded_to_temp when the bytes survived.
	 *
	 * The pair travels as TWO BATCHED WAVES (CONTRACT-API-06), not as a pair of requests per
	 * row: the acquires of the whole set first, then the releases of what it won. A reselect
	 * hands back everything one reload stranded at once - a folder of hundreds of leaves - and
	 * the per-row form raced 2N requests at the server, all in parallel, right before the
	 * volley that starts the upload. The rows carry no status of their own, exactly as the
	 * single {@see acquire} the waves replace.
	 */
	async handBack(items: ItemView[]): Promise<void>
	{
		const owned = await this.#captureWave(items.map((item) => this.#acquireRow(item)));
		await this.#releaseBatch(owned);
	}

	// The acquire wave both reclaim routes open - the hand-back and the automatic takeover:
	// one updateItems per chunk, every row judged as a single acquire would judge it. Answers
	// the rows this tab actually won, which are the only ones there is anything to release for.
	async #captureWave(rows: UpdateItemParams[]): Promise<ItemView[]>
	{
		const owned: ItemView[] = [];
		for (const chunk of chunkList(rows, OwnershipThresholds.serverBatchSize))
		{
			// eslint-disable-next-line no-await-in-loop
			const captured = await this.#captureBatch(chunk);
			captured.forEach((item) => {
				if (item !== null)
				{
					owned.push(item);
				}
			});
		}

		return owned;
	}

	// The release wave of a reclaim: one updateItems per chunk, the answer applied per row
	// with the single change tail of the envelope - a release reclassifies its row, so the
	// folder that owns it moves too. Unlike the unload release this one is awaited: the
	// hand-back's caller re-reads the rows afterwards and transfers what it finds.
	async #releaseBatch(items: ItemView[]): Promise<void>
	{
		const myTabId = getTabId();
		// Built BEFORE the bookkeeping goes: the token a row carries lives in that bookkeeping,
		// and it is the one thing this release has that the server does not.
		const rows = items.map((item) => this.#releaseRow(item.itemId, myTabId));
		items.forEach((item) => this.untrack(item.itemId));
		for (const chunk of chunkList(rows, OwnershipThresholds.serverBatchSize))
		{
			// eslint-disable-next-line no-await-in-loop
			const [error, result] = await QueueService.updateItems(chunk);
			if (error !== null || result === null)
			{
				continue;
			}

			const store = useQueueStore();
			result.results.forEach((row) => {
				if (row.error === null && row.item !== null)
				{
					store.applyItem(row.item);
				}
			});
			store.applyQueueChange(result.change);
		}
	}

	/**
	 * The transport says the bytes of this element reached temp and names the token that
	 * proves it, well before the commit carrying that token has been answered (the join window
	 * alone is seconds wide, and an undelivered commit waits for the next wave).
	 *
	 * In that gap the token exists in this tab and NOWHERE else, which is exactly the gap a
	 * closing tab used to lose: the release asked the server to reclassify a row the server
	 * still saw as tokenless, so a file whose bytes were entirely in temp came back as
	 * `interrupted_needs_file` and the user was asked to choose it again. Carried on the
	 * release {@see #releaseRow}, the same row lands in `uploaded_to_temp`.
	 *
	 * Held here rather than on the row: `ItemView.tempToken` is the SERVER's field, and the
	 * paths that route a requeued element read it to decide whether a commit can still finish
	 * that element without sending a byte. A token this tab has merely computed does not
	 * belong in that answer.
	 */
	noteTempToken(itemId: string, tempToken: string): void
	{
		if (Type.isStringFilled(tempToken))
		{
			this.#tempTokenByItemId.set(itemId, tempToken);
		}
	}

	// The transport reports an item terminalized (committed / failed): stop its keepalive.
	untrack(itemId: string): void
	{
		this.#ownedItemIds.delete(itemId);
		this.#lastServerBeatAt.delete(itemId);
		// The answer that ended this row carried its token to the server, or ended it in a way
		// no token can help. Either way this tab has nothing left to tell about it.
		this.#tempTokenByItemId.delete(itemId);
	}

	/**
	 * Evaluates neighbour liveness and reclaims orphaned rows (ALG-F3 onPeerHeartbeatMissing
	 * / onUnknownOwner). For every row a NEIGHBOUR's transport is holding - one it was
	 * transferring, or one its admission backlog took and left `pending` - a KNOWN neighbour
	 * gone silent past the threshold is taken over (naming it stale) and immediately
	 * released into an actionable state; an owner the channel never heard is left untouched
	 * (A8) - no nomination, no knownStaleClientId, ever.
	 *
	 * The verdict is drawn per row, the requests are not: the whole nominated set rides the two
	 * batched waves of a reclaim (CONTRACT-API-06). A dead neighbour orphans its ENTIRE backlog
	 * at once - a folder upload owns every row of the folder - and the pair of requests per row
	 * ran one after another, so a tick could sit on hundreds of round-trips while the widget
	 * waited on it. Nothing about who is nominated, or when, changes here.
	 */
	async evaluatePeers(): Promise<void>
	{
		const myTabId = getTabId();
		const now = performance.now();
		const candidates = useQueueStore().itemList.filter((item: ItemView) => {
			const owner = item.ownerClientId;
			if (owner === null || owner === myTabId || !this.#isHeldByTransport(item))
			{
				return false;
			}

			const lastSeen = this.#peerLastSeen.get(owner);
			// A8: an owner unknown to the channel is never nominated, whatever its server
			// heartbeat age; a known owner is nominated only once its broadcast fell silent.
			return lastSeen !== undefined && (now - lastSeen) > OwnershipThresholds.ownerDeadThreshold;
		});

		// A row missing from the answer of the first wave was captured by a third tab between
		// our read and the CAS - not our business, and nothing to release.
		const owned = await this.#captureWave(candidates.map((item) => this.#takeoverRow(item, myTabId)));
		await this.#releaseBatch(owned); // -> interrupted_needs_file (reselect, P3.T3) | uploaded_to_temp
	}

	/**
	 * One row of the automatic takeover: ownership naming the dead neighbour stale.
	 *
	 * This is the only builder that nominates at all - {@see #acquireRow}, which every other
	 * acquire goes through, names nobody - and what entitles it is the liveness verdict the
	 * caller has just drawn: a neighbour KNOWN to the broadcast channel whose heartbeat fell
	 * silent past ownerDeadThreshold. The File of such a row lives in the tab that died and
	 * cannot cross to this one, so nothing this tab HOLDS could stand in for that verdict; what
	 * makes the nomination safe is that the owner has been heard from, and heard to stop.
	 *
	 * No status rides it (as in {@see acquire}): the reclaimed row may already be
	 * `uploaded_to_temp`, and uploaded_to_temp -> uploading is refused by the server transport
	 * matrix - the refusal would cost the takeover the row it came to free.
	 *
	 * A candidate always has an owner - an ownerless row is filtered out before the verdict is
	 * even drawn - so the guard below only keeps the nomination honest for a caller that is not
	 * the pass above.
	 */
	#takeoverRow(item: ItemView, myTabId: string): UpdateItemParams
	{
		const row: UpdateItemParams = { itemId: item.itemId, ownerClientId: myTabId };
		if (item.ownerClientId !== null)
		{
			row.knownStaleClientId = item.ownerClientId;
		}

		return row;
	}

	/**
	 * The rows a closing neighbour names in its farewell - the receiving half of
	 * {@see releaseOwnedOnUnload}, and the only route that frees them in time.
	 *
	 * The server release of a closing tab is fire-and-forget against a page that is already
	 * going: the browser dispatches what it manages and drops the rest. A row of a dropped
	 * chunk keeps the dead tab as its owner AND its transport status, and this handler used
	 * to do nothing but forget the tab - which ALSO cost the silence pass the only nomination
	 * it could ever make for those rows (A8), leaving them to the 120 s server TTL and a
	 * reload. A lost chunk was strictly worse for a live neighbour than a tab dying silently.
	 *
	 * The proof here is the strongest the channel carries - the owner announced its own death
	 * and named the rows - so the reclaim is the ordinary pair {@see evaluatePeers} makes: the
	 * acquire wave naming that tab stale, then the release of what it won. A row whose release
	 * DID land is left alone by construction: the store no longer shows it held by that tab, or
	 * the CAS is lost to whoever took it since.
	 */
	async #reclaimAnnounced(tabId: string, itemIds: string[]): Promise<void>
	{
		const store = useQueueStore();
		const orphaned = itemIds
			.map((itemId) => (Type.isStringFilled(itemId) ? store.getItem(itemId) : undefined))
			.filter((item): item is ItemView => item !== undefined
				&& item.ownerClientId === tabId
				&& this.#isHeldByTransport(item));
		if (orphaned.length === 0)
		{
			return;
		}

		const myTabId = getTabId();
		const owned = await this.#captureWave(orphaned.map((item) => this.#takeoverRow(item, myTabId)));
		await this.#releaseBatch(owned);
	}

	/**
	 * Graceful unload (ALG-F3 onPageHide): broadcast a release to neighbours (fast in-browser
	 * signal) AND release each owned item on the server. The server call is mandatory - the
	 * only closed tab may have no neighbour to hear the broadcast, and without it the row
	 * would hang until its TTL. One-shot per visit: pagehide may fire more than once for the
	 * same page (bfcache), and a page that actually comes back is re-armed {@see #onRestore}.
	 *
	 * The server release rides ONE BATCHED request per chunk (CONTRACT-API-06), not one per
	 * row, and it leaves as a BEACON {@see QueueService.releaseItemsOnUnload}. An ordinary
	 * request started here is a race the page loses: an asynchronous XHR issued in `pagehide`
	 * is dropped with the document, and a row whose release never lands keeps this dead tab as
	 * its owner AND its transport status - which nothing leaves in time. The reselect does not
	 * see it as waiting for bytes, the takeover pass never nominates an owner the channel has
	 * not heard (A8), and the server's own release waits out a 120 s heartbeat that was fresh
	 * when the tab died. A beacon is queued by the browser and sent whatever happens to the page.
	 *
	 * The browser refuses a beacon that no longer fits the pending quota of the page, so a
	 * queue too large for it falls back to the ordinary fire-and-forget request for the rest -
	 * exactly what the whole release used to be, and no worse for those rows.
	 */
	releaseOwnedOnUnload(): void
	{
		if (this.#unloadDone)
		{
			return;
		}

		this.#unloadDone = true;
		const myTabId = getTabId();
		const owned = [...this.#ownedItemIds];
		this.#broadcast?.post({ type: 'release', tabId: myTabId, items: owned });

		for (const chunk of chunkList(owned, OwnershipThresholds.serverBatchSize))
		{
			const rows = chunk.map((itemId) => this.#releaseRow(itemId, myTabId));
			if (QueueService.releaseItemsOnUnload(rows, myTabId))
			{
				continue;
			}

			// The very rows the beacon would have carried, tokens and all.
			void QueueService.updateItems(rows);
		}
	}

	async #tick(): Promise<void>
	{
		const myTabId = getTabId();
		const store = useQueueStore();
		const now = performance.now();
		const dueItemIds: string[] = [];
		this.#ownedItemIds.forEach((itemId) => {
			const item = store.getItem(itemId);
			if (item === undefined || !this.#isHeldByThisTab(item, myTabId))
			{
				this.#ownedItemIds.delete(itemId); // self-heal: a terminalized row drops out
				this.#lastServerBeatAt.delete(itemId);
				return;
			}

			// The broadcast heartbeat below carries cross-tab liveness on every tick; the
			// server only needs OWNER_HEARTBEAT_AT under its 120 s stale threshold, so the
			// per-row network keepalive is paced (rf-2). A row with no recorded beat (?? 0)
			// is due at once.
			const lastBeat = this.#lastServerBeatAt.get(itemId) ?? 0;
			if ((now - lastBeat) < OwnershipThresholds.serverKeepaliveInterval)
			{
				return;
			}

			this.#lastServerBeatAt.set(itemId, now);
			dueItemIds.push(itemId);
		});

		if (dueItemIds.length > 0)
		{
			// Keepalive refreshes OWNER_HEARTBEAT_AT (backend); it never triggers a commit.
			// The whole due set rides one batched request per chunk (CONTRACT-API-06): a
			// folder upload owns every row at once, so per-row delivery used to fan out
			// dozens of requests on the very same tick. The cadence above is untouched.
			void this.#sendKeepalive(dueItemIds, myTabId);
		}

		this.#broadcast?.post({ type: 'heartbeat', tabId: myTabId, at: Date.now() });
		await this.evaluatePeers();
	}

	/**
	 * Rows this tab must keep beating for. Since the transport paces its volley, an owned row
	 * is not always `uploading`: its admission backlog is owned and left `pending` (drawn
	 * `queued`), and the server frees an owned pending row whose heartbeat went stale
	 * (QueueRestoreProvider::isOrphanReleasable) - so dropping it out of the keepalive would
	 * lose it to the 120 s TTL while this very tab is alive and holding its File. Only a
	 * terminalized row, or one that left for another tab, drops out.
	 */
	#isHeldByThisTab(item: ItemView, myTabId: string): boolean
	{
		if (item.ownerClientId !== myTabId)
		{
			return false;
		}

		return this.#isHeldByTransport(item);
	}

	// The two states a row of a live transport sits in: moving its bytes, or waiting its turn
	// in the owner's admission backlog. Everything else is terminal.
	#isHeldByTransport(item: ItemView): boolean
	{
		return item.displayStatus === DisplayStatus.Uploading || item.displayStatus === DisplayStatus.Queued;
	}

	// Best-effort, like the fire-and-forget delivery it replaces: the beat is already
	// stamped, so a failed request simply leaves the rows to a later interval. The answer
	// is applied per row with the one change tail; a row-level error or a foreign owner
	// means the row left this tab (cancelled, reclaimed) - its keepalive stops here
	// rather than on the next tick's self-heal.
	async #sendKeepalive(itemIds: string[], myTabId: string): Promise<void>
	{
		for (const chunk of chunkList(itemIds, OwnershipThresholds.serverBatchSize))
		{
			// eslint-disable-next-line no-await-in-loop
			const [error, result] = await QueueService.updateItems(
				chunk.map((itemId) => ({ itemId, ownerClientId: myTabId })),
			);
			if (error !== null || result === null)
			{
				continue;
			}

			const store = useQueueStore();
			result.results.forEach((row) => {
				if (row.error !== null || row.item === null)
				{
					this.untrack(row.itemId);

					return;
				}

				store.applyItem(row.item);
				if (row.item.ownerClientId !== myTabId)
				{
					this.untrack(row.itemId);
				}
			});
			store.applyQueueChange(result.change);
		}
	}

	#onBroadcastMessage = (message: OwnershipMessage): void => {
		if (!Type.isPlainObject(message) || !Type.isStringFilled(message.tabId))
		{
			return;
		}

		if (message.tabId === getTabId())
		{
			return; // never judge ourselves
		}

		if (message.type === 'heartbeat')
		{
			this.#peerLastSeen.set(message.tabId, performance.now());

			return;
		}

		if (message.type === 'release')
		{
			// Forgetting the tab keeps the silence pass off it: a page frozen into bfcache says
			// goodbye too, and the one coming back re-acquires its rows before its first heartbeat
			// is heard again - nominating it then would take a LIVE transfer away (A7).
			this.#peerLastSeen.delete(message.tabId);
			if (Type.isArray<string>(message.items))
			{
				void this.#reclaimAnnounced(message.tabId, message.items);
			}
		}
	};

	#onUnload = (): void => {
		this.releaseOwnedOnUnload();
	};

	/**
	 * The tab comes back from bfcache (ALG-F3 onPageShow). It resumes as a page that has ALREADY
	 * handed everything back on pagehide, while three of its structures still describe the tab it
	 * was before the freeze - and each of them does harm of its own:
	 *
	 * - `#unloadDone`, kept armed, would swallow the release of the real unload later on;
	 * - `#ownedItemIds`, never emptied by the unload release, would have the first tick beat -
	 *   that is, re-acquire, the keepalive being a CAS - rows the server has since reclassified;
	 * - `#peerLastSeen` sits on a monotonic clock that ran through the whole freeze, so every
	 *   neighbour reads as silent for as long as the page slept and the first evaluatePeers would
	 *   nominate a LIVE one dead, taking its transfer away (the server never re-checks it, A7).
	 *
	 * The store is left alone: restore / pull own the row state, and this tab simply stops
	 * claiming any of it. Rows it really still holds come back through the ordinary acquire.
	 */
	#onRestore = (event: PageTransitionEvent): void => {
		if (!event.persisted)
		{
			return;
		}

		this.#unloadDone = false;
		this.#ownedItemIds.clear();
		this.#lastServerBeatAt.clear();
		this.#peerLastSeen.clear();
		// The tokens went out with the release this page already made; a row it really still
		// holds is named again by the transport when its commit is re-joined.
		this.#tempTokenByItemId.clear();
	};
}

export const Ownership = new OwnershipManager();
