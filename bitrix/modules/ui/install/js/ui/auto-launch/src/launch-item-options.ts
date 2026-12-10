import { type Slider } from 'main.sidepanel';

import { type LaunchPriority } from './launch-priority';

export type LaunchItemCallback = (done: () => void) => void;

export type LaunchItemOptions = {
	callback: LaunchItemCallback,
	id?: string,
	priority?: typeof LaunchPriority[keyof typeof LaunchPriority],
	delay?: number,
	allowLaunchAfterOthers?: boolean,
	forceShowOnTop?: boolean | (() => boolean),
	context?: LaunchItemContext,
};

export type LaunchItemContext = {
	slider?: Slider,
	sliderId?: string,
};
