export type EdgeScrollDirection = 'left' | 'right' | 'up' | 'down';

const START_DELAY_MS = 100;
const SPEED_PX_PER_MS = 1;
const JUMP_DURATION_MS = 300;

/**
 * Scrolls a container sideways, or up and down for a row dragged, while the pointer rests on its edge.
 * The delay keeps a pointer that only crosses the edge from moving the table.
 * Both the hover and the jump take the direction as the side of the screen, in RTL too; the jump goes sideways.
 */
export class EdgeScroll
{
	#container: HTMLElement | null = null;
	#direction: EdgeScrollDirection = 'right';
	#timer: number | null = null;
	#frame: number | null = null;
	#lastTime: number = 0;
	#jumping: boolean = false;

	start(container: HTMLElement, direction: EdgeScrollDirection): void
	{
		this.stop();
		this.#container = container;
		this.#direction = direction;
		this.#timer = window.setTimeout((): void => {
			this.#lastTime = performance.now();
			this.#frame = requestAnimationFrame(this.#step);
		}, START_DELAY_MS);
	}

	/**
	 * Glides the container to its edge on the side of the direction, eased out. The frames are counted
	 * here: the browser drops a smooth scrollTo silently when the scroll is assigned meanwhile.
	 */
	jump(target: HTMLElement, direction: EdgeScrollDirection): void
	{
		this.stop();
		const container = target;
		const from = container.scrollLeft;
		const range = container.scrollWidth - container.clientWidth;
		// A right-to-left container counts its scroll from zero at the right edge down to the left one.
		const isRtl = getComputedStyle(container).direction === 'rtl';
		const left = isRtl ? -range : 0;
		const right = isRtl ? 0 : range;
		const to = direction === 'left' ? left : right;

		if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches)
		{
			container.scrollLeft = to;

			return;
		}

		this.#jumping = true;
		const startTime = performance.now();
		const step = (time: number): void => {
			const progress = Math.min(1, Math.max(0, (time - startTime) / JUMP_DURATION_MS));
			container.scrollLeft = from + (to - from) * (1 - (1 - progress) ** 3);
			if (progress < 1)
			{
				this.#frame = requestAnimationFrame(step);
			}
			else
			{
				this.#frame = null;
				this.#jumping = false;
			}
		};
		this.#frame = requestAnimationFrame(step);
	}

	/**
	 * The pointer left the edge or the ear hid: the glide stops. A jump runs to its end, else it stops
	 * a pixel short.
	 */
	release(): void
	{
		if (!this.#jumping)
		{
			this.stop();
		}
	}

	stop(): void
	{
		this.#jumping = false;
		if (this.#timer !== null)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}

		if (this.#frame !== null)
		{
			cancelAnimationFrame(this.#frame);
			this.#frame = null;
		}
	}

	#step = (time: number): void => {
		if (!this.#container)
		{
			return;
		}

		const distance = (time - this.#lastTime) * SPEED_PX_PER_MS;
		this.#lastTime = time;
		const sign = this.#direction === 'right' || this.#direction === 'down' ? 1 : -1;
		if (this.#direction === 'up' || this.#direction === 'down')
		{
			this.#container.scrollTop += sign * distance;
		}
		else
		{
			this.#container.scrollLeft += sign * distance;
		}

		this.#frame = requestAnimationFrame(this.#step);
	};
}
