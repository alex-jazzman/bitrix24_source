/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Const {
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
	const OwnershipThresholds: Readonly<{
		heartbeatInterval: 3000;
		serverKeepaliveInterval: 30000;
		ownerDeadThreshold: 90000;
		serverOwnerStaleSeconds: 120;
		serverBatchSize: 200;
	}>;
}
