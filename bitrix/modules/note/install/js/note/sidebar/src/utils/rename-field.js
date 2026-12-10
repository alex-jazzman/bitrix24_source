// The native sheet of the application answers on the press of its item, while it is still on screen and holds
// the input of the system. A field focused then gets no on-screen keyboard: Android asks for the keyboard once,
// on the focus, and drops the request of a view that is not the one in focus. So after a sheet the field is
// focused once the page has the focus back, or once the sheet is surely gone when the page never lost it.
export const SHEET_HIDE_MS = 400;
export const PAGE_FOCUS_WAIT_MS = 3000;

type FocusTimers = {
	hasPageFocus?: () => boolean,
	target?: EventTarget,
};

function focusAndSelect(input: ?HTMLInputElement): void
{
	if (!(input instanceof HTMLInputElement) || !input.isConnected || document.activeElement === input)
	{
		return;
	}

	input.focus();
	input.select();
}

/**
 * Focuses the field of the name and selects its text.
 *
 * @param getInput the field as it stands at the moment of the focus: none, and nothing is focused.
 * @param afterSheet whether the field was asked for from a native sheet.
 * @returns what stops the waiting, for a field closed before it was focused.
 */
export function focusRenameField(
	getInput: () => ?HTMLInputElement,
	{ afterSheet = false }: { afterSheet?: boolean } = {},
	{ hasPageFocus = () => document.hasFocus(), target = window }: FocusTimers = {},
): () => void
{
	if (!afterSheet)
	{
		focusAndSelect(getInput());

		return () => {};
	}

	let hideTimer = 0;
	let waitTimer = 0;
	// A field focused by a finger before the wait is over is not focused once more: after the "Done" of the
	// keyboard the late focus would bring the keyboard back.
	const field = getInput();
	const stop = () => {
		clearTimeout(hideTimer);
		clearTimeout(waitTimer);
		target.removeEventListener('focus', onPageFocus);
		field?.removeEventListener('focus', stop);
	};
	const focus = () => {
		stop();
		focusAndSelect(getInput());
	};
	const onPageFocus = () => focus();

	target.addEventListener('focus', onPageFocus);
	field?.addEventListener('focus', stop);
	hideTimer = setTimeout(() => {
		if (hasPageFocus())
		{
			focus();
		}
	}, SHEET_HIDE_MS);
	waitTimer = setTimeout(focus, PAGE_FOCUS_WAIT_MS);

	return stop;
}

/**
 * The Enter that applies the name. The Enter that picks a word of an input method is not one.
 */
export function isApplyingEnter(event: KeyboardEvent): boolean
{
	return event?.key === 'Enter' && event.isComposing !== true && event.keyCode !== 229;
}
