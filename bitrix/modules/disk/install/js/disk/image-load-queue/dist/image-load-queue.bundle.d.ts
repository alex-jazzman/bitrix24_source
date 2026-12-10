/* eslint-disable */
type ImageLoader = {
	load(image: HTMLImageElement, src: string): void;
};

type ImageLoadQueueOptions = {
	limit?: number;
	timeout?: number;
};

declare namespace BX.Disk {
	/**
	 * Hands an image to the queue only when its block comes close to the visible area,
	 * so a long list does not ask the server for previews nobody scrolls to.
	 */
	class ImageLazyLoader {
		constructor(queue: ImageLoader);
		/**
		 * Loads the image through the queue once the target intersects the visible area.
		 * An image handed to the queue already is not registered again.
		 */
		observe(target: Element, image: HTMLImageElement, src: string): void;
		unobserve(target: Element): void;
		disconnect(): void;
	}

	/**
	 * Limits how many images load at once: a page scrolled through hundreds of previews would otherwise
	 * ask the server for all of them together, and every preview not generated yet is generated right away.
	 */
	class ImageLoadQueue {
		constructor(options?: ImageLoadQueueOptions);
		/**
		 * Sets the source of the image once a slot is free. An image queued already is not queued again.
		 */
		load(image: HTMLImageElement, src: string): void;
	}

	const imageLoadQueue: ImageLoadQueue;

	const imageLazyLoader: ImageLazyLoader;
}
