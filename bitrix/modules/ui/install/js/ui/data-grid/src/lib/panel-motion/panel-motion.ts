import { Dom } from 'main.core';

const DURATION_MS = 200;
const EASING = 'ease';

/**
 * How far below its place the panel of the selection is out of sight, px. Following the window, it is
 * under the edge of the window; in its own place under the rows the opening slot shows it, and a slide
 * would leave a gap between it and the rows. Partly raised, it never slides lower than its own place.
 */
export function getSlideDistance(panelHeight: number, pinShift: number): number
{
	return Math.min(panelHeight, Math.max(0, -pinShift));
}

/**
 * Leaves the leaving panel a still copy of what it shows: its buttons take their nodes away as they
 * unmount, and its content follows the grid, which has no selection by then. The copy is not to be
 * used or announced.
 */
export function freezePanel(panel: HTMLElement): void
{
	const copy = [...panel.childNodes].map((node: Node): Node => node.cloneNode(true));
	Dom.clean(panel);
	copy.forEach((node: Node): void => Dom.append(node as HTMLElement, panel));
	Dom.attr(panel, { inert: '', 'aria-hidden': 'true' });
}

/**
 * Shows and hides the panel of the selection. The slot of the panel under the rows opens to the height of
 * the panel as the panel comes out, so nothing between them is ever left uncovered: the footer, painted
 * over the panel, uncovers it as it goes down, and the edge of the window, as the panel slides up.
 * A change of mind turns the move where it has got to.
 */
export class PanelMotion
{
	#animations: Animation[] = [];
	#observer: ResizeObserver | null = null;
	#from: number = 0;
	#to: number = 0;
	#height: number = 0;
	#pinShift: number = 0;

	/**
	 * Takes the panel in, `to` 1, or out, `to` 0, from where it stands, which `pinShift` tells when the panel
	 * follows the window. Resolves with true once the panel is there, with false when stopped or turned on the way.
	 */
	slide(slot: HTMLElement, panel: HTMLElement, to: 0 | 1, pinShift: number): Promise<boolean>
	{
		const from = this.#getShown() ?? 1 - to;
		this.stop();
		const duration = DURATION_MS * Math.abs(to - from);
		if (duration < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches)
		{
			return Promise.resolve(true);
		}

		const timing: KeyframeAnimationOptions = { duration, easing: EASING, fill: 'both' };
		this.#from = from;
		this.#to = to;
		this.#height = panel.offsetHeight;
		this.#pinShift = pinShift;
		this.#animations = [
			slot.animate(this.#getSlotFrames(), timing),
			panel.animate(this.#getPanelFrames(), timing),
		];
		// The buttons of a panel just come may still lay themselves out: the move follows its height.
		this.#observer = new ResizeObserver((): void => {
			if (panel.offsetHeight !== this.#height)
			{
				this.#height = panel.offsetHeight;
				const frames = [this.#getSlotFrames(), this.#getPanelFrames()];
				this.#animations.forEach((animation: Animation, index: number): void => {
					(animation.effect as KeyframeEffect).setKeyframes(frames[index]);
				});
			}
		});
		this.#observer.observe(panel);

		return this.#animations[0].finished.then((): boolean => true, (): boolean => false);
	}

	stop(): void
	{
		this.#observer?.disconnect();
		this.#observer = null;
		this.#animations.forEach((animation: Animation): void => animation.cancel());
		this.#animations = [];
	}

	#getSlotFrames(): Keyframe[]
	{
		return [{ height: `${this.#from * this.#height}px` }, { height: `${this.#to * this.#height}px` }];
	}

	#getPanelFrames(): Keyframe[]
	{
		const distance = getSlideDistance(this.#height, this.#pinShift);

		return [
			{ transform: `translateY(${(1 - this.#from) * distance}px)` },
			{ transform: `translateY(${(1 - this.#to) * distance}px)` },
		];
	}

	/** The share of the panel out at the moment, from 0 to 1; null when it does not move. */
	#getShown(): number | null
	{
		const progress = this.#animations[0]?.effect?.getComputedTiming().progress;
		if (progress === undefined || progress === null)
		{
			return null;
		}

		return this.#from + (this.#to - this.#from) * progress;
	}
}
