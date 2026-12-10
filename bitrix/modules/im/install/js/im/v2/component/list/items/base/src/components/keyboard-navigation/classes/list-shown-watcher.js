// Hosts hide a list with display, and a hidden element has no box at all, so the area of the list getting
// its size back is the only sign of a show. The first measurement is the state the list starts in.
export class ListShownWatcher
{
	#observer: ResizeObserver;
	#isShown: ?boolean = null;

	constructor(element: HTMLElement, onShown: () => void)
	{
		this.#observer = new ResizeObserver(([entry]: ResizeObserverEntry[]) => {
			const wasShown = this.#isShown;
			this.#isShown = entry.contentRect.height > 0;

			if (wasShown === false && this.#isShown)
			{
				onShown();
			}
		});
		this.#observer.observe(element);
	}

	destroy(): void
	{
		this.#observer.disconnect();
	}
}
