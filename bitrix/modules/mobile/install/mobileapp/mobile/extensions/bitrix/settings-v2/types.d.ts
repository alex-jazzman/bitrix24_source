export type SettingsPageId =
	'root'
	| 'messenger'
	| 'theme'
	| 'videoQuality'
	| 'sync'
	| 'security'
	| 'memory'
	| 'loc'
	| 'license'
	| 'feedback'
	| 'debug'
	| 'developer'
	| 'notificationsRoot'
	| 'notificationsModule'
	| 'notificationsPush'
	| 'notificationsCounter'
	| 'notificationsSchedule'
	| 'diagnosticLog'
;

export type SettingPage = {
	title: string;
	id: SettingsPageId;
	items: Array<SettingItem>;
	requestSettingsData?: (params?: SettingPageDataRequestParams) => Promise<unknown>;
	onOpen?: () => void | Promise<void>;
	componentFactory?: (props: SettingPageComponentProps) => LayoutComponent;
	load?: () => Promise<SettingPage>;
};

export type SettingPageDataRequestParams = Record<string, unknown> & {
	onSettingsDataChange?: (
		settingsData: unknown,
		options?: SettingPageDataChangeOptions,
	) => Promise<boolean>;
	addCloseHandler?: (handler: () => void) => void;
};

export type SettingPageDataChangeOptions = {
	preserveItems?: boolean;
	controllerValues?: Record<string, unknown>;
};

export type SettingPageComponentProps = SettingPage & {
	layout: LayoutWidget;
	openPage: (settingsPageId: SettingsPageId, pageParams?: Record<string, unknown>) => void;
};

export type SettingApplyStatus = 'success' | 'error' | 'cancelled';

export type AppearanceBundlesAvailability = 'available' | 'unavailable';

export type SettingApplyResult = {
	status: SettingApplyStatus;
	value: unknown;
};

export type NativeSetting = {
	id: string;
	value?: unknown;
	reloadOnChanged?: boolean;
	optionData?: Record<string, unknown>;
	options?: unknown[];
	set: (value: unknown) => Promise<void>;
};

type SettingSectionType = 'section';
type SettingLinkType = 'link';
type SettingCacheInfoType = 'cache-info';
type SettingToggleType = 'toggle';
type SettingButtonType = 'button';
type SettingTextButtonType = 'text-button';
type SettingThemeSwitchType = 'theme-switch';
type SettingFontSizeSwitchType = 'font-size';
type SettingVideoQualitySwitchType = 'video-quality-switch';
type SettingVideoBannerType = 'video-banner';
type SettingLocSelectorType = 'loc-selector';
type SettingReactionSelectorType = 'reaction-selector';
type SettingDescriptionType = 'description';
type SettingBannerType = 'banner';
type SettingImageType = 'image';
type SettingStyleSwitchType = 'style-switch';
type SettingAppearanceBundleSwitchType = 'appearance-bundle';
type SettingCacheInfoButtonType = 'cache-info-button';
type SettingLinkButtonType = 'link-button';
type SettingCacheIntervalSelectorType = 'cache-interval-selector';
type SecurityInfoType = 'security-info';
type SecurityBannerType = 'security-banner';
type SecurityAlertBannerType = 'security-alert-banner';
type SettingDeviceStorageBarType = 'device-storage-bar';

type SettingItemType =
	SettingSectionType
	| SettingLinkType
	| SettingToggleType
	| SettingButtonType
	| SettingTextButtonType
	| SettingThemeSwitchType
	| SettingFontSizeSwitchType
	| SettingVideoQualitySwitchType
	| SettingLocSelectorType
	| SettingReactionSelectorType
	| SettingDescriptionType
	| SettingCacheInfoType
	| SettingBannerType
	| SettingStyleSwitchType
	| SettingAppearanceBundleSwitchType
	| SettingCacheInfoButtonType
	| SettingLinkButtonType
	| SettingCacheIntervalSelectorType
	| SecurityInfoType
	| SecurityBannerType
	| SecurityAlertBannerType
	| SettingDeviceStorageBarType
;

interface BaseSettingController
{
	get(): Promise<any>;
	refresh?(): Promise<{ value: unknown; disabled: boolean }>;

	set(value: unknown): Promise<unknown>;

