declare type GptOnboardingLease = {
	clientId: string;
	ownerToken: string;
};

declare type GptOnboardingDelivery = {
	lease: GptOnboardingLease;
	revoked: boolean;
};

declare type GptOnboardingOpenClaim = GptOnboardingLease & {
	sent: boolean;
	started: boolean;
};

declare type GptOnboardingOpenAttempt = {
	ownerToken: string;
	commandSent: boolean;
	visible: boolean;
};

// Terminal ownership release on success, denial, stale delivery, error, or disposal; not a UI success receipt.
declare type GptOnboardingClaimReleasedPayload = {
	ownerToken: string;
};

declare type GptOnboardingEventPayloads = {
	REQUEST: GptOnboardingLease;
	REVOKE: GptOnboardingLease;
	CLOSED: GptOnboardingLease;
	CLAIM: GptOnboardingLease;
	CLAIM_RELEASED: GptOnboardingClaimReleasedPayload;
};
