/* eslint-disable */
type LaunchItemContext = {
	slider?: BX.SidePanel.Slider;
	sliderId?: string;
};

type LaunchItemCallback = (done: () => void) => void;

type LaunchItemOptions = {
	callback: LaunchItemCallback;
	id?: string;
	priority?: typeof BX.UI.AutoLaunch.LaunchPriority[keyof typeof BX.UI.AutoLaunch.LaunchPriority];
	delay?: number;
	allowLaunchAfterOthers?: boolean;
	forceShowOnTop?: boolean | (() => boolean);
	context?: LaunchItemContext;
};

type LaunchPriority = typeof BX.UI.AutoLaunch.LaunchPriority[keyof typeof BX.UI.AutoLaunch.LaunchPriority];

declare namespace BX.UI.AutoLaunch {
	const AutoLauncher: Launcher;

	class Launcher {
		constructor();
		static canShowOnTop(context?: LaunchItemContext): boolean;
		register(callback: LaunchItemCallback, options?: Omit<LaunchItemOptions, 'callback'> & {
			callback?: LaunchItemCallback;
		}): void;
		unregister(id: string): void;
		isEnabled(): boolean;
		enable(): void;
		disable(): void;
	}

	const LaunchPriority: {
		readonly LOW: 1;
		readonly NORMAL: 2;
		readonly HIGH: 3;
		readonly CRITICAL: 4;
	};

	class LaunchItem extends BX.Event.EventEmitter {
		constructor(itemOptions: LaunchItemOptions);
		launch(done: () => void): void;
		getId(): string;
		getState(): 'idle' | 'running' | 'done';
		getPriority(): number;
		getDelay(): number;
		getContext(): LaunchItemContext;
		canLaunchAfterOthers(): boolean;
		canShowOnTop(): boolean;
	}
}
