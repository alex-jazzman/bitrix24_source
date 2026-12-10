import { Dom } from 'main.core';

const HIGHLIGHT_CLASS = 'bx-im-dialog-chat__highlighted';
const HIGHLIGHT_DURATION = 1600;

// One flash for the whole chat: the message and the group of a day share the class and the timer,
// so a new jump carries the light onto itself instead of stacking a second timer over it.
export class HighlightManager
{
	#element: ?HTMLElement = null;
	#timeoutId: ?number = null;

	show(element: ?HTMLElement): boolean
	{
		if (!element?.isConnected)
		{
			return false;
		}

		this.clear();

		Dom.addClass(element, HIGHLIGHT_CLASS);
		this.#element = element;
		this.#timeoutId = setTimeout(() => this.clear(), HIGHLIGHT_DURATION);

		return true;
	}

	clear(): void
	{
		clearTimeout(this.#timeoutId);
		this.#timeoutId = null;

		if (!this.#element)
		{
			return;
		}

		Dom.removeClass(this.#element, HIGHLIGHT_CLASS);
		this.#element = null;
	}
}
