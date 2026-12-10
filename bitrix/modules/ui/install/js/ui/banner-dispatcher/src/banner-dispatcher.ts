import { LaunchPriority, AutoLauncher } from 'ui.auto-launch';
import { Queue } from './queue';
import { type BannerDispatcherCallback, type BannerDispatcherOptions, type BannerDispatcherPriority } from './types';

const criticalQueue = new Queue(LaunchPriority.CRITICAL, 0);
const highQueue = new Queue(LaunchPriority.HIGH, 1);
const normalQueue = new Queue(LaunchPriority.NORMAL, 1, true);
const lowQueue = new Queue(LaunchPriority.LOW, 5, true);

export const BannerDispatcher = {
	critical: {
		toQueue: (callback: BannerDispatcherCallback, options: BannerDispatcherOptions = {}): void => {
			criticalQueue.add(callback, {
				allowLaunchAfterOthers: true,
				forceShowOnTop: true,
				...options,
			});
		},
	},
	high: {
		toQueue: (callback: BannerDispatcherCallback, options: BannerDispatcherOptions = {}): void => {
			highQueue.add(callback, {
				allowLaunchAfterOthers: true,
				...options,
			});
		},
	},
	normal: {
		toQueue: (callback: BannerDispatcherCallback, options: BannerDispatcherOptions = {}): void => {
			normalQueue.add(callback, options);
		},
	},
	low: {
		toQueue: (callback: BannerDispatcherCallback, options: BannerDispatcherOptions = {}): void => {
			lowQueue.add(callback, options);
		},
	},

	toQueue: (callback: BannerDispatcherCallback, options: BannerDispatcherOptions = {}): void => {
		normalQueue.add(callback, options);
	},

	only(priorityList: BannerDispatcherPriority[]): void
	{
		const priorityValues = Object.values(LaunchPriority);
		priorityValues.forEach((priorityValue) => {
			if (!priorityList.includes(priorityValue))
			{
				switch (priorityValue)
				{
					case LaunchPriority.CRITICAL:
						criticalQueue.stop();
						break;
					case LaunchPriority.HIGH:
						highQueue.stop();
						break;
					case LaunchPriority.NORMAL:
						normalQueue.stop();
						break;
					case LaunchPriority.LOW:
						lowQueue.stop();
						break;
					default:
						break;
				}
			}
		});
	},

	isEnabled(): boolean
	{
		return AutoLauncher.isEnabled();
	},
};
