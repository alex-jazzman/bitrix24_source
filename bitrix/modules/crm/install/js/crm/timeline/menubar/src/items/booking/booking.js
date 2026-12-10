import { Runtime } from 'main.core';
import Item from '../../item';

export default class Booking extends Item
{
	showSlider(): void
	{
		if (!this.#isFeatureEnabled())
		{
			this.#showFeaturePromoter();

			return;
		}

		const entities = this.getSettings()?.entities;
		const embedEntities = JSON.stringify(entities);

		const url = `/booking/?embed=${embedEntities}`;

		if (BX.SidePanel)
		{
			BX.SidePanel.Instance.open(url, {
				customLeftBoundary: 0,
			});
		}
		else
		{
			window.open(url);
		}
	}

	supportsLayout(): Boolean
	{
		return false;
	}

	#getFeature(): ?Object
	{
		return this.getSetting('feature') || null;
	}

	#isFeatureEnabled(): Boolean
	{
		return Boolean(this.#getFeature()?.isEnabled);
	}

	#showFeaturePromoter(): void
	{
		const featureId = this.#getFeature()?.id;
		if (featureId)
		{
			Runtime.loadExtension('ui.info-helper')
				.then(({ FeaturePromotersRegistry }) => {
					FeaturePromotersRegistry.getPromoter({ featureId }).show();
				})
				.catch((error) => {
					console.error(error);
				})
			;
		}
	}
}
