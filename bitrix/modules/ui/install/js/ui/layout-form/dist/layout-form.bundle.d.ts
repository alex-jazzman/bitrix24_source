/* eslint-disable */
declare global {
	namespace BX.UI {
		type LayoutOptions = {
			container?: HTMLElement;
		};

		class LayoutForm extends BX.Event.EventEmitter {
			static HIDDEN_ATTRIBUTE: string;
			static SHOW_CLASS: string;
			static CHECKBOX_SELECTOR: string;
			params: LayoutOptions;
			container: HTMLElement;
			nodes: HTMLElement[] | null;
			constructor(params?: LayoutOptions | null);
			init(): void;
			checkInitialBlockVisibility(node: HTMLElement): void;
			toggleBLock(node: HTMLElement): boolean;
		}
	}
}

export {};
