import 'main.polyfill.intersectionobserver';
import { Event } from 'main.core';

type VisibilityHandler = (isVisible: boolean) => void;

/**
 * One observer for the whole sticker grid: the picker keeps hundreds of cells in the markup without
 * virtualisation, so an observer per cell is not an option. A cell registers its own handler when it
 * appears and drops it when it goes away; the grid disposes of the observer with itself.
 *
 * Being on screen is the only thing that lets a cell play, so every observed element has to be one
 * that plays while it is visible and stops as soon as it is not. On screen means both at once: in
 * the area of the page and on a page the user is looking at. A page put in the background reports
 * no intersections of its own, so without the second half a picker left open in a tab switched away
 * from would keep its cells playing - and its decoders taken - for as long as the user is elsewhere.
 * A tab coming back gives the players to the cells that are still in the area.
 *
 * The area is watched as it is, without a margin around it: the players are counted against one
 * limit, and a cell past the border of the area would take one of them away from a cell in it. A
 * scroll jittering on the border recreates the player of the cell there, and that is the price.
 */
export class VisibleStickersObserver
{
	#observer: IntersectionObserver;
	#handlers: Map<HTMLElement, VisibilityHandler> = new Map();
	// the last word of the browser on the geometry, whatever the page itself is doing
	#inArea: Set<HTMLElement> = new Set();
	#pageVisibilityHandler: () => void;

	constructor()
	{
		this.#observer = new IntersectionObserver(
			(entries: IntersectionObserverEntry[]) => this.#handleIntersection(entries),
			{ threshold: 0 },
		);

		this.#pageVisibilityHandler = this.#handlePageVisibility.bind(this);
		Event.bind(document, 'visibilitychange', this.#pageVisibilityHandler);
	}

	observe(element: HTMLElement, onVisibilityChange: VisibilityHandler)
	{
		this.#handlers.set(element, onVisibilityChange);
		this.#observer.observe(element);
	}

	unobserve(element: HTMLElement)
	{
		this.#observer.unobserve(element);
		this.#handlers.delete(element);
		this.#inArea.delete(element);
	}

	destroy()
	{
		Event.unbind(document, 'visibilitychange', this.#pageVisibilityHandler);
		this.#observer.disconnect();
		this.#handlers.clear();
		this.#inArea.clear();
	}

	#handleIntersection(entries: IntersectionObserverEntry[])
	{
		entries.forEach((entry: IntersectionObserverEntry) => {
			if (entry.isIntersecting)
			{
				this.#inArea.add(entry.target);
			}
			else
			{
				this.#inArea.delete(entry.target);
			}

			this.#notify(entry.target, entry.isIntersecting);
		});
	}

	// only the cells inside the area change hands: the ones outside it are not playing either way
	#handlePageVisibility()
	{
		this.#inArea.forEach((element: HTMLElement) => this.#notify(element, true));
	}

	#notify(element: HTMLElement, isInArea: boolean)
	{
		this.#handlers.get(element)?.(isInArea && !document.hidden);
	}
}
