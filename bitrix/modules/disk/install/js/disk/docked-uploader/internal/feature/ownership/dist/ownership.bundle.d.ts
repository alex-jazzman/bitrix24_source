/* eslint-disable */
/**
 * Cross-tab ownership coordination messages (P4.T2). They share the channel with the
 * BizProc parameter sets of the session (P8.T3), so every consumer of it ignores what is
 * not its own - here, anything that is neither a heartbeat nor a release.
 */
type OwnershipMessage = {
	type: 'heartbeat';
	tabId: string;
	at: number;
} | {
	type: 'release';
	tabId: string;
	items: string[];
};

/**
 * Admission rows prepared for someone else's envelope {@see OwnershipManager.prepareTransferMarks}:
 * the caller puts `rows` at the head of its own batched request and hands the matching slice
 * of the answer back to `apply`, which judges the outcomes exactly as an acquire of its own
 * would have. The bookkeeping stays with the ownership feature; only the envelope is borrowed.
 */
type TransferMarks = {
	rows: BX.Disk.DockedUploaderInternal.Infrastructure.Service.UpdateItemParams[];
	apply: (results: Array<BX.Disk.DockedUploaderInternal.Infrastructure.Service.UpdateItemsRowResult | undefined>) => Array<BX.Disk.DockedUploaderInternal.ItemView | null>;
};

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const Ownership: OwnershipManager;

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
	class OwnershipManager {
		start(broadcast?: BX.Disk.DockedUploaderInternal.Lib.Broadcast<OwnershipMessage>): void;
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
		acquire(item: BX.Disk.DockedUploaderInternal.ItemView, staleTabId?: string | null): Promise<BX.Disk.DockedUploaderInternal.ItemView | null>;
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
		acquireForTransfer(item: BX.Disk.DockedUploaderInternal.ItemView): Promise<BX.Disk.DockedUploaderInternal.ItemView | null>;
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
		acquireForTransferBatch(items: BX.Disk.DockedUploaderInternal.ItemView[], markedCount?: number): Promise<Array<BX.Disk.DockedUploaderInternal.ItemView | null>>;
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
		prepareTransferMarks(items: BX.Disk.DockedUploaderInternal.ItemView[]): TransferMarks;
		/**
		 * Releases an owned item on the server (ALG-F3 releaseOwnership): the server clears
		 * the owner and reclassifies the row (uploaded_to_temp if the bytes are in temp, else
		 * interrupted_needs_file). ownerClientId travels with the named action so the server
		 * only touches a row this tab is the expected owner of.
		 */
		release(item: BX.Disk.DockedUploaderInternal.ItemView): Promise<void>;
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
		handBack(items: BX.Disk.DockedUploaderInternal.ItemView[]): Promise<void>;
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
		noteTempToken(itemId: string, tempToken: string): void;
		untrack(itemId: string): void;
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
		evaluatePeers(): Promise<void>;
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
		releaseOwnedOnUnload(): void;
	}
}
