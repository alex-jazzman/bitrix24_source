import { Dom, Event } from 'main.core';

type PrintModeOptions = {
	root: Element,
	lightClass: string,
	darkClass: string,
	getContextClass: () => string,
	onEnd?: () => void,
};

/**
 * Prints a dark page on a light sheet: the text of the dark context is light and does not show on paper.
 * The context is swapped on the root only for the time of printing - the theme itself is neither saved
 * nor announced, so nothing that follows the theme repaints.
 */
export class PrintMode
{
	#options: PrintModeOptions;
	#isPrinting: boolean = false;
	#isStarted: boolean = false;

	constructor(options: PrintModeOptions)
	{
		this.#options = options;
	}

	start(): void
	{
		if (this.#isStarted)
		{
			return;
		}

		this.#isStarted = true;
		Event.bind(window, 'beforeprint', this.#handleBeforePrint);
		Event.bind(window, 'afterprint', this.#handleAfterPrint);
	}

	stop(): void
	{
		if (!this.#isStarted)
		{
			return;
		}

		this.#isStarted = false;
		Event.unbind(window, 'beforeprint', this.#handleBeforePrint);
		Event.unbind(window, 'afterprint', this.#handleAfterPrint);

		if (this.#isPrinting)
		{
			this.#restoreContext();
		}
	}

	isPrinting(): boolean
	{
		return this.#isPrinting;
	}

	#handleBeforePrint = (): void => {
		this.#isPrinting = true;
		this.#setContextClass(this.#options.lightClass);
	};

	#handleAfterPrint = (): void => {
		if (!this.#isPrinting)
		{
			return;
		}

		this.#restoreContext();
		this.#options.onEnd?.();
	};

	// The theme current at the end, not the one before: the user may have switched it while printing.
	#restoreContext(): void
	{
		this.#setContextClass(this.#options.getContextClass());
		this.#isPrinting = false;
	}

	#setContextClass(contextClass: string): void
	{
		const { root, lightClass, darkClass } = this.#options;
		Dom.removeClass(root, [lightClass, darkClass]);
		Dom.addClass(root, contextClass);
	}
}
