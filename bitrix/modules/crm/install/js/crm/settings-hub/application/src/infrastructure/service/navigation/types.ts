import {
	type HydratedSettingsPresentation,
	type SettingPresentation,
	type SettingsPresentation,
} from '../settings/types';

export type NavigationTarget =
	| Readonly<{ available: false, disabledReason: string, restrictionSliderCode: string | null }>
	| Readonly<{ available: true, url: string }>;

export type NavigationTargets = Readonly<Record<string, NavigationTarget>>;

export type SettingsHubFeatures = Readonly<{
	capabilitiesEnabled: boolean,
}>;

export type SettingsHubBootstrap = Readonly<{
	settings: readonly SettingPresentation[],
	navigation: NavigationTargets,
	features: SettingsHubFeatures,
}>;

export type HydratedSettingsHubBootstrap = Readonly<{
	settings: HydratedSettingsPresentation,
	navigation: NavigationTargets,
	features: SettingsHubFeatures,
}>;

export type SettingsHubUpdatePresentation = Readonly<{
	settings: SettingsPresentation,
	navigation: NavigationTargets,
}>;
