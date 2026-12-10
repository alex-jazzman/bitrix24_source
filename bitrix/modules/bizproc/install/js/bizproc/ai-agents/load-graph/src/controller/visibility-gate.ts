import { Event } from 'main.core';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export type VisibilityGateEnvironment = {
	document: Document;
	IntersectionObserver: typeof IntersectionObserver | undefined;
	matchMedia: ((query: string) => MediaQueryList) | undefined;
};

function defaultEnvironment(): VisibilityGateEnvironment
{
	return {
		document,
		IntersectionObserver: window.IntersectionObserver,
		matchMedia: window.matchMedia ? (query: string): MediaQueryList => window.matchMedia(query) : undefined,
	};
}

/**
 * Animation may run only while the tab is visible, the target intersects the viewport
 * and the user does not prefer reduced motion. onChange fires when the activity
 * or the reduced motion preference changes.
 */
export class VisibilityGate
{
	readonly #document: Document;
	readonly #onChange: (active: boolean) => void;
	readonly #observer: IntersectionObserver | null = null;
	readonly #mediaQuery: MediaQueryList | null = null;
	#intersecting: boolean = true;
	#lastActive: boolean;
	#lastReduced: boolean;
	#destroyed: boolean = false;

	constructor(
		target: Element,
		onChange: (active: boolean) => void,
		environment: VisibilityGateEnvironment = defaultEnvironment(),
	)
	{
		this.#document = environment.document;
		this.#onChange = onChange;

		Event.bind(this.#document, 'visibilitychange', this.#handleChange);

		if (environment.matchMedia)
		{
			this.#mediaQuery = environment.matchMedia(REDUCED_MOTION_QUERY);
			Event.bind(this.#mediaQuery, 'change', this.#handleChange);
		}

		if (environment.IntersectionObserver)
		{
			this.#observer = new environment.IntersectionObserver((entries) => {
				const entry = entries[entries.length - 1];
				if (entry)
				{
					this.#intersecting = entry.isIntersecting;
					this.#handleChange();
				}
			});
			this.#observer.observe(target);
		}

		this.#lastActive = this.isActive();
		this.#lastReduced = this.isReducedMotion();
	}

	isActive(): boolean
	{
		return this.isVisible() && !this.isReducedMotion();
	}

	isVisible(): boolean
	{
		return !this.#isHidden() && this.#intersecting;
	}

	isReducedMotion(): boolean
	{
		return this.#mediaQuery?.matches === true;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		Event.unbind(this.#document, 'visibilitychange', this.#handleChange);
		if (this.#mediaQuery)
		{
			Event.unbind(this.#mediaQuery, 'change', this.#handleChange);
		}

		this.#observer?.disconnect();
	}

	#isHidden(): boolean
	{
		return this.#document.visibilityState === 'hidden' || this.#document.hidden === true;
	}

	#handleChange = (): void => {
		if (this.#destroyed)
		{
			return;
		}

		const active = this.isActive();
		const reduced = this.isReducedMotion();
		if (active === this.#lastActive && reduced === this.#lastReduced)
		{
			return;
		}

		this.#lastActive = active;
		this.#lastReduced = reduced;
		this.#onChange(active);
	};
}
