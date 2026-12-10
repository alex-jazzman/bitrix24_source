/* eslint-disable */
type BannerDispatcherCallback = Parameters<typeof BX.UI.AutoLaunch.AutoLauncher.register>[0];

type BannerDispatcherOptions = Omit<BannerDispatcherRegisterOptions, 'callback' | 'priority'> & {
	callback?: BannerDispatcherCallback;
	priority?: number;
} & Record<string, unknown>;

type BannerDispatcherRegisterOptions = NonNullable<Parameters<typeof BX.UI.AutoLaunch.AutoLauncher.register>[1]>;

type BannerDispatcherPriority = typeof BX.UI.AutoLaunch.LaunchPriority[keyof typeof BX.UI.AutoLaunch.LaunchPriority];

declare namespace BX.UI {
	const BannerDispatcher: {
		critical: {
			toQueue: (callback: BannerDispatcherCallback, options?: BannerDispatcherOptions) => void;
		};
		high: {
			toQueue: (callback: BannerDispatcherCallback, options?: BannerDispatcherOptions) => void;
		};
		normal: {
			toQueue: (callback: BannerDispatcherCallback, options?: BannerDispatcherOptions) => void;
		};
		low: {
			toQueue: (callback: BannerDispatcherCallback, options?: BannerDispatcherOptions) => void;
		};
		toQueue: (callback: BannerDispatcherCallback, options?: BannerDispatcherOptions) => void;
		only(priorityList: BannerDispatcherPriority[]): void;
		isEnabled(): boolean;
	};
}
