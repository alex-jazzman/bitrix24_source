import { Event } from 'main.core';

// Long enough for a popup to give the focus back when it closes.
const FOCUS_RETURN_WINDOW = 600;

let lastInput: 'keyboard' | 'pointer' = 'pointer';
let isInputWatched = false;

/**
 * The popups of the grid live outside it, so the input they are worked with is watched on the document:
 * a menu opened by the mouse may be gone through and closed from the keyboard. Started by the grid.
 */
export function watchInput(): void
{
	if (isInputWatched)
	{
		return;
	}

	isInputWatched = true;
	Event.bind(document, 'keydown', (): void => {
		lastInput = 'keyboard';
	}, true);
	Event.bind(document, 'pointerdown', (): void => {
		lastInput = 'pointer';
	}, true);
}

/**
 * A popup gives the focus back to the element it was opened from, and after a menu the browser
 * rings that element. A popup of the mouse takes the focus off it again: the ring is for
 * the keyboard, which finds the focus where it left it.
 *
 * A menu may give the focus back more than once while it closes, so every return in the window
 * is taken off. Only the element itself loses it: a field opened inside it right after keeps its
 * focus, and a press of the pointer or a key hands the focus to the user.
 */
export function releaseFocus(element: HTMLElement): void
{
	if (document.activeElement === element)
	{
		element.blur();
	}

	const stop = (): void => {
		Event.unbind(document, 'focusin', handleFocus, true);
		Event.unbind(document, 'pointerdown', stop, true);
		Event.unbind(document, 'keydown', stop, true);
	};

	const handleFocus = (event: FocusEvent): void => {
		if (event.target === element)
		{
			// Taken off before the row hears of it: a row that did would stay active with no focus in it.
			event.stopPropagation();
			element.blur();
		}
		else if (element.contains(event.target as Node))
		{
			// The focus went on inside, as into an editor opened again: it stays there.
			stop();
		}
	};

	Event.bind(document, 'focusin', handleFocus, true);
	Event.bind(document, 'pointerdown', stop, true);
	Event.bind(document, 'keydown', stop, true);
	setTimeout(stop, FOCUS_RETURN_WINDOW);
}

/**
 * After a menu closed by the mouse the button it was opened from, or the one in its wrapper, lets
 * the focus go; a menu closed from the keyboard, opened by whatever, leaves the focus on the button
 * for the next key.
 */
export function releaseMenuFocus(owner: HTMLElement | undefined): void
{
	if (owner && lastInput === 'pointer')
	{
		releaseFocus(getFocusTarget(owner));
	}
}

/** The button inside a wrapper, where a popup opened by it gives the focus back. */
export function getFocusTarget(wrapper: HTMLElement): HTMLElement
{
	return wrapper.querySelector<HTMLElement>('button, [tabindex]') ?? wrapper;
}
