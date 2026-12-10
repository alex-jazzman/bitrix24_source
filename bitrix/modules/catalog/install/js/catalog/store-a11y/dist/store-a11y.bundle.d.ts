/* eslint-disable */
type DialogOptions = {
	focusTrap?: unknown;
	closeByEsc?: boolean;
	titleBar?: unknown;
	ariaLabel?: string;
	ariaLabelledBy?: string;
	[key: string]: unknown;
};

type MenuOptions = {
	ariaLabel?: string;
	ariaLabelledBy?: string;
	[key: string]: unknown;
};

declare namespace BX.Catalog.StoreA11y {
	function announceTotal(formattedTotal: string): void;

	function announceError(errorText: string): void;

	/**
	 * The outcome of an operation is often followed by closing or reloading the slider: it is announced
	 * by the top window, so that it is not lost with the frame.
	 */
	function announceOperationResult(message: string, isError: boolean): void;

	/**
	 * Plays the outcomes queued before the previous page went away, once; outdated ones are dropped.
	 * Runs on every page load, including a slider frame opened by a top page without this extension.
	 * A frame leaves outcomes that may still be voiced by the live top window.
	 */
	function flushDeferredAnnouncements(now?: number): void;

	/**
	 * Announces an operation outcome in the current window, keeping it queued until it is voiced.
	 */
	function queueOperationResult(message: string, isError: boolean): void;

	/**
	 * Accessibility defaults of a main.popup dialog: the focus trap and closing by Esc are explicit,
	 * so the behaviour does not depend on the ui.a11y flags; a dialog without a title gets a name.
	 */
	function withDialogDefaults<T extends DialogOptions>(options: T, accessibleName: string): T;

	function withMenuDefaults<T extends MenuOptions>(options: T, accessibleName: string): T;
}
