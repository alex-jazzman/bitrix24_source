/* eslint-disable */
declare global {
	namespace BX.UI {
		type LoaderSize = 'XS' | 'S' | 'M' | 'L' | 'XL';

		type LoaderOptions = {
			target?: unknown;
			type?: string | null;
			size?: LoaderSize | Lowercase<LoaderSize> | (string & {}) | null;
			color?: string | null;
		};

		type LoaderLayout = {
			container: HTMLElement | null;
			bulletContainer: HTMLElement | null;
		};

		class Loader {
			target: HTMLElement | null;
			type: string | null;
			size: string | null;
			color: string | null;
			layout: LoaderLayout;
			constructor(options?: LoaderOptions);
			private getContainer;
			bulletLoader(): HTMLElement;
			show(): void;
			hide(): void;
			render(): void;
			private applySize;
		}
	}
}

export {};
