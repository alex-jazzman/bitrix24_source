import { Type } from 'main.core';
import { PopupWithHeader, SaleTemplate } from 'ui.popup-with-header';

import { ProviderRequestFactory } from '../provider-request-factory';
import {
	type FeaturePromoterShowOptions,
	type InitParamsResponse,
	type PopupProviderConfiguration,
} from '../types/configurations';
import { ProvidersType } from '../types/providers-type';
import { Analytics } from '../analytics';
import { BaseProvider } from './base-provider';

export class PopupProvider extends BaseProvider
{
	#dataSource: Promise<InitParamsResponse>;
	#bindElement: HTMLElement;
	#popup: PopupWithHeader | null = null;
	#code: string;
	#analytics: Analytics;

	constructor(config: PopupProviderConfiguration)
	{
		super();

		if (Type.isDomNode(config.bindElement))
		{
			this.#bindElement = config.bindElement;
		}
		else
		{
			throw new Error("Invalid parameter 'bindElement'");
		}

		if (Type.isString(config.code))
		{
			this.#code = config.code;
		}
		else
		{
			throw new Error("Invalid parameter 'code'");
		}

		if (config.dataSource && config.dataSource instanceof Promise)
		{
			this.#dataSource = config.dataSource;
		}
		else
		{
			const providerRequestFactoryConfiguration = {
				type: ProvidersType.POPUP,
				code: this.#code,
				featureId: config.featureId,
			};
			this.#dataSource = new ProviderRequestFactory(providerRequestFactoryConfiguration).getRequest();
		}

		this.#analytics = new Analytics(config.analytics?.code ?? this.#code, ProvidersType.POPUP);
	}

	show(code: string, params?: FeaturePromoterShowOptions): void
	{
		this.#getPopup().show();
		this.#analytics.sendByEventName('show');
	}

	close(): void
	{
		this.#getPopup().close();
		this.#analytics.sendByEventName('close');
	}

	#getPopup(): PopupWithHeader
	{
		if (!this.#popup)
		{
			const analyticsCallbackFunction = (event: string, additionalParameter?: string | null): void => {
				if (this.#analytics)
				{
					this.#analytics.sendByEventName(event, additionalParameter);
				}
			};

			this.#popup = new PopupWithHeader({
				target: this.#bindElement,
				id: `demo-popup-components-maker-${Math.random()}`,
				width: 370,
				skeletonWidth: 370,
				content: [],
				asyncData: this.#dataSource,
				// Items come from the async data source, so the template starts without them.
				template: new SaleTemplate({
					analyticsCallback: analyticsCallbackFunction,
				} as unknown as ConstructorParameters<typeof SaleTemplate>[0]),
				analyticsCallback: analyticsCallbackFunction,
			});
		}

		return this.#popup;
	}
}
