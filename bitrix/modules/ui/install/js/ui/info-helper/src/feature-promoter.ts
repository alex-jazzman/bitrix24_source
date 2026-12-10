import { Type } from 'main.core';
import { InfoHelper } from 'ui.info-helper';

import { BaseProvider } from './providers/base-provider';
import { PopupProvider } from './providers/popup-provider';
import { SliderProvider } from './providers/slider-provider';
import { getInfoHelperSettings } from './settings';
import {
	type FeaturePromoterAnalyticsOptions,
	type FeaturePromoterConfiguration,
	type FeaturePromoterShowOptions,
	type InfoHelperSettings,
} from './types/configurations';

export class FeaturePromoter
{
	#code: string;
	#provider: BaseProvider;
	#options: FeaturePromoterConfiguration;
	#analytics: FeaturePromoterAnalyticsOptions | null;

	constructor(options: FeaturePromoterConfiguration)
	{
		if (!options.code && !options.featureId)
		{
			throw new Error("Either the 'code' parameter or the 'featureId' parameter is required");
		}

		this.#options = options;
		this.#options.bindElement = options.bindElement ?? null;
		this.#code = options.code ?? '';
		this.#analytics = options.analytics ?? null;
		this.#provider = this.#createProvider(getInfoHelperSettings());
	}

	getOptions(): FeaturePromoterConfiguration
	{
		return this.#options;
	}

	getCode(): string
	{
		return this.#code;
	}

	getProvider(): BaseProvider
	{
		return this.#provider;
	}

	getAnalytics(): FeaturePromoterAnalyticsOptions | null
	{
		return this.#analytics;
	}

	show(params: FeaturePromoterShowOptions = {}): void
	{
		return this.#provider.show(this.#code, params);
	}

	close(): void
	{
		return this.#provider.close();
	}

	getBindElement(): HTMLElement | null | undefined
	{
		return this.getOptions().bindElement;
	}

	#createProvider(settings: InfoHelperSettings): BaseProvider
	{
		if (
			Type.isObject(settings)
			&& settings.popupProviderEnabled
			&& Type.isDomNode(this.getOptions().bindElement)
			&& (!this.getOptions().featureId || !settings.isUpgradeTariffAvailable)
		)
		{
			return new PopupProvider({
				bindElement: this.getOptions().bindElement as HTMLElement,
				code: this.#code,
				analytics: this.#analytics,
				featureId: this.getOptions().featureId ?? null,
			});
		}
		const provider = new SliderProvider({ featureId: this.getOptions().featureId ?? null });
		InfoHelper.sliderProviderForOldFormat ??= provider;

		return provider;
	}
}
