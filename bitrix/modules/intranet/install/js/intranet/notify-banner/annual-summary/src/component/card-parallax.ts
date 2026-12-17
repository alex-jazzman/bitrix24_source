import { Dom, Event } from 'main.core';

const PROPERTIES = ['height', 'travel', 'lean'];

export class CardParallax
{
	#slot: HTMLElement | null;
	#image: HTMLImageElement | null;
	#observer: ResizeObserver | null = null;

	constructor(frame: HTMLElement, reducedMotion?: boolean)
	{
		this.#slot = frame.querySelector('[data-testid="intranet-annual-summary-image-slot"]');
		this.#image = this.#slot?.querySelector('img') ?? null;
		if ((reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches)
			|| !this.#slot || !this.#image)
		{
			return;
		}

		Event.bind(this.#image, 'load', this.#measure);
		Event.bind(this.#slot, 'pointermove', this.#move);
		Event.bind(this.#slot, 'pointerleave', this.#reset);
		this.#observer = new ResizeObserver(this.#measure);
		this.#observer.observe(this.#slot);
		this.#measure();
	}

	destroy(): void
	{
		this.#observer?.disconnect();
		if (this.#image)
		{
			Event.unbind(this.#image, 'load', this.#measure);
		}

		if (this.#slot)
		{
			Event.unbind(this.#slot, 'pointermove', this.#move);
			Event.unbind(this.#slot, 'pointerleave', this.#reset);
			delete this.#slot.dataset.parallax;
			for (const property of PROPERTIES)
			{
				Dom.style(this.#slot, `--annual-summary-art-${property}`, null);
			}
		}
		this.#slot = null;
		this.#image = null;
	}

	#measure = (): void => {
		if (!this.#slot || !this.#image?.naturalWidth || !this.#slot.clientWidth)
		{
			return;
		}

		const height = Math.max(
			this.#slot.clientHeight * 1.04,
			this.#slot.clientWidth * 1.04 * this.#image.naturalHeight / this.#image.naturalWidth,
		);
		const travel = Math.min(44, Math.max(0, (height - this.#slot.clientHeight) / 2 - 6));
		Dom.style(this.#slot, '--annual-summary-art-height', `${height}px`);
		Dom.style(this.#slot, '--annual-summary-art-travel', `${travel}px`);
		this.#slot.dataset.parallax = 'true';
	};

	#move = (event: PointerEvent): void => {
		if (event.pointerType !== 'mouse' || !this.#slot)
		{
			return;
		}

		const bounds = this.#slot.getBoundingClientRect();
		if (bounds.height > 0)
		{
			const position = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
			Dom.style(this.#slot, '--annual-summary-art-lean', `${position * -3}px`);
		}
	};

	#reset = (): void => {
		if (this.#slot)
		{
			Dom.style(this.#slot, '--annual-summary-art-lean', '0px');
		}
	};
}
