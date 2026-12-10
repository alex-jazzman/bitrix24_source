import { Event } from 'main.core';
import { FeaturePromotersRegistry } from './export';

export class FeaturePromoterAutoBinder
{
	static #isLaunch: boolean;
	static #attributeName: string = 'data-feature-promoter';

	static launch(): void
	{
		if (!FeaturePromoterAutoBinder.#isLaunch)
		{
			// Delegated: on composite pages the markup arrives after the bundle has run.
			// Capture phase: containers such as popups stop the click propagation.
			Event.bind(document, 'click', FeaturePromoterAutoBinder.#onDocumentClick, { capture: true });
			FeaturePromoterAutoBinder.#isLaunch = true;
		}
	}

	static #onDocumentClick(event: MouseEvent): void
	{
		const target = event.target as Element | null;
		const selector = `[${FeaturePromoterAutoBinder.#attributeName}]`;
		const element = target?.closest?.(selector) as HTMLElement | null;
		const code = element?.getAttribute(FeaturePromoterAutoBinder.#attributeName);

		if (!element || !code)
		{
			return;
		}

		// Show when the click bubbles to the element itself, as a direct binding did:
		// a nested control can still stop it.
		const onElementClick = (elementEvent: MouseEvent): void => {
			Event.unbind(element, 'click', onElementClick);
			if (elementEvent === event)
			{
				FeaturePromotersRegistry.getPromoter({ code, bindElement: element }).show();
			}
		};
		Event.bind(element, 'click', onElementClick);
		setTimeout(() => Event.unbind(element, 'click', onElementClick));
	}
}
