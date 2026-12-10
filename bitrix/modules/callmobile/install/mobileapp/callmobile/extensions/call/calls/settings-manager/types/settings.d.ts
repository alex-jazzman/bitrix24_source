export type CallSettingsType = {
	jwtCallsEnabled?: boolean,
	plainCallsUseJwt?: boolean,
	plainCallFollowUpEnabled?: boolean,
	plainCallCloudRecordingEnabled?: boolean,
	optionsForTestingEnabled?: boolean,
	mobileCallUIVisibilityTimer?: number,
	gridViewEnabled?: boolean,
	finishForAllEnabled?: boolean,
	viewToggleEnabled?: boolean,
	callBalancerUrl?: string,
	callInvitePeriod?: number,
	syncCallInvitePeriod?: number,
	reactions?: ReactionSettingsType,
};

// The `reactions` block of Settings::getMobileOptions().
export type ReactionSettingsType = {
	enabled?: boolean,
	sendThrottleMs?: number,
	floatDurationMs?: number,
	maxOnScreen?: number,
	maxQueue?: number,
	seed?: string[],
	onboardingAvailable?: boolean,
};
