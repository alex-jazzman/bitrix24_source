/* eslint-disable */
declare global {
	namespace BX.UI {
		type FeaturePromoterShowOptions = {
			width?: number;
			featureId?: string;
		};

		type FeaturePromoterConfiguration = {
			code?: string;
			featureId?: string | null;
			bindElement?: HTMLElement | null;
			analytics?: FeaturePromoterAnalyticsOptions | null;
		};

		type FeaturePromoterAnalyticsOptions = {
			code?: string;
		};

		class InfoHelper {
			/** @deprecated Never assigned by the extension; stays undefined. */
			static frameUrlTemplate?: string;
			/** @deprecated Not read by the extension: market and rest install pages still assign it. */
			static frameNode?: HTMLIFrameElement | null;
			/** @deprecated Never assigned by the extension; stays undefined. */
			static popupLoader?: HTMLElement;
			/** @deprecated Never assigned by the extension; stays undefined. */
			static availableDomainList?: string[];
			/** @deprecated Never assigned; frame actions use the address of the sending frame. */
			static frameUrl?: string;
			/** @deprecated Never assigned; isInited() always returns undefined. */
			static inited?: boolean;
			/** Undefined until init() or the first legacy call. */
			static sliderProviderForOldFormat: SliderProvider | null | undefined;
			static activateDemoLicense(): Promise<void>;
			static init(params: InfoHelperInitParams): void;
			static __showExternal(code: string, option?: FeaturePromoterShowOptions): void;
			static show(code: string, params?: FeaturePromoterShowOptions): void;
			static close(): void;
			static getContent(): HTMLElement | undefined;
			static getFrame(): HTMLIFrameElement | undefined;
			static showFrame(frame?: HTMLIFrameElement): void;
			static getLoader(): HTMLElement | undefined;
			static getSliderId(): string | undefined;
			static getSlider(): BX.SidePanel.Slider | null | undefined;
			static reloadParent(): void;
			static isOpen(): boolean | null | undefined;
			static isInited(): boolean | undefined;
		}

		class FeaturePromoter {
			constructor(options: FeaturePromoterConfiguration);
			getOptions(): FeaturePromoterConfiguration;
			getCode(): string;
			getProvider(): BaseProvider;
			getAnalytics(): FeaturePromoterAnalyticsOptions | null;
			show(params?: FeaturePromoterShowOptions): void;
			close(): void;
			getBindElement(): HTMLElement | null | undefined;
		}

		class FeaturePromotersRegistry {
			static register(promoter: FeaturePromoter): void;
			static exist(promoter: FeaturePromoter): FeaturePromoter | undefined;
			static getPromoter(config: FeaturePromoterConfiguration): FeaturePromoter;
			static getLastPromoter(): FeaturePromoter | null | undefined;
		}
	}
}

type SliderProviderOptions = {
	width?: number;
	frameUrl?: string;
	frameUrlTemplate?: string;
	featureId?: string | null;
	dataSource?: Promise<InitParamsResponse>;
};

type InitParamsResponse = {
	data: InitParamsData;
};

type InitParamsData = {
	code?: string;
	frameUrlTemplate?: string;
	availableDomainList?: string[];
	trialableFeatureList?: string[];
	[key: string]: unknown;
};

type InfoHelperInitParams = {
	frameUrlTemplate?: string;
};

declare class SliderProvider extends BaseProvider {
	private frameUrlTemplate;
	private frameUrl;
	private width;
	private constructorParams;
	private dataSource;
	private frameNode?;
	private content?;
	private contentCallback?;
	private hasOpen?;
	private popupLoader?;
	private availableDomainList?;
	constructor(params?: SliderProviderOptions);
	__showExternal(code: string, option?: BX.UI.FeaturePromoterShowOptions): void;
	show(code: string, params?: BX.UI.FeaturePromoterShowOptions): void;
	bindEvent(availableDomainList: string[]): void;
	unbindEvent(): void;
	close(): void;
	getContent(): HTMLElement;
	getId(): string;
	getFrame(): HTMLIFrameElement;
	hasFrameNode(): boolean;
	showFrame(frame?: HTMLIFrameElement): void;
	getSlider(): BX.SidePanel.Slider | null;
	isOpen(): boolean | null;
	getLoader(): HTMLElement;
}

declare class BaseProvider {
	show(code: string, params?: BX.UI.FeaturePromoterShowOptions): void;
	close(): void;
}

export {};
