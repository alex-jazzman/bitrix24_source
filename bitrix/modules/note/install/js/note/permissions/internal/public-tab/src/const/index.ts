/**
 * How the password field of the window stands. The server never gives a stored password back, so a
 * draft of it carries the gesture instead of a value that could be compared with anything:
 * untouched is the absence of a key in the save, cleared is the empty string that takes the
 * password off, value is what was typed or generated. Written is that same value once the server
 * has taken it: the field goes on showing it - a password is generated in order to be copied and
 * passed on, and the answer carries no password back to put there instead.
 */
export const PasswordDraftMode = Object.freeze({
	Untouched: 'untouched',
	Cleared: 'cleared',
	Value: 'value',
	Written: 'written',
});

export type PasswordDraftModeValue = (typeof PasswordDraftMode)[keyof typeof PasswordDraftMode];

/** Refusals of `ExternalAccessController` the window recognises; the rest are reported as one. */
export const ExternalAccessErrorCode = Object.freeze({
	Forbidden: 'NOTE_EXTERNAL_ACCESS_FORBIDDEN',
	InvalidExpires: 'NOTE_EXTERNAL_ACCESS_INVALID_EXPIRES',
});

/** Where the tab stands with its last write; what the status row under the card says. */
export const WriteState = Object.freeze({
	Idle: 'idle',
	Writing: 'writing',
	Saved: 'saved',
	Failed: 'failed',
});

export type WriteStateValue = (typeof WriteState)[keyof typeof WriteState];
