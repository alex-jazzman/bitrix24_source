import { Event } from 'main.core';

export type KeyboardInset = {
	inset: number,
	keyboardHeight: number,
	covered: number,
};

export type KeyboardInsetTracker = {
	stop: () => void,
};

// A shell that resizes the web view for the keyboard (Android) shows it as a jump of the height of the window;
// a smaller change is a bar of the browser coming and going.
export const KEYBOARD_JUMP = 120;

// The last height of a keyboard seen on the page, for a caret placed before the next one comes up.
let seenKeyboardHeight = 0;

export function getSeenKeyboardHeight(): number
{
	return seenKeyboardHeight;
}

/**
 * Follows how much of the bottom of the layout viewport the on-screen keyboard covers. Every change of the
 * visual viewport is measured right in its event, so that what follows it moves in the same frame as the
 * keyboard; `keyboardHeight` keeps the last height seen with the keyboard up, so a panel standing in for
 * the keyboard can take its place. Where the keyboard resizes the window instead, the inset stays 0 and the
 * height of the keyboard is the jump of the window. `covered` is how much of the layout viewport the keyboard
 * hides wherever the page is dragged: the inset drops to 0 once the page is dragged the whole height of it.
 */
export function createKeyboardInsetTracker(
	{ onChange }: { onChange: (inset: KeyboardInset) => void },
): KeyboardInsetTracker
{
	const viewport = window.visualViewport ?? null;
	let keyboardHeight = 0;
	let lastInset = null;
	let lastKeyboardHeight = null;
	let lastCovered = null;
	// The height of the layout viewport. Not innerHeight: with the keyboard up, iOS takes the pan of the visual
	// viewport off it, and the panel stood the pan lower - under the keyboard - and shook as the page moved.
	const readLayoutHeight = (): number => document.documentElement.clientHeight;
	let windowWidth = window.innerWidth;
	let windowHeight = readLayoutHeight();

	const measure = (): void => {
		const layoutHeight = readLayoutHeight();
		const inset = viewport
			? Math.max(0, Math.round(layoutHeight - (viewport.offsetTop + viewport.height)))
			: 0;
		// A zoomed page is shorter than the layout viewport too.
		const covered = viewport && Math.abs((viewport.scale ?? 1) - 1) < 0.01
			? Math.max(0, Math.round(layoutHeight - viewport.height))
			: 0;
		if (inset > 0)
		{
			keyboardHeight = inset;
		}

		const jump = Math.abs(layoutHeight - windowHeight);
		if (window.innerWidth === windowWidth && jump >= KEYBOARD_JUMP)
		{
			keyboardHeight = jump;
		}
		windowWidth = window.innerWidth;
		windowHeight = layoutHeight;
		seenKeyboardHeight = keyboardHeight || seenKeyboardHeight;

		if (inset === lastInset && keyboardHeight === lastKeyboardHeight && covered === lastCovered)
		{
			return;
		}

		lastInset = inset;
		lastKeyboardHeight = keyboardHeight;
		lastCovered = covered;
		onChange({ inset, keyboardHeight, covered });
	};

	if (viewport)
	{
		Event.bind(viewport, 'resize', measure, { passive: true });
		// iOS pans the visual viewport over the layout one: the panel is put back at its bottom on every pan.
		Event.bind(viewport, 'scroll', measure, { passive: true });
	}
	Event.bind(window, 'resize', measure, { passive: true });
	measure();

	return {
		stop(): void
		{
			if (viewport)
			{
				Event.unbind(viewport, 'resize', measure);
				Event.unbind(viewport, 'scroll', measure);
			}
			Event.unbind(window, 'resize', measure);
		},
	};
}
