export type ImageLoader = {
	load(image: HTMLImageElement, src: string): void,
};

type ObservedImage = {
	image: HTMLImageElement,
	src: string,
};

// Previews a little below and above the visible area start loading before they are scrolled into view.
const ROOT_MARGIN = '50% 0px';

/**
 * Hands an image to the queue only when its block comes close to the visible area,
 * so a long list does not ask the server for previews nobody scrolls to.
 */
export class ImageLazyLoader
{
	#queue: ImageLoader;
	#observer: IntersectionObserver | null = null;
	#targets: Map<Element, ObservedImage> = new Map();
	#imageTargets: Map<HTMLImageElement, Element> = new Map();
	#loadedImages: WeakSet<HTMLImageElement> = new WeakSet();

	constructor(queue: ImageLoader)
	{
		this.#queue = queue;
	}

	/**
	 * Loads the image through the queue once the target intersects the visible area.
	 * An image handed to the queue already is not registered again.
	 */
	observe(target: Element, image: HTMLImageElement, src: string): void
	{
		if (this.#loadedImages.has(image))
		{
			return;
		}

		const previousTarget = this.#imageTargets.get(image);
		if (previousTarget && previousTarget !== target)
		{
			this.unobserve(previousTarget);
		}

		const current = this.#targets.get(target);
		if (current)
		{
			if (current.image !== image)
			{
				this.#imageTargets.delete(current.image);
			}

			current.image = image;
			current.src = src;
			this.#imageTargets.set(image, target);

			return;
		}

		this.#targets.set(target, { image, src });
		this.#imageTargets.set(image, target);
		this.#getObserver(target).observe(target);
	}

	unobserve(target: Element): void
	{
		if (!this.#targets.has(target))
		{
			return;
		}

		this.#forget(target);
	}

	disconnect(): void
	{
		this.#observer?.disconnect();
		this.#observer = null;
		this.#targets.clear();
		this.#imageTargets.clear();
	}

	#getObserver(target: Element): IntersectionObserver
	{
		if (!this.#observer)
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-io-without-polyfill -- Native in all build targets.
			this.#observer = new IntersectionObserver(this.#handleIntersection, {
				root: target.ownerDocument,
				rootMargin: ROOT_MARGIN,
				threshold: 0,
			});
		}

		return this.#observer;
	}

	#handleIntersection = (entries: IntersectionObserverEntry[]): void => {
		entries.forEach((entry: IntersectionObserverEntry) => {
			if (!entry.isIntersecting)
			{
				return;
			}

			const observed = this.#targets.get(entry.target);
			if (!observed)
			{
				return;
			}

			this.#forget(entry.target);
			this.#loadedImages.add(observed.image);
			this.#queue.load(observed.image, observed.src);
		});
	};

	#forget(target: Element): void
	{
		const observed = this.#targets.get(target);
		this.#targets.delete(target);
		if (observed && this.#imageTargets.get(observed.image) === target)
		{
			this.#imageTargets.delete(observed.image);
		}

		this.#observer?.unobserve(target);
	}
}
