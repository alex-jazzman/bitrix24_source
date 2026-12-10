export type FeaturePromoterAnalyticsOptions = {
	code?: string;
};

export type InitParamsData = {
	code?: string;
	frameUrlTemplate?: string;
	availableDomainList?: string[];
	trialableFeatureList?: string[];
	[key: string]: unknown;
};

export type InitParamsResponse = {
	data: InitParamsData;
};

export type InfoHelperFrameMessage = {
	action: string;
	[key: string]: unknown;
};

export type FeaturePromoterConfiguration = {
	code?: string;
	featureId?: string | null;
	bindElement?: HTMLElement | null;
	analytics?: FeaturePromoterAnalyticsOptions | null;
};

export type FeaturePromoterShowOptions = {
	width?: number;
	featureId?: string;
};

export type PopupProviderConfiguration = {
	code: string;
	featureId: string | null;
	bindElement: HTMLElement;
	analytics?: FeaturePromoterAnalyticsOptions | null;
	dataSource?: Promise<InitParamsResponse>;
};

export type SliderProviderOptions = {
	width?: number;
	frameUrl?: string;
	frameUrlTemplate?: string;
	featureId?: string | null;
	dataSource?: Promise<InitParamsResponse>;
};

export type ProviderRequestFactoryConfiguration = {
	code?: string | null;
	featureId?: string | null;
	type: string;
};

export type InfoHelperSettings = {
	popupProviderEnabled?: boolean;
	licenseType?: string | null;
	region?: string;
	licenseNeverPayed?: boolean;
	marketUrl?: string | false;
	settingsUrl?: string;
	isUpgradeTariffAvailable?: boolean;
};
