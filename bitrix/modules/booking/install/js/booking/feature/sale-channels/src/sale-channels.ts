import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { mainPageService } from 'booking.infrastructure.service.main-page';

export class SaleChannelsFeature
{
	async loadData(): Promise<void>
	{
		const $store = bookingStore.get();

		if ($store.state[Model.Interface].saleChannelsLoaded)
		{
			return;
		}

		// The catch is also the failure path of the store writes below.
		try
		{
			const [error, data] = await mainPageService.getSaleChannels();

			if (error !== null)
			{
				throw error;
			}

			const saleChannelsModel = Model.SaleChannels;

			await Promise.all([
				$store.dispatch(`${saleChannelsModel}/setFormsMenu`, data.formsMenu),
				$store.dispatch(`${saleChannelsModel}/setIntegrations`, data.integrations),
				$store.dispatch(`${saleChannelsModel}/setLoaded`, true),
				$store.dispatch(`${Model.Interface}/setSaleChannelsLoaded`, true),
			]);
		}
		catch (error)
		{
			console.error('SaleChannelsFeature load data error', error);
		}
	}
}

export const saleChannelsFeature: SaleChannelsFeature = new SaleChannelsFeature();
