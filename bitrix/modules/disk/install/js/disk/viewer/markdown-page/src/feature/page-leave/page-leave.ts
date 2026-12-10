import { Event } from 'main.core';

export type PageLeaveGuardOptions = {
	win: EventTarget,
	hasUnsavedChanges: () => boolean,
	// the page goes away (closed, reloaded, navigated): release the session by a beacon and mark the leave
	onPageHide: (event: PageTransitionEvent) => void,
};

/**
 * The leave of the page in the edit mode: the browser warns only while a change is not saved (AC-039,
 * 042); the hiding page releases its session (AC-030). The links of the header are not intercepted:
 * none of them leads away from the page.
 */
export class PageLeaveGuard
{
	#options: PageLeaveGuardOptions;
	#isBound: boolean = false;

	constructor(options: PageLeaveGuardOptions)
	{
		this.#options = options;
	}

	bind(): void
	{
		if (this.#isBound)
		{
			return;
		}

		this.#isBound = true;
		Event.bind(this.#options.win, 'beforeunload', this.#onBeforeUnload);
		Event.bind(this.#options.win, 'pagehide', this.#onPageHide);
	}

	unbind(): void
	{
		if (!this.#isBound)
		{
			return;
		}

		this.#isBound = false;
		Event.unbind(this.#options.win, 'beforeunload', this.#onBeforeUnload);
		Event.unbind(this.#options.win, 'pagehide', this.#onPageHide);
	}

	#onBeforeUnload = (event: BeforeUnloadEvent): void => {
		if (!this.#options.hasUnsavedChanges())
		{
			return;
		}

		event.preventDefault();
		// eslint-disable-next-line no-param-reassign -- the legacy way some browsers still need for the prompt
		event.returnValue = '';
	};

	#onPageHide = (event: PageTransitionEvent): void => {
		this.#options.onPageHide(event);
	};
}
