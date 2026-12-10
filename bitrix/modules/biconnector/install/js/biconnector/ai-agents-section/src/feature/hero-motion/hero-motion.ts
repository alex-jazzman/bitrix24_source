import { Event, Type } from 'main.core';

const Selector = Object.freeze({
	Art: '[data-role="hero-art"]',
	Hero: '[data-role="hero"]',
	Drift: '[data-role="hero-drift"]',
});

const PointerVar = Object.freeze({
	X: '--biconnector-ai-agents-nx',
	Y: '--biconnector-ai-agents-ny',
});

/** The pointer reaches the edge of the travel this far from the art centre, in art sizes. */
const REACH_X = 1.4;
const REACH_Y = 2.2;

const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

export type AiAgentsHeroParams = {
	containerId: string,
};

/**
 * The header art follows the pointer: every layer shifts by its depth, and while the pointer is over the header
 * the layers drift. When the pointer leaves, each layer finishes its current drift cycle and stops.
 */
export class AiAgentsHero
{
	#art: SVGSVGElement;
	#hero: HTMLElement;
	#layers: HTMLElement[];
	#reducedMotion: MediaQueryList;
	#frame: number = 0;
	#isActive: boolean = false;

	static init(params: AiAgentsHeroParams): AiAgentsHero | null
	{
		const container = document.getElementById(params?.containerId ?? '');
		if (!Type.isElementNode(container))
		{
			return null;
		}

		const art = container.querySelector<SVGSVGElement>(Selector.Art);
		const hero = container.querySelector<HTMLElement>(Selector.Hero);
		if (art === null || hero === null)
		{
			return null;
		}

		return new AiAgentsHero(art, hero);
	}

	constructor(art: SVGSVGElement, hero: HTMLElement)
	{
		this.#art = art;
		this.#hero = hero;
		this.#layers = [...art.querySelectorAll<HTMLElement>(Selector.Drift)];
		this.#reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

		this.#layers.forEach((layer: HTMLElement): void => {
			Event.bind(layer, 'animationiteration', this.#finishCycle);
		});
		Event.bind(window, 'mousemove', this.#handleMove, { passive: true });
		Event.bind(window, 'blur', this.#reset);
		Event.bind(document, 'pointerleave', this.#reset);
		this.#reducedMotion.addEventListener('change', this.#reset);
	}

	destroy(): void
	{
		this.#reset();
		this.#layers.forEach((layer: HTMLElement): void => {
			Event.unbind(layer, 'animationiteration', this.#finishCycle);
		});
		Event.unbind(window, 'mousemove', this.#handleMove);
		Event.unbind(window, 'blur', this.#reset);
		Event.unbind(document, 'pointerleave', this.#reset);
		this.#reducedMotion.removeEventListener('change', this.#reset);
	}

	#finishCycle = (event: AnimationEvent): void => {
		if (!this.#isActive)
		{
			(event.currentTarget as HTMLElement).style.animationPlayState = 'paused';
		}
	};

	#handleMove = (event: MouseEvent): void => {
		if (this.#reducedMotion.matches || this.#frame !== 0)
		{
			return;
		}

		this.#frame = requestAnimationFrame((): void => {
			this.#frame = 0;
			this.#follow(event.clientX, event.clientY);
		});
	};

	#follow(x: number, y: number): void
	{
		const art = this.#art.getBoundingClientRect();
		if (art.width === 0 || art.height === 0)
		{
			return;
		}

		const hero = this.#hero.getBoundingClientRect();
		const isOverHero = x >= hero.left && x <= hero.right && y >= hero.top && y <= hero.bottom;
		if (!isOverHero)
		{
			this.#reset();

			return;
		}

		if (!this.#isActive)
		{
			this.#isActive = true;
			this.#setPlayState('running');
		}

		const shiftX = clamp((x - (art.left + art.width / 2)) / (art.width * REACH_X));
		const shiftY = clamp((y - (art.top + art.height / 2)) / (art.height * REACH_Y));
		this.#art.style.setProperty(PointerVar.X, String(shiftX));
		this.#art.style.setProperty(PointerVar.Y, String(shiftY));
	}

	#reset = (): void => {
		if (this.#frame !== 0)
		{
			cancelAnimationFrame(this.#frame);
			this.#frame = 0;
		}

		this.#art.style.setProperty(PointerVar.X, '0');
		this.#art.style.setProperty(PointerVar.Y, '0');
		this.#isActive = false;

		if (this.#reducedMotion.matches)
		{
			this.#setPlayState('paused');
		}
	};

	#setPlayState(state: string): void
	{
		this.#layers.forEach((layer: HTMLElement): void => {
			layer.style.animationPlayState = state;
		});
	}
}
