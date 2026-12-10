/* eslint-disable */
type FocusVisibleDirective = {
	mounted: (element: HTMLElement) => void;
	beforeUnmount: (element: HTMLElement) => void;
};

declare namespace BX.Tasks.V2.Lib {
	const focusVisible: FocusVisibleDirective;
}
