// Polling schedule for run state (API-02). One object so the cadence can be tuned without hunting
// through the poller. No stall threshold lives here: that decision is the server's alone
// (`RunStateView::STALLED_HINT_TIMEOUT`) and never reaches the client.
export const PollingSchedule = Object.freeze({
	FastIntervalMs: 2 * 1000,
	FastDurationMs: 30 * 1000,
	MediumIntervalMs: 5 * 1000,
	MediumDurationMs: 5 * 60 * 1000,
	SlowIntervalMs: 15 * 1000,
	MaxConsecutiveErrors: 3,
});
