import { ImageLazyLoader } from './image-lazy-loader';

export { ImageLazyLoader };
export type { ImageLoader } from './image-lazy-loader';

export type ImageLoadQueueOptions = {
	limit?: number,
	timeout?: number,
};

type QueuedImage = {
	image: HTMLImageElement,
	src: string,
};

const DEFAULT_LIMIT = 20;
const DEFAULT_TIMEOUT = 30000;

/**
 * Limits how many images load at once: a page scrolled through hundreds of previews would otherwise
 * ask the server for all of them together, and every preview not generated yet is generated right away.
 */
export class ImageLoadQueue
{
	#limit: number;
	#timeout: number;
	#activeCount: number = 0;
	#pending: QueuedImage[] = [];
	#queuedImages: WeakSet<HTMLImageElement> = new WeakSet();

	constructor(options: ImageLoadQueueOptions = {})
	{
		this.#limit = options.limit ?? DEFAULT_LIMIT;
		this.#timeout = options.timeout ?? DEFAULT_TIMEOUT;
	}

	/**
	 * Sets the source of the image once a slot is free. An image queued already is not queued again.
	 */
	load(image: HTMLImageElement, src: string): void
	{
		if (this.#queuedImages.has(image))
		{
			return;
		}

		this.#queuedImages.add(image);
		this.#pending.push({ image, src });
		this.#startNext();
	}

	#startNext(): void
	{
		while (this.#activeCount < this.#limit)
		{
			const next = this.#pending.shift();
			if (!next)
			{
				return;
			}

			// A card removed by a reload of the grid would take a slot for an image nobody sees.
			if (next.image.isConnected)
			{
				this.#start(next.image, next.src);
			}
		}
	}

	#start(image: HTMLImageElement, src: string): void
	{
		this.#activeCount++;

		let timeoutId: ReturnType<typeof setTimeout> | null = null;
		const finish = (): void => {
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding -- no main.core: skip_core
			image.removeEventListener('load', finish);
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding -- no main.core: skip_core
			image.removeEventListener('error', finish);
			if (timeoutId !== null)
			{
				clearTimeout(timeoutId);
			}

			this.#activeCount--;
			this.#startNext();
		};

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding -- no main.core: skip_core
		image.addEventListener('load', finish);
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding -- no main.core: skip_core
		image.addEventListener('error', finish);
		// A load that never ends must not hold the slot, or the queue stops for good.
		timeoutId = setTimeout(finish, this.#timeout);

		// eslint-disable-next-line no-param-reassign -- the queue exists to set the image source
		image.src = src;
	}
}

export const imageLoadQueue = new ImageLoadQueue();

export const imageLazyLoader = new ImageLazyLoader(imageLoadQueue);
