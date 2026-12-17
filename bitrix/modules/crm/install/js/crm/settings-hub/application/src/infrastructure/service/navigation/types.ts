import {
	type HydratedSettingsPresentation,
	type SettingPresentation,
	type SettingsPresentation,
} from '../settings/types';

export type NavigationMetadata = Readonly<{
	title: string,
	description: string | null,
	searchText: string,
}>;

export type NavigationTarget =
	| Readonly<{
		available: false,
		disabledReason: string,
		restrictionSliderCode: string | null,
		meta: NavigationMetadata,
	}>
	| Readonly<{ available: true, url: string, meta: NavigationMetadata }>;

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
