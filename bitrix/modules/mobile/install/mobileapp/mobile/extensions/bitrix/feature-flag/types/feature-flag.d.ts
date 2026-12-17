type FeatureFlagValue =
	| 'BitrixGptVoiceFeature'
	| 'ProjectsV2Feature'
	| 'SettingsV2Feature'
	| 'SupportFeature'
	| 'WhatsNewFeature'
	| 'DeveloperMenuEnabled'
	| 'SecuritySettingsFeature'
	| 'WorkReportsFeature'
	| 'ManagedTabPresetsFeature'
	| 'DeviceStorageInfoFeature'
	| 'BitrixAnswersPersistentScreenFeature'
	| 'BannerSlotFeature'
	| 'UploadIdleWatchdogFeature';

type FeatureFlagRequestOptions = {
	useCache?: boolean,
	skipRequestIfCacheExists?: boolean,
};

type FeatureFlagResponse = {
	data?: Partial<Record<FeatureFlagValue, boolean>>,
};
