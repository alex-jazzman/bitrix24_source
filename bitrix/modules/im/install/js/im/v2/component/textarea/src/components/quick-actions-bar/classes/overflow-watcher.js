import 'main.polyfill.intersectionobserver';

/**
 * Which buttons of the bar do not fit into it.
 *
 * The markup hands the bar over after its own buttons and takes it away before them, so a missing
 * frame is normal; a redraw hands the very same elements over again, so what is already watched is
 * left as it stands.
 */
export class OverflowWatcher
{
	#onChange: (hiddenIds: string[]) => void;
	#bar: ?HTMLElement = null;
	#observer: ?IntersectionObserver = null;
	#buttons: Map<string, HTMLElement> = new Map();
	#hiddenIds: string[] = [];

	constructor(onChange: (hiddenIds: string[]) => void)
	{
		this.#onChange = onChange;
	}

	setBar(bar: HTMLElement): void
	{
		if (this.#bar === bar)
		{
			return;
		}

		this.#observer?.disconnect();
		this.#bar = bar;
		this.#observer = new IntersectionObserver(() => this.#updateHiddenList(), { root: bar, threshold: [1] });
		this.#buttons.forEach((button: HTMLElement) => this.#observer.observe(button));
	}

	clearBar(): void
	{
		this.#observer?.disconnect();
		this.#observer = null;
		this.#bar = null;
	}

	observeButton(actionId: string, button: HTMLElement): void
	{
		const isAlreadyObserved = this.#buttons.get(actionId) === button;
		if (isAlreadyObserved)
		{
			return;
		}

		this.#buttons.set(actionId, button);
		this.#observer?.observe(button);
	}

	unobserveButton(actionId: string): void
	{
		const button = this.#buttons.get(actionId);
		if (!button)
		{
			return;
		}

		this.#buttons.delete(actionId);
		this.#observer?.unobserve(button);
	}

	destroy(): void
	{
		this.clearBar();
		this.#buttons.clear();
	}

	// the notification of the observer carries no verdict fit to use, neither the ratio of visibility
	// nor the intersecting flag, so the geometry of the bar is read anew on every one of them
	#updateHiddenList(): void
	{
		const hiddenIds = this.#getHiddenIds();

		const isHiddenListUnchanged = hiddenIds.join(',') === this.#hiddenIds.join(',');
		if (isHiddenListUnchanged)
		{
			return;
		}

		this.#hiddenIds = hiddenIds;
		this.#onChange(hiddenIds);
	}

	#getHiddenIds(): string[]
	{
		const hiddenIds = [];

		this.#buttons.forEach((button: HTMLElement, actionId: string) => {
			if (!this.#fitsInBar(button))
			{
				hiddenIds.push(actionId);
			}
		});

		return hiddenIds;
	}

	#fitsInBar(button: HTMLElement): boolean
	{
		// a bar hidden by a display of an ancestor reports every offset as zero, and zero is not below
		// the line; the row of group actions of the platform keeps the same guard for the same reason
		if (button.offsetHeight === 0)
		{
			return true;
		}

		// one line of buttons high, so a button the wrap carried below it starts past its own height
		return button.offsetTop < button.offsetHeight;
	}
}
