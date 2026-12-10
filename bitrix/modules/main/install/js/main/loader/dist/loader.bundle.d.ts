/* eslint-disable */
declare global {
	namespace BX {
		type LoaderMode = 'inline' | 'custom' | (string & {});

		type LoaderOffset = {
			top?: string;
			left?: string;
		};

		type LoaderOptions = {
			target?: Element | null;
			size?: number;
			color?: string;
			offset?: LoaderOffset;
			mode?: LoaderMode;
			strokeWidth?: number;
		};

		class Loader {
			data: LoaderLayout;
			state: LoaderState;
			currentTarget: Element | null;
			mode: LoaderMode | null;
			private transitionController;
			private settleTransition;
			private currentTransition;
			constructor(options?: LoaderOptions);
			get layout(): HTMLElement;
			get circle(): SVGCircleElement;
			createLayout(): HTMLElement;
			show(target?: Element | null): Promise<void>;
			private showIn;
			hide(): Promise<void>;
			private startTransition;
			/**
			 * The transition may finish at once (nothing to animate) and still be interrupted in the same tick,
			 * so the abort is checked again when it settles.
			 */
			private settleUnlessAborted;
			isShown(): boolean;
			destroy(): void;
			setOptions({ target, size, color, offset, mode, strokeWidth }: LoaderOptions): void;
			private applyModeClasses;
		}
	}
}

type LoaderLayout = {
	container: HTMLElement;
	circle: SVGCircleElement;
};

type LoaderState = typeof STATE_READY | typeof STATE_SHOWN | typeof STATE_HIDDEN;

declare const STATE_READY = "ready";

declare const STATE_SHOWN = "shown";

declare const STATE_HIDDEN = "hidden";

export {};
