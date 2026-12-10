import { FeaturePromoter } from './feature-promoter';
import { type FeaturePromoterConfiguration } from './types/configurations';

export class FeaturePromotersRegistry
{
	static #promoters: Array<FeaturePromoter> = [];

	static register(promoter: FeaturePromoter): void
	{
		if (!FeaturePromotersRegistry.exist(promoter))
		{
			FeaturePromotersRegistry.#promoters.push(promoter);
		}
	}

	// Legacy: returns the stored promoter or undefined, not a boolean.
	static exist(promoter: FeaturePromoter): FeaturePromoter | undefined
	{
		return FeaturePromotersRegistry.#promoters.find((savedPromoter) => savedPromoter === promoter);
	}

	static getPromoter(config: FeaturePromoterConfiguration): FeaturePromoter
	{
		let promoter: FeaturePromoter | undefined;

		const requested = config as Record<string, unknown>;
		FeaturePromotersRegistry.#promoters.forEach((savedPromoter) => {
			const saved = savedPromoter.getOptions() as Record<string, unknown>;
			const keys = new Set([...Object.keys(saved), ...Object.keys(requested)]);
			// A config without bindElement never matches the stored bindElement: null, so it gets a fresh
			// promoter: a slider promoter caches its init params and frame.
			const isSavedPromoter = [...keys].every((key) => saved[key] === requested[key]);

			if (isSavedPromoter)
			{
				promoter = savedPromoter;
			}
		});

		if (promoter instanceof FeaturePromoter)
		{
			return promoter;
		}

		promoter = new FeaturePromoter(config);
		FeaturePromotersRegistry.register(promoter);

		return promoter;
	}

	static getLastPromoter(): FeaturePromoter | null | undefined
	{
		const count = this.#promoters.length;

		return this.#promoters[count - 1] ?? null;
	}
}
