declare type GptOnboardingOptions = {
	canShow: () => boolean;
	prepare: (lease: GptOnboardingLease) => Promise<void>;
	onClosed: (lease: GptOnboardingLease) => void;
	onTargetClick: (lease: GptOnboardingLease) => void;
};

declare type GptOnboardingAttempt = {
	lease: GptOnboardingLease;
	staged: boolean;
	cancelled: boolean;
	shown: boolean;
	remembering: boolean;
	terminal: boolean;
	controller: { hide: () => void } | null;
};
