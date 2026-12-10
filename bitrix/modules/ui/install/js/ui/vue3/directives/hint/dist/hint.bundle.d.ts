/* eslint-disable */
declare global {
	namespace BX.Vue3.Directives {
		type HintParams = {
			text?: string;
			html?: string;
			popupOptions?: BX.Main.PopupOptions;
			position?: 'top' | 'bottom';
			timeout?: number;
			interactivity?: boolean;
		};

		type HintValue = string | HintParams | (() => string | HintParams) | false | null | undefined;

		const hint: {
			mounted(element: HTMLElement, { value }: {
				value: HintValue;
			}): void;
			updated(element: HTMLElement, { value }: {
				value: HintValue;
			}): void;
			beforeUnmount(element: HTMLElement): void;
		};
	}
}

export {};
