import { getAutoScrollStep } from '../functions/auto-scroll';
import { type Point } from '../functions/drag-geometry';

type FolderPanelAutoScrollOptions = {
	container: HTMLElement,
	onScroll: () => void,
};

// A folder can be carried past the edge of a list too tall to show at once: the list travels for as
// long as the hand is held near its edge, and stops the moment the hand leaves the list. The list
// alone is what this knows about - where the folder lands after the list has moved is the caller's,
// and it is told of every move by `onScroll`.
export class FolderPanelAutoScroll
{
	#container: HTMLElement;
	#onScroll: () => void;

	// The scroll of the list at the press: this is what the distance the list has travelled since is
	// counted from.
	#startScrollTop: number = 0;
	// What the list had left to scroll at the press. Measured there and not off `scrollHeight` as the
	// gesture runs: the folder in hand is drawn away from its slot by a transform, and the scrollable
	// area of a list takes in the transformed boxes of its children - so `scrollHeight` mid-gesture
	// answers with room no content fills, and the scroll would carry the list into white space below
	// the last folder. At the press nothing is shifted yet, so this number is the content alone.
	#maxScrollTop: number = 0;
	#step: number = 0;
	#frameId: ?number = null;

	constructor({ container, onScroll }: FolderPanelAutoScrollOptions)
	{
		this.#container = container;
		this.#onScroll = onScroll;
	}

	start(): void
	{
		this.#startScrollTop = this.#container.scrollTop;
		this.#maxScrollTop = this.#container.scrollHeight - this.#container.clientHeight;
	}

	follow(pointer: Point): void
	{
		const step = getAutoScrollStep(pointer, this.#container.getBoundingClientRect());
		if (step === 0)
		{
			this.stop();

			return;
		}

		this.#step = step;
		this.#scheduleFrame();
	}

	// The whole list travels by the same distance when it scrolls, so this one number is all a snapshot
	// of the places of the list needs to stay usable - no rect is read a second time.
	get scrolled(): number
	{
		return this.#container.scrollTop - this.#startScrollTop;
	}

	stop(): void
	{
		this.#step = 0;

		if (this.#frameId !== null)
		{
			cancelAnimationFrame(this.#frameId);
			this.#frameId = null;
		}
	}

	#scheduleFrame(): void
	{
		if (this.#frameId !== null)
		{
			return;
		}

		this.#frameId = requestAnimationFrame(() => this.#tick());
	}

	// One step of the list per frame. The pointer sends no move of its own meanwhile, so the caller is
	// told of the travel and settles what the list has carried under the hand.
	#tick(): void
	{
		this.#frameId = null;

		const scrollTopBefore = this.#container.scrollTop;
		this.#container.scrollTop = Math.min(scrollTopBefore + this.#step, this.#maxScrollTop);

		// The end of the list: it has nothing left to give, and the frames would run on for nothing. The
		// top of the list is told the same way, by the clamp of the browser at zero.
		if (this.#container.scrollTop === scrollTopBefore)
		{
			this.stop();

			return;
		}

		this.#onScroll();
		this.#scheduleFrame();
	}
}
