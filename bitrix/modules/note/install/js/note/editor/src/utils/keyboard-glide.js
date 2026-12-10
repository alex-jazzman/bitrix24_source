import { Event, Type } from 'main.core';

import { KEYBOARD_JUMP } from './keyboard-inset';

export type KeyboardGlide = {
	stop: () => void,
};

// How the keyboard of Android slides, measured on frames of a phone: it comes up fast and settles, and goes down
// slowly at first. A panel going down along the curve of coming up got ahead of it and dived under it.
export const KEYBOARD_GLIDE_UP = { duration: 320, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' };
export const KEYBOARD_GLIDE_DOWN = { duration: 290, easing: 'cubic-bezier(0.3, 0.05, 0.1, 1)' };

/**
 * The app on Android resizes the web view for the keyboard at once, while the keyboard itself slides: a box at
 * the bottom of the window jumps there before the keyboard comes up, over an empty run under it, and down before
 * it is gone. On a jump of the height of the window the box is drawn where it stood, and glides to its place
 * with the keyboard. Only a box at the bottom of the window is moved: one lying in the text above it was not
 * moved by the window. The box grows by the bar of the system under it as the keyboard goes, in the same frame:
 * what is in it moves by the window less that, and a glide by the window alone started it the bar higher.
 * `canMove` false leaves the box where it is laid.
 */
export function createKeyboardGlide(
	{ element, canMove = () => true, readHeight = () => document.documentElement.clientHeight }: {
		element: HTMLElement,
		canMove?: () => boolean,
		readHeight?: () => number,
	},
): KeyboardGlide
{
	let width = window.innerWidth;
	let height = readHeight();
	let boxHeight = element.offsetHeight;
	let animation = null;
	const observer = Type.isUndefined(window.ResizeObserver)
		? null
		: new window.ResizeObserver(() => {
			boxHeight = element.offsetHeight;
		});
	observer?.observe(element);

	const handleResize = (): void => {
		const nextWidth = window.innerWidth;
		const nextHeight = readHeight();
		const nextBoxHeight = element.offsetHeight;
		const keyboardUp = nextHeight < height;
		const jump = Math.abs(height - nextHeight);
		const shift = height - nextHeight + nextBoxHeight - boxHeight;
		const sameWidth = nextWidth === width;
		width = nextWidth;
		height = nextHeight;
		boxHeight = nextBoxHeight;
		if (!sameWidth || jump < KEYBOARD_JUMP || !canMove() || typeof element.animate !== 'function')
		{
			return;
		}

		if (element.getBoundingClientRect().bottom < nextHeight - 1)
		{
			return;
		}

		animation?.cancel();
		animation = element.animate(
			[{ transform: `translateY(${shift}px)` }, { transform: 'translateY(0)' }],
			keyboardUp ? KEYBOARD_GLIDE_UP : KEYBOARD_GLIDE_DOWN,
		);
	};

	Event.bind(window, 'resize', handleResize, { passive: true });

	return {
		stop(): void
		{
			Event.unbind(window, 'resize', handleResize);
			observer?.disconnect();
			animation?.cancel();
			animation = null;
		},
	};
}
