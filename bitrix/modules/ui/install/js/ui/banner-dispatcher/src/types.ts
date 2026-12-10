import { AutoLauncher, LaunchPriority } from 'ui.auto-launch';

export type BannerDispatcherCallback = Parameters<typeof AutoLauncher.register>[0];
export type BannerDispatcherPriority = typeof LaunchPriority[keyof typeof LaunchPriority];

type BannerDispatcherRegisterOptions = NonNullable<Parameters<typeof AutoLauncher.register>[1]>;

export type BannerDispatcherOptions = Omit<BannerDispatcherRegisterOptions, 'callback' | 'priority'> & {
	callback?: BannerDispatcherCallback,
	priority?: number,
} & Record<string, unknown>;
