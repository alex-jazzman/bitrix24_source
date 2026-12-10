/**
 * Cross-tab ownership timing thresholds (P4.T2 / Q-F2).
 *
 * heartbeatInterval - how often the owner tab re-broadcasts its liveness to neighbour
 * tabs (BroadcastChannel, in-memory) so their dead verdict rides a fresh signal.
 *
 * serverKeepaliveInterval - how often the owner refreshes its SERVER heartbeat
 * (OWNER_HEARTBEAT_AT via updateItem) per owned row. It is deliberately far larger than
 * heartbeatInterval: the broadcast heartbeat is what the takeover verdict reads, while
 * the server consumes heartbeat freshness only against ITS OWN, much coarser stale
 * threshold (OwnershipService::OWNER_STALE_THRESHOLD_SECONDS = 120 s, used by
 * releaseOrphaned and QueueRestoreProvider::hasStaleOwner). Beating every owned row on
 * every 3 s tick is 40x more often than the server needs and, on a queue of hundreds to
 * a thousand rows, is a per-tick network storm (rf-2). Paced to 30 s it stays well inside
 * the 120 s window with room for a missed beat and for background-tab timer throttling
 * (~once a minute) - the very lag the server's 120 s threshold was sized for - so a live
 * owner is still never mistaken for a dead one.
 *
 * ownerDeadThreshold - how long a neighbour's broadcast heartbeat may be silent
 * before that neighbour (a tab of THIS browser, known to the channel) is judged
 * dead and its orphaned row reclaimed. It is deliberately kept STRICTLY above the
 * offline escalation threshold (P2.T2, offlineEscalationThreshold = 60 s): a live
 * owner whose network merely stalled must never be mistaken for a dead one, and the
 * cost of a false death verdict here is a killed transfer, not a stray request
 * (the server does not re-check liveness - ALG-F3, A7). The value has to outlive one
 * missed heartbeat of a background tab whose timers the browser throttled to about one
 * tick a minute, so 90 s is a minute of silence plus 30 s of margin - and still
 * strictly below the server's 120 s, which leaves the in-browser unjamming ahead of
 * the server's release on restore. Confirmed on a real stand at the QA gate (Q-F2).
 */
export const OwnershipThresholds = Object.freeze({
	// Owner liveness broadcast cadence, in milliseconds (3 s, Q-F2).
	heartbeatInterval: 3000,
	// Per-row server keepalive cadence, in milliseconds (30 s): << the server's 120 s
	// stale threshold, so a live owner is never reclaimed, yet it is not a per-tick storm.
	serverKeepaliveInterval: 30000,
	// Silence past which a known-to-the-channel neighbour is judged dead, in milliseconds
	// (90 s, Q-F2 revision 26-08-10): strictly > offlineEscalationThreshold (60 s) and
	// strictly < the server's OWNER_STALE_THRESHOLD_SECONDS (120 s).
	ownerDeadThreshold: 90000,
	// The SERVER's own stale threshold, mirrored here in seconds because that is the unit
	// the contract reports an owner's age in (ItemDto.ownerHeartbeatAgeSeconds). It is read
	// where a row's owner is judged off the restored contract rather than off the broadcast
	// channel - the only place a client verdict may not use ownerDeadThreshold, whose whole
	// premise (a neighbour heard on the channel, timed on a monotonic clock) is absent after
	// a reload. Kept equal to the server's OWNER_STALE_THRESHOLD_SECONDS: a stricter client
	// would touch rows the server still calls owned.
	serverOwnerStaleSeconds: 120,
	// CONTRACT-API-06: rows per batched ownership request (the keepalive tick and the
	// transfer-acquire volley), well under the server's 500-row request ceiling.
	serverBatchSize: 200,
});
