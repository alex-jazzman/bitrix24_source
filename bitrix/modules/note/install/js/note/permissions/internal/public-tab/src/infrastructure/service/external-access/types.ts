/** The whole link state as `ExternalAccessController` returns it. */
export type ExternalAccessDto = {
	isEnabled?: boolean,
	url?: string | null,
	expiresAt?: string | null,
	hasPassword?: boolean,
	// Neither is read by the window any more: the level has no control here, and the draft record
	// `wasEverEnabled` used to guard against is no longer created at all.
	accessLevel?: string,
	wasEverEnabled?: boolean,
};
