/* eslint-disable */
declare global {
	namespace BX.UI.System {
		const Line: (width?: number | null, height?: number | null, radius?: number | null) => HTMLElement;

		const Circle: (size?: number) => HTMLElement;

		function renderSkeleton(path: string, root: HTMLElement): Promise<HTMLElement>;
	}
}

export {};
