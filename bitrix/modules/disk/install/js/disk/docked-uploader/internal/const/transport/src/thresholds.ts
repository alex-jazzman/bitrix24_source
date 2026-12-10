/**
 * Transport timing thresholds (P2.T2 / AC-074).
 *
 * offlineEscalationThreshold is the grace period an offline transfer waits before
 * its "waiting for network" sub-state escalates to a terminal transport error. It is
 * sized by what AC-074 is actually about: an everyday network break - switching Wi-Fi
 * to LTE, changing an access point - has to end BEFORE the escalation, or the branch
 * that waits for the network and resumes from the last confirmed chunk is never
 * observed in practice. That is what the earlier 10 s failed to do, and 60 s is the
 * top of the ~45-60 s the ADR calls normative for it.
 *
 * It stays strictly below the ownership dead threshold (P4/Q-F2, 90 s) so that a live
 * owner's network stall is never mistaken for its death by a peer tab. Raising it
 * delays nothing else: a quota refusal is a terminal server answer, not a lost
 * network, and travels the reportTransportError branch at once (ALG-F2).
 */
export const Thresholds = Object.freeze({
	// AC-074: offline grace before escalation, in milliseconds (60 s, Q-F2 revision
	// 26-08-10): < ownerDeadThreshold (90 s) < the server's 120 s.
	offlineEscalationThreshold: 60000,
	// AC-005/AC-038: a queue that finished (completed) in the current widget session
	// lingers this long (10 s) before it is auto-hidden from view - a client-local
	// removal, never a server dismiss (the server already excludes completed queues
	// from restore).
	autoHideCompletedMs: 10000,
	// CONTRACT-API-06: how long deferred commits are joined into one batched updateItems
	// request (4.5 s). The first commit of a cold series flushes at once (a single upload
	// commits instantly); the commits of a folder-pace series (1-2 s apart) then ride one
	// request per window. The grid-refresh quiet delay must stay ABOVE this window, or
	// the gap between commit packets would read as the end of a refresh series.
	commitJoinWindow: 4500,
	// Rows per batched commit request: a full packet flushes without waiting the window
	// out, and a forced flush (online / widget start) slices by the same size.
	commitBatchSize: 25,
	// The admission window of a transfer volley: how many rows are marked `uploading` and
	// handed to ui.uploader.core at once. The rest of the volley is taken (owned) but left
	// `pending` until a slot frees, so a folder of 500 files no longer tells the server that
	// all 500 are in flight.
	//
	// The window counts what the SERVER still calls a transfer, which is more than what the
	// core is moving: a row whose bytes are through holds its `uploading` until its commit
	// lands, and the commits wait out commitJoinWindow. So the window has to cover all three
	// at once - the 2 transfers ui.uploader.core keeps running (its maxParallelUploads
	// default, which the docked uploader does not override), the ~4 rows a 4.5 s join window
	// collects at a folder pace of ~1.2 s per file, and a file of slack so the drain guard is
	// not tripped on every cycle. Measured on the 55-file reference series: at 6 the guard
	// beats the window every time and the series costs 22 requests against the 17 the unpaced
	// stage-2 transport paid; from 7 up the window leads and the series costs 16. Held at 4x
	// parallelism for one file of margin.
	initialAdmission: 8,
	// How wide the random wait before the re-send wave of an `online` event is spread
	// (30 s). The browser raises `online` on every client of a portal at practically the same
	// moment - a segment that blinked, a portal that has just come back - and each client
	// answered it by re-sending its undelivered commits and reports and restarting both byte
	// streams at once. On a few hundred clients that is a peak ABOVE the settled load, aimed
	// at a portal that is only just up. Each client now draws its own wait in [0, this) and
	// the same work spreads over the window instead of landing in one instant.
	//
	// Sized against the escalation grace above it: an offline row is given 60 s before it is
	// reported, so the widest wait still leaves half the grace unspent - and the deadlines of
	// the rows a wave is about to resume are moved past it anyway, because a link that is back
	// is not the dead link AC-074 measures.
	onlineResumeJitter: 30000,
	// The transport's own deadline on the ui.uploader.core load (30 s). A load may answer
	// nothing at all: when the request for the asset LIST of an extension fails, main.core
	// awaits that rejection inside a promise nobody holds, so the extension promise stays
	// pending for the rest of the visit (runtime/loadextension: process-extensions.ts) - and a
	// volley waiting on it would neither transfer nor report. The value is the one the showcase
	// puts on the widget bundle (src/application/docked-uploader): far above an honest refusal,
	// which rejects in ~9.5 s with the internal retry rounds included, so a stand that is merely
	// slow still gets its core.
	coreLoadTimeout: 30000,
	// The first wait before a commit refused by the server's mutation budget
	// (DISK_DOCKED_RATE_LIMIT) is sent again (5 s), doubled on every refusal in a row. The
	// refusal is an answer, so the link is up and the row is not escalated: it only waits for
	// the budget to refill.
	rateLimitRetryDelay: 5000,
	// The ceiling of that doubling (60 s). It matches the server window
	// docked_upload_rate_window_seconds only at its default value (the window is configurable),
	// so the budget is not empty for longer than one default window.
	rateLimitRetryMaxDelay: 60000,
});
