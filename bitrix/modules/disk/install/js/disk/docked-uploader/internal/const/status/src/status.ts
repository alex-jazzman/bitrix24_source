// Display-status dictionary echoed by the backend (DisplayStatusResolver, DTO-01).
// It is a render dictionary, never a gate: the frontend shows displayStatus as-is
// and never composes ItemStatus x QueueStatus itself.

export const DisplayStatus = Object.freeze({
	Queued: 'queued',
	Uploading: 'uploading',
	Success: 'success',
	Cancelled: 'cancelled',
	InterruptedNeedsFile: 'interrupted_needs_file',
	DuplicateConflict: 'duplicate_conflict',
	Blocked: 'blocked',
	Error: 'error',
	// The transfer ended because the link did and the wait for it to come back ran out
	// (AC-074). Retriable like any other transport failure; the difference is only what the
	// user is told. Landed by the server off the network code the transport reports.
	ErrorConnection: 'error_connection',
	ErrorQuotaCloud: 'error_quota_cloud',
	ErrorQuotaBox: 'error_quota_box',
	ErrorPermission: 'error_permission',
	ErrorSize: 'error_size',
	ErrorEmpty: 'error_empty',
	ErrorBlocked: 'error_blocked',
	ErrorRestriction: 'error_restriction',
	ErrorBizprocParams: 'error_bizproc_params',
	// The format of the file is forbidden by the format restriction rules (#260052).
	// Non-retriable: the same file meets the same rule on every attempt.
	ErrorFormat: 'error_format',
});

export type DisplayStatusValue = typeof DisplayStatus[keyof typeof DisplayStatus];

// Client-local row states, kept apart from the server dictionary above on purpose:
// they belong to placeholder rows the client owns end to end (AC-013 `analyzing`
// covers the folder traversal, which happens before any element exists server-side).
// Nothing here is ever sent, stored as a DTO field or resolved from one.
export const ClientStatus = Object.freeze({
	Analyzing: 'analyzing',
});

export type ClientStatusValue = typeof ClientStatus[keyof typeof ClientStatus];

// Queue-level display status (DTO-01), the six rows of the PRD queue model. Like the
// item dictionary above it lists what the server may send and turns into nothing by
// itself: `requires_action` reaches the client both as the stored status of a queue
// stopped for space and as a display the server composed over a stored pending/active
// one, and the client is forbidden to tell the two apart by itself - the banner splits
// them by the contract quota classification, the actions by availableActions[].
// `dismissed` is never rendered: such a queue is closed and excluded from restore.
export const QueueDisplayStatus = Object.freeze({
	Pending: 'pending',
	Active: 'active',
	StoppedByQuota: 'stopped_by_quota',
	RequiresAction: 'requires_action',
	Completed: 'completed',
	Dismissed: 'dismissed',
});

export type QueueDisplayStatusValue = typeof QueueDisplayStatus[keyof typeof QueueDisplayStatus];
