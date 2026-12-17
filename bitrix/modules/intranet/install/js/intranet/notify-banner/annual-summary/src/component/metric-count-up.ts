import { Easing } from 'main.core';

import { parseNumericSubtitle, type NumericSubtitle } from './metric-subtitle';

export class MetricCountUp
{
	#element: HTMLElement | null;
	#number: HTMLElement | null;
	#text: string;
	#reducedMotion: boolean | undefined;
	#media: MediaQueryList | null = null;
	#animation: Easing | null = null;

	constructor(frame: HTMLElement, subtitle: string | null, reducedMotion?: boolean)
	{
		this.#element = frame.querySelector('[data-testid="intranet-annual-summary-metric-subtitle"]');
		this.#number = this.#element?.querySelector('.intranet-annual-summary-v1__label-number') ?? null;
		this.#text = subtitle ?? '';
		this.#reducedMotion = reducedMotion;
	}

	start(): void
	{
		this.finish();
		const numeric = parseNumericSubtitle(this.#text);
		if (!this.#number || !numeric || numeric.target === 0 || document.hidden)
		{
			return;
		}

		if (this.#reducedMotion === undefined)
		{
			this.#media = window.matchMedia('(prefers-reduced-motion: reduce)');
			this.#media.addEventListener('change', this.#handleMotion);
		}

		if (this.#reducedMotion ?? this.#media?.matches)
		{
			return;
		}

		this.#write(0, numeric);
		this.#animation = new Easing({
			duration: 900,
			start: { value: 0 },
			finish: { value: numeric.target },
			step: ({ value }) => this.#write(value, numeric),
			complete: () => this.finish(),
		});
		this.#animation.setTransition('ease-out-quad');
		this.#animation.animate();
	}

	finish(): void
	{
		this.#animation?.stop();
		this.#animation = null;
		this.#media?.removeEventListener('change', this.#handleMotion);
		this.#media = null;
		if (this.#element)
		{
			const numeric = parseNumericSubtitle(this.#text);
			if (this.#number && numeric)
			{
				this.#number.textContent = numeric.token;
			}
			else
			{
				this.#element.textContent = this.#text;
			}
		}
	}

	destroy(): void
	{
		this.finish();
		this.#element = null;
		this.#number = null;
	}

	#write(value: number, numeric: NumericSubtitle): void
	{
		const digits = String(value);
		const formatted = numeric.separator
			? digits.replaceAll(/\B(?=([0-9]{3})+(?![0-9]))/g, numeric.separator)
			: digits;
		if (this.#number)
		{
			this.#number.textContent = formatted;
		}
	}

	#handleMotion = (event: MediaQueryListEvent): void => {
		if (event.matches)
		{
			this.finish();
		}
	};
}