	isDisabled?(): boolean;

	setOnChange(callback: ((value: unknown) => void | Promise<void>) | null): BaseSettingController;
}

export interface SettingItem
{
	id: string;
	type: SettingItemType;
	title?: string;
	disabled?: boolean;
	prefilter?: (settingsData: unknown) => boolean;
	value?: unknown;
}

export interface SettingSection extends SettingItem
{
	type: SettingSectionType;
	items: Array<SettingItem>;
}

export interface SettingLink extends SettingItem
{
	type: SettingLinkType;
	nextPage: SettingsPageId;
	nextPageParams?: Record<string, unknown>;
	subtitle?: string;
	icon?: string;
}

export interface SettingCacheInfo extends SettingItem
{
	type: SettingCacheInfoType;
	subtitle?: string;
	icon?: string;
	modeText?: string;
	controller?: BaseSettingController,
	iconColor?: Color,
	onClick?: Function;
}

export interface SettingToggle extends SettingItem
{
	type: SettingToggleType;
	subtitle?: string;
	icon?: string;
}

export interface SettingButton extends SettingItem
{
	type: SettingButtonType;
	onClick: Function;
	subtitle?: string;
	icon?: string;
}

export interface SettingCacheInfoButton extends SettingItem
{
	type: SettingCacheInfoButtonType;
	onClick: Function;
	subtitle?: string;
	icon?: string;
}

export interface SettingTextButton extends SettingItem
{
	type: SettingTextButtonType;
	onClick: Function;
	color?: Color;
}

export interface SettingLinkButton extends SettingItem
{
	type: SettingLinkButtonType;
	onClick: Function;
	subtitle?: string;
	icon?: string;
}

export interface SettingThemeSwitch extends SettingItem
{
	type: SettingThemeSwitchType;
	subtitle?: string;
	icon?: string;
}

export interface SettingStyleSwitch extends SettingItem
{
	type: SettingStyleSwitchType;
	controller: BaseSettingController;
}

export interface SettingAppearanceBundleSwitch extends SettingItem
{
	type: SettingAppearanceBundleSwitchType;
	controller: BaseSettingController;
}

export interface SettingFontSizeSwitch extends SettingItem
{
	type: SettingFontSizeSwitchType;
	controller: BaseSettingController;
}

export interface SettingVideoQualitySwitch extends SettingItem
{
	type: SettingVideoQualitySwitchType;
	controller: BaseSettingController;
}

export interface SettingLocSelector extends SettingItem
{
	type: SettingLocSelectorType;
	controller: BaseSettingController;
}

export interface SettingReactionSelector extends SettingItem
{
	type: SettingReactionSelectorType;
	controller: BaseSettingController;
	subtitle?: string;
}

export interface SettingCacheIntervalSelector extends SettingItem
{
	type: SettingCacheIntervalSelectorType;
	controller: BaseSettingController;
}

export interface SettingCacheBanner extends SettingItem
{
	type: SettingVideoBannerType;
	controller: BaseSettingController;
}

export interface SettingDeviceStorageBar extends SettingItem
{
	type: SettingDeviceStorageBarType;
}

export interface SettingBanner extends SettingItem
{
	type: SettingBannerType;
	bannerImageName: string;
	text: string;
}

export interface SettingImage extends SettingItem
{
	type: SettingImageType;
	name: string;
}

export interface SettingDescription extends SettingItem
{
	type: SettingDescriptionType;
	text: string;
}

export interface SettingVideoBanner extends SettingItem
{
	type: SettingVideoBannerType;
	controller: BaseSettingController;
}

export type ItemProps = SettingItem & {
	onChange: (id: string, controller: BaseSettingController, value: unknown) => Promise<unknown>;
	value?: unknown;
};

export interface SecurityInfo extends SettingItem
{
	type: SecurityInfoType;
	subtitle?: string;
	controller?: BaseSettingController;
	isOtpMandatory?: boolean;
}

export interface SecurityBanner extends SettingItem
{
	type: SecurityBannerType;
	controllers: Array<BaseSettingController>;
	progress: boolean;
}

export interface SecurityAlertBanner extends SettingItem
{
	type: SecurityAlertBannerType;
	controller: BaseSettingController;
}
